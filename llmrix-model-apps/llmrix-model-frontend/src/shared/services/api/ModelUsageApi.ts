import { apiPost } from './_base'

export interface ModelUsageRecord {
  id: number
  userId?: number
  appId?: number
  modelName: string
  threadId?: string
  messageId?: string
  tokensInput?: number
  tokensOutput?: number
  priceInput?: number | string
  priceOutput?: number | string
  status?: string
  latencyMs?: number
  createdAt?: number
}

interface ModelUsageAgg {
  model?: string
  calls?: number
  tokensInput?: number
  tokensOutput?: number
  priceTotal?: number | string
}

interface DailyUsageAgg {
  date?: string
  calls?: number
  tokensInput?: number
  tokensOutput?: number
  priceTotal?: number | string
}

interface TotalUsageAgg {
  calls?: number
  tokensInput?: number
  tokensOutput?: number
  priceTotal?: number | string
}

export interface ModelUsageSummary {
  year: number
  totalUsage?: TotalUsageAgg
  modelUsage?: ModelUsageAgg[]
  dailyUsage?: DailyUsageAgg[]
}

export async function fetchModelUsageList(params: {
  lastId?: number
  size?: number
  modelName?: string
  status?: string
} = {}): Promise<ModelUsageRecord[]> {
  return apiPost<ModelUsageRecord[]>('/api/www/model/usage/list', {
    lastId: params.lastId,
    size: params.size ?? 20,
    modelName: params.modelName,
    status: params.status,
  })
}

export async function fetchModelUsageSummary(year?: number): Promise<ModelUsageSummary> {
  return apiPost<ModelUsageSummary>('/api/www/model/usage/summary', {
    year: year ?? new Date().getFullYear(),
  })
}
