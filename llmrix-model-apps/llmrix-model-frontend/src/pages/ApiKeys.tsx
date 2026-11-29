import { useCallback, useEffect, useState } from 'react'
import {
  Key, Plus, Trash2, Eye, EyeOff, Copy, Check, Loader2, X,
  Zap, ToggleLeft, ToggleRight,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  listApiTokens,
  createApiToken,
  deleteApiTokens,
  toggleApiToken,
  type ApiTokenInfo,
} from '@llmrix/shared/services/api'
import { useAuthStore, openLoginModal } from '@llmrix/shared/store/authStore'
import type { ModelsLocale } from '../i18n/locales/zh-CN'
import { useTranslations } from '../i18n/useTranslations'

const FREE_QUOTAS = { qps: 5, dailyCalls: 100, dailyToken: 50_000, monthlyToken: 500_000 }

const inputClassName =
  'w-full rounded-md border border-black/[0.08] bg-gray-50 px-3 py-2 text-sm text-gray-900 outline-none focus:border-primary dark:border-white/10 dark:bg-gray-900 dark:text-white'

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        })
      }}
      className="shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  )
}

function StateBadge({ status, active, inactive }: { status: string; active: string; inactive: string }) {
  const isActive = status === 'active'
  return (
    <span className={`rounded-full px-1.5 py-0.5 text-xs font-medium ${
      isActive
        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400'
        : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'
    }`}>
      {isActive ? active : inactive}
    </span>
  )
}

function CreateModal({
  apiKeyLabels,
  onClose,
  onCreate,
}: {
  apiKeyLabels: ModelsLocale['apiKeys']
  onClose: () => void
  onCreate: (name: string, introduce: string) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [introduce, setIntroduce] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError(apiKeyLabels.nameRequired)
      return
    }
    setSaving(true)
    setError('')
    try {
      await onCreate(name.trim(), introduce.trim())
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : apiKeyLabels.createFailed)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label={apiKeyLabels.close} className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md space-y-4 rounded-md bg-white p-6 shadow-2xl dark:bg-gray-900">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">{apiKeyLabels.createTitle}</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">{apiKeyLabels.name}</label>
            <input className={inputClassName} value={name} onChange={e => setName(e.target.value)} placeholder={apiKeyLabels.namePlaceholder} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500 dark:text-gray-400">{apiKeyLabels.remark}</label>
            <input className={inputClassName} value={introduce} onChange={e => setIntroduce(e.target.value)} placeholder={apiKeyLabels.remarkPlaceholder} />
          </div>
        </div>
        {error ? <p className="text-xs text-red-500">{error}</p> : null}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
            {apiKeyLabels.cancel}
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-1.5 text-sm font-semibold text-white transition-all hover:opacity-80 disabled:opacity-40 dark:bg-white dark:text-gray-900"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {apiKeyLabels.confirm}
          </button>
        </div>
      </div>
    </div>
  )
}

function ConfirmDeleteModal({
  apiKeyLabels,
  open,
  message,
  onClose,
  onConfirm,
}: {
  apiKeyLabels: ModelsLocale['apiKeys']
  open: boolean
  message: string
  onClose: () => void
  onConfirm: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label={apiKeyLabels.close} className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-sm space-y-4 rounded-md bg-white p-6 shadow-2xl dark:bg-gray-900">
        <p className="text-sm text-gray-700 dark:text-gray-200">{message}</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 text-sm text-gray-500">{apiKeyLabels.cancel}</button>
          <button
            type="button"
            onClick={() => { onConfirm(); onClose() }}
            className="rounded-md bg-red-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-red-600"
          >
            {apiKeyLabels.delete}
          </button>
        </div>
      </div>
    </div>
  )
}

function ApiKeyRow({
  apiKeyLabels,
  item,
  onDelete,
  onToggle,
}: {
  apiKeyLabels: ModelsLocale['apiKeys']
  item: ApiTokenInfo
  onDelete: (id: number) => void
  onToggle: (id: number, status: 'active' | 'inactive') => void
}) {
  const [show, setShow] = useState(false)
  const token = item.token || ''
  const masked = token.length > 12
    ? `${token.slice(0, 8)}••••••••••••••••${token.slice(-4)}`
    : token

  return (
    <tr className="bg-white transition-colors hover:bg-gray-50 dark:bg-transparent dark:hover:bg-white/[0.02]">
      <td className="w-32 whitespace-nowrap px-4 py-3 font-medium text-gray-900 dark:text-white">{item.name}</td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2 font-mono text-xs text-gray-500 dark:text-gray-400">
          <span className="min-w-0 flex-1 truncate">{show ? token : masked}</span>
          <button
            type="button"
            onClick={() => setShow(s => !s)}
            className="shrink-0 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          >
            {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
          <CopyButton text={token} />
        </div>
      </td>
      <td className="hidden w-32 whitespace-nowrap px-4 py-3 text-xs text-gray-400 dark:text-gray-500 sm:table-cell">
        {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '—'}
      </td>
      <td className="w-20 px-4 py-3">
        <StateBadge status={item.status} active={apiKeyLabels.active} inactive={apiKeyLabels.inactive} />
      </td>
      <td className="w-24 px-4 py-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            title={item.status === 'active' ? apiKeyLabels.inactive : apiKeyLabels.active}
            onClick={() => onToggle(item.id, item.status === 'active' ? 'inactive' : 'active')}
            className={`rounded p-1 transition-colors ${
              item.status === 'active'
                ? 'text-emerald-500 hover:text-emerald-600'
                : 'text-gray-300 hover:text-gray-500 dark:text-gray-600 dark:hover:text-gray-400'
            }`}
          >
            {item.status === 'active' ? <ToggleRight className="h-5 w-5" /> : <ToggleLeft className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            className="rounded p-1.5 text-gray-300 transition-colors hover:text-red-500 dark:text-gray-600 dark:hover:text-red-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </td>
    </tr>
  )
}

export function ApiKeysPage() {
  const user = useAuthStore(s => s.user)
  const apiKeyLabels = useTranslations('apiKeys')
  const [keys, setKeys] = useState<ApiTokenInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setKeys(await listApiTokens())
    } catch {
      setError(apiKeyLabels.loadFailed)
      setKeys([])
    } finally {
      setLoading(false)
    }
  }, [apiKeyLabels.loadFailed])

  useEffect(() => {
    if (user) void load()
    else {
      setKeys([])
      setLoading(false)
    }
  }, [user, load])

  if (!user) {
    return (
      <div className="flex h-full items-center justify-center bg-gray-50 px-4 dark:bg-gray-950">
        <div className="max-w-md text-center">
          <Key className="mx-auto mb-4 h-10 w-10 text-primary" />
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">{apiKeyLabels.apiKeys}</h2>
          <p className="mt-2 text-sm text-gray-500">{apiKeyLabels.loginHint}</p>
          <button
            type="button"
            onClick={() => openLoginModal()}
            className="mt-6 rounded-md bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-gray-900"
          >
            {apiKeyLabels.loginContinue}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="custom-scrollbar h-full overflow-y-auto bg-gray-50 px-4 py-10 dark:bg-gray-950 sm:px-8">
      <div className="mx-auto flex h-full max-w-4xl flex-col">
        <div className="mb-6 border-b border-gray-200 pb-5 dark:border-white/10">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">{apiKeyLabels.apiKeys}</h2>
          <p className="mt-0.5 text-sm text-gray-400">
            {apiKeyLabels.subtitle}
          </p>
        </div>

        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-md border border-blue-200 bg-blue-50 px-4 py-3.5 dark:border-blue-500/25 dark:bg-blue-500/10">
            <Zap className="mt-0.5 h-4 w-4 shrink-0 text-blue-500 dark:text-blue-400" />
            <div className="min-w-0 flex-1">
              <p className="mb-2 text-xs font-semibold text-blue-700 dark:text-blue-300">
                {apiKeyLabels.quotaTitle}
                <span className="ml-2 rounded-full bg-blue-100 px-1.5 py-0.5 text-xs font-medium text-blue-600 dark:bg-blue-500/20 dark:text-blue-300">
                  {apiKeyLabels.quotaBadge}
                </span>
              </p>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-4">
                {([
                  [apiKeyLabels.qpsLabel, FREE_QUOTAS.qps, apiKeyLabels.qpsUnit],
                  [apiKeyLabels.dailyCalls, FREE_QUOTAS.dailyCalls, apiKeyLabels.callsUnit],
                  [apiKeyLabels.dailyToken, FREE_QUOTAS.dailyToken, ''],
                  [apiKeyLabels.monthlyToken, FREE_QUOTAS.monthlyToken, ''],
                ] as [string, number, string][]).map(([label, val, unit]) => (
                  <div key={label} className="flex items-baseline gap-1">
                    <span className="text-xs text-blue-500 dark:text-blue-400">{label}:</span>
                    <span className="text-xs font-semibold text-blue-800 dark:text-blue-200">{val.toLocaleString()}</span>
                    {unit ? <span className="text-xs text-blue-500 dark:text-blue-400">{unit}</span> : null}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
            >
              <Plus className="h-4 w-4" />
              {apiKeyLabels.createTokenBtn}
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-gray-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              {apiKeyLabels.loading}
            </div>
          ) : error ? (
            <p className="py-8 text-center text-sm text-red-500">{error}</p>
          ) : keys.length === 0 ? (
            <div className="rounded-md border border-dashed border-gray-200 py-16 text-center dark:border-gray-700">
              <Key className="mx-auto mb-3 h-8 w-8 text-gray-300 dark:text-gray-600" />
              <p className="text-sm text-gray-400">{apiKeyLabels.emptyHint}</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-gray-100 dark:border-white/[0.08]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-xs text-gray-400 dark:border-white/10 dark:bg-gray-800/60 dark:text-gray-500">
                      <th className="w-32 px-4 py-2.5 text-left font-medium">{apiKeyLabels.colName}</th>
                      <th className="px-4 py-2.5 text-left font-medium">{apiKeyLabels.colKey}</th>
                      <th className="hidden w-32 px-4 py-2.5 text-left font-medium sm:table-cell">{apiKeyLabels.colCreatedAt}</th>
                      <th className="w-20 px-4 py-2.5 text-left font-medium">{apiKeyLabels.colStatus}</th>
                      <th className="w-24 px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                    {keys.map(item => (
                      <ApiKeyRow
                        key={item.id}
                        apiKeyLabels={apiKeyLabels}
                        item={item}
                        onDelete={id => setDeleteId(id)}
                        onToggle={async (id, status) => {
                          try {
                            await toggleApiToken(id, status)
                            setKeys(prev => prev.map(x => (x.id === id ? { ...x, status } : x)))
                          } catch (e) {
                            toast.error(e instanceof Error ? e.message : apiKeyLabels.updateFailed)
                          }
                        }}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {showCreate ? (
        <CreateModal
          apiKeyLabels={apiKeyLabels}
          onClose={() => setShowCreate(false)}
          onCreate={async (name, introduce) => {
            await createApiToken(name, introduce)
            toast.success(apiKeyLabels.tokenCreated)
            await load()
          }}
        />
      ) : null}

      <ConfirmDeleteModal
        apiKeyLabels={apiKeyLabels}
        open={deleteId !== null}
        message={apiKeyLabels.confirmDelete}
        onClose={() => setDeleteId(null)}
        onConfirm={() => {
          if (deleteId == null) return
          void deleteApiTokens([deleteId])
            .then(() => {
              setKeys(prev => prev.filter(x => x.id !== deleteId))
              toast.success(apiKeyLabels.deleted)
            })
            .catch(e => toast.error(e instanceof Error ? e.message : apiKeyLabels.deleteFailed))
        }}
      />
    </div>
  )
}
