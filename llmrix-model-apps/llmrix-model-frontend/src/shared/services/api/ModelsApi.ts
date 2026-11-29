import { apiGet, apiPost, getAccessToken } from './_base'
import type { ChatFilePart } from './ChatApi'

export interface ChatThread {
  id: number
  threadId: string
  title: string
  agentId?: number
  userId?: number
  createdAt: number
  updatedAt: number
}

export interface ChatMessage {
  id: number
  threadId: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
}

interface BillingSummary {
  balance: number | string | null
  totalDepositAmount: number | string | null
  totalExpenseAmount: number | string | null
  chatConsumeAmount: number | string | null
}

export interface ChatOption {
  /** Orchestrated route id (llmrix-chat / llmrix-vision / …) used as modelId */
  reference: string
  providerId?: number
  providerName: string
  modelDbId?: number
  modelId: string
  title: string
  type: string
  category?: string
  description?: string
  strategy?: string
  candidates?: number
  isDefault?: boolean
}

interface ChatStreamCallbacks {
  onDelta: (text: string) => void
  onThinking?: (text: string) => void
  onStatus?: (text: string) => void
  onFinish: () => void
  onError: (err: string) => void
}

interface StreamEvent {
  type?: string
  delta?: string
  toolCallName?: string
  state?: string
  message?: string
  reason?: string
  maxIters?: number
}

export async function fetchThreads(params: {
  lastId?: number
  size?: number
} = {}): Promise<{ items: ChatThread[]; hasMore: boolean }> {
  const size = params.size ?? 20
  try {
    const d = await apiPost<ChatThread[]>(
      '/api/www/models/thread/queryList',
      { lastId: params.lastId ?? null, size: size + 1 },
    )
    const items = Array.isArray(d) ? d : []
    return { items: items.slice(0, size), hasMore: items.length > size }
  } catch {
    return { items: [], hasMore: false }
  }
}

export async function createThreadRequest(title: string): Promise<ChatThread> {
  return apiPost<ChatThread>('/api/www/models/thread/create', { title })
}

export async function deleteThreadRequest(threadId: string): Promise<void> {
  await apiPost('/api/www/models/thread/deleteById', { threadId })
}

export async function fetchBillingSummary(): Promise<BillingSummary> {
  return apiGet<BillingSummary>('/api/www/models/billing/summary')
}

export interface OpenPlatformRoute {
  id: string
  title?: string
  category?: string
  description?: string
  strategy?: string
  isDefault?: boolean
  candidates?: number
  product?: boolean
}

interface OpenPlatformEndpoint {
  method: string
  path: string
  desc: string
}

export interface OpenPlatformOverview {
  product: string
  tagline: string
  httpEnabled: boolean
  baseUrl: string
  defaultRoute: string
  authHeader: string
  endpoints: OpenPlatformEndpoint[]
  routes: OpenPlatformRoute[]
  productRoutes?: OpenPlatformRoute[]
  notes: string[]
}

export async function fetchOpenPlatformOverview(): Promise<OpenPlatformOverview | null> {
  try {
    const data = await apiGet<OpenPlatformOverview>('/api/www/models/open/overview')
    return data ?? null
  } catch {
    return null
  }
}

export async function fetchThreadMessages(
  threadId: string,
  params: { lastId?: number; size?: number } = {},
): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const size = params.size ?? 30
  try {
    const token = getAccessToken()
    const res = await fetch('/api/www/chat/thread/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        threadId,
        size: size + 1,
        lastId: params.lastId ?? null,
      }),
    })
    if (!res.ok) return { messages: [], hasMore: false }
    const json = await res.json() as {
      data?: { messages?: ChatMessage[]; hasMore?: boolean } | ChatMessage[]
      messages?: ChatMessage[]
      hasMore?: boolean
    }
    const data = json?.data
    const msgs = Array.isArray(data)
      ? data
      : Array.isArray(data?.messages)
        ? data.messages
        : Array.isArray(json.messages) ? json.messages : []
    const hasMore = typeof (Array.isArray(data) ? json.hasMore : data?.hasMore) === 'boolean'
      ? Boolean(Array.isArray(data) ? json.hasMore : data?.hasMore)
      : msgs.length > size
    return {
      messages: (msgs.length > size ? msgs.slice(0, size) : msgs).slice().reverse(),
      hasMore,
    }
  } catch {
    return { messages: [], hasMore: false }
  }
}

/** Loads llmrix-router product routes as Models workspace picker options. */
export async function fetchChatOptions(): Promise<ChatOption[]> {
  try {
    const rows = await apiGet<Array<{
      reference: string
      id?: string
      title: string
      category?: string
      description?: string
      strategy?: string
      candidates?: number
      isDefault?: boolean
      providerName?: string
      type?: string
    }>>('/api/www/models/routes')
    return (rows ?? []).map(r => ({
      reference: r.reference || r.id || '',
      providerName: r.providerName || 'llmrix',
      modelId: r.reference || r.id || '',
      title: r.title || r.reference || r.id || '',
      type: r.type || r.category || 'chat',
      category: r.category,
      description: r.description,
      strategy: r.strategy,
      candidates: r.candidates,
      isDefault: r.isDefault,
    })).filter(o => o.reference)
  } catch {
    return []
  }
}

export function streamChatResponse(
  threadId: string,
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  callbacks: ChatStreamCallbacks,
  options?: { files?: ChatFilePart[]; modelId?: string | null },
): AbortController {
  const ctrl = new AbortController()
  const token = getAccessToken()
  const body: Record<string, unknown> = {
    threadId,
    content: messages[messages.length - 1]?.content ?? '',
  }
  if (options?.files?.length) body.files = options.files
  if (options?.modelId) body.modelId = options.modelId

  void (async () => {
    try {
      const res = await fetch('/api/www/models/agent/thread/chat/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      })

      if (!res.ok || !res.body) {
        let message = `Request failed (${res.status})`
        try {
          const error = await res.json() as { message?: string; msg?: string }
          message = error.message || error.msg || message
        } catch { /* ignore */ }
        callbacks.onError(message)
        return
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let settled = false

      const finish = () => {
        if (settled) return
        settled = true
        callbacks.onFinish()
      }

      const consume = (raw: string) => {
        if (!raw || settled) return
        let event: StreamEvent
        try { event = JSON.parse(raw) as StreamEvent } catch { return }
        const type = (event.type ?? '').toUpperCase().replace(/-/g, '_')
        if (type === 'TEXT_BLOCK_DELTA' && typeof event.delta === 'string') {
          callbacks.onDelta(event.delta)
        } else if (type === 'THINKING_BLOCK_DELTA' && typeof event.delta === 'string') {
          callbacks.onThinking?.(event.delta)
        } else if (type === 'TOOL_CALL_START') {
          callbacks.onStatus?.(`Calling ${event.toolCallName ?? 'tool'}…`)
        } else if (type === 'TOOL_RESULT_END') {
          callbacks.onStatus?.(`${event.toolCallName ?? 'tool'} finished${event.state ? ` (${event.state})` : ''}`)
        } else if (type === 'AGENT_END') {
          finish()
        } else if (type === 'ERROR') {
          settled = true
          callbacks.onError(event.message || 'Chat failed')
        } else if (type === 'REQUEST_STOP') {
          callbacks.onStatus?.(event.reason || 'Generation stopped')
        } else if (type === 'EXCEED_MAX_ITERS') {
          callbacks.onStatus?.(`Maximum steps reached${event.maxIters ? ` (${event.maxIters})` : ''}`)
        } else if (type === 'ALL_TOOLS_DENIED') {
          callbacks.onStatus?.('Tool calls were denied')
        }
      }

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const frames = buffer.split(/\r?\n\r?\n/)
        buffer = frames.pop() ?? ''
        for (const frame of frames) {
          const data = frame.split(/\r?\n/)
            .filter(line => line.startsWith('data:'))
            .map(line => line.slice(5).trimStart())
            .join('\n')
          consume(data)
        }
      }
      buffer += decoder.decode()
      if (buffer.trim()) {
        const data = buffer.split(/\r?\n/)
          .filter(line => line.startsWith('data:'))
          .map(line => line.slice(5).trimStart())
          .join('\n')
        consume(data)
      }
      if (!settled) callbacks.onError('The response stream ended early')
    } catch (err: unknown) {
      if ((err as Error)?.name !== 'AbortError') {
        callbacks.onError((err as Error)?.message ?? 'Network error')
      }
    }
  })()

  return ctrl
}

export async function stopChatResponse(threadId: string): Promise<boolean> {
  const token = getAccessToken()
  const res = await fetch('/api/www/models/agent/thread/chat/stop', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ threadId }),
  })
  if (!res.ok) return false
  const result = await res.json().catch(() => ({})) as { data?: boolean }
  return result.data === true
}
