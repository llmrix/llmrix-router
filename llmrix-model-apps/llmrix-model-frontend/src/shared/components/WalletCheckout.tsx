import { useState } from 'react'
import { CheckCircle2, Loader2, Wallet, X } from 'lucide-react'
import { createWalletDeposit } from '../services/api/WalletApi'
import type { PaymentChannelId } from '../services/types/WalletTypes'

interface WalletCheckoutProps {
  open: boolean
  amount: number
  introduce: string
  copy: {
    title: string
    amountDue: string
    paidTitle: string
    paidDesc: string
    confirm: string
    channels: Record<'alipay' | 'wechat' | 'stripe' | 'paypal' | 'manual', string>
  }
  onClose: () => void
  onPaid: () => void
}

const CHANNELS: Array<'alipay' | 'wechat' | 'stripe' | 'paypal' | 'manual'> = [
  'manual',
  'alipay',
  'wechat',
  'stripe',
  'paypal',
]

export function WalletCheckout({
  open,
  amount,
  introduce,
  copy,
  onClose,
  onPaid,
}: WalletCheckoutProps) {
  const [channel, setChannel] = useState<PaymentChannelId>('manual')
  const [submitting, setSubmitting] = useState(false)
  const [paid, setPaid] = useState(false)
  const [error, setError] = useState('')

  if (!open) return null

  const handleConfirm = async () => {
    setSubmitting(true)
    setError('')
    try {
      await createWalletDeposit({ amount, channel, introduce })
      setPaid(true)
      onPaid()
      setTimeout(() => {
        setPaid(false)
        onClose()
      }, 900)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Recharge failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-md border border-black/[0.08] bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-gray-900">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-sky-500" />
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">{copy.title}</h3>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <X className="h-4 w-4" />
          </button>
        </div>

        {paid ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-500" />
            <p className="text-base font-semibold text-gray-900 dark:text-white">{copy.paidTitle}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">{copy.paidDesc}</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-md bg-gray-50 p-3 text-center dark:bg-white/[0.04]">
              <p className="text-xs text-gray-500 dark:text-gray-400">{copy.amountDue}</p>
              <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">$ {amount.toFixed(2)}</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {CHANNELS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannel(ch)}
                  className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                    channel === ch
                      ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                      : 'border-black/[0.08] text-gray-600 hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/5'
                  }`}
                >
                  {copy.channels[ch]}
                </button>
              ))}
            </div>

            {error ? <p className="text-xs text-red-500">{error}</p> : null}

            <button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {copy.confirm}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
