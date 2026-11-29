import { useEffect } from 'react'
import { Router } from 'wouter'
import { Toaster } from 'sonner'
import { useSettingsStore } from '@llmrix/shared/store/settingsStore'
import { useAuthStore } from '@llmrix/shared/store/authStore'
import { PageFallback } from '@llmrix/shared/components/PageFallback'
import { AppRouter } from './router/AppRouter'
import { AdminLoginModal } from './components/AdminLoginModal'

export default function App() {
  return (
    <Router>
      <AppContent />
      <AdminLoginModal />
      <Toaster
        position="bottom-right"
        toastOptions={{
          classNames: {
            toast: 'dark:bg-gray-800 dark:text-gray-100 dark:border-white/10',
          },
        }}
      />
    </Router>
  )
}

function AppContent() {
  const authReady = useAuthStore(s => s.authReady)

  useEffect(() => {
    void useAuthStore.getState().init()
    const onExpired = () => useAuthStore.setState({ user: null, loginModalOpen: true })
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [])

  useEffect(() => {
    useSettingsStore.getState().init()
  }, [])

  if (!authReady) return <PageFallback />

  return <AppRouter />
}
