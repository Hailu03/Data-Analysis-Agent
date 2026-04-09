import type {
    AccessTokenResponse,
    AuthUser,
    LoginCredentials,
    RegisterCredentials,
    TokenResponse,
} from '../types/auth';

const BASE_URL = import.meta.env.VITE_API_URL ?? '';

async function request<T>(
    path: string,
    options: RequestInit = {},
): Promise<T> {
    const res = await fetch(`${BASE_URL}${path}`, {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...options.headers },
        ...options,
    });

    if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }));
        throw new Error(err.detail ?? 'Request failed');
    }

    // 204 No Content
    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
}

export const authApi = {
    login(credentials: LoginCredentials): Promise<TokenResponse> {
        return request<TokenResponse>('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify(credentials),
        });
    },

    register(credentials: RegisterCredentials): Promise<AuthUser> {
        return request<AuthUser>('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify(credentials),
        });
    },

    refresh(): Promise<AccessTokenResponse> {
        return request<AccessTokenResponse>('/api/auth/refresh', {
            method: 'POST',
        });
    },

    me(accessToken: string): Promise<AuthUser> {
        return request<AuthUser>('/api/auth/me', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
    },

    logout(): Promise<void> {
        return request<void>('/api/auth/logout', {
            method: 'POST',
        });
    },
};
