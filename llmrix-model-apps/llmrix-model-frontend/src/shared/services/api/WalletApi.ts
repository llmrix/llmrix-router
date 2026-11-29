import type { PaymentChannelId, WalletDepositInfo, WalletExpenseInfo, WalletStats } from '../types/WalletTypes'
import { apiPost } from './_base'

const WALLET_BASE = '/api/www/wallet'

export async function fetchWalletStats(): Promise<WalletStats> {
  return apiPost<WalletStats>(`${WALLET_BASE}/queryStats`)
}

export async function fetchWalletExpenses(params: {
  lastId?: number
  size?: number
  type?: string
} = {}): Promise<WalletExpenseInfo[]> {
  return apiPost<WalletExpenseInfo[]>(`${WALLET_BASE}/expense/queryList`, params)
}

export async function createWalletDeposit(params: {
  amount: number
  channel: PaymentChannelId
  introduce?: string
}): Promise<WalletDepositInfo> {
  return apiPost<WalletDepositInfo>(`${WALLET_BASE}/deposit/create`, params)
}
