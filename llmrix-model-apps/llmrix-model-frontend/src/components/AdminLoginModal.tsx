import React, { useState } from 'react'
import { KeyRound, Loader2, ShieldCheck, User, X } from 'lucide-react'
import { useAuthStore } from '../shared/store/authStore'
import { toast } from 'sonner'
import { useTranslations } from '../i18n/useTranslations'

export function AdminLoginModal() {
  const isOpen = useAuthStore(s => s.loginModalOpen)
  const setOpen = useAuthStore(s => s.setLoginModalOpen)
  const login = useAuthStore(s => s.login)
  const loginLabels = useTranslations('login')

  const [username, setUsername] = useState('llmrix')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  if (!isOpen) return null

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!username.trim()) {
      setError(loginLabels.usernameRequired)
      return
    }
    setLoading(true)
    setError('')
    try {
      if (!await login(username.trim(), password)) throw new Error(loginLabels.failed)
      setPassword('')
      toast.success(loginLabels.success)
      setOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : loginLabels.failed)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={() => setOpen(false)}
      />
      <div className="relative w-full max-w-sm rounded-md border border-black/[0.08] bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-gray-900">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">{loginLabels.title}</h3>
              <p className="text-[11px] text-gray-400">{loginLabels.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
              {loginLabels.username}
            </label>
            <div className="relative">
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="llmrix"
                className="w-full rounded-md border border-black/[0.08] bg-gray-50 py-2 pl-8 pr-3 text-sm text-gray-900 outline-none focus:border-sky-500 dark:border-white/10 dark:bg-gray-800 dark:text-white"
              />
              <User className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
              {loginLabels.password}
            </label>
            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full rounded-md border border-black/[0.08] bg-gray-50 py-2 pl-8 pr-3 text-sm text-gray-900 outline-none focus:border-sky-500 dark:border-white/10 dark:bg-gray-800 dark:text-white"
              />
              <KeyRound className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-gray-400" />
            </div>
          </div>

          {error && <p className="text-xs text-red-500">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-sky-600 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-sky-500 disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loginLabels.submit}
          </button>
        </form>
      </div>
    </div>
  )
}
