import { useContext, useMemo } from 'react';
import { SettingsContext } from '../contexts/SettingsContext';
import en from '../locales/en';
import vi from '../locales/vi';

const dictionaries = { en, vi };

export type TranslationKey = keyof typeof vi;

export function useTranslation() {
    const { language } = useContext(SettingsContext);
    
    const t = useMemo(() => {
        const dict = dictionaries[language] || vi;
        return (key: TranslationKey): string => {
            return dict[key] || en[key] || key;
        };
    }, [language]);

    return { t, language };
}
