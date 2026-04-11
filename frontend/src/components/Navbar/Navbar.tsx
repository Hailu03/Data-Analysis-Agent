import { useState } from 'react';
import styles from './Navbar.module.css';
import { Bell, Zap, LogOut, ArrowLeft, ChevronDown, User, Settings } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTranslation } from '../../hooks/useTranslation';
import type { SavedConnection } from '../../types/datasource';

interface NavbarProps {
    activePage: string;
    onPageChange: (page: string) => void;
    selectedDs: SavedConnection | null;
    onExit: () => void;
}

export default function Navbar({ activePage, onPageChange, selectedDs, onExit }: NavbarProps) {
    const { user, logout } = useAuth();
    const { t } = useTranslation();
    const [isMenuOpen, setIsMenuOpen] = useState(false);

    const isGlobalPage = activePage === 'settings' || activePage === 'account';

    const handleBack = () => {
        if (isGlobalPage) {
            // If in settings, go back to chat if workspace selected, else datasources
            onPageChange(selectedDs ? 'chat' : 'datasources');
        } else {
            onExit();
        }
    };

    const initials = user
        ? user.username.slice(0, 2).toUpperCase()
        : '??';

    return (
        <nav className={styles.navbar}>
            <div className={styles.left}>
                {selectedDs || isGlobalPage ? (
                    <div className={styles.workspaceInfo}>
                        <button className={styles.exitBtn} onClick={handleBack} title={isGlobalPage ? "Quay lại" : "Thoát Workspace"}>
                            <ArrowLeft size={18} />
                        </button>
                        {selectedDs && !isGlobalPage && (
                            <div className={styles.dsInfo}>
                                <span className={styles.dsName}>{selectedDs.name}</span>
                                <span className={styles.dsType}>{selectedDs.engine}</span>
                            </div>
                        )}
                        {isGlobalPage && (
                            <span className={styles.pageTitle}>
                                {activePage === 'settings' ? t('settings.title') : 'Tài khoản'}
                            </span>
                        )}
                    </div>
                ) : (
                    <div className={styles.logo}>
                        <div className={styles.logoIcon}>
                            <Zap size={16} />
                        </div>
                        DataAgent <span className={styles.logoAccent}>AI</span>
                    </div>
                )}
            </div>

            <div className={styles.center}>
                {selectedDs && !isGlobalPage && (
                    <div className={styles.tabs}>
                        <button
                            className={`${styles.tab} ${activePage === 'chat' ? styles.active : ''}`}
                            onClick={() => onPageChange('chat')}
                        >
                            Trò chuyện AI
                        </button>
                        <button
                            className={`${styles.tab} ${activePage === 'semantic' ? styles.active : ''}`}
                            onClick={() => onPageChange('semantic')}
                        >
                            Lớp ngữ nghĩa
                        </button>
                        <button
                            className={`${styles.tab} ${activePage === 'charts' ? styles.active : ''}`}
                            onClick={() => onPageChange('charts')}
                        >
                            Biểu đồ
                        </button>
                        <button
                            className={`${styles.tab} ${activePage === 'advanced' ? styles.active : ''}`}
                            onClick={() => onPageChange('advanced')}
                        >
                            Cài đặt
                        </button>
                    </div>
                )}
            </div>

            <div className={styles.right}>
                <button className={styles.iconBtn} aria-label="Notifications">
                    <Bell size={16} />
                </button>

                {user && (
                    <div className={styles.userMenuWrapper}>
                        <button 
                            className={styles.avatarBtn} 
                            onClick={() => setIsMenuOpen(!isMenuOpen)}
                        >
                            <div className={styles.avatar}>{initials}</div>
                            <ChevronDown size={14} className={`${styles.chevron} ${isMenuOpen ? styles.open : ''}`} />
                        </button>

                        {isMenuOpen && (
                            <>
                                <div className={styles.menuBackdrop} onClick={() => setIsMenuOpen(false)} />
                                <div className={styles.userMenu}>
                                    <div className={styles.menuHeader}>
                                        <div className={styles.menuName}>{user.username}</div>
                                        <div className={styles.menuEmail}>{user.email}</div>
                                    </div>
                                    <div className={styles.menuDivider} />
                                    <button className={styles.menuItem} onClick={() => { onPageChange('account'); setIsMenuOpen(false); }}>
                                        <User size={14} /> Thông tin tài khoản
                                    </button>
                                    <button className={styles.menuItem} onClick={() => { onPageChange('settings'); setIsMenuOpen(false); }}>
                                        <Settings size={14} /> Cài đặt
                                    </button>
                                    <div className={styles.menuDivider} />
                                    <button className={`${styles.menuItem} ${styles.logout}`} onClick={() => logout()}>
                                        <LogOut size={14} /> {t('nav.logout')}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                )}
            </div>
        </nav>
    );
}
