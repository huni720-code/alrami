import axios from 'axios'

// 개발: '/api'(vite 프록시 → localhost:8000). 배포: VITE_API_URL=https://<백엔드>/api
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // /auth/login, /auth/register 요청 실패는 인터셉터에서 처리하지 않음
    const url = err.config?.url ?? ''
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/register')
    if (err.response?.status === 401 && !isAuthEndpoint) {
      localStorage.removeItem('access_token')
      window.location.href = '/start'
    }
    return Promise.reject(err)
  }
)

export default api

// Auth
export const authApi = {
  // 식별자(아이디) = 전화번호(필수). 이메일은 선택.
  register: (data: { phone: string; username: string; email?: string; password: string }) =>
    api.post('/auth/register', data),
  // identifier: 전화번호 또는 이메일 둘 다 허용(백엔드가 '@'로 구분).
  login: (data: { identifier: string; password: string }) =>
    api.post('/auth/login', data),
  forgotPassword: (data: { phone: string }) =>
    api.post<{ message: string }>('/auth/forgot-password', data),
  resetPassword: (data: { phone: string; code: string; new_password: string }) =>
    api.post<{ message: string }>('/auth/reset-password', data),
  guest: () => api.post<{ access_token: string }>('/auth/guest'),
  me: () => api.get<User>('/users/me'),
}

// Types
export interface User {
  id: number
  email: string | null
  username: string
  phone: string | null
  is_active: boolean
  is_admin: boolean
  auth_provider: string
  created_at: string
}

// Admin
export const adminApi = {
  // 크롤링
  triggerCrawl: (target: string) => api.post(`/admin/crawl/${target}`),
  listTasks: () => api.get('/admin/crawl/tasks'),
  getTask: (taskId: number) => api.get(`/admin/crawl/tasks/${taskId}`),
  approveTask: (taskId: number) => api.post(`/admin/crawl/tasks/${taskId}/approve`),
  listCrawlHistory: () => api.get('/admin/crawl/history'),
  getData: (type: 'cards' | 'telecom') => api.get(`/admin/data/${type}`),
  deleteData: (type: string, id: number) => api.delete(`/admin/data/${type}/${id}`),
  // KPI
  getStats: () => api.get('/admin/stats'),
  // 사용자
  listUsers: (params?: { search?: string }) => api.get('/admin/users', { params }),
  updateUser: (id: number, data: { is_active?: boolean; is_admin?: boolean }) =>
    api.patch(`/admin/users/${id}`, data),
  // 알림
  listAllAlarms: () => api.get('/admin/alarms'),
  // 로그
  listLogs: (params?: { action?: string }) => api.get('/admin/logs', { params }),
  // 벤치마크
  calculateBenchmarks: () => api.post('/admin/benchmarks/calculate'),
  saveBenchmarks: (items: BenchmarkItem[]) => api.post('/admin/benchmarks/save', { items }),
  getBenchmarks: () => api.get('/admin/benchmarks'),
  // 시장 벤치마크(대략) — 수동 갱신
  getMarketBenchmarks: () => api.get<MarketBenchmarkAdmin[]>('/admin/benchmarks/market'),
  saveMarketBenchmarks: (items: MarketBenchmarkInput[]) =>
    api.post('/admin/benchmarks/market', { items }),
  // 공개 기준값(방통위 한도·공식 할인율)으로 초안 fetch — 저장 X, 검토 후 적용
  fetchMarketBenchmarksDraft: () =>
    api.post<{ items: MarketBenchmarkInput[]; fetched_month: string }>('/admin/benchmarks/market/fetch'),
}

export interface MarketBenchmark {
  category: string
  reattach_subsidy_approx: number | null
  new_subsidy_approx: number | null
  discount_note: string | null
  source: string | null
  effective_month: string | null
}
export interface MarketBenchmarkAdmin extends MarketBenchmark {
  updated_at: string | null
}
export type MarketBenchmarkInput = MarketBenchmark

// Admin types
export interface AdminStats {
  users_total: number
  users_new_7d: number
  contracts_active: number
  contracts_expiring_30d: number
  alarms_active: number
  cards_count: number
  telecom_count: number
  expenses_total: number
  last_crawl_month: string | null
  push_devices: number
  reminders_sent_30d: number
  switches_total: number
  switches_saving_annual: number
  logs_today: number
}

export interface AdminUser {
  id: number
  email: string
  username: string
  is_active: boolean
  is_admin: boolean
  created_at: string
  expense_count: number
  alarm_count: number
}

export interface AdminAlarm {
  id: number
  title: string
  alarm_time: string
  days_of_week: number[]
  is_active: boolean
  user_id: number
  user_email: string
  username: string
}

export interface AdminLogEntry {
  id: string
  action: string
  target_type: string | null
  target_id: number | null
  detail: Record<string, unknown> | null
  performed_by_email: string
  created_at: string
}

export interface CrawlDiffSummary {
  added: number
  removed: number
  modified: number
}

export interface CrawlHistoryEntry {
  id: number
  target: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  record_count: number | null
  approved: boolean
  diff_summary: CrawlDiffSummary | null
  error_message: string | null
  created_at: string
  completed_at: string | null
  created_by_email: string
}

export interface BenchmarkItem {
  benchmark_type: 'card' | 'telecom'
  label: string
  spending_monthly: number | null
  saving_monthly: number
  saving_annual: number
  best_strategy: Record<string, unknown> | null
}

export interface SavedBenchmark extends BenchmarkItem {
  id: number
  calculated_at: string
}

export const userApi = {
  claim: (data: { phone: string; password: string }) => api.post<User>('/users/me/claim', data),
  updateMe: (data: { phone?: string; username?: string }) => api.patch<User>('/users/me', data),
  changePassword: (data: { current_password: string; new_password: string }) =>
    api.patch('/users/me/password', data),
  deleteMe: () => api.delete('/users/me'),
}

// ── 달력에 적는 항목 (약정·구독·직접 정한 날짜) ──────────────────

export type Kind = 'contract' | 'subscription' | 'etc'
export type Anchor = 'end' | 'pay' | 'promo'

export interface Reminder {
  anchor: Anchor
  days_before: number  // 음수 = 지난 뒤
  at_time: string      // HH:MM, 30분 단위
  is_on: boolean
}

export interface Item {
  id: number
  kind: Kind
  name: string | null
  display_name: string
  memo: string | null
  category: string
  provider: string
  owner_label: string | null
  start_date: string | null
  term_months: number | null
  end_date: string | null
  accuracy: 'estimated' | 'confirmed'
  monthly_fee: number | null
  current_fee: number | null
  pay_cycle: 'monthly' | 'yearly'
  pay_day: number | null
  pay_month: number | null
  next_payment_date: string | null
  next_payment_amount: number | null
  promo_end_date: string | null
  fee_after_promo: number | null
  is_active: boolean
  dday: number | null
  status: '여유' | '점검' | '임박' | '지남' | null
  decision: 'keep' | 'switch' | null
  reminders: Reminder[]
}

export interface ItemInput {
  kind?: Kind
  category?: string
  name?: string | null
  memo?: string | null
  provider?: string | null
  owner_label?: string | null
  start_date?: string | null
  term_months?: number | null
  end_date?: string | null
  accuracy?: 'estimated' | 'confirmed'
  monthly_fee?: number | null
  pay_cycle?: 'monthly' | 'yearly'
  pay_day?: number | null
  pay_month?: number | null
  promo_end_date?: string | null
  fee_after_promo?: number | null
  decision?: 'keep' | 'switch' | null
  reminders?: Reminder[]
}

export interface ProviderInfo {
  provider: string
  short_number: string | null
  center_number: string | null
  app_name: string | null
  check_path: string | null
  category_hint: string | null
}

export const itemApi = {
  list: () => api.get<Item[]>('/contracts'),
  get: (id: number) => api.get<Item>(`/contracts/${id}`),
  create: (data: ItemInput) => api.post<Item>('/contracts', data),
  update: (id: number, data: ItemInput) => api.patch<Item>(`/contracts/${id}`, data),
  remove: (id: number) => api.delete(`/contracts/${id}`),
  renew: (id: number, data: { provider?: string; monthly_fee?: number; start_date: string; term_months: number }) =>
    api.post<{ contract: Item; saving_annual: number | null }>(`/contracts/${id}/renew`, data),
  owners: () => api.get<string[]>('/contracts/owners'),
  estimate: (startDate: string, termMonths: number) =>
    api.get<{ end_date: string; dday: number }>('/contracts/estimate', {
      params: { start_date: startDate, term_months: termMonths },
    }),
  providerInfo: () => api.get<ProviderInfo[]>('/contracts/provider-info'),
  savings: () => api.get<{ switch_count: number; total_saving_annual: number }>('/switch-logs/summary'),
}

export interface CalendarEvent {
  date: string
  type: Anchor
  item_id: number
  kind: Kind
  name: string
  owner: string | null
  category: string
  amount: number | null
  days_left: number
}

export interface MonthView {
  today: string
  year: number
  month: number
  total: number
  remaining: number | null
  after_promo_total: number | null
  undated_count: number
  item_count: number
  owners: string[]
  owner: string | null
  events: CalendarEvent[]
  upcoming: CalendarEvent[]
  holidays: { date: string; name: string }[]
}

export const calendarApi = {
  month: (year: number, month: number, owner?: string | null) =>
    api.get<MonthView>('/calendar', { params: { year, month, ...(owner ? { owner } : {}) } }),
  feed: () => api.get<{ token: string | null }>('/calendar/feed'),
  feedOn: () => api.post<{ token: string }>('/calendar/feed'),
  feedOff: () => api.delete('/calendar/feed'),
}

export const pushApi = {
  status: () => api.get<{ available: boolean; public_key: string | null; device_count: number }>('/push/status'),
  subscribe: (sub: PushSubscriptionJSON) => api.post('/push/subscribe', { endpoint: sub.endpoint, keys: sub.keys }),
  unsubscribe: (endpoint: string) => api.post('/push/unsubscribe', { endpoint }),
  test: () => api.post('/push/test'),
}

export interface Offer {
  key: string
  name: string
  url: string
  description: string
}

export const offerApi = {
  list: (category: string) => api.get<Offer[]>('/offers', { params: { category } }),
}

/** 서버가 준 설명(문장)이 있으면 그대로, 없으면 fallback. 422의 검증 배열도 풀어 준다. */
export function errorText(err: unknown, fallback: string): string {
  if (!axios.isAxiosError(err)) return fallback
  if (!err.response) return '인터넷 연결을 확인해 주세요.'
  const detail = err.response.data?.detail
  if (typeof detail === 'string') return detail
  const msg = Array.isArray(detail) ? detail[0]?.msg : null
  if (typeof msg === 'string' && msg.startsWith('Value error, ')) return msg.slice('Value error, '.length)
  return fallback
}
