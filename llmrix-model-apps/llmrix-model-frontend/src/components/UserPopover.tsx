import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import {
  LogOut, Moon, Sun, Wallet, Activity, ChevronRight, KeyRound, Globe, Check,
  LogIn,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useLocation } from 'wouter'
import { useAuthStore, openLoginModal } from '@llmrix/shared/store/authStore'
import { useSettingsStore } from '@llmrix/shared/store/settingsStore'
import { LANGUAGES } from '@llmrix/shared/i18n/languages'
import { useTranslations } from '../i18n/useTranslations'

function SubPanel({
  anchor,
  menuRect,
  children,
}: {
  anchor: DOMRect | null
  menuRect: DOMRect | null
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  const [left, setLeft] = useState(0)

  useEffect(() => {
    if (!anchor || !menuRect) return
    const rawTop = anchor.top
    const rawLeft = menuRect.right + 4
    setTop(rawTop)
    setLeft(rawLeft)
    if (ref.current) {
      const h = ref.current.getBoundingClientRect().height
      const overflow = rawTop + h - window.innerHeight + 8
      if (overflow > 0) setTop(Math.max(8, rawTop - overflow))
    }
    if (rawLeft + 176 > window.innerWidth) setLeft(menuRect.left - 176 - 4)
  }, [anchor, menuRect])

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -6 }}
      transition={{ duration: 0.15 }}
      className="fixed z-[60] max-h-[calc(100vh-16px)] w-44 overflow-y-auto rounded-md border border-black/[0.06] bg-white py-1.5 shadow-xl dark:border-white/10 dark:bg-gray-900"
      style={{ top, left }}
    >
      {children}
    </motion.div>
  )
}

export function UserPopover() {
  const [, navigate] = useLocation()
  const user = useAuthStore(s => s.user)
  const logout = useAuthStore(s => s.logout)
  const theme = useSettingsStore(s => s.theme)
  const setTheme = useSettingsStore(s => s.setTheme)
  const lang = useSettingsStore(s => s.language)
  const setLanguage = useSettingsStore(s => s.setLanguage)
  const userLabels = useTranslations('user')

  const [isOpen, setIsOpen] = useState(false)
  const [activeSubmenu, setSubMenu] = useState<'theme' | 'language' | null>(null)
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 })

  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const themeRowRef = useRef<HTMLDivElement>(null)
  const langRowRef = useRef<HTMLDivElement>(null)

  const handleOpen = useCallback(() => {
    if (!isOpen && triggerRef.current) {
      const r = triggerRef.current.getBoundingClientRect()
      const rawLeft = r.right + 8
      const left = rawLeft + 256 > window.innerWidth ? r.left - 256 - 8 : rawLeft
      setMenuPos({ top: r.top, left })
    }
    setIsOpen(v => !v)
    setSubMenu(null)
  }, [isOpen])

  useEffect(() => {
    if (isOpen && menuRef.current) {
      const menu = menuRef.current.getBoundingClientRect()
      const overflow = menu.bottom - window.innerHeight + 8
      if (overflow > 0) setMenuPos(prev => ({ ...prev, top: Math.max(8, prev.top - overflow) }))
    }
  }, [isOpen])

  const close = () => {
    setIsOpen(false)
    setSubMenu(null)
  }

  const displayName = user?.name || user?.email || 'User'
  const displaySub = user?.email || ''
  const themeAnchor = themeRowRef.current?.getBoundingClientRect() ?? null
  const langAnchor = langRowRef.current?.getBoundingClientRect() ?? null
  const menuRect = menuRef.current?.getBoundingClientRect() ?? null

  if (!user) {
    return (
      <button
        type="button"
        onClick={() => openLoginModal()}
        className="group flex w-full items-center gap-2.5 rounded-md border border-dashed border-gray-200 px-2 py-2 text-left transition-colors hover:bg-primary/5 dark:border-white/10 dark:hover:bg-primary/10"
      >
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-100 dark:bg-white/5">
          <LogIn className="h-3.5 w-3.5 text-gray-400 dark:text-gray-500" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-gray-500 dark:text-gray-400">{userLabels.loginTitle}</p>
          <p className="truncate text-xs text-gray-400/60 dark:text-white/25">{userLabels.loginSubtitle}</p>
        </div>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-300 dark:text-white/20" />
      </button>
    )
  }

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleOpen}
        className="group flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-gray-100 dark:hover:bg-white/5"
      >
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-black text-white">
          {displayName[0]?.toUpperCase() ?? 'U'}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-gray-800 dark:text-white">{displayName}</p>
          <p className="truncate text-xs text-gray-400">{displaySub}</p>
        </div>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-400 opacity-0 transition-opacity group-hover:opacity-100" />
      </button>

      <AnimatePresence>
        {isOpen ? (
          <>
            <div className="fixed inset-0 z-40" onClick={close} />

            <motion.div
              ref={menuRef}
              initial={{ opacity: 0, y: 6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.97 }}
              transition={{ duration: 0.15 }}
              style={{ top: menuPos.top, left: menuPos.left }}
              className="fixed z-50 w-64 overflow-hidden rounded-md border border-black/[0.05] bg-white shadow-2xl dark:border-white/10 dark:bg-gray-900"
            >
              <div className="border-b border-black/[0.05] p-4 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary text-base font-black text-white">
                    {displayName[0]?.toUpperCase() ?? 'U'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-gray-900 dark:text-white">{displayName}</p>
                      <span className="rounded bg-sky-100 px-1 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">ADMIN</span>
                    </div>
                    <p className="truncate text-xs text-gray-400 dark:text-gray-500">{displaySub}</p>
                  </div>
                </div>
              </div>

              <div className="border-b border-black/[0.05] pb-1.5 pt-2 dark:border-white/10">
                <p className="px-4 pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                  {userLabels.sectionAccount}
                </p>
                <button
                  type="button"
                  onClick={() => { close(); navigate('/models/balance') }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-xs text-gray-700 transition-colors hover:bg-black/[0.03] dark:text-gray-300 dark:hover:bg-white/[0.03]"
                >
                  <Wallet className="h-4 w-4 text-gray-400 dark:text-gray-500" />
                  <span>{userLabels.balanceRecharge}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { close(); navigate('/models/usage') }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-xs text-gray-700 transition-colors hover:bg-black/[0.03] dark:text-gray-300 dark:hover:bg-white/[0.03]"
                >
                  <Activity className="h-4 w-4 text-gray-400 dark:text-gray-500" />
                  <span>{userLabels.modelUsage}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { close(); navigate('/models/api-keys') }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-xs text-gray-700 transition-colors hover:bg-black/[0.03] dark:text-gray-300 dark:hover:bg-white/[0.03]"
                >
                  <KeyRound className="h-4 w-4 text-gray-400 dark:text-gray-500" />
                  <span>{userLabels.apiKeys}</span>
                </button>
              </div>

              <div className="border-b border-black/[0.05] pb-1.5 pt-2 dark:border-white/10">
                <p className="px-4 pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                  {userLabels.sectionPreferences}
                </p>
                <div ref={themeRowRef}>
                  <button
                    type="button"
                    onClick={() => setSubMenu(activeSubmenu === 'theme' ? null : 'theme')}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-xs text-gray-700 transition-colors hover:bg-black/[0.03] dark:text-gray-300 dark:hover:bg-white/[0.03]"
                  >
                    <div className="flex items-center gap-3">
                      {theme === 'dark'
                        ? <Moon className="h-4 w-4 text-gray-400 dark:text-gray-500" />
                        : <Sun className="h-4 w-4 text-gray-400 dark:text-gray-500" />}
                      <span>{userLabels.theme}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-gray-400 opacity-60">
                        {theme === 'dark' ? userLabels.themeDark : userLabels.themeLight}
                      </span>
                      <ChevronRight className={`h-3 w-3 text-gray-400 opacity-40 transition-transform duration-150 ${activeSubmenu === 'theme' ? 'rotate-90' : ''}`} />
                    </div>
                  </button>
                </div>
                <div ref={langRowRef}>
                  <button
                    type="button"
                    onClick={() => setSubMenu(activeSubmenu === 'language' ? null : 'language')}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-xs text-gray-700 transition-colors hover:bg-black/[0.03] dark:text-gray-300 dark:hover:bg-white/[0.03]"
                  >
                    <div className="flex items-center gap-3">
                      <Globe className="h-4 w-4 text-gray-400 dark:text-gray-500" />
                      <span>{userLabels.language}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-gray-400 opacity-60">
                        {LANGUAGES.find(l => l.value === lang)?.label ?? 'English'}
                      </span>
                      <ChevronRight className={`h-3 w-3 text-gray-400 opacity-40 transition-transform duration-150 ${activeSubmenu === 'language' ? 'rotate-90' : ''}`} />
                    </div>
                  </button>
                </div>
              </div>

              <div className="py-1.5">
                <button
                  type="button"
                  onClick={() => { void logout().then(() => navigate('/thread')); close() }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-xs text-red-500 transition-colors hover:bg-red-50 dark:hover:bg-red-500/10"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="font-medium">{userLabels.logout}</span>
                </button>
              </div>
            </motion.div>

            {activeSubmenu === 'theme' ? (
              <SubPanel anchor={themeAnchor} menuRect={menuRect}>
                {([
                  { value: 'light' as const, label: userLabels.themeLight },
                  { value: 'dark' as const, label: userLabels.themeDark },
                ]).map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => { setTheme(opt.value); setSubMenu(null) }}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-xs transition-colors ${
                      theme === opt.value
                        ? 'bg-primary/10 font-semibold text-primary'
                        : 'text-gray-700 hover:bg-black/[0.03] dark:text-gray-300 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex-1 text-left">{opt.label}</span>
                    {theme === opt.value ? <Check className="h-3 w-3 shrink-0 text-primary" /> : null}
                  </button>
                ))}
              </SubPanel>
            ) : null}

            {activeSubmenu === 'language' ? (
              <SubPanel anchor={langAnchor} menuRect={menuRect}>
                {LANGUAGES.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => { setLanguage(opt.value); setSubMenu(null) }}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-xs transition-colors ${
                      lang === opt.value
                        ? 'bg-primary/10 font-medium text-primary'
                        : 'text-gray-700 hover:bg-black/[0.03] dark:text-gray-300 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex-1 text-left font-medium">{opt.label}</span>
                    {lang === opt.value ? <Check className="h-3 w-3 shrink-0 text-primary" /> : null}
                  </button>
                ))}
              </SubPanel>
            ) : null}
          </>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
