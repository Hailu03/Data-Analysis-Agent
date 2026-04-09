import { useState, type FormEvent } from 'react';
import styles from '../LoginPage/LoginPage.module.css';
import { authApi } from '../../services/authApi';
import { Eye, EyeOff, Zap, UserPlus, Loader2, CheckCircle2 } from 'lucide-react';

interface Props {
    onGoToLogin: () => void;
}

export default function RegisterPage({ onGoToLogin }: Props) {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPass, setShowPass] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    const clearError = () => setError(null);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!username || !email || !password || !confirmPassword) {
            setError('Vui lòng điền đầy đủ thông tin.');
            return;
        }
        if (password !== confirmPassword) {
            setError('Mật khẩu xác nhận không khớp.');
            return;
        }
        if (password.length < 6) {
            setError('Mật khẩu phải có ít nhất 6 ký tự.');
            return;
        }

        setLoading(true);
        setError(null);
        try {
            await authApi.register({ username, email, password });
            setSuccess(true);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Đăng ký thất bại');
        } finally {
            setLoading(false);
        }
    };

    if (success) {
        return (
            <div className={styles.page}>
                <div className={styles.blob1} />
                <div className={styles.blob2} />
                <div className={styles.card} style={{ textAlign: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16, color: '#22c55e' }}>
                        <CheckCircle2 size={56} />
                    </div>
                    <h1 className={styles.title}>Đăng ký thành công!</h1>
                    <p className={styles.subtitle} style={{ marginBottom: 28 }}>
                        Tài khoản <strong>{username}</strong> đã được tạo. Bạn có thể đăng nhập ngay bây giờ.
                    </p>
                    <button className={styles.btnSubmit} onClick={onGoToLogin}>
                        Đi tới Đăng nhập
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.page}>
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

                <h1 className={styles.title}>Tạo tài khoản mới</h1>
                <p className={styles.subtitle}>Đăng ký để bắt đầu sử dụng DataAgent AI</p>

                <form className={styles.form} onSubmit={handleSubmit} noValidate>
                    {/* Username */}
                    <div className={styles.formGroup}>
                        <label htmlFor="reg-username">Tên đăng nhập</label>
                        <input
                            id="reg-username"
                            type="text"
                            placeholder="myusername"
                            autoComplete="username"
                            value={username}
                            onChange={(e) => { setUsername(e.target.value); clearError(); }}
                            disabled={loading}
                        />
                    </div>

                    {/* Email */}
                    <div className={styles.formGroup}>
                        <label htmlFor="reg-email">Email</label>
                        <input
                            id="reg-email"
                            type="email"
                            placeholder="you@company.com"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => { setEmail(e.target.value); clearError(); }}
                            disabled={loading}
                        />
                    </div>

                    {/* Password */}
                    <div className={styles.formGroup}>
                        <label htmlFor="reg-password">Mật khẩu</label>
                        <div className={styles.passwordWrap}>
                            <input
                                id="reg-password"
                                type={showPass ? 'text' : 'password'}
                                placeholder="Tối thiểu 6 ký tự"
                                autoComplete="new-password"
                                value={password}
                                onChange={(e) => { setPassword(e.target.value); clearError(); }}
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

                    {/* Confirm Password */}
                    <div className={styles.formGroup}>
                        <label htmlFor="reg-confirm">Xác nhận mật khẩu</label>
                        <input
                            id="reg-confirm"
                            type={showPass ? 'text' : 'password'}
                            placeholder="Nhập lại mật khẩu"
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => { setConfirmPassword(e.target.value); clearError(); }}
                            disabled={loading}
                        />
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
                            ? <><Loader2 size={16} className={styles.spin} /> Đang tạo tài khoản…</>
                            : <><UserPlus size={16} /> Đăng ký</>
                        }
                    </button>
                </form>

                {/* Link to login */}
                <div className={styles.hint}>
                    <span>Đã có tài khoản? </span>
                    <button
                        style={{ background: 'none', border: 'none', color: 'var(--purple-lt)', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '0.75rem' }}
                        onClick={onGoToLogin}
                    >
                        Đăng nhập
                    </button>
                </div>
            </div>
        </div>
    );
}
