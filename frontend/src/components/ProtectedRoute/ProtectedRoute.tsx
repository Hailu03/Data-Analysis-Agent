import type { ReactNode } from 'react';
import { useAuth } from '../../hooks/useAuth';
import LoginPage from '../../pages/LoginPage/LoginPage';

interface ProtectedRouteProps {
    children: ReactNode;
}

/**
 * Renders children only when authenticated.
 * Shows LoginPage otherwise (no redirect needed — single-page auth gate).
 */
export default function ProtectedRoute({ children }: ProtectedRouteProps) {
    const { isAuthenticated, isLoading } = useAuth();

    if (isLoading) {
        return (
            <div
                style={{
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'var(--bg-base)',
                    gap: '12px',
                    color: 'var(--text-muted)',
                    fontSize: '0.9rem',
                }}
            >
                <div
                    style={{
                        width: 20,
                        height: 20,
                        border: '2px solid var(--border)',
                        borderTopColor: 'var(--purple)',
                        borderRadius: '50%',
                        animation: 'spin 0.7s linear infinite',
                    }}
                />
                Đang tải…
            </div>
        );
    }

    if (!isAuthenticated) return <LoginPage onGoToRegister={() => { }} />;

    return <>{children}</>;
}
