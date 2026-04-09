import React, { createContext, useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { settingsApi } from '../services/settingsApi';
import type { AppTheme, AppLanguage } from '../services/settingsApi';

interface SettingsContextType {
    theme: AppTheme;
    language: AppLanguage;
    setTheme: (theme: AppTheme) => void;
    setLanguage: (lang: AppLanguage) => void;
}

export const SettingsContext = createContext<SettingsContextType>({
    theme: 'dark',
    language: 'vi',
    setTheme: () => {},
    setLanguage: () => {},
});

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { isAuthenticated, getValidToken } = useAuth();
    
    const [theme, setThemeState] = useState<AppTheme>(() => {
        const saved = localStorage.getItem('app_theme') as AppTheme;
        return saved || 'dark';
    });

    const [language, setLanguageState] = useState<AppLanguage>(() => {
        const saved = localStorage.getItem('app_language') as AppLanguage;
        return saved || 'vi';
    });

    // 1. Fetch settings from backend on login
    useEffect(() => {
        if (isAuthenticated) {
            (async () => {
                try {
                    const token = await getValidToken();
                    const settings = await settingsApi.getSettings(token);
                    setThemeState(settings.theme);
                    setLanguageState(settings.language);
                } catch (err) {
                    console.error('Failed to sync settings from backend:', err);
                }
            })();
        }
    }, [isAuthenticated, getValidToken]);

    // 2. Persist to backend and localStorage on change
    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('app_theme', theme);
        
        if (isAuthenticated) {
            getValidToken().then(token => {
                settingsApi.updateSettings({ theme }, token).catch(err => {
                    console.error('Failed to save theme to backend:', err);
                });
            });
        }
    }, [theme, isAuthenticated, getValidToken]);

    useEffect(() => {
        localStorage.setItem('app_language', language);
        
        if (isAuthenticated) {
            getValidToken().then(token => {
                settingsApi.updateSettings({ language }, token).catch(err => {
                    console.error('Failed to save language to backend:', err);
                });
            });
        }
    }, [language, isAuthenticated, getValidToken]);

    return (
        <SettingsContext.Provider value={{ 
            theme, 
            language, 
            setTheme: setThemeState, 
            setLanguage: setLanguageState 
        }}>
            {children}
        </SettingsContext.Provider>
    );
};
