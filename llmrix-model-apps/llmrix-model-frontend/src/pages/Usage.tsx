import { useCallback, useEffect, useRef, useState } from 'react'
import { Activity, Loader2, Inbox } from 'lucide-react'
import {
  fetchModelUsageList,
  fetchModelUsageSummary,
  type ModelUsageRecord,
  type ModelUsageSummary,
} from '@llmrix/shared/services/api'
import { useTranslations } from '../i18n/useTranslations'

function money(v: number | string | null | undefined) {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n.toFixed(4) : '0.0000'
}

export function UsagePage() {
  const year = new Date().getFullYear()
  const usageLabels = useTranslations('usage')
  const [summary, setSummary] = useState<ModelUsageSummary | null>(null)
  const [list, setList] = useState<ModelUsageRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [listLoading, setListLoading] = useState(true)
  const [hasMore, setHasMore] = useState(true)
  const nextCursor = useRef<number | null>(null)
  const loadingRef = useRef(false)

  const loadSummary = useCallback(async () => {
    setLoading(true)
    try {
      setSummary(await fetchModelUsageSummary(year))
    } catch {
      setSummary(null)
    } finally {
      setLoading(false)
    }
  }, [year])

  const loadMore = useCallback(async (append: boolean) => {
    if (loadingRef.current) return
    loadingRef.current = true
    setListLoading(true)
    try {
      const rows = await fetchModelUsageList({
        lastId: append ? nextCursor.current ?? undefined : undefined,
        size: 21,
      })
      const page = rows.slice(0, 20)
      nextCursor.current = page.length ? page[page.length - 1].id : null
      setHasMore(rows.length > 20)
      setList(prev => (append ? [...prev, ...page] : page))
    } catch {
      if (!append) setList([])
    } finally {
      setListLoading(false)
      loadingRef.current = false
    }
  }, [])

  useEffect(() => {
    void loadSummary()
    void loadMore(false)
  }, [loadSummary, loadMore])

  const total = summary?.totalUsage

  return (
    <div className="custom-scrollbar h-full overflow-y-auto bg-gray-50 px-4 py-10 dark:bg-gray-950 sm:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">{usageLabels.title}</h2>
          <p className="mt-1 text-sm text-gray-500">{usageLabels.subtitle(year)}</p>
        </div>

        <div className="mb-6 grid gap-3 sm:grid-cols-4">
          {[
            { label: usageLabels.calls, value: loading ? '—' : String(total?.calls ?? 0) },
            { label: usageLabels.inputToken, value: loading ? '—' : String(total?.tokensInput ?? 0) },
            { label: usageLabels.outputToken, value: loading ? '—' : String(total?.tokensOutput ?? 0) },
            { label: usageLabels.totalCost, value: loading ? '—' : `$ ${money(total?.priceTotal)}` },
          ].map(card => (
            <div key={card.label} className="rounded-md border border-black/[0.06] bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{card.label}</p>
              <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">{card.value}</p>
            </div>
          ))}
        </div>

        {(summary?.modelUsage?.length ?? 0) > 0 ? (
          <div className="mb-8 rounded-md border border-black/[0.06] bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">{usageLabels.byModel}</h3>
            <div className="space-y-2">
              {summary!.modelUsage!.slice(0, 8).map(row => (
                <div key={row.model} className="flex items-center justify-between text-sm">
                  <span className="truncate text-gray-700 dark:text-gray-200">{row.model}</span>
                  <span className="shrink-0 text-xs text-gray-400">{usageLabels.modelRow(row.calls ?? 0, money(row.priceTotal))}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
          <Activity className="h-4 w-4 text-sky-500" />
          {usageLabels.detail}
        </h3>
        {listLoading && list.length === 0 ? (
          <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
        ) : list.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-black/10 py-12 text-gray-400 dark:border-white/10">
            <Inbox className="h-5 w-5" />
            <p className="text-sm">{usageLabels.empty}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {list.map(item => (
              <div key={item.id} className="rounded-md border border-black/[0.06] bg-white px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">{item.modelName}</p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      in {item.tokensInput ?? 0} / out {item.tokensOutput ?? 0}
                      {item.latencyMs != null ? ` · ${item.latencyMs}ms` : ''}
                      {item.createdAt ? ` · ${new Date(item.createdAt).toLocaleString('zh-CN')}` : ''}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-gray-700 dark:text-gray-200">
                    $ {money(Number(item.priceInput ?? 0) + Number(item.priceOutput ?? 0))}
                  </p>
                </div>
              </div>
            ))}
            {hasMore ? (
              <button
                type="button"
                onClick={() => void loadMore(true)}
                disabled={listLoading}
                className="w-full py-3 text-xs text-gray-400 hover:text-gray-600"
              >
                {listLoading ? usageLabels.loading : usageLabels.loadMore}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
