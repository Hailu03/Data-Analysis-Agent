const BASE_URL = import.meta.env.VITE_API_URL ?? '';

export interface ChatRequest {
    datasource_id: string;
    message: string;
    conversation_id?: string;
}

export interface ChartConfig {
    type: 'bar' | 'line' | 'pie' | 'scatter';
    x: string;
    y: string;
    title: string;
}

export interface ChatResponse {
    conversation_id: string;
    final_answer: string;
    reasoning_content?: string;
    generated_sql: string;
    native_sql?: string;
    chart_config: ChartConfig | null;
    sql_results: Record<string, any>[];
}

export interface ChatStreamStatus {
    step?: string;
    message?: string;
}

export interface ChatStreamCallbacks {
    onStatus?: (status: ChatStreamStatus) => void | Promise<void>;
    onToken?: (chunk: { content: string }) => void | Promise<void>;
    onThought?: (chunk: { content: string }) => void | Promise<void>;
    onFinal?: (response: ChatResponse) => void | Promise<void>;
    onError?: (message: string) => void | Promise<void>;
}

export interface ChatMessageRead {
    id: string;
    conversation_id: string;
    role: 'user' | 'assistant';
    content: string;
    reasoning_content?: string;
    generated_sql?: string;
    native_sql?: string;
    sql_results?: Record<string, any>[];
    chart_config?: ChartConfig;
    created_at: string;
}

export interface ConversationRead {
    id: string;
    user_id: string;
    datasource_id: string;
    title: string;
    created_at: string;
}

export interface ConversationWithMessages extends ConversationRead {
    messages: ChatMessageRead[];
}

export const chatApi = {
    async sendMessage(request: ChatRequest, token: string): Promise<ChatResponse> {
        const response = await fetch(`${BASE_URL}/api/chat`, {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(request),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Failed to get chat response');
        }

        return response.json();
    },

    async streamMessage(request: ChatRequest, token: string, callbacks: ChatStreamCallbacks = {}): Promise<void> {
        const response = await fetch(`${BASE_URL}/api/chat/stream`, {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(request),
        });

        if (!response.ok || !response.body) {
            const error = await response.json().catch(() => ({ detail: response.statusText }));
            throw new Error(error.detail || 'Failed to stream chat response');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = 'message';
        let dataLines: string[] = [];

        const dispatch = async () => {
            if (dataLines.length === 0) {
                currentEvent = 'message';
                return;
            }

            const eventName = currentEvent;
            const raw = dataLines.join('\n');
            dataLines = [];
            currentEvent = 'message';

            const payload = JSON.parse(raw) as any;

            if (eventName === 'error') {
                await callbacks.onError?.(payload.detail || payload.message || 'Stream error');
                throw new Error(payload.detail || payload.message || 'Stream error');
            }

            if (eventName === 'status') {
                await callbacks.onStatus?.(payload);
                return;
            }

            if (eventName === 'token') {
                await callbacks.onToken?.(payload);
                return;
            }

            if (eventName === 'thought') {
                await callbacks.onThought?.(payload);
                return;
            }

            if (eventName === 'final') {
                await callbacks.onFinal?.(payload as ChatResponse);
            }
        };

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            let newlineIndex = buffer.indexOf('\n');

            while (newlineIndex >= 0) {
                const line = buffer.slice(0, newlineIndex).replace(/\r$/, '');
                buffer = buffer.slice(newlineIndex + 1);

                if (!line) {
                    await dispatch();
                } else if (line.startsWith('event:')) {
                    currentEvent = line.slice(6).trim();
                } else if (line.startsWith('data:')) {
                    dataLines.push(line.slice(5).trimStart());
                }

                newlineIndex = buffer.indexOf('\n');
            }
        }

        if (dataLines.length > 0) {
            await dispatch();
        }
    },

    async listConversations(token: string, datasourceId?: string): Promise<ConversationRead[]> {
        let url = `${BASE_URL}/api/conversations`;
        if (datasourceId) {
            url += `?datasource_id=${encodeURIComponent(datasourceId)}`;
        }
        
        const response = await fetch(url, {
            credentials: 'include',
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
        if (!response.ok) throw new Error('Failed to fetch conversations');
        return response.json();
    },

    async getConversation(id: string, token: string): Promise<ConversationWithMessages> {
        const response = await fetch(`${BASE_URL}/api/conversations/${id}`, {
            credentials: 'include',
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
        if (!response.ok) throw new Error('Failed to fetch conversation details');
        return response.json();
    },

    async deleteConversation(id: string, token: string): Promise<void> {
        const response = await fetch(`${BASE_URL}/api/conversations/${id}`, {
            method: 'DELETE',
            credentials: 'include',
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({ detail: response.statusText }));
            throw new Error(error.detail || 'Failed to delete conversation');
        }
    }
}
