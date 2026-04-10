import { API_BASE_URL } from '../config.ts';

export interface DashboardItem {
    id: string;
    title: string;
    config: any;
    data: any[];
    added_at: string;
    datasource_id?: string;
}

export const dashboardApi = {
    async listItems(token: string, datasourceId?: string): Promise<DashboardItem[]> {
        let url = `${API_BASE_URL}/api/dashboard/`;
        if (datasourceId) {
            url += `?datasource_id=${encodeURIComponent(datasourceId)}`;
        }
        
        const res = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Failed to fetch dashboard items');
        return res.json();
    },

    async addItem(item: { title: string; config: any; data: any[]; datasource_id?: string }, token: string): Promise<DashboardItem> {
        const res = await fetch(`${API_BASE_URL}/api/dashboard/`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(item)
        });
        if (!res.ok) throw new Error('Failed to add item to dashboard');
        return res.json();
    },

    async deleteItem(itemId: string, token: string): Promise<void> {
        const res = await fetch(`${API_BASE_URL}/api/dashboard/${itemId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Failed to delete dashboard item');
    }
};
