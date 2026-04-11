import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { dashboardApi, type DashboardItem } from '../../services/dashboardApi';
import styles from '../ChatPage/ChatPage.module.css';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, LineChart, Line, PieChart, Pie, Cell, ScatterChart, Scatter } from 'recharts';
import { Trash2 } from 'lucide-react';

const COLORS = ['#7C3AED', '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

function renderChart(data: any[], config: any) {
    if (!data || data.length === 0) return null;
    switch (config.type) {
        case 'bar':
            return (
                <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey={config.x} stroke="#94A3B8" fontSize={11} />
                        <YAxis stroke="#94A3B8" fontSize={11} />
                        <Tooltip contentStyle={{ backgroundColor: '#1E293B', border: '1px solid #334155', borderRadius: '8px' }} />
                        <Legend />
                        <Bar dataKey={config.y} fill={COLORS[0]} radius={[4, 4, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            );
        case 'line':
            return (
                <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey={config.x} stroke="#94A3B8" fontSize={11} />
                        <YAxis stroke="#94A3B8" fontSize={11} />
                        <Tooltip contentStyle={{ backgroundColor: '#1E293B', border: '1px solid #334155', borderRadius: '8px' }} />
                        <Legend />
                        <Line type="monotone" dataKey={config.y} stroke={COLORS[1]} strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                    </LineChart>
                </ResponsiveContainer>
            );
        case 'pie':
            return (
                <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                        <Tooltip contentStyle={{ backgroundColor: '#1E293B', border: '1px solid #334155', borderRadius: '8px' }} />
                        <Legend />
                        <Pie data={data} dataKey={config.y} nameKey={config.x} cx="50%" cy="50%" outerRadius={100} label>
                            {data.map((_: any, index: number) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Pie>
                    </PieChart>
                </ResponsiveContainer>
            );
        case 'scatter':
            return (
                <ResponsiveContainer width="100%" height={300}>
                    <ScatterChart>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey={config.x} stroke="#94A3B8" fontSize={11} />
                        <YAxis dataKey={config.y} stroke="#94A3B8" fontSize={11} />
                        <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ backgroundColor: '#1E293B', border: '1px solid #334155', borderRadius: '8px' }} />
                        <Legend />
                        <Scatter name={config.title} data={data} fill={COLORS[3]} />
                    </ScatterChart>
                </ResponsiveContainer>
            );
        default:
            return <div className={styles.chartError}>Biểu đồ {config.type} chưa được hỗ trợ.</div>;
    }
}

export default function ChartsPage() {
    const { getValidToken } = useAuth();
    const { selectedDs } = useWorkspace();
    const datasourceId = selectedDs?.id;

    const [charts, setCharts] = useState<DashboardItem[]>([]);
    const [loading, setLoading] = useState(true);

    // Xóa chart khỏi dashboard
    const handleDeleteChart = async (id: string) => {
        try {
            const token = await getValidToken();
            await dashboardApi.deleteItem(id, token);
            setCharts(prev => prev.filter(c => c.id !== id));
        } catch (err) {
            console.error('Failed to delete chart:', err);
        }
    };

    useEffect(() => {
        (async () => {
            setLoading(true);
            try {
                const token = await getValidToken();
                const items = await dashboardApi.listItems(token, datasourceId);
                setCharts(items);
            } catch (err) {
                console.error('Failed to fetch dashboard items:', err);
                const items = JSON.parse(localStorage.getItem('dashboard_charts') || '[]');
                setCharts(items);
            } finally {
                setLoading(false);
            }
        })();
    }, [getValidToken, datasourceId]);

    return (
        <div style={{ padding: 32, height: '100vh', overflowY: 'auto', boxSizing: 'border-box' }}>
            <h2 style={{ fontSize: 22, fontWeight: 600, marginBottom: 24 }}>📊 Dashboard Biểu đồ của bạn</h2>
            {loading ? (
                <div style={{ textAlign: 'center', marginTop: 100, color: '#64748b' }}>Đang tải biểu đồ...</div>
            ) : charts.length === 0 ? (
                <div style={{ color: '#64748b', fontSize: 16, textAlign: 'center', marginTop: 60 }}>
                    Chưa có biểu đồ nào được ghim từ chat.<br />Hãy quay lại Chat và bấm "Ghim vào Dashboard"!
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 32 }}>
                    {charts.map(chart => (
                        <div key={chart.id} className={styles.chartContainerWrapper}>
                            <div className={styles.chartHeader}>
                                <h4 className={styles.chartTitle} title={chart.title}>{chart.title}</h4>
                                <button 
                                    className={styles.deleteChartBtn}
                                    title="Xóa biểu đồ này khỏi Dashboard"
                                    onClick={() => handleDeleteChart(chart.id)}
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                            <div className={styles.chartWrapper}>
                                {renderChart(chart.data, chart.config)}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}