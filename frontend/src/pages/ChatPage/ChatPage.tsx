import { useState, useEffect, useRef } from 'react';
import { toast } from 'react-hot-toast';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
    LineChart, Line, PieChart, Pie, Cell, ScatterChart, Scatter
} from 'recharts';
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { chatApi, type ChartConfig, type ConversationRead, type ChatMessageRead } from '../../services/chatApi';
import { dashboardApi } from '../../services/dashboardApi';
import { Send, Bot, User, Code, Database, Loader2, Plus, MessageSquare, PanelLeft, Copy, Check, LayoutDashboard, Trash2, ChevronDown, Table, BookmarkPlus } from 'lucide-react';
import styles from './ChatPage.module.css';
import { connectionApi } from '../../services/connectionApi';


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
    const { selectedDs: workspaceDs, setSelectedDs } = useWorkspace();
    const datasourceId = workspaceDs?.id ?? '';

    // Reset active conversation when datasource changes
    useEffect(() => {
        setActiveConvId(null);
        setMessages([]);
    }, [datasourceId]);

    const [conversations, setConversations] = useState<ConversationRead[]>([]);
    const [activeConvId, setActiveConvId] = useState<string | null>(null);

    const [messages, setMessages] = useState<ChatMessageRead[]>([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [streamStatus, setStreamStatus] = useState('');
    const [streamAnswer, setStreamAnswer] = useState('');
    const [streamThought, setStreamThought] = useState('');
    const [isThoughtExpanded, setIsThoughtExpanded] = useState(true);
    const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
    const [expandedResults, setExpandedResults] = useState<Record<string, boolean>>({});
    const [expandedCharts, setExpandedCharts] = useState<Record<string, boolean>>({});
    const [expandedSql, setExpandedSql] = useState<Record<string, boolean>>({});


    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
    const [deleting, setDeleting] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const isStreamingRef = useRef(false);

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

    // Initial load & refresh on DS change
    useEffect(() => {
        (async () => {
            try {
                const token = await getValidToken();
                const convs = await chatApi.listConversations(token, datasourceId);
                setConversations(convs);
            } catch (err) {
                console.error(err);
            }
        })();
    }, [getValidToken, datasourceId]);

    // Load active conversation messages
    useEffect(() => {
        if (!activeConvId) {
            setMessages([]);
            return;
        }
        // KHÔNG nạp lại tin nhắn từ server nếu chúng ta đang trong quá trình stream (tránh ghi đè tin nhắn đang stream)
        if (isStreamingRef.current) return;

        (async () => {
            try {
                const token = await getValidToken();
                const detail = await chatApi.getConversation(activeConvId, token);
                setMessages(detail.messages);
            } catch (err) {
                console.error(err);
            }
        })();
    }, [activeConvId, getValidToken]);

    useEffect(() => {
        // Scroll to bottom on new message or during streaming
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, streamAnswer, streamThought]);

    const handleNewChat = () => {
        setActiveConvId(null);
        setMessages([]);
        setInput('');
    };

    const handleDeleteConversation = (e: React.MouseEvent, conv: ConversationRead) => {
        e.stopPropagation();
        setDeleteTarget({ id: conv.id, title: conv.title });
    };

    const confirmDeleteConversation = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            const token = await getValidToken();
            await chatApi.deleteConversation(deleteTarget.id, token);
            setConversations(prev => prev.filter(c => c.id !== deleteTarget.id));
            if (activeConvId === deleteTarget.id) {
                setActiveConvId(null);
                setMessages([]);
            }
            toast.success('Đã xóa cuộc hội thoại');
        } catch (err: any) {
            toast.error(err.message || 'Không thể xóa cuộc hội thoại');
        } finally {
            setDeleting(false);
            setDeleteTarget(null);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || !datasourceId || loading) return;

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
        setStreamAnswer('');
        setStreamThought('');
        setStreamStatus('Đang khởi tạo...');
        isStreamingRef.current = true;

        try {
            const token = await getValidToken();
            const payload = {
                datasource_id: datasourceId,
                message: currentInput,
                ...(activeConvId ? { conversation_id: activeConvId } : {})
            };

            await chatApi.streamMessage(payload, token, {
                onStatus: async (data: any) => {
                    setStreamStatus(data.message || 'Đang xử lý...');
                    // Chỉ mở rộng phần suy nghĩ khi bắt đầu
                    setIsThoughtExpanded(true);
                    
                    // Nếu là chat mới và có ID trả về sớm từ backend
                    if (!activeConvId && data.conversation_id) {
                        setActiveConvId(data.conversation_id);
                        try {
                            const convs = await chatApi.listConversations(token, datasourceId);
                            setConversations(convs);
                        } catch (refreshError) {
                            console.error('Failed to auto-refresh conversations:', refreshError);
                        }
                    }
                },
                onToken: (data) => {
                    if (data.content) {
                        setStreamAnswer(prev => prev + data.content);
                    }
                },
                onThought: (data) => {
                    if (data.content) {
                        setStreamThought(prev => prev + data.content);
                    }
                },
                onFinal: async (res) => {
                    if (!activeConvId && res.conversation_id) {
                        setActiveConvId(res.conversation_id);
                        try {
                            const convs = await chatApi.listConversations(token, datasourceId);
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
                        reasoning_content: res.reasoning_content,
                        generated_sql: res.generated_sql,
                        native_sql: res.native_sql,
                        sql_results: res.sql_results,
                        chart_config: res.chart_config as any,
                        created_at: new Date().toISOString()
                    };
                    setMessages(prev => [...prev, assistMsg]);
                    setStreamStatus('');
                    setStreamAnswer('');
                    setStreamThought('');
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
            isStreamingRef.current = false;
            setStreamStatus('');
            setStreamAnswer('');
            setStreamThought('');
        }
    };

    const handleAddSqlSample = async (question: string, sql: string) => {
        if (!datasourceId || !question || !sql) return;
        try {
            const token = await getValidToken();
            await connectionApi.addSqlSample(datasourceId, question, sql, token);
            
            // Cập nhật local state để bên trang settings cũng thấy
            if (workspaceDs) {
                const newSamples = [...(workspaceDs.sql_samples || [])];
                if (!newSamples.find(s => s.question === question && s.sql === sql)) {
                    newSamples.push({ question, sql });
                    setSelectedDs({ ...workspaceDs, sql_samples: newSamples });
                }
            }
            
            toast.success('Đã thêm câu hỏi vào bộ mẫu SQL!');
        } catch (err: any) {
            toast.error(err.message || 'Không thể lưu mẫu SQL');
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
        <>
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
                                <button
                                    className={styles.deleteConvBtn}
                                    onClick={(e) => handleDeleteConversation(e, conv)}
                                    title="Xóa cuộc hội thoại"
                                >
                                    <Trash2 size={14} />
                                </button>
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
                            <span className={styles.dsName}>{workspaceDs?.name ?? 'Chưa chọn datasource'}</span>
                        </div>
                        <div className={styles.modelIndicator}>
                            <Bot size={14} />
                            <span>Reasoning Model</span>
                        </div>
                    </div>
                </div>

                <div className={styles.chatContainer}>
                    {messages.length === 0 ? (
                        <div className={styles.emptyState}>
                            <div className={styles.emptyIcon}><Bot size={48} /></div>
                            <h2>Tôi có thể giúp gì cho bạn?</h2>
                            <p>Hãy thử hỏi: "Doanh thu tháng trước là bao nhiêu?" hoặc "Vẽ biểu đồ tròn theo ngành hàng"</p>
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
                                                <>
                                                    {msg.reasoning_content && (
                                                        <div className={styles.thoughtSection}>
                                                            <button 
                                                                className={styles.thoughtToggle} 
                                                                onClick={() => setExpandedThoughts(prev => ({...prev, [msg.id]: !prev[msg.id]}))}
                                                            >
                                                                <span className={styles.thoughtToggleText}>
                                                                    <Bot size={14} />
                                                                    {expandedThoughts[msg.id] ? 'Ẩn phần suy nghĩ' : 'Xem phần suy nghĩ'}
                                                                </span>
                                                                <div className={`${styles.thoughtChevron} ${expandedThoughts[msg.id] ? styles.chevronUp : ''}`}>
                                                                    <ChevronDown size={14} />
                                                                </div>
                                                            </button>
                                                            {expandedThoughts[msg.id] && (
                                                                <div className={styles.thoughtContent}>
                                                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.reasoning_content}</ReactMarkdown>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                    <div className={styles.markdown}>
                                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                                                    </div>
                                                </>
                                            ) : (
                                                msg.content
                                            )}
                                        </div>

                                        {/* SQL Accordion */}
                                        {(msg.native_sql || msg.generated_sql) && (
                                            <div className={styles.sqlContainer}>
                                                <button 
                                                    className={styles.sqlToggle} 
                                                    onClick={() => setExpandedSql(prev => ({...prev, [msg.id]: !prev[msg.id]}))}
                                                >
                                                    <span className={styles.sqlToggleText}>
                                                        <Code size={14} />
                                                        {expandedSql[msg.id] ? 'Ẩn SQL' : 'Xem SQL'}
                                                    </span>
                                                    <div className={styles.sqlActions}>
                                                        <CopyButton text={msg.native_sql || msg.generated_sql || ''} />
                                                        <button 
                                                            className={styles.addSampleBtn}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                const msgIdx = messages.findIndex(m => m.id === msg.id);
                                                                const userMsg = messages[msgIdx - 1];
                                                                if (userMsg && userMsg.role === 'user' && msg.generated_sql) {
                                                                    handleAddSqlSample(userMsg.content, msg.generated_sql);
                                                                }
                                                            }}
                                                            title="Thêm vào mẫu SQL"
                                                        >
                                                            <BookmarkPlus size={14} />
                                                            <span>Mẫu SQL</span>
                                                        </button>
                                                        <div className={`${styles.thoughtChevron} ${expandedSql[msg.id] ? styles.chevronUp : ''}`} style={{ marginLeft: '12px' }}>
                                                            <ChevronDown size={14} />
                                                        </div>
                                                    </div>
                                                </button>
                                                
                                                {expandedSql[msg.id] && (
                                                    <div className={styles.sqlContent}>
                                                        <pre className={styles.sqlPre}>
                                                            {(msg.native_sql || msg.generated_sql || '')
                                                                .replace(/\s+/g, ' ')
                                                                .replace(/\s(SELECT|FROM|WHERE|GROUP BY|ORDER BY|LIMIT|JOIN|LEFT JOIN|RIGHT JOIN|INNER JOIN|UNION|HAVING|AND|OR)\s/gi, '\n$1 ')
                                                                .trim()
                                                            }
                                                        </pre>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* SQL Results Table */}
                                        {msg.sql_results && msg.sql_results.length > 0 && (
                                            <div className={styles.resultsContainer}>
                                                <button 
                                                    className={styles.resultsToggle} 
                                                    onClick={() => setExpandedResults(prev => ({...prev, [msg.id]: !prev[msg.id]}))}
                                                >
                                                    <span className={styles.resultsToggleText}>
                                                        <Table size={14} />
                                                        {expandedResults[msg.id] ? 'Ẩn kết quả dữ liệu' : 'Xem kết quả dữ liệu'}
                                                    </span>
                                                    <div className={`${styles.thoughtChevron} ${expandedResults[msg.id] ? styles.chevronUp : ''}`}>
                                                        <ChevronDown size={14} />
                                                    </div>
                                                </button>
                                                
                                                {expandedResults[msg.id] && (
                                                    <div className={styles.resultsTableWrapper}>
                                                        <table className={styles.resultsTable}>
                                                            <thead>
                                                                <tr>
                                                                    {Object.keys(msg.sql_results[0]).map(key => (
                                                                        <th key={key}>{key}</th>
                                                                    ))}
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {msg.sql_results.map((row, i) => (
                                                                    <tr key={i}>
                                                                        {Object.values(row).map((val, j) => (
                                                                            <td key={j}>{val === null ? <span className={styles.nullVal}>null</span> : String(val)}</td>
                                                                        ))}
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* Chart Rendering */}
                                        {msg.chart_config && msg.sql_results && msg.sql_results.length > 0 && (
                                            <div className={styles.chartContainerWrapper}>
                                                <button 
                                                    className={styles.chartToggle}
                                                    onClick={() => setExpandedCharts(prev => ({...prev, [msg.id]: !prev[msg.id]}))}
                                                >
                                                    <span className={styles.chartToggleText}>
                                                        <LayoutDashboard size={14} />
                                                        {expandedCharts[msg.id] ? 'Ẩn biểu đồ' : 'Xem biểu đồ'}
                                                    </span>
                                                    <div className={`${styles.thoughtChevron} ${expandedCharts[msg.id] ? styles.chevronUp : ''}`}>
                                                        <ChevronDown size={14} />
                                                    </div>
                                                </button>

                                                {expandedCharts[msg.id] && (
                                                    <div className={styles.chartInner}>
                                                        <div className={styles.chartHeader}>
                                                            <h4 className={styles.chartTitle} title={msg.chart_config.title}>{msg.chart_config.title}</h4>
                                                            <button 
                                                                className={styles.addToDashboardBtn}
                                                                onClick={() => {
                                                                    if (!msg.chart_config || !msg.sql_results) return;
                                                                    getValidToken().then(token => {
                                                                        dashboardApi.addItem({
                                                                            title: msg.chart_config!.title,
                                                                            config: msg.chart_config!,
                                                                            data: msg.sql_results!,
                                                                            datasource_id: datasourceId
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
                                                                <LayoutDashboard size={14} />
                                                                <span>Ghim</span>
                                                            </button>
                                                        </div>
                                                        <div className={styles.chartWrapper}>
                                                            {renderChart(msg.sql_results, msg.chart_config)}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                            {loading && (
                                <div className={`${styles.messageWrapper} ${styles.assistantRow}`}>
                                    <div className={styles.avatar}><Bot size={18} /></div>
                                    <div className={`${styles.messageBubble} ${styles.assistantBubble} ${styles.loadingBubble}`}>
                                        <div className={styles.streamingHeader}>
                                            <Loader2 size={16} className={styles.spin} />
                                            <span>{streamStatus || 'AI đang phân tích dữ liệu...'}</span>
                                        </div>

                                        {streamThought && (
                                            <div className={styles.thoughtSection}>
                                                <button 
                                                    className={styles.thoughtToggle} 
                                                    onClick={() => setIsThoughtExpanded(!isThoughtExpanded)}
                                                >
                                                    <span className={styles.thoughtToggleText}>
                                                        {isThoughtExpanded ? 'Đang suy nghĩ...' : 'Đã xong phần suy nghĩ'}
                                                    </span>
                                                    <div className={`${styles.thoughtChevron} ${isThoughtExpanded ? styles.chevronUp : ''}`}>
                                                        <ChevronDown size={14} />
                                                    </div>
                                                </button>
                                                {isThoughtExpanded && (
                                                    <div className={styles.thoughtContent}>
                                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{streamThought}</ReactMarkdown>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {streamAnswer && (
                                            <div className={`${styles.markdown} ${styles.streamAnswer}`}>
                                                <ReactMarkdown remarkPlugins={[remarkGfm]}>{streamAnswer}</ReactMarkdown>
                                            </div>
                                        )}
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
                        placeholder={datasourceId ? "Nhập câu hỏi của bạn (VD: Top 5 khách hàng doanh thu cao nhất)..." : "Vui lòng chọn nguồn dữ liệu trước..."}
                        className={styles.input}
                        disabled={!datasourceId || loading}
                    />
                    <button type="submit" className={styles.sendBtn} disabled={!input.trim() || !datasourceId || loading}>
                        <Send size={18} className={input.trim() && datasourceId && !loading ? styles.activeIcon : ''} />
                        </button>
                </form>
            </div>
        </div>

        {/* Delete Confirmation Modal */}
        {deleteTarget && (
            <div className={styles.modalOverlay} onClick={() => !deleting && setDeleteTarget(null)}>
                <div className={styles.modalBox} onClick={e => e.stopPropagation()}>
                    <div className={styles.modalIcon}>
                        <Trash2 size={28} />
                    </div>
                    <h3 className={styles.modalTitle}>Xóa cuộc hội thoại?</h3>
                    <p className={styles.modalDesc}>
                        Cuộc hội thoại <strong>&ldquo;{deleteTarget.title}&rdquo;</strong> và toàn bộ tin nhắn sẽ bị xóa vĩnh viễn.
                    </p>
                    <div className={styles.modalActions}>
                        <button
                            className={styles.modalCancelBtn}
                            onClick={() => setDeleteTarget(null)}
                            disabled={deleting}
                        >
                            Hủy
                        </button>
                        <button
                            className={styles.modalDeleteBtn}
                            onClick={confirmDeleteConversation}
                            disabled={deleting}
                        >
                            {deleting ? <Loader2 size={16} className={styles.spin} /> : <Trash2 size={16} />}
                            {deleting ? 'Đang xóa...' : 'Xóa'}
                        </button>
                    </div>
                </div>
            </div>
        )}
        </>
    );
}
