import { create } from 'zustand'
import {
  fetchThreads,
  createThreadRequest,
  deleteThreadRequest,
  type ChatFilePart,
  type ChatThread,
} from '@llmrix/shared/services/api'

const MODEL_KEY = 'models:selectedModelRef'

interface ThreadStore {
  threads: ChatThread[]
  loading: boolean
  lastId: number | null
  hasMore: boolean
  selectedModelRef: string
  pendingMessage: { threadId: string; content: string; files?: ChatFilePart[] } | null

  setSelectedModelRef: (ref: string) => void
  resetThreads: () => void
  loadThreads: (reset?: boolean) => Promise<void>
  createThread: (title?: string) => Promise<ChatThread>
  deleteThread: (threadId: string) => void
  queueMessage: (threadId: string, content: string, files?: ChatFilePart[]) => void
  consumeMessage: (threadId: string) => void
}

export const useThreadStore = create<ThreadStore>((set, get) => ({
  threads: [],
  loading: false,
  lastId: null,
  hasMore: true,
  selectedModelRef: localStorage.getItem(MODEL_KEY) ?? '',
  pendingMessage: null,

  setSelectedModelRef: (ref) => {
    localStorage.setItem(MODEL_KEY, ref)
    set({ selectedModelRef: ref })
  },

  resetThreads: () => {
    set({
      threads: [],
      loading: false,
      lastId: null,
      hasMore: true,
      pendingMessage: null,
    })
  },

  loadThreads: async (reset = false) => {
    const { loading, lastId, hasMore } = get()
    if (loading) return
    if (!reset && !hasMore) return

    set({ loading: true })

    const params: { lastId?: number; size?: number } = { size: 20 }
    if (!reset) params.lastId = lastId ?? undefined
    const result = await fetchThreads(params)

    const items = result.items
    set(s => ({
      threads: reset ? items : [...s.threads, ...items],
      lastId: items.length > 0 ? items[items.length - 1].id : null,
      hasMore: result.hasMore,
      loading: false,
    }))
  },

  createThread: async (title = '') => {
    const thread = await createThreadRequest(title)
    set(s => ({
      threads: [thread, ...s.threads],
      hasMore: true,
    }))
    return thread
  },

  queueMessage: (threadId, content, files) => {
    set({ pendingMessage: { threadId, content, files } })
  },

  consumeMessage: (threadId) => {
    set(s => (s.pendingMessage?.threadId === threadId ? { pendingMessage: null } : {}))
  },

  deleteThread: (threadId: string) => {
    deleteThreadRequest(threadId).catch(() => {})
    set(state => ({ threads: state.threads.filter(thread => thread.threadId !== threadId) }))
  },
}))
