import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { jwtDecode } from 'jwt-decode';
import type { AuthUser } from '../types/auth';
import { authApi } from '../services/authApi';

// ── Constants ─────────────────────────────────────────────────────────────────
/** Số giây trước khi hết hạn sẽ refresh chủ động */
const REFRESH_BEFORE_EXPIRY_SECS = 60;

// ── Helpers ───────────────────────────────────────────────────────────────────
function getTokenExp(token: string): number {
    try {
        return jwtDecode<{ exp: number }>(token).exp ?? 0;
    } catch {
        return 0;
    }
}

function isTokenExpiredOrSoon(token: string): boolean {
    const exp = getTokenExp(token);
    return Date.now() / 1000 > exp - REFRESH_BEFORE_EXPIRY_SECS;
}

function msUntilRefreshNeeded(token: string): number {
    const exp = getTokenExp(token);
    const refreshAt = exp - REFRESH_BEFORE_EXPIRY_SECS; // Unix seconds
    return Math.max(0, refreshAt * 1000 - Date.now());
}

// ── Context shape ─────────────────────────────────────────────────────────────
interface AuthContextValue {
    user: AuthUser | null;
    accessToken: string | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    login: (username: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    /**
     * Trả về access token hợp lệ.
     * Nếu token sắp/đã hết hạn → tự động gọi /refresh trước.
     */
    getValidToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ── Provider ──────────────────────────────────────────────────────────────────
export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [accessToken, setAccessToken] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const accessTokenRef = useRef<string | null>(null);
    accessTokenRef.current = accessToken;

    // Ref cho timer ID — để cancel khi logout / unmount
    const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // ── Đặt timer refresh chủ động ────────────────────────────────────────────
    const scheduleRefresh = useCallback((token: string) => {
        if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);

        const delay = msUntilRefreshNeeded(token);

        refreshTimerRef.current = setTimeout(async () => {
            try {
                const { access_token: newToken } = await authApi.refresh();
                setAccessToken(newToken);
                accessTokenRef.current = newToken;
                scheduleRefresh(newToken); // đặt lại timer cho token mới
            } catch {
                // Refresh token hết hạn → logout để user đăng nhập lại
                await doLogout();
            }
        }, delay);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Internal logout (tránh circular dependency) ───────────────────────────
    const doLogout = useCallback(async () => {
        if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        await authApi.logout().catch(() => { });
        setAccessToken(null);
        setUser(null);
    }, []);

    // ── Restore session on mount ──────────────────────────────────────────────
    useEffect(() => {
        (async () => {
            try {
                const { access_token } = await authApi.refresh();
                const me = await authApi.me(access_token);
                setAccessToken(access_token);
                setUser(me);
                scheduleRefresh(access_token);
            } catch {
                // Ignore, means no refresh token in cookie
            } finally {
                setIsLoading(false);
            }
        })();

        return () => {
            if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
        };
    }, [scheduleRefresh]);

    // ── Login ─────────────────────────────────────────────────────────────────
    const login = useCallback(async (username: string, password: string) => {
        const tokens = await authApi.login({ username, password });
        const me = await authApi.me(tokens.access_token);

        setAccessToken(tokens.access_token);
        setUser(me);
        scheduleRefresh(tokens.access_token);
    }, [scheduleRefresh]);

    // ── Logout ────────────────────────────────────────────────────────────────
    const logout = useCallback(() => doLogout(), [doLogout]);

    // ── Get valid token (auto-refresh nếu sắp hết hạn) ───────────────────────
    const getValidToken = useCallback(async (): Promise<string> => {
        const token = accessTokenRef.current;

        // Còn hạn → trả về luôn
        if (token && !isTokenExpiredOrSoon(token)) return token;

        // Sắp/đã hết hạn → refresh ngay
        const { access_token: newToken } = await authApi.refresh();
        setAccessToken(newToken);
        accessTokenRef.current = newToken;
        scheduleRefresh(newToken); // reset timer
        return newToken;
    }, [scheduleRefresh]);

    return (
        <AuthContext.Provider
            value={{
                user,
                accessToken,
                isAuthenticated: !!user,
                isLoading,
                login,
                logout,
                getValidToken,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

// ── Hook ──────────────────────────────────────────────────────────────────────
export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
    return ctx;
}
