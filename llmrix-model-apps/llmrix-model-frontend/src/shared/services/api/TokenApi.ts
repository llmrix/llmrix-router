import { apiGet, apiPost } from './_base'

interface ApiTokenQuotas {
  qps?: number
  dailyCalls?: number
  dailyToken?: number
  monthlyToken?: number
}

export interface ApiTokenInfo {
  id: number
  userId?: number
  name: string
  introduce?: string
  agentId?: number
  token: string
  quotas?: ApiTokenQuotas
  status: 'active' | 'inactive' | string
  createdAt?: number
  updatedAt?: number
}

export function listApiTokens(): Promise<ApiTokenInfo[]> {
  return apiGet<ApiTokenInfo[]>('/api/www/token/list')
}

export function createApiToken(name: string, introduce?: string): Promise<ApiTokenInfo> {
  return apiPost<ApiTokenInfo>('/api/www/token/create', { name, introduce: introduce ?? '' })
}

export function deleteApiTokens(ids: number[]): Promise<void> {
  return apiPost('/api/www/token/delete', { ids })
}

export function toggleApiToken(id: number, status: 'active' | 'inactive'): Promise<boolean> {
  return apiPost<boolean>('/api/www/token/toggle', { ids: [id], status })
}
