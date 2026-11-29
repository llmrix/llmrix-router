import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  Square, X, Loader2, Paperclip, ArrowUp, Image as ImageIcon, FileText,
  MessageSquare, Eye, ImagePlus, AudioLines,
} from 'lucide-react'
import { toast } from 'sonner'
import { useLocation } from 'wouter'
import {
  CHAT_ATTACHMENT_ACCEPT,
  fetchThreadMessages,
  stopChatResponse,
  streamChatResponse,
  fetchChatOptions,
  type ChatFilePart,
  type ChatOption,
  type ChatMessage,
} from '@llmrix/shared/services/api'
import { AppLogoMark } from '@llmrix/shared/components/AppLogo'
import { useAuthStore } from '@llmrix/shared/store/authStore'
import { useChatAttachments, type PendingChatFile } from '../hooks/useChatAttachments'
import { useThreadStore } from '../store/threadStore'
import { useTranslations } from '../i18n/useTranslations'

interface LocalMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
  streaming?: boolean
  thinking?: string
  status?: string
}

function toLocalMessage(message: ChatMessage): LocalMessage {
  return { id: String(message.id), role: message.role, content: message.content, createdAt: new Date(message.createdAt).getTime() }
}

function buildDisplayContent(text: string, files: ChatFilePart[] | undefined, attachmentLabel: string): string {
  const trimmed = text.trim()
  if (!files?.length) return trimmed
  const names = files.map(file => file.fileName).filter(Boolean).join(', ')
  const line = names ? `[${attachmentLabel}: ${names}]` : ''
  if (!line) return trimmed
  return trimmed ? `${trimmed}\n\n${line}` : line
}

type StarterGuide = {
  label: string
  scene: string
  hint: string
  route: string
  needAttach?: boolean
  icon: typeof MessageSquare
}

type GuideLocale = { label: string; scene: string; hint: string }
type RouteLocale = { explain: string; code: string; polish: string; image: string; generate: string; audio: string }

function buildScenarioGuides(guides: GuideLocale[], routes: RouteLocale): StarterGuide[] {
  const staticMeta: Omit<StarterGuide, 'label' | 'scene' | 'hint'>[] = [
    { route: routes.explain, icon: MessageSquare },
    { route: routes.code, icon: MessageSquare },
    { route: routes.polish, icon: MessageSquare },
    { route: routes.image, needAttach: true, icon: Eye },
    { route: routes.generate, icon: ImagePlus },
    { route: routes.audio, needAttach: true, icon: AudioLines },
  ]
  return guides.map((g, i) => ({
    label: g.label,
    scene: g.scene,
    hint: g.hint,
    route: staticMeta[i].route,
    needAttach: staticMeta[i].needAttach,
    icon: staticMeta[i].icon,
  }))
}

function resolvePlaceholder(reference: string, p: Record<string, string>): string {
  if (p[reference]) return p[reference]
  if (reference.includes('vision')) return p['llmrix-vision']
  if (reference.includes('image')) return p['llmrix-image']
  if (reference.includes('audio')) return p['llmrix-audio']
  return p['llmrix-chat']
}

function PendingFilesBar({ files, onRemove }: { files: PendingChatFile[]; onRemove: (attachmentId: string) => void }) {
  const threadLabels = useTranslations('thread')
  if (!files.length) return null
  return (
    <div className="flex flex-wrap gap-2 px-4 pb-1 pt-3">
      {files.map(item => (
        <div key={item.attachmentId} className="flex max-w-[180px] items-center gap-1.5 rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-600 dark:bg-white/10 dark:text-white/70">
          {item.file.type.startsWith('image/') ? (
            <ImageIcon className="h-3.5 w-3.5 shrink-0 text-sky-500" />
          ) : (
            <FileText className="h-3.5 w-3.5 shrink-0 text-gray-400" />
          )}
          <span className="min-w-0 flex-1 truncate">
            {item.status === 'uploading' ? threadLabels.uploading : item.error || item.file.name}
          </span>
          {item.status === 'uploading' && <Loader2 className="h-3 w-3 shrink-0 animate-spin text-sky-600" />}
          <button type="button" onClick={() => onRemove(item.attachmentId)} className="shrink-0 text-gray-400 hover:text-red-500">
            <X className="h-3 w-3" />
          </button>
        </div>
      ))}
    </div>
  )
}

const ChatBubble = React.memo(function ChatBubble({
  msg, index,
}: { msg: LocalMessage; index: number }) {
  const isUser = msg.role === 'user'
  const threadLabels = useTranslations('thread')
  const components = useMemo(() => ({
    p: ({ children }: { children?: React.ReactNode }) => <p className={`mb-2 last:mb-0 leading-7 ${isUser ? 'text-white' : 'text-gray-900 dark:text-white/90'}`}>{children}</p>,
    ul: ({ children }: { children?: React.ReactNode }) => <ul className="mb-2 list-disc space-y-1 pl-5">{children}</ul>,
    ol: ({ children }: { children?: React.ReactNode }) => <ol className="mb-2 list-decimal space-y-1 pl-5">{children}</ol>,
    li: ({ children }: { children?: React.ReactNode }) => <li className="leading-7">{children}</li>,
    strong: ({ children }: { children?: React.ReactNode }) => <strong className="font-semibold">{children}</strong>,
  }), [isUser])

  return (
    <motion.div
      initial={{ y: 4, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.18, delay: Math.min(index * 0.02, 0.2) }}
      className={`flex gap-4 ${isUser ? 'flex-row-reverse' : ''}`}
    >
      <div className={isUser
        ? 'max-w-[80%] rounded-md rounded-tr-none bg-sky-600 px-3.5 py-2.5 text-white'
        : 'w-full min-w-0 py-3'}>
        {!isUser && msg.thinking && (
          <details className="mb-3 rounded-md border border-black/[0.06] bg-black/[0.02] px-3 py-2 text-xs text-gray-500 dark:border-white/10 dark:bg-white/[0.03]">
            <summary className="cursor-pointer font-medium">{threadLabels.thinkingProcess}</summary>
            <div className="mt-2 whitespace-pre-wrap leading-5">{msg.thinking}</div>
          </details>
        )}
        {!isUser && msg.status && <div className="mb-2 text-xs text-gray-400">{msg.status}</div>}
        {msg.streaming && !msg.content ? (
          <div className="flex items-center gap-1.5 py-1">
            {[0, 1, 2].map(i => (
              <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </div>
        ) : (
          <div className={`markdown-body min-w-0 break-words text-[15px] leading-7 ${isUser ? 'text-white' : 'text-gray-900 dark:text-white/90'}`}>
            {msg.streaming ? (
              <div className="whitespace-pre-wrap">{msg.content}</div>
            ) : (
              <Markdown remarkPlugins={[remarkGfm]} components={components}>{msg.content}</Markdown>
            )}
          </div>
        )}
      </div>
    </motion.div>
  )
})

function useModelOptions() {
  const selectedModelRef = useThreadStore(s => s.selectedModelRef)
  const setSelectedModelRef = useThreadStore(s => s.setSelectedModelRef)
  const [options, setOptions] = useState<ChatOption[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchChatOptions()
      .then(list => {
        if (cancelled) return
        setOptions(list)
        if (!selectedModelRef && list[0]) {
          const preferred = list.find(o => o.isDefault) ?? list[0]
          setSelectedModelRef(preferred.reference)
        } else if (selectedModelRef && list.length && !list.some(o => o.reference === selectedModelRef)) {
          const preferred = list.find(o => o.isDefault) ?? list[0]
          setSelectedModelRef(preferred.reference)
        }
      })
      .catch(() => {
        if (cancelled) return
        setOptions([])
        if (!selectedModelRef) setSelectedModelRef('llmrix-chat')
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return { options, loading, selectedModelRef, setSelectedModelRef }
}

export function WelcomeView({ onSend }: { onSend: (q: string, files?: ChatFilePart[]) => void }) {
  const [, navigate] = useLocation()
  const user = useAuthStore(state => state.user)
  const [query, setQuery] = useState('')
  const { options, selectedModelRef, setSelectedModelRef } = useModelOptions()
  const welcomeLabels = useTranslations('welcome')
  const threadLabels = useTranslations('thread')
  const {
    pendingFiles, fileInputRef, handleFiles, handlePaste, removeFile, clearFiles,
    readyFiles, uploading, hasFiles, openFilePicker,
  } = useChatAttachments()

  const scenarioGuides = useMemo(
    () => buildScenarioGuides(welcomeLabels.guides, threadLabels.guideRoutes),
    [welcomeLabels.guides, threadLabels.guideRoutes],
  )

  const placeholders = useMemo(() => ({
    'llmrix-chat': threadLabels.placeholders.chat,
    'llmrix-vision': threadLabels.placeholders.vision,
    'llmrix-image': threadLabels.placeholders.image,
    'llmrix-audio': threadLabels.placeholders.audio,
  }), [threadLabels.placeholders])

  const placeholder = resolvePlaceholder(selectedModelRef || 'llmrix-chat', placeholders)

  const handleSend = () => {
    const q = query.trim()
    if ((!q && !hasFiles) || uploading) return
    if (!user) { navigate('/login'); return }
    if (!selectedModelRef) { toast.error(threadLabels.selectSceneFirst); return }
    onSend(q, readyFiles.length > 0 ? readyFiles : undefined)
    setQuery('')
    clearFiles()
  }

  const applyGuide = (guide: StarterGuide) => {
    if (options.some(o => o.reference === guide.route) || options.length === 0) {
      setSelectedModelRef(guide.route)
    }
    setQuery(guide.hint)
    if (guide.needAttach && !hasFiles) {
      toast.message(threadLabels.suggestUpload)
    }
  }

  return (
    <div className="custom-scrollbar h-full overflow-y-auto bg-gray-50 dark:bg-gray-950">
      <div className="relative flex min-h-full flex-col justify-center px-5 py-12 sm:px-10 sm:py-16 lg:px-14 lg:py-20">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_50%_0%,rgba(14,165,233,0.08),transparent_58%)]" />
        <div className="relative mx-auto w-full max-w-[1080px]">
          <div className="mb-8 flex flex-col items-center text-center">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-md border border-sky-200/70 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.06)] dark:border-sky-500/20 dark:bg-gray-900">
              <AppLogoMark className="h-6 w-6" />
            </div>
            <h2 className="text-[28px] font-semibold tracking-tight text-gray-950 dark:text-white sm:text-[32px]">
              {welcomeLabels.title}
            </h2>
            <p className="mt-2.5 max-w-xl text-sm leading-6 text-gray-500 dark:text-gray-400">
              {welcomeLabels.subtitle}
            </p>
          </div>

          <div className="mx-auto max-w-[920px]">
            <div className="overflow-hidden rounded-md border border-black/[0.06] bg-white shadow-[0_12px_40px_rgba(15,23,42,0.06)] focus-within:border-sky-500/25 dark:border-white/[0.08] dark:bg-white/[0.04]">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={CHAT_ATTACHMENT_ACCEPT}
                className="hidden"
                onChange={e => { if (e.target.files) handleFiles(e.target.files); e.target.value = '' }}
              />
              <PendingFilesBar files={pendingFiles} onRemove={removeFile} />
              <textarea
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return
                  e.preventDefault()
                  handleSend()
                }}
                onPaste={handlePaste}
                rows={3}
                placeholder={placeholder}
                className="block min-h-[100px] w-full resize-none bg-transparent px-5 pb-2.5 pt-4 text-[15px] leading-7 text-gray-900 placeholder:text-gray-400 focus:outline-none dark:text-white sm:px-6"
              />
              <div className="flex items-center gap-2 px-3 pb-3 pt-1 sm:gap-3 sm:px-4 sm:pb-4">
                <button
                  type="button"
                  aria-label={threadLabels.addAttachment}
                  title={threadLabels.uploadHint}
                  onClick={() => user ? openFilePicker() : navigate('/login')}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/[0.06]"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
                <p className="min-w-0 flex-1 truncate text-[11px] text-gray-400">
                  {welcomeLabels.sendHint}
                </p>
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={(!query.trim() && !hasFiles) || uploading || !selectedModelRef}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-sky-600 text-white hover:bg-sky-500 disabled:bg-gray-200 disabled:text-gray-400 dark:disabled:bg-white/10"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-8 sm:mt-10">
              <div className="mb-3 flex items-center justify-between gap-3 px-0.5">
                <p className="text-[11px] font-medium tracking-wide text-gray-400">{welcomeLabels.guidesLabel}</p>
                <button
                  type="button"
                  onClick={() => navigate('/models/api-docs')}
                  className="text-[11px] text-sky-600 transition-colors hover:text-sky-500 dark:text-sky-400"
                >
                  {welcomeLabels.apiLink}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
                {scenarioGuides.map((guide, i) => {
                  const Icon = guide.icon
                  const ui = welcomeLabels.guides[i]
                  const active = selectedModelRef === guide.route && query === guide.hint
                  return (
                    <motion.button
                      key={guide.label}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, delay: i * 0.03 }}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => applyGuide(guide)}
                      className={`group flex flex-col gap-1.5 rounded-md border px-3.5 py-3 text-left transition-colors ${
                        active
                          ? 'border-sky-400/50 bg-white shadow-[0_8px_24px_rgba(14,165,233,0.08)] dark:border-sky-400/35 dark:bg-sky-500/10'
                          : 'border-black/[0.06] bg-white hover:border-sky-400/35 hover:shadow-[0_8px_24px_rgba(15,23,42,0.05)] dark:border-white/[0.08] dark:bg-white/[0.04] dark:hover:border-sky-400/25'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                          active
                            ? 'bg-sky-600 text-white'
                            : 'bg-sky-50 text-sky-600 group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-500/10 dark:text-sky-400'
                        }`}>
                          <Icon className="h-3 w-3" strokeWidth={1.9} />
                        </span>
                        <span className="text-[13px] font-medium text-gray-900 dark:text-white">{ui?.label ?? guide.label}</span>
                        {guide.needAttach ? (
                          <Paperclip className="ml-auto h-3 w-3 shrink-0 text-gray-300 group-hover:text-sky-500 dark:text-gray-600" />
                        ) : null}
                      </span>
                      <span className="line-clamp-2 pl-8 text-[11px] leading-4 text-gray-400 group-hover:text-gray-500 dark:text-gray-500 dark:group-hover:text-gray-400">
                        {ui?.scene ?? guide.scene}
                      </span>
                    </motion.button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function ChatView({
  threadId,
  initialMessage,
  initialFiles,
  onInitialMessageSent,
}: {
  threadId: string
  initialMessage?: string
  initialFiles?: ChatFilePart[]
  onInitialMessageSent?: () => void
}) {
  const { loadThreads } = useThreadStore()
  const { selectedModelRef, setSelectedModelRef } = useModelOptions()
  const welcomeLabels = useTranslations('welcome')
  const threadLabels = useTranslations('thread')
  const [messages, setMessages] = useState<LocalMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [input, setInput] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const streamAbortControllerRef = useRef<AbortController | null>(null)
  const oldestMessageIDRef = useRef<number | undefined>(undefined)
  const followRef = useRef(true)
  const initialMessageSentRef = useRef(false)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const {
    pendingFiles, fileInputRef, handleFiles, handlePaste, removeFile, clearFiles,
    readyFiles, uploading, hasFiles, openFilePicker,
  } = useChatAttachments()

  const scenarioGuides = useMemo(
    () => buildScenarioGuides(welcomeLabels.guides, threadLabels.guideRoutes),
    [welcomeLabels.guides, threadLabels.guideRoutes],
  )

  const placeholders = useMemo(() => ({
    'llmrix-chat': threadLabels.placeholders.chat,
    'llmrix-vision': threadLabels.placeholders.vision,
    'llmrix-image': threadLabels.placeholders.image,
    'llmrix-audio': threadLabels.placeholders.audio,
  }), [threadLabels.placeholders])

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' }))
  }, [])

  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el) return
    const update = () => { followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120 }
    update()
    el.addEventListener('scroll', update, { passive: true })
    return () => el.removeEventListener('scroll', update)
  }, [])

  useEffect(() => {
    if (!threadId) return
    let cancelled = false
    setLoading(true)
    setMessages([])
    fetchThreadMessages(threadId, { size: 30 }).then(result => {
      if (cancelled) return
      setMessages(result.messages.map(toLocalMessage))
      setHasMore(result.hasMore)
      oldestMessageIDRef.current = result.messages.length > 0
        ? Math.min(...result.messages.map(message => message.id))
        : undefined
      setLoading(false)
      scrollToBottom()
    })
    return () => { cancelled = true }
  }, [threadId, scrollToBottom])

  useEffect(() => {
    if (!followRef.current && streaming) return
    scrollToBottom()
  }, [messages.length, streaming, scrollToBottom])

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || !threadId) return
    setLoadingMore(true)
    const result = await fetchThreadMessages(threadId, { lastId: oldestMessageIDRef.current, size: 20 })
    if (result.messages.length > 0) {
      oldestMessageIDRef.current = Math.min(...result.messages.map(message => message.id))
      setMessages(prev => [...result.messages.map(toLocalMessage), ...prev])
    }
    setHasMore(result.hasMore)
    setLoadingMore(false)
  }, [loadingMore, hasMore, threadId])

  const send = useCallback((overrideContent?: string, overrideFiles?: ChatFilePart[]) => {
    const content = (overrideContent ?? input).trim()
    const files = overrideFiles ?? (overrideContent === undefined ? readyFiles : undefined)
    const display = buildDisplayContent(content, files, threadLabels.attachment)
    if ((!display && !(files && files.length)) || streaming || !threadId || uploading) return
    if (!selectedModelRef) {
      toast.error(threadLabels.selectModelFirst)
      return
    }
    if (overrideContent === undefined) {
      setInput('')
      clearFiles()
    }
    const userMessage: LocalMessage = { id: `u-${Date.now()}`, role: 'user', content: display || content, createdAt: Date.now() }
    const assistantMessageId = `a-${Date.now()}`
    const assistantMessage: LocalMessage = { id: assistantMessageId, role: 'assistant', content: '', createdAt: Date.now(), streaming: true }
    setMessages(prev => [...prev, userMessage, assistantMessage])
    setStreaming(true)
    const history = [...messages, { role: 'user' as const, content }]
    streamAbortControllerRef.current?.abort()
    streamAbortControllerRef.current = streamChatResponse(threadId, history, {
      onDelta: (text: string) => {
        setMessages(prev => prev.map(m => m.id === assistantMessageId ? { ...m, content: m.content + text } : m))
      },
      onThinking: (text: string) => {
        setMessages(prev => prev.map(m => m.id === assistantMessageId ? { ...m, thinking: (m.thinking ?? '') + text } : m))
      },
      onStatus: (status: string) => {
        setMessages(prev => prev.map(m => m.id === assistantMessageId ? { ...m, status } : m))
      },
      onFinish: () => {
        streamAbortControllerRef.current = null
        setMessages(prev => prev.map(m => m.id === assistantMessageId ? { ...m, streaming: false } : m))
        setStreaming(false)
        loadThreads(true)
      },
      onError: (err: string) => {
        streamAbortControllerRef.current = null
        setMessages(prev => prev.map(m => m.id === assistantMessageId ? {
          ...m,
          content: m.content || `${threadLabels.errorPrefix}${err}`,
          status: m.content ? `${threadLabels.interruptPrefix}${err}` : m.status,
          streaming: false,
        } : m))
        setStreaming(false)
        toast.error(err)
      },
    }, { files, modelId: selectedModelRef })
  }, [input, streaming, threadId, messages, loadThreads, readyFiles, uploading, clearFiles, selectedModelRef, threadLabels])

  const stop = useCallback(() => {
    if (threadId) void stopChatResponse(threadId).catch(() => {})
    streamAbortControllerRef.current?.abort()
    streamAbortControllerRef.current = null
    setMessages(prev => prev.map((message, index) =>
      index === prev.length - 1 && message.role === 'assistant' && message.streaming
        ? { ...message, streaming: false, status: threadLabels.stopped }
        : message
    ))
    setStreaming(false)
  }, [threadId, threadLabels.stopped])

  useEffect(() => {
    if (loading || initialMessageSentRef.current) return
    if (!initialMessage && !(initialFiles && initialFiles.length)) return
    if (!selectedModelRef) return
    initialMessageSentRef.current = true
    send(initialMessage ?? '', initialFiles)
    onInitialMessageSent?.()
  }, [initialMessage, initialFiles, loading, onInitialMessageSent, send, selectedModelRef])

  useEffect(() => () => { streamAbortControllerRef.current?.abort() }, [])

  const applyScene = (guide: StarterGuide) => {
    setSelectedModelRef(guide.route)
    setInput(guide.hint)
    if (guide.needAttach && !hasFiles) {
      toast.message(threadLabels.suggestUpload)
    }
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div ref={scrollContainerRef} className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
          </div>
        ) : messages.length === 0 && !streaming ? (
          <div className="flex h-full min-h-[320px] flex-col items-center justify-center px-4 pb-16 pt-6 sm:px-8 sm:pb-20 sm:pt-8">
            <div className="mx-auto w-full max-w-[900px]">
              <div className="mb-8 text-center">
                <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-md border border-sky-200/70 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.05)] dark:border-sky-500/20 dark:bg-gray-900">
                  <AppLogoMark className="h-6 w-6" />
                </div>
                <p className="text-base font-semibold text-gray-800 dark:text-gray-100">{welcomeLabels.emptyTitle}</p>
                <p className="mt-2 text-xs leading-5 text-gray-400">
                  {welcomeLabels.emptySubtitle}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-3.5">
                {scenarioGuides.map((guide, i) => {
                  const Icon = guide.icon
                  const active = selectedModelRef === guide.route && input === guide.hint
                  return (
                    <motion.button
                      key={guide.label}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: i * 0.03 }}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => applyScene(guide)}
                      className={`group flex flex-col gap-1.5 rounded-md border px-4 py-3.5 text-left transition-colors ${
                        active
                          ? 'border-sky-400/50 bg-white shadow-[0_8px_24px_rgba(14,165,233,0.08)] dark:border-sky-400/35 dark:bg-sky-500/10'
                          : 'border-black/[0.06] bg-white hover:border-sky-400/35 hover:shadow-[0_8px_24px_rgba(15,23,42,0.05)] dark:border-white/[0.08] dark:bg-white/[0.04] dark:hover:border-sky-400/25'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                          active
                            ? 'bg-sky-600 text-white'
                            : 'bg-sky-50 text-sky-600 group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-500/10 dark:text-sky-400'
                        }`}>
                          <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                        </span>
                        <span className="text-[13px] font-medium text-gray-900 dark:text-white">{guide.label}</span>
                        {guide.needAttach ? (
                          <Paperclip className="ml-auto h-3 w-3 shrink-0 text-gray-300 group-hover:text-sky-500 dark:text-gray-600" />
                        ) : null}
                      </span>
                      <span className="line-clamp-2 pl-9 text-[11px] leading-4 text-gray-400 group-hover:text-gray-500 dark:text-gray-500">
                        {guide.scene}
                      </span>
                    </motion.button>
                  )
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-[900px] px-4 pb-6 pt-6 sm:px-8 sm:pt-8">
            {hasMore && (
              <div className="mb-6 flex justify-center">
                <button onClick={loadMore} disabled={loadingMore} className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-600 disabled:opacity-50">
                  {loadingMore ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                  {loadingMore ? threadLabels.loading : threadLabels.loadEarlier}
                </button>
              </div>
            )}
            <div className="space-y-3 pb-8">
              {messages.map((msg, i) => (
                <ChatBubble key={msg.id} msg={msg} index={i} />
              ))}
            </div>
            <div ref={endRef} className="h-1" />
          </div>
        )}
        {messages.length === 0 && !streaming && !loading ? <div ref={endRef} className="h-0" /> : null}
      </div>

      <div className="shrink-0 border-t border-black/[0.04] bg-gray-50 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-4 dark:border-white/[0.05] dark:bg-gray-950 sm:px-8 sm:pb-5">
        <div className="mx-auto max-w-[900px] overflow-hidden rounded-md border border-black/[0.06] bg-white shadow-[0_12px_40px_rgba(15,23,42,0.06)] focus-within:border-sky-500/25 dark:border-white/[0.08] dark:bg-white/[0.04]">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={CHAT_ATTACHMENT_ACCEPT}
            className="hidden"
            onChange={e => { if (e.target.files) handleFiles(e.target.files); e.target.value = '' }}
          />
          <PendingFilesBar files={pendingFiles} onRemove={removeFile} />
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return
              e.preventDefault()
              send()
            }}
            onPaste={handlePaste}
            rows={1}
            placeholder={resolvePlaceholder(selectedModelRef || 'llmrix-chat', placeholders)}
            onInput={e => {
              const el = e.currentTarget
              el.style.height = 'auto'
              el.style.height = `${Math.min(el.scrollHeight, 140)}px`
            }}
            className="custom-scrollbar block min-h-[72px] max-h-[160px] w-full resize-none overflow-y-auto bg-transparent px-5 pb-2.5 pt-4 text-[15px] leading-7 text-gray-900 placeholder:text-gray-400 focus:outline-none dark:text-white sm:px-6"
          />
          <div className="flex items-center gap-2 px-3 pb-3 pt-1 sm:gap-3 sm:px-4 sm:pb-4">
            <button type="button" aria-label={threadLabels.addAttachment} title={threadLabels.uploadHint} onClick={openFilePicker} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/[0.06]">
              <Paperclip className="h-4 w-4" />
            </button>
            <p className="min-w-0 flex-1 truncate text-[11px] text-gray-400">
              {welcomeLabels.sendHint}
            </p>
            {streaming ? (
              <button type="button" onClick={stop} aria-label={threadLabels.stop} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-gray-900 text-white hover:bg-gray-700 dark:bg-white dark:text-gray-900">
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button type="button" onClick={() => send()} disabled={(!input.trim() && !hasFiles) || uploading || !selectedModelRef} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-sky-600 text-white hover:bg-sky-500 disabled:bg-gray-200 disabled:text-gray-400 dark:disabled:bg-white/10">
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
