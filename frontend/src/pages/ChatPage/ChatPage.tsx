import { useState, useEffect, useRef } from 'react';
import { toast } from 'react-hot-toast';
import ReactMarkdown from 'react-markdown';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
    LineChart, Line, PieChart, Pie, Cell, ScatterChart, Scatter
} from 'recharts';
import { useAuth } from '../../hooks/useAuth';
import { connectionApi, type DataSourceRead } from '../../services/connectionApi';
import { chatApi, type ChartConfig, type ConversationRead, type ChatMessageRead } from '../../services/chatApi';
import { dashboardApi } from '../../services/dashboardApi';
import { Send, Bot, User, Code, Database, Loader2, Info, Plus, MessageSquare, PanelLeft, Copy, Check, LayoutDashboard } from 'lucide-react';
import styles from './ChatPage.module.css';


// Nút copy SQL
function CopyButton({ text }: { text: string }) {
    const [copied, setCopied] = useState(false);

    const handleCopy = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <button 
            onClick={handleCopy}
            className={styles.copyBtn}
            title="Sao chép câu lệnh"
        >
            {copied ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
        </button>
    );
}

const COLORS = ['#7C3AED', '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

export default function ChatPage() {
    const { getValidToken } = useAuth();
    const [dataSources, setDataSources] = useState<DataSourceRead[]>([]);
    const [selectedDs, setSelectedDs] = useState<string>('');

    const [conversations, setConversations] = useState<ConversationRead[]>([]);
    const [activeConvId, setActiveConvId] = useState<string | null>(null);

    const [messages, setMessages] = useState<ChatMessageRead[]>([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [streamStatus, setStreamStatus] = useState('');
    const [streamAnswer, setStreamAnswer] = useState('');

    const [isSidebarOpen, setIsSidebarOpen] = useState(true);

    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Lấy danh sách câu hỏi -> SQL
    const queryHistory = messages.reduce((acc, msg, idx) => {
        if (msg.role === 'user') {
            const nextMsg = messages[idx + 1];
            if (nextMsg && nextMsg.role === 'assistant' && nextMsg.generated_sql) {
                acc.push({
                    id: nextMsg.id,
                    question: msg.content,
                    sql: nextMsg.generated_sql
                });
            }
        }
        return acc;
    }, [] as { id: string, question: string, sql: string }[]);

    // Initial load triggers
    useEffect(() => {
        (async () => {
            try {
                const token = await getValidToken();
                const [items, convs] = await Promise.all([
                    connectionApi.listConnections(token),
                    chatApi.listConversations(token)
                ]);
                setDataSources(items);
                if (items.length > 0) setSelectedDs(items[0].id);
                setConversations(convs);
            } catch (err) {
                console.error(err);
            }
        })();
    }, [getValidToken]);

    // Load active conversation messages
    useEffect(() => {
        if (!activeConvId) {
            setMessages([]);
            return;
        }
        (async () => {
            try {
                const token = await getValidToken();
                const detail = await chatApi.getConversation(activeConvId, token);
                setMessages(detail.messages);
                // Also auto-select its datasource just in case
                if (detail.datasource_id) setSelectedDs(detail.datasource_id);
            } catch (err) {
                console.error(err);
            }
        })();
    }, [activeConvId, getValidToken]);

    useEffect(() => {
        // Scroll to bottom on new message
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleNewChat = () => {
        setActiveConvId(null);
        setMessages([]);
        setInput('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || !selectedDs || loading) return;

        const userMsg: ChatMessageRead = { 
            id: Date.now().toString(), 
            conversation_id: activeConvId || '', 
            role: 'user', 
            content: input,
            created_at: new Date().toISOString()
        };
        
        setMessages(prev => [...prev, userMsg]);
        const currentInput = input;
        setInput('');
        setLoading(true);

        try {
            const token = await getValidToken();
            const payload = {
                datasource_id: selectedDs,
                message: currentInput,
                ...(activeConvId ? { conversation_id: activeConvId } : {})
            };

            await chatApi.streamMessage(payload, token, {
                onStatus: (data) => {
                    setStreamStatus(data.message || 'Đang xử lý...');
                    setStreamAnswer('');
                },
                onToken: (data) => {
                    if (data.content) {
                        setStreamAnswer(prev => prev + data.content);
                    }
                },
                onFinal: async (res) => {
                    if (!activeConvId && res.conversation_id) {
                        setActiveConvId(res.conversation_id);
                        try {
                            const convs = await chatApi.listConversations(token);
                            setConversations(convs);
                        } catch (refreshError) {
                            console.error('Failed to refresh conversations:', refreshError);
                            toast.error('Đã trả lời xong nhưng không làm mới được lịch sử chat.');
                        }
                    }

                    const assistMsg: ChatMessageRead = {
                        id: (Date.now() + 1).toString(),
                        conversation_id: res.conversation_id || activeConvId || '',
                        role: 'assistant',
                        content: res.final_answer,
                        generated_sql: res.generated_sql,
                        sql_results: res.sql_results,
                        chart_config: res.chart_config as any,
                        created_at: new Date().toISOString()
                    };
                    setMessages(prev => [...prev, assistMsg]);
                    setStreamStatus('');
                    setStreamAnswer('');
                },
                onError: (message) => {
                    throw new Error(message);
                }
            });
        } catch (err: any) {
            setMessages(prev => [...prev, {
                id: (Date.now() + 1).toString(),
                conversation_id: activeConvId || '',
                role: 'assistant',
                content: `⚠️ Đã xảy ra lỗi: ${err.message}`,
                created_at: new Date().toISOString()
            }]);
            toast.error(err.message || 'Có lỗi xảy ra khi streaming trả lời');
        } finally {
            setLoading(false);
            setStreamStatus('');
            setStreamAnswer('');
        }
    };

    const renderChart = (data: any[], config: ChartConfig) => {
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
                                {data.map((_, index) => (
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
    };

    return (
        <div className={styles.layout}>
            {/* Sidebar */}
            <div className={`${styles.sidebar} ${!isSidebarOpen ? styles.sidebarClosed : ''}`}>
                <div className={styles.sidebarHeader}>
                    <button className={styles.newChatBtn} onClick={handleNewChat}>
                        <Plus size={18} /> Chat mới
                    </button>
                </div>
                <div className={styles.historyList}>
                    {conversations.map(conv => (
                        <div key={conv.id} className={styles.sidebarSection}>
                            <div 
                                className={`${styles.historyItem} ${activeConvId === conv.id ? styles.historyItemActive : ''}`}
                                onClick={() => setActiveConvId(conv.id)}
                                title={conv.title}
                            >
                                <MessageSquare size={16} />
                                <span>{conv.title}</span>
                            </div>
                            
                            {activeConvId === conv.id && queryHistory.length > 0 && (
                                <div className={styles.sidebarQueries}>
                                    {queryHistory.map(q => (
                                        <div key={q.id} className={styles.sidebarQueryItem}>
                                            <div className={styles.sidebarQueryQuestion}>
                                                <User size={12} style={{ flexShrink: 0, marginTop: 2, color: '#3B82F6' }} />
                                                <span>{q.question}</span>
                                            </div>
                                            <details className={styles.sidebarSqlDetails}>
                                                <summary>
                                                    <Code size={12} /> SQL
                                                    <CopyButton text={q.sql} />
                                                </summary>
                                                <pre className={styles.sidebarSqlPre}>{q.sql}</pre>
                                            </details>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                    {conversations.length === 0 && (
                        <div style={{ color: '#64748b', fontSize: 13, textAlign: 'center', marginTop: 20 }}>
                            Chưa có cuộc chat nào
                        </div>
                    )}
                </div>
            </div>

            {/* Main Chat Area */}
            <div className={styles.mainArea}>
                <div className={styles.header}>
                    <div className={styles.headerLeft}>
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className={styles.iconBtn} title="Bật/Tắt Lịch sử Chat">
                            <PanelLeft size={20} />
                        </button>
                        <div>
                            <h1 className={styles.title}>🤖 Chat với AI</h1>
                            <p className={styles.subtitle}>Đặt câu hỏi bằng ngôn ngữ tự nhiên, AI sẽ truy vấn dữ liệu và vẽ biểu đồ</p>
                        </div>
                    </div>
                    <div className={styles.headerRight}>
                        <div className={styles.dsSelector}>
                            <Database size={16} className={styles.dsIcon} />
                            <select value={selectedDs} onChange={e => setSelectedDs(e.target.value)} className={styles.select}>
                                <option value="">— Chọn Nguồn Dữ liệu —</option>
                                {dataSources.map(ds => (
                                    <option key={ds.id} value={ds.id}>{ds.name}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                <div className={styles.chatContainer}>
                    {messages.length === 0 ? (
                        <div className={styles.emptyState}>
                            <div className={styles.emptyIcon}><Bot size={48} /></div>
                            <h2>Tôi có thể giúp gì cho bạn?</h2>
                            <p>Hãy thử hỏi: "Doanh thu tháng trước là bao nhiêu?" hoặc "Vẽ biểu đồ tròn theo ngành hàng"</p>
                            {!selectedDs && (
                                <div className={styles.warningBox}>
                                    <Info size={16} /> Vui lòng chọn Nguồn dữ liệu ở góc trên để bắt đầu!
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className={styles.messagesList}>
                            {messages.map(msg => (
                                <div key={msg.id} className={`${styles.messageWrapper} ${msg.role === 'user' ? styles.userRow : styles.assistantRow}`}>
                                    <div className={styles.avatar}>
                                        {msg.role === 'user' ? <User size={18} /> : <Bot size={18} />}
                                    </div>
                                    <div className={`${styles.messageBubble} ${msg.role === 'user' ? styles.userBubble : styles.assistantBubble}`}>
                                        <div className={styles.content}>
                                            {msg.role === 'assistant' ? (
                                                <div className={styles.markdown}>
                                                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                                                </div>
                                            ) : (
                                                msg.content
                                            )}
                                        </div>

                                        {/* SQL Accordion */}
                                        {msg.generated_sql && (
                                            <details className={styles.sqlDetails}>
                                                <summary>
                                                    <Code size={12} /> Xem câu lệnh SQL
                                                    <CopyButton text={msg.generated_sql} />
                                                </summary>
                                                <pre className={styles.sqlPre}>{msg.generated_sql}</pre>
                                            </details>
                                        )}

                                        {/* Chart Rendering */}
                                        {msg.chart_config && msg.sql_results && msg.sql_results.length > 0 && (
                                            <div className={styles.chartContainerWrapper}>
                                                <div className={styles.chartHeader}>
                                                    <h4 className={styles.chartTitle}>{msg.chart_config.title}</h4>
                                                    <button 
                                                        className={styles.addToDashboardBtn}
                                                        onClick={() => {
                                                            if (!msg.chart_config || !msg.sql_results) return;
                                                            getValidToken().then(token => {
                                                                dashboardApi.addItem({
                                                                    title: msg.chart_config!.title,
                                                                    config: msg.chart_config!,
                                                                    data: msg.sql_results!
                                                                }, token).then(() => {
                                                                    toast.success('Đã thêm biểu đồ vào Dashboard!');
                                                                }).catch(err => {
                                                                    console.error(err);
                                                                    toast.error('Không thể thêm vào Dashboard');
                                                                });
                                                            });
                                                        }}
                                                        title="Ghim vào Dashboard"
                                                    >
                                                        <LayoutDashboard size={16} />
                                                        <span>Ghim vào Dashboard</span>
                                                    </button>
                                                </div>
                                                <div className={styles.chartWrapper}>
                                                    {renderChart(msg.sql_results, msg.chart_config)}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                            {loading && (
                                <div className={`${styles.messageWrapper} ${styles.assistantRow}`}>
                                    <div className={styles.avatar}><Bot size={18} /></div>
                                    <div className={`${styles.messageBubble} ${styles.assistantBubble} ${styles.loadingBubble}`}>
                                        <Loader2 size={18} className={styles.spin} />
                                        <span>{streamStatus || 'AI đang phân tích dữ liệu...'}</span>
                                        {streamAnswer && <div className={styles.streamAnswer}>{streamAnswer}</div>}
                                    </div>
                                </div>
                            )}
                            <div ref={messagesEndRef} />
                        </div>
                    )}
                </div>

                <form onSubmit={handleSubmit} className={styles.inputArea}>
                    <input
                        type="text"
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        placeholder={selectedDs ? "Nhập câu hỏi của bạn (VD: Top 5 khách hàng doanh thu cao nhất)..." : "Vui lòng chọn nguồn dữ liệu trước..."}
                        className={styles.input}
                        disabled={!selectedDs || loading}
                    />
                    <button type="submit" className={styles.sendBtn} disabled={!input.trim() || !selectedDs || loading}>
                        <Send size={18} className={input.trim() && selectedDs && !loading ? styles.activeIcon : ''} />
                    </button>
                </form>
            </div>
        </div>
    );
}
