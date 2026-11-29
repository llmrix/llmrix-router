import { create } from 'zustand'
import { apiGet, apiPost, clearAccessSession, setAccessSession } from '../services/api/_base'

interface ConsoleUser {
  id: number
  name: string
  email: string
  plan: 'PERSONAL PLUS' | 'FREE' | 'ENTERPRISE'
  role?: 'admin' | 'user'
}

interface AuthState {
  user: ConsoleUser | null
  authReady: boolean
  loginModalOpen: boolean
  setLoginModalOpen: (open: boolean) => void
  init: () => Promise<void>
  login: (username: string, password?: string) => Promise<boolean>
  logout: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  authReady: false,
  loginModalOpen: false,

  setLoginModalOpen(open) {
    set({ loginModalOpen: open })
  },

  async init() {
    try {
      const currentUser = await apiGet<ConsoleUser | null>('/api/www/auth/me')
      if (currentUser?.id) {
        set({ user: currentUser, authReady: true })
        return
      }
    } catch {
      // Ignore
    }
    clearAccessSession()
    set({ user: null, authReady: true })
  },

  async login(username: string, password?: string) {
    const loginResponse = await apiPost<{ token: string; userId: number; name: string; email: string }>('/api/www/auth/login', {
      username,
      password: password ?? '',
    })
    if (!loginResponse?.token) return false
    setAccessSession(loginResponse.token, loginResponse.userId)
    set({
      user: {
        id: loginResponse.userId,
        name: loginResponse.name,
        email: loginResponse.email,
        plan: 'ENTERPRISE',
        role: 'admin',
      },
      loginModalOpen: false,
    })
    return true
  },

  async logout() {
    try {
      await apiPost('/api/www/auth/logout', {})
    } catch {
      // Ignore
    }
    clearAccessSession()
    set({ user: null })
  },
}))

export function openLoginModal(): void {
  useAuthStore.getState().setLoginModalOpen(true)
}
