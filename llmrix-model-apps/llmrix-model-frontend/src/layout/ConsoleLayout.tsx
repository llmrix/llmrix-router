import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  Menu, Plus, Trash2, MessageSquare, Loader2, BookOpen, GitBranch,
  PanelLeftClose, PanelLeftOpen,
} from 'lucide-react'
import { useLocation } from 'wouter'
import { AppLogoMark } from '@llmrix/shared/components/AppLogo'
import { useAuthStore } from '@llmrix/shared/store/authStore'
import { UserPopover } from '../components/UserPopover'
import { useThreadStore } from '../store/threadStore'
import { useTranslations } from '../i18n/useTranslations'

function ConsoleSidebar({
  activeView,
  activeThreadId,
  onSelect,
  onBack,
  onClose,
}: {
  activeView: string
  activeThreadId?: string
  onSelect: (v: string) => void
  onBack: () => void
  onClose?: () => void
}) {
  const user = useAuthStore(state => state.user)
  const { threads, loading, resetThreads, loadThreads, deleteThread } = useThreadStore()
  const sidebarLabels = useTranslations('agent')
  const isThreadView = activeView === 'thread'
  const isPlatformView = activeView === 'api-docs'

  useEffect(() => {
    if (user) {
      void loadThreads(true)
      return
    }
    resetThreads()
  }, [loadThreads, resetThreads, user])

  const handleCreate = () => {
    onSelect('thread')
    onClose?.()
  }

  const handleSelectThread = (threadId: string) => {
    onSelect(`thread/${encodeURIComponent(threadId)}`)
    onClose?.()
  }

  const handleDeleteThread = (threadId: string) => {
    deleteThread(threadId)
    if (activeThreadId === threadId) onSelect('thread')
  }

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 272, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="absolute inset-y-0 left-0 z-30 flex h-full max-w-[86vw] shrink-0 flex-col border-r border-gray-200 bg-gray-50 text-gray-800 shadow-xl dark:border-white/5 dark:bg-gray-900 dark:text-gray-100 md:relative md:max-w-none md:shadow-none"
    >
      <div className="relative px-3.5 pb-4 pt-5">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(ellipse_at_50%_0%,rgba(99,102,241,0.12),transparent_70%)] dark:bg-[radial-gradient(ellipse_at_50%_0%,rgba(129,140,248,0.14),transparent_70%)]"
        />
        <button
          type="button"
          onClick={() => { onBack(); onClose?.() }}
          className="group relative mb-5 flex w-full cursor-pointer flex-col items-center text-center"
        >
          <div
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-md border border-sky-200/70 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.06)] transition-transform group-hover:scale-[1.03] dark:border-sky-500/20 dark:bg-gray-900 dark:shadow-none"
            role="img"
            aria-label="Models Logo"
          >
            <AppLogoMark className="h-7 w-7" />
          </div>
          <h1 className="text-[15px] font-bold uppercase tracking-[0.14em] text-gray-900 dark:text-white">
            Models
          </h1>
          <p className="mt-1.5 max-w-[200px] text-[11px] font-medium leading-relaxed text-gray-400 dark:text-white/35">
            {sidebarLabels.tagline}
          </p>
        </button>

        <div className="relative flex flex-col gap-2">
          <button
            type="button"
            onClick={handleCreate}
            disabled={loading}
            className="flex w-full items-center justify-center gap-1.5 rounded-md bg-gray-900 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gray-700 active:scale-[0.98] disabled:opacity-60 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100"
          >
            <Plus className="h-3.5 w-3.5" />
            {sidebarLabels.newChat}
          </button>

          <div className="flex overflow-hidden rounded-md border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={() => { onSelect('models/api-docs'); onClose?.() }}
              className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 px-2.5 py-2.5 text-xs font-semibold transition-colors ${
                isPlatformView
                  ? 'bg-primary text-white'
                  : 'text-gray-600 hover:bg-primary/[0.06] hover:text-primary dark:text-gray-300 dark:hover:bg-primary/10 dark:hover:text-primary'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
              <span className="truncate">{sidebarLabels.docs}</span>
            </button>
            <span aria-hidden className="w-px shrink-0 self-stretch bg-black/[0.06] dark:bg-white/[0.08]" />
            <a
              href="https://github.com/llmrix/llmrix-router"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onClose?.()}
              className="flex min-w-0 flex-1 items-center justify-center gap-1.5 px-2.5 py-2.5 text-xs font-semibold text-gray-600 transition-colors hover:bg-primary/[0.06] hover:text-primary dark:text-gray-300 dark:hover:bg-primary/10 dark:hover:text-primary"
              title="llmrix-router"
            >
              <GitBranch className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
              <span className="truncate">{sidebarLabels.openSource}</span>
            </a>
          </div>
        </div>
      </div>

      <div className="mx-3 h-px shrink-0 bg-gradient-to-r from-transparent via-black/[0.08] to-transparent dark:via-white/[0.08]" />

      <div className="flex min-h-0 flex-1 flex-col px-3 pt-3.5">
        <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2 px-1">
          <p className="text-[11px] font-medium tracking-[0.08em] text-gray-400 dark:text-gray-500">
            {sidebarLabels.history}
          </p>
        </div>

        <div className="custom-scrollbar flex-1 overflow-y-auto pb-3">
          <div className="flex flex-col gap-1.5">
            {loading && threads.length === 0 ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
              </div>
            ) : threads.length > 0 ? (
              threads.map(thread => {
                const isActive = isThreadView && activeThreadId === thread.threadId
                const title = thread.title || sidebarLabels.unnamedThread
                return (
                  <div
                    key={thread.threadId}
                    className={`group relative flex items-center rounded-md transition-colors ${
                      isActive
                        ? 'bg-primary/[0.08] dark:bg-primary/[0.12]'
                        : 'hover:bg-white dark:hover:bg-white/5'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-primary" />
                    )}
                    <button
                      type="button"
                      onClick={() => handleSelectThread(thread.threadId)}
                      className={`flex min-w-0 flex-1 items-center gap-2.5 px-3 py-3.5 pr-9 text-left transition-colors ${
                        isActive
                          ? 'text-primary'
                          : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
                      }`}
                    >
                      <MessageSquare className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-primary' : 'text-gray-400 dark:text-gray-600'}`} />
                      <p className={`min-w-0 flex-1 truncate text-[13px] leading-5 ${isActive ? 'font-semibold' : 'font-normal'}`}>
                        {title}
                      </p>
                    </button>
                    <button
                      type="button"
                      title={sidebarLabels.deleteThread}
                      onClick={(e) => { e.stopPropagation(); handleDeleteThread(thread.threadId) }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-gray-300 opacity-0 transition-all hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 dark:text-gray-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )
              })
            ) : (
              <div className="px-3 py-12 text-center">
                <p className="text-xs leading-5 text-gray-400 dark:text-gray-600">{sidebarLabels.emptyHistory}</p>
                <p className="mt-1.5 text-[11px] text-gray-300 dark:text-gray-700">{sidebarLabels.emptyHistoryHint}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="shrink-0 border-t border-gray-100 px-4 pb-5 pt-3 dark:border-white/5">
        <UserPopover />
      </div>
    </motion.aside>
  )
}

export function ConsoleLayout({
  children,
  activeView,
  activeThreadId,
  onBack,
}: {
  children: React.ReactNode
  activeView: string
  activeThreadId?: string
  onBack: () => void
}) {
  const [, navigate] = useLocation()
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)
  const sidebarLabels = useTranslations('agent')

  const onSelect = (path: string) => navigate(`/${path}`)

  const closeMobileSidebar = () => {
    if (window.innerWidth < 768) setIsSidebarOpen(false)
  }

  return (
    <div className="flex h-[100dvh] min-h-0 w-full overflow-hidden bg-gray-50 dark:bg-gray-950">
      {isSidebarOpen && (
        <button
          type="button"
          aria-label={sidebarLabels.collapse}
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 z-20 bg-black/20 backdrop-blur-[1px] md:hidden"
        />
      )}

      <AnimatePresence>
        {isSidebarOpen && (
          <ConsoleSidebar
            activeView={activeView}
            activeThreadId={activeThreadId}
            onSelect={(v) => { onSelect(v); closeMobileSidebar() }}
            onBack={onBack}
            onClose={closeMobileSidebar}
          />
        )}
      </AnimatePresence>

      <div className="relative flex min-w-0 flex-1 flex-col">
        <button
          type="button"
          onClick={() => setIsSidebarOpen(v => !v)}
          title={isSidebarOpen ? sidebarLabels.collapse : sidebarLabels.expand}
          aria-label={isSidebarOpen ? sidebarLabels.collapse : sidebarLabels.expand}
          className="absolute left-3 top-3 z-20 hidden h-9 w-9 items-center justify-center rounded-full border border-black/5 bg-white text-gray-500 shadow-sm transition-colors hover:text-gray-800 md:flex dark:border-white/10 dark:bg-gray-900 dark:text-gray-400 dark:hover:text-white"
        >
          {isSidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
        </button>
        {!isSidebarOpen && (
          <div className="absolute left-3 top-3 z-20 md:hidden">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label={sidebarLabels.expand}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-black/5 bg-white shadow-sm dark:border-white/10 dark:bg-gray-900"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        )}
        <main className="min-h-0 flex-1">{children}</main>
      </div>
    </div>
  )
}
