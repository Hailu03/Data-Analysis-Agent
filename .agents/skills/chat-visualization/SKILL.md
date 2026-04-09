---
name: chat-visualization
description: Sử dụng khi làm việc với ChatPage, luồng chat AI, Recharts visualization, SQL preview, conversation history, hoặc chatApi service.
---

# Skill: Chat & Visualization Engineer

## Phạm vi áp dụng
Skill này áp dụng cho:
- `frontend/src/pages/ChatPage/` — ChatPage component (UI chính)
- `frontend/src/services/chatApi.ts` — API service cho chat và conversations
- Tích hợp **Recharts** để render biểu đồ từ `chart_config`
- Quản lý conversation history và session

## 1. Kiến trúc ChatPage

ChatPage có 2 khu vực chính:

```
┌─────────────────────────────────────────────────────────┐
│  [sidebar]              │  [mainArea]                    │
│  ┌─────────────────┐    │  ┌───────────────────────────┐ │
│  │ [+] Chat mới    │    │  │ Header: title + ds select │ │
│  ├─────────────────┤    │  ├───────────────────────────┤ │
│  │ conversations[] │    │  │ chatContainer             │ │
│  │  - title        │    │  │  messages[]               │ │
│  │  - queryHistory │    │  │   - user bubble           │ │
│  │    (Q + SQL)    │    │  │   - assistant bubble      │ │
│  └─────────────────┘    │  │     + SQL accordion       │ │
│                         │  │     + Chart render        │ │
│                         │  ├───────────────────────────┤ │
│                         │  │ inputArea (form)          │ │
│                         │  └───────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

Sidebar có toggle ẩn/hiện qua state `isSidebarOpen`.

## 2. TypeScript Types (từ `chatApi.ts`)

```ts
interface ChatRequest {
    datasource_id: string;
    message: string;
    conversation_id?: string;  // Optional — null khi tạo chat mới
}

interface ChartConfig {
    type: 'bar' | 'line' | 'pie' | 'scatter';
    x: string;   // Tên cột dùng làm trục X / nhãn
    y: string;   // Tên cột dùng làm trục Y / giá trị
    title: string;
}

interface ChatResponse {
    conversation_id: string;
    final_answer: string;
    generated_sql: string;
    chart_config: ChartConfig | null;
    sql_results: Record<string, any>[];
}

interface ChatMessageRead {
    id: string;
    conversation_id: string;
    role: 'user' | 'assistant';
    content: string;
    generated_sql?: string;
    sql_results?: Record<string, any>[];
    chart_config?: ChartConfig;
    created_at: string;
}

interface ConversationRead {
    id: string;
    user_id: string;
    datasource_id: string;
    title: string;             // Auto-generated từ câu hỏi đầu tiên
    created_at: string;
}
```

## 3. chatApi Service (`services/chatApi.ts`)

```ts
import { chatApi } from '@/services/chatApi';
const token = await getValidToken();

// Gửi tin nhắn (tạo chat mới hoặc tiếp tục conversation)
const res = await chatApi.sendMessage({
    datasource_id: selectedDs,
    message: userInput,
    conversation_id: activeConvId || undefined  // undefined = tạo mới
}, token);

// Lấy danh sách conversations của user
const convs = await chatApi.listConversations(token);

// Lấy chi tiết conversation + messages
const detail = await chatApi.getConversation(convId, token);
// detail.messages = ChatMessageRead[]
```

## 4. State Management trong ChatPage

```ts
// Core state
const [dataSources, setDataSources] = useState<DataSourceRead[]>([]);
const [selectedDs, setSelectedDs] = useState<string>('');

const [conversations, setConversations] = useState<ConversationRead[]>([]);
const [activeConvId, setActiveConvId] = useState<string | null>(null);

const [messages, setMessages] = useState<ChatMessageRead[]>([]);
const [input, setInput] = useState('');
const [loading, setLoading] = useState(false);

const [isSidebarOpen, setIsSidebarOpen] = useState(true);

const messagesEndRef = useRef<HTMLDivElement>(null);
```

**Luồng submit message:**
1. Tạo `userMsg` optimistic update → append vào `messages`
2. Gọi `chatApi.sendMessage(payload, token)`
3. Nếu chat mới (`!activeConvId`) và response có `conversation_id` → set `activeConvId`, refresh conversation list
4. Tạo `assistMsg` từ response → append vào `messages`
5. Scroll to bottom qua `messagesEndRef`

## 5. Recharts Integration

### Màu sắc chuẩn
```ts
const COLORS = ['#7C3AED', '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];
```

### Tooltip style (dark theme)
```ts
const tooltipStyle = {
    backgroundColor: '#1E293B',
    border: '1px solid #334155',
    borderRadius: '8px'
};
```

### Render pattern theo `chart_config.type`

```tsx
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
    LineChart, Line, PieChart, Pie, Cell, ScatterChart, Scatter
} from 'recharts';

function renderChart(data: any[], config: ChartConfig) {
    if (!data || data.length === 0) return null;
    
    switch (config.type) {
        case 'bar':
            return (
                <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey={config.x} stroke="#94A3B8" fontSize={11} />
                        <YAxis stroke="#94A3B8" fontSize={11} />
                        <Tooltip contentStyle={tooltipStyle} />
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
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend />
                        <Line type="monotone" dataKey={config.y} stroke={COLORS[1]} strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                    </LineChart>
                </ResponsiveContainer>
            );
        
        case 'pie':
            return (
                <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                        <Tooltip contentStyle={tooltipStyle} />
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
                        <Tooltip contentStyle={tooltipStyle} />
                        <Scatter data={data} fill={COLORS[3]} />
                    </ScatterChart>
                </ResponsiveContainer>
            );
    }
}
```

**Render trong message bubble:**
```tsx
{msg.chart_config && msg.sql_results && msg.sql_results.length > 0 && (
    <div className={styles.chartWrapper}>
        <h4 className={styles.chartTitle}>{msg.chart_config.title}</h4>
        {renderChart(msg.sql_results, msg.chart_config)}
    </div>
)}
```

## 6. SQL Preview Pattern

SQL được hiển thị dưới dạng collapsible `<details>`:
```tsx
{msg.generated_sql && (
    <details className={styles.sqlDetails}>
        <summary><Code size={12} /> Xem câu lệnh SQL</summary>
        <pre className={styles.sqlPre}>{msg.generated_sql}</pre>
    </details>
)}
```

## 7. Conversation History Sidebar

**queryHistory** — danh sách cặp Q+SQL trong conversation đang active:
```ts
const queryHistory = messages.reduce((acc, msg, idx) => {
    if (msg.role === 'user') {
        const nextMsg = messages[idx + 1];
        if (nextMsg && nextMsg.role === 'assistant' && nextMsg.generated_sql) {
            acc.push({ id: nextMsg.id, question: msg.content, sql: nextMsg.generated_sql });
        }
    }
    return acc;
}, [] as { id: string, question: string, sql: string }[]);
```

## 8. Khi thêm tính năng mới vào Chat

### Thêm loại biểu đồ mới
1. Thêm type vào `ChartConfig.type` trong `chatApi.ts`
2. Thêm case vào `renderChart()` trong `ChatPage.tsx`
3. Thêm type vào prompt `render_chart` tool trong `backend/app/agent/nodes.py`

### Thêm action vào message (ví dụ: Export CSV)
- Thêm button trong message bubble
- Dùng `sql_results` data để generate CSV:
```ts
function exportToCSV(data: Record<string, any>[]) {
    if (!data.length) return;
    const headers = Object.keys(data[0]).join(',');
    const rows = data.map(r => Object.values(r).join(','));
    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'query_results.csv';
    a.click();
}
```

### Streaming response (SAD requirement)
SAD đề cập WebSocket streaming. Khi implement:
- Backend: dùng `StreamingResponse` hoặc WebSocket endpoint
- Frontend: dùng `EventSource` hoặc `WebSocket` thay `fetch`
- Append từng chunk vào `assistMsg.content` trong state

## 9. Backend Chat API

```
POST /api/chat
Authorization: Bearer <token>
Body: { datasource_id, message, conversation_id? }

Response: {
    conversation_id,    ← ID conversation (mới tạo hoặc existing)
    final_answer,       ← Câu trả lời text từ LLM
    generated_sql,      ← SQL đã chạy
    chart_config,       ← null hoặc { type, x, y, title }
    sql_results         ← Mảng rows kết quả (tối đa 700 rows)
}
```

Conversations được lưu vào bảng `conversations` + `messages` trong App DB (xem ORM models `db/models/chat.py`).
