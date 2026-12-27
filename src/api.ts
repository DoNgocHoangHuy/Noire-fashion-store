const TOKEN_KEY = 'noire.jwt.v1'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers = new Headers(options.headers || {})
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const res = await fetch(path, { ...options, headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Lỗi máy chủ (${res.status})`)
  }
  return data as T
}

export async function uploadProductImage(file: File): Promise<string> {
  const fd = new FormData()
  fd.append('image', file)
  const data = await apiRequest<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd })
  return data.url
}

export async function uploadReviewImage(file: File): Promise<string> {
  const fd = new FormData()
  fd.append('image', file)
  const data = await apiRequest<{ url: string }>('/api/reviews/upload', { method: 'POST', body: fd })
  return data.url
}

export async function uploadReturnImage(file: File): Promise<string> {
  const fd = new FormData()
  fd.append('image', file)
  const data = await apiRequest<{ url: string }>('/api/returns/upload', { method: 'POST', body: fd })
  return data.url
}

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(Math.round(amount)) + '₫'
}
