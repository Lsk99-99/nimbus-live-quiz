export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? ''

function safe<T>(fn: () => T, fallback: T): T {
  try { return fn() } catch { return fallback }
}

export const adminToken = {
  get: () => safe(() => localStorage.getItem('quiz.admin.token'), null),
  set: (t: string) => safe(() => localStorage.setItem('quiz.admin.token', t), undefined),
  clear: () => safe(() => localStorage.removeItem('quiz.admin.token'), undefined),
}

export const playerToken = {
  get: (code: string) => safe(() => localStorage.getItem('quiz.player.' + code), null),
  set: (code: string, t: string) => safe(() => localStorage.setItem('quiz.player.' + code, t), undefined),
  clear: (code: string) => safe(() => localStorage.removeItem('quiz.player.' + code), undefined),
}

async function request<T>(path: string, init: RequestInit = {}, headers: Record<string, string> = {}): Promise<T> {
  const isForm = init.body instanceof FormData
  let res: Response
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: { ...(init.body && !isForm ? { 'Content-Type': 'application/json' } : {}), ...headers },
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection.')
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  let data: unknown = null
  try { data = text ? JSON.parse(text) : null } catch { /* non-JSON error body */ }
  if (!res.ok) {
    const d = (data ?? {}) as { error?: string; message?: string; errors?: string[] }
    throw new ApiError(res.status, d.error ?? 'ERROR', d.message ?? (res.status === 401 ? 'Please sign in again' : 'Request failed'))
  }
  return data as T
}

export function adminApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const t = adminToken.get()
  return request<T>(path, init, t ? { Authorization: 'Bearer ' + t } : {}).catch((e) => {
    if (e instanceof ApiError && e.status === 401 && !path.endsWith('/login')) {
      adminToken.clear()
      window.location.assign('/admin/login')
    }
    throw e
  })
}

export function playerApi<T>(path: string, code: string, init: RequestInit = {}): Promise<T> {
  return request<T>(path, init, { 'X-Player-Token': playerToken.get(code) ?? '' })
}

export function publicApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  return request<T>(path, init)
}

/** Bank validation returns 400 with a report body; surface that body instead of a generic error. */
export async function uploadBank(path: string, file: File): Promise<{ ok: boolean; count: number; errors: string[] }> {
  const fd = new FormData()
  fd.append('file', file)
  const t = adminToken.get()
  let res: Response
  try {
    res = await fetch(BASE + path, { method: 'POST', body: fd, headers: t ? { Authorization: 'Bearer ' + t } : {} })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server.')
  }
  if (res.status === 401) { adminToken.clear(); window.location.assign('/admin/login') }
  const body = (await res.json().catch(() => null)) as { ok?: boolean; count?: number; errors?: string[]; message?: string } | null
  if (body && Array.isArray(body.errors)) return { ok: !!body.ok, count: body.count ?? 0, errors: body.errors }
  throw new ApiError(res.status, 'UPLOAD', body?.message ?? 'Upload failed')
}
