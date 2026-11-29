export type PaymentChannelId = 'alipay' | 'wechat' | 'stripe' | 'paypal' | 'manual'

/** Wallet financial summary returned by /www/wallet/queryStats. */
export interface WalletStats {
  balance: number | string | null
  totalDepositAmount: number | string | null
  totalExpenseAmount: number | string | null
}

/** Wallet top-up order information returned by the public API. */
export interface WalletDepositInfo {
  id: number | null
  userId: number | null
  channel: string | null
  orderNo: string | null
  tradeNo: string | null
  amount: number | string | null
  status: string | null
  introduce: string | null
  payUrl?: string | null
  qrCode?: string | null
  createdAt: number | null
}

/** Wallet expense transaction returned by the public API. */
export interface WalletExpenseInfo {
  id: number | null
  userId: number | null
  type: string | null
  amount: number | string | null
  balanceBefore: number | string | null
  balanceAfter: number | string | null
  introduce: string | null
  createdAt: number | null
}
