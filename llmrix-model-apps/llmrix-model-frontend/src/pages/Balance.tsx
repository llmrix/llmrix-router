import { useCallback, useEffect, useRef, useState } from 'react'
import { Wallet, TrendingUp, TrendingDown, Loader2, Inbox, Plus } from 'lucide-react'
import {
  fetchWalletStats,
  fetchWalletExpenses,
  fetchBillingSummary,
  type WalletExpenseInfo,
  type WalletStats,
} from '@llmrix/shared/services/api'
import { WalletCheckout } from '@llmrix/shared/components/WalletCheckout'
import { useTranslations } from '../i18n/useTranslations'

const PRESETS = [10, 30, 50, 100, 200, 500]

function money(v: number | string | null | undefined) {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n.toFixed(2) : '0.00'
}

export function BalancePage() {
  const balanceLabels = useTranslations('balance')
  const [stats, setStats] = useState<WalletStats | null>(null)
  const [consumeAmount, setConsumeAmount] = useState<string>('0.01')
  const [list, setList] = useState<WalletExpenseInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [billLoading, setBillLoading] = useState(true)
  const [hasMore, setHasMore] = useState(true)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [amount, setAmount] = useState(100)
  const [custom, setCustom] = useState('')
  const nextCursor = useRef<number | null>(null)
  const loadingRef = useRef(false)

  const loadStats = useCallback(async () => {
    setLoading(true)
    try {
      const [wallet, summary] = await Promise.all([
        fetchWalletStats(),
        fetchBillingSummary().catch(() => null),
      ])
      setStats(wallet)
      if (summary?.chatConsumeAmount != null) setConsumeAmount(String(summary.chatConsumeAmount))
    } finally {
      setLoading(false)
    }
  }, [])

  const loadMore = useCallback(async (append: boolean) => {
    if (loadingRef.current) return
    loadingRef.current = true
    setBillLoading(true)
    try {
      const rows = await fetchWalletExpenses({
        lastId: append ? nextCursor.current ?? undefined : undefined,
        size: 21,
        type: 'consume',
      })
      const page = rows.slice(0, 20)
      nextCursor.current = page.length ? page[page.length - 1].id : null
      setHasMore(rows.length > 20)
      setList(prev => (append ? [...prev, ...page] : page))
    } finally {
      setBillLoading(false)
      loadingRef.current = false
    }
  }, [])

  useEffect(() => {
    void loadStats()
    void loadMore(false)
  }, [loadStats, loadMore])

  const finalAmount = custom ? Number(custom) : amount

  return (
    <div className="custom-scrollbar h-full overflow-y-auto bg-gray-50 px-4 py-10 dark:bg-gray-950 sm:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">{balanceLabels.title}</h2>
          <p className="mt-1 text-sm text-gray-500">{balanceLabels.subtitle(consumeAmount)}</p>
        </div>

        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          {[
            { label: balanceLabels.currentBalance, value: money(stats?.balance), icon: <Wallet className="h-4 w-4" />, accent: true },
            { label: balanceLabels.totalDeposit, value: money(stats?.totalDepositAmount), icon: <TrendingUp className="h-4 w-4" /> },
            { label: balanceLabels.totalExpense, value: money(stats?.totalExpenseAmount), icon: <TrendingDown className="h-4 w-4" /> },
          ].map(card => (
            <div
              key={card.label}
              className={`rounded-md border p-5 ${
                card.accent
                  ? 'border-sky-200 bg-sky-50/70 dark:border-sky-500/20 dark:bg-sky-500/10'
                  : 'border-black/[0.06] bg-white dark:border-white/10 dark:bg-white/[0.03]'
              }`}
            >
              <div className="mb-3 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-gray-500">
                {card.label}
                <span className="text-gray-400">{card.icon}</span>
              </div>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {loading ? '—' : `$ ${card.value}`}
              </p>
            </div>
          ))}
        </div>

        <div className="mb-8 rounded-md border border-black/[0.06] bg-white p-5 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{balanceLabels.rechargeAmount}</h3>
            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              disabled={!finalAmount || finalAmount <= 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {balanceLabels.payNow}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {PRESETS.map(v => (
              <button
                key={v}
                type="button"
                onClick={() => { setAmount(v); setCustom('') }}
                className={`rounded-md border px-2 py-2 text-sm font-medium ${
                  !custom && amount === v
                    ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300'
                    : 'border-black/[0.08] text-gray-700 dark:border-white/10 dark:text-gray-200'
                }`}
              >
                ${v}
              </button>
            ))}
          </div>
          <div className="mt-3">
            <input
              type="number"
              min={1}
              step={1}
              placeholder={balanceLabels.customAmount}
              value={custom}
              onChange={e => setCustom(e.target.value)}
              className="w-full rounded-md border border-black/[0.08] bg-transparent px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-white/10"
            />
          </div>
        </div>

        <div>
          <h3 className="mb-3 text-sm font-semibold text-gray-900 dark:text-white">{balanceLabels.expenseHistory}</h3>
          {billLoading && list.length === 0 ? (
            <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
          ) : list.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-black/10 py-12 text-gray-400 dark:border-white/10">
              <Inbox className="h-5 w-5" />
              <p className="text-sm">{balanceLabels.empty}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {list.map(item => (
                <div key={item.id} className="flex items-center justify-between rounded-md border border-black/[0.06] bg-white px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
                  <div>
                    <p className="text-sm font-medium text-gray-800 dark:text-gray-100">{item.introduce || balanceLabels.defaultExpense}</p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                      {item.createdAt ? new Date(item.createdAt).toLocaleString('zh-CN') : ''}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-red-500">- ${money(item.amount)}</p>
                </div>
              ))}
              {hasMore ? (
                <button
                  type="button"
                  onClick={() => void loadMore(true)}
                  disabled={billLoading}
                  className="w-full py-3 text-xs text-gray-400 hover:text-gray-600"
                >
                  {billLoading ? balanceLabels.loading : balanceLabels.loadMore}
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <WalletCheckout
        open={checkoutOpen}
        amount={finalAmount}
        introduce={balanceLabels.checkout.introduce}
        copy={{
          title: balanceLabels.checkout.title,
          amountDue: balanceLabels.checkout.amountDue,
          paidTitle: balanceLabels.checkout.paidTitle,
          paidDesc: balanceLabels.checkout.paidDesc,
          confirm: balanceLabels.checkout.confirm,
          channels: {
            alipay: balanceLabels.checkout.channels.alipay,
            wechat: balanceLabels.checkout.channels.wechat,
            stripe: balanceLabels.checkout.channels.stripe,
            paypal: balanceLabels.checkout.channels.paypal,
            manual: balanceLabels.checkout.channels.manual,
          },
        }}
        onClose={() => setCheckoutOpen(false)}
        onPaid={() => {
          void loadStats()
          nextCursor.current = null
          void loadMore(false)
        }}
      />
    </div>
  )
}
