import { API_BASE_URL } from '../config.ts';

export type AppTheme = 'dark' | 'light';
export type AppLanguage = 'vi' | 'en';

export interface UserSettings {
    theme: AppTheme;
    language: AppLanguage;
}

export const settingsApi = {
    async getSettings(token: string): Promise<UserSettings> {
        const res = await fetch(`${API_BASE_URL}/api/settings/`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Failed to fetch settings');
        return res.json();
    },

    async updateSettings(settings: Partial<UserSettings>, token: string): Promise<UserSettings> {
        const res = await fetch(`${API_BASE_URL}/api/settings/`, {
            method: 'PATCH',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(settings)
        });
        if (!res.ok) throw new Error('Failed to update settings');
        return res.json();
    }
};
