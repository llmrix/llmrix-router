const USER_ID_KEY     = 'userId'
const LEGACY_USER_ID_KEY = 'agent_user_id'
const ACCESS_TOKEN_KEY = 'orion_access_token'

export function setAccessSession(accessToken: string, userId: number): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  sessionStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  // 同时保留 userId 供本地展示（不用于鉴权）
  localStorage.setItem(USER_ID_KEY, String(userId))
  sessionStorage.setItem(USER_ID_KEY, String(userId))
}

export function getAccessToken(): string | null {
  return sessionStorage.getItem(ACCESS_TOKEN_KEY) ?? localStorage.getItem(ACCESS_TOKEN_KEY)
}

export function clearAccessSession(): void {
  localStorage.removeItem(USER_ID_KEY)
  sessionStorage.removeItem(USER_ID_KEY)
  localStorage.removeItem(LEGACY_USER_ID_KEY)
  sessionStorage.removeItem(LEGACY_USER_ID_KEY)
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  sessionStorage.removeItem(ACCESS_TOKEN_KEY)
}

function authorizationHeaders(): Record<string, string> {
  const accessToken = getAccessToken()
  return {
    'Content-Type': 'application/json',
    ...(accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {}),
  }
}

/** 用于 FormData/文件上传，不设 Content-Type（让浏览器自动设置 multipart boundary） */
export function uploadHeaders(): Record<string, string> {
  const accessToken = getAccessToken()
  return accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {}
}

async function fetchJson(method: string, url: string, body?: unknown): Promise<any> {
  const res = await fetch(url, {
    method,
    headers: authorizationHeaders(),
    body:    body !== undefined ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  const businessFailed = typeof json.code === 'number' && json.code !== 0
  if (!res.ok || businessFailed) {
    if (res.status === 401 && window.location.pathname !== '/login') {
      clearAccessSession()
      window.dispatchEvent(new CustomEvent('auth:expired'))
    }
    const msg = json.message ?? json.detail ?? `Request failed: ${res.status}`
    throw new Error(typeof msg === 'object' ? JSON.stringify(msg) : msg)
  }
  return json
}

/** 返回 data 字段（后端统一包装 { data: T } 时使用） */
export async function apiPost<T>(url: string, body?: unknown): Promise<T> {
  const json = await fetchJson('POST', url, body)
  return json.data as T
}

type QueryParams = Record<string, string | number | boolean | null | undefined>

function buildUrl(url: string, params?: QueryParams): string {
  if (!params) return url
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v != null) q.set(k, String(v))
  }
  const qs = q.toString()
  return qs ? `${url}?${qs}` : url
}

export async function apiGet<T>(url: string, params?: QueryParams): Promise<T> {
  const json = await fetchJson('GET', buildUrl(url, params))
  return json.data as T
}
