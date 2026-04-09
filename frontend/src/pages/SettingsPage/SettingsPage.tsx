import { useContext } from 'react';
import styles from './SettingsPage.module.css';
import { SettingsContext } from '../../contexts/SettingsContext';
import { useTranslation } from '../../hooks/useTranslation';
import { Moon, Sun, Globe } from 'lucide-react';

export default function SettingsPage() {
    const { theme, setTheme, language, setLanguage } = useContext(SettingsContext);
    const { t } = useTranslation();

    return (
        <div className={styles.container}>
            <div className={styles.header}>
                <h1 className={styles.title}>{t('settings.title')}</h1>
                <p className={styles.subtitle}>{t('settings.subtitle')}</p>
            </div>

            <div className={styles.content}>
                {/* Appearance Section */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        <div className={styles.sectionIcon}><Moon size={18} /></div>
                        {t('settings.appearance')}
                    </h2>
                    
                    <div className={styles.card}>
                        <label className={styles.radioOption}>
                            <input
                                type="radio"
                                name="theme"
                                value="dark"
                                checked={theme === 'dark'}
                                onChange={() => setTheme('dark')}
                            />
                            <div className={styles.radioContent}>
                                <div className={styles.iconBox}><Moon size={20} /></div>
                                <span>{t('settings.theme.dark')}</span>
                            </div>
                        </label>
                        <label className={styles.radioOption}>
                            <input
                                type="radio"
                                name="theme"
                                value="light"
                                checked={theme === 'light'}
                                onChange={() => setTheme('light')}
                            />
                            <div className={styles.radioContent}>
                                <div className={styles.iconBox}><Sun size={20} /></div>
                                <span>{t('settings.theme.light')}</span>
                            </div>
                        </label>
                    </div>
                </section>

                {/* Language Section */}
                <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                        <div className={styles.sectionIcon}><Globe size={18} /></div>
                        {t('settings.language')}
                    </h2>
                    
                    <div className={styles.card}>
                        <label className={styles.radioOption}>
                            <input
                                type="radio"
                                name="language"
                                value="vi"
                                checked={language === 'vi'}
                                onChange={() => setLanguage('vi')}
                            />
                            <div className={styles.radioContent}>
                                <span className={styles.flagIcon}>🇻🇳</span>
                                <span>{t('settings.lang.vi')}</span>
                            </div>
                        </label>
                        <label className={styles.radioOption}>
                            <input
                                type="radio"
                                name="language"
                                value="en"
                                checked={language === 'en'}
                                onChange={() => setLanguage('en')}
                            />
                            <div className={styles.radioContent}>
                                <span className={styles.flagIcon}>🇺🇸</span>
                                <span>{t('settings.lang.en')}</span>
                            </div>
                        </label>
                    </div>
                </section>
            </div>
        </div>
    );
}
