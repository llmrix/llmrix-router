import { lazy, Suspense, useEffect } from 'react'
import { Switch, Route, useLocation, Redirect } from 'wouter'
import { PageFallback } from '@llmrix/shared/components/PageFallback'
import { ConsoleLayout } from '../layout/ConsoleLayout'
import { openLoginModal } from '@llmrix/shared/store/authStore'

const ThreadWelcome = lazy(() => import('../pages/ThreadWelcome').then(m => ({ default: m.ThreadWelcome })))
const ThreadChat = lazy(() => import('../pages/ThreadChat').then(m => ({ default: m.ThreadChat })))
const BalancePage = lazy(() => import('../pages/Balance').then(m => ({ default: m.BalancePage })))
const UsagePage = lazy(() => import('../pages/Usage').then(m => ({ default: m.UsagePage })))
const OpenPlatformPage = lazy(() => import('../pages/OpenPlatform').then(m => ({ default: m.OpenPlatformPage })))
const ApiKeysPage = lazy(() => import('../pages/ApiKeys').then(m => ({ default: m.ApiKeysPage })))

function LoginRoute() {
  const [, navigate] = useLocation()
  useEffect(() => {
    openLoginModal()
    navigate('/thread', { replace: true })
  }, [navigate])
  return null
}

export function AppRouter() {
  const [, navigate] = useLocation()
  const goHome = () => navigate('/thread')

  return (
    <Suspense fallback={<PageFallback />}>
      <Switch>
        <Route path="/login">
          <LoginRoute />
        </Route>
        <Route path="/models/usage">
          {() => (
            <ConsoleLayout activeView="usage" onBack={goHome}>
              <UsagePage />
            </ConsoleLayout>
          )}
        </Route>
        <Route path="/models/api-keys">
          {() => (
            <ConsoleLayout activeView="api-keys" onBack={goHome}>
              <ApiKeysPage />
            </ConsoleLayout>
          )}
        </Route>
        <Route path="/models/api-docs">
          {() => (
            <ConsoleLayout activeView="api-docs" onBack={goHome}>
              <OpenPlatformPage />
            </ConsoleLayout>
          )}
        </Route>
        <Route path="/models/balance">
          {() => (
            <ConsoleLayout activeView="balance" onBack={goHome}>
              <BalancePage />
            </ConsoleLayout>
          )}
        </Route>
        <Route path="/thread/:threadId">
          {(params) => (
            <ConsoleLayout activeView="thread" activeThreadId={params.threadId} onBack={goHome}>
              <ThreadChat threadId={params.threadId} />
            </ConsoleLayout>
          )}
        </Route>
        <Route path="/thread">
          {() => (
            <ConsoleLayout activeView="thread" onBack={goHome}>
              <ThreadWelcome />
            </ConsoleLayout>
          )}
        </Route>
        <Route path="/">
          {() => <Redirect to="/thread" />}
        </Route>
        <Route>
          {() => <Redirect to="/thread" />}
        </Route>
      </Switch>
    </Suspense>
  )
}
