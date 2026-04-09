import { useState, type FormEvent } from 'react';
import styles from './LoginPage.module.css';
import { useAuth } from '../../hooks/useAuth';
import { Eye, EyeOff, Zap, LogIn, Loader2 } from 'lucide-react';

interface Props {
    onGoToRegister: () => void;
}

export default function LoginPage({ onGoToRegister }: Props) {
    const { login } = useAuth();
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPass, setShowPass] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!username || !password) {
            setError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
            return;
        }
        setLoading(true);
        setError(null);
        try {
            await login(username, password);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Đăng nhập thất bại');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className={styles.page}>
            {/* Background blobs */}
            <div className={styles.blob1} />
            <div className={styles.blob2} />

            <div className={styles.card}>
                {/* Logo */}
                <div className={styles.logoRow}>
                    <div className={styles.logoIcon}><Zap size={20} /></div>
                    <span className={styles.logoText}>
                        DataAgent <span className={styles.logoAccent}>AI</span>
                    </span>
                </div>

                <h1 className={styles.title}>Chào mừng trở lại</h1>
                <p className={styles.subtitle}>Đăng nhập vào tài khoản DataAgent AI của bạn</p>

                <form className={styles.form} onSubmit={handleSubmit} noValidate>
                    {/* Username */}
                    <div className={styles.formGroup}>
                        <label htmlFor="username">Tên đăng nhập</label>
                        <input
                            id="username"
                            type="text"
                            placeholder="Tên đăng nhập"
                            autoComplete="username"
                            value={username}
                            onChange={(e) => { setUsername(e.target.value); setError(null); }}
                            disabled={loading}
                        />
                    </div>

                    {/* Password */}
                    <div className={styles.formGroup}>
                        <label htmlFor="password">Mật khẩu</label>
                        <div className={styles.passwordWrap}>
                            <input
                                id="password"
                                type={showPass ? 'text' : 'password'}
                                placeholder="••••••••"
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => { setPassword(e.target.value); setError(null); }}
                                disabled={loading}
                            />
                            <button
                                type="button"
                                className={styles.eyeBtn}
                                onClick={() => setShowPass((v) => !v)}
                                tabIndex={-1}
                                aria-label={showPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                            >
                                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        </div>
                    </div>

                    {/* Error */}
                    {error && (
                        <div className={styles.errorBox}>
                            ⚠️ {error}
                        </div>
                    )}

                    {/* Submit */}
                    <button type="submit" className={styles.btnSubmit} disabled={loading}>
                        {loading
                            ? <><Loader2 size={16} className={styles.spin} /> Đang đăng nhập…</>
                            : <><LogIn size={16} /> Đăng nhập</>
                        }
                    </button>
                </form>

                {/* Link to register */}
                <div className={styles.hint}>
                    <span>Chưa có tài khoản? </span>
                    <button
                        style={{ background: 'none', border: 'none', color: 'var(--purple-lt)', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '0.75rem' }}
                        onClick={onGoToRegister}
                    >
                        Đăng ký ngay
                    </button>
                </div>
            </div>
        </div>
    );
}
