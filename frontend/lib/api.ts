import type {
  User, Account, RecurringExpense, InstallmentPurchase,
  SavingsGoal, MonthlyIncome, ProjectionResponse, SimulationResponse,
  Expense, CreditPayment, Income, Task, Subtask, Note, UserList, SharedUser,
  CategoriesResponse, CustomCategory, Person, PendingDebt, PersonPayment, Closing, UserSettings,
  Connection,
} from './types'

const BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000/api/v1'

function token(): string {
  if (typeof window === 'undefined') return ''
  return localStorage.getItem('token') ?? ''
}

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token()}`,
      ...options?.headers,
    },
  })
  if (res.status === 401) {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token')
      window.location.href = '/login'
    }
    throw new Error('No autorizado')
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail ?? `Error ${res.status}`)
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

// ── Auth ────────────────────────────────────────────────────────────────────

export async function login(email: string, password: string): Promise<{ access_token: string }> {
  const form = new FormData()
  form.append('username', email)
  form.append('password', password)
  const res = await fetch(`${BASE}/auth/login`, { method: 'POST', body: form })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail ?? 'Error al iniciar sesión')
  }
  return res.json()
}

export async function register(email: string, password: string, fullName: string): Promise<User> {
  return req('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, full_name: fullName }),
  })
}

export async function getMe(): Promise<User> {
  return req('/auth/me')
}

// ── Accounts ─────────────────────────────────────────────────────────────────

export async function getAccounts(): Promise<Account[]> {
  return req('/accounts/')
}
export async function createAccount(data: Omit<Account, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'available_credit'>): Promise<Account> {
  return req('/accounts/', { method: 'POST', body: JSON.stringify(data) })
}
export async function updateAccount(id: string, data: Partial<Account>): Promise<Account> {
  return req(`/accounts/${id}`, { method: 'PUT', body: JSON.stringify(data) })
}
export async function deleteAccount(id: string): Promise<void> {
  return req(`/accounts/${id}`, { method: 'DELETE' })
}
export async function payCardMonth(id: string, body: { new_balance_used: number }): Promise<Account> {
  return req(`/accounts/${id}/pay-month`, { method: 'POST', body: JSON.stringify(body) })
}
export async function liquidateCard(id: string): Promise<Account> {
  return req(`/accounts/${id}/liquidate`, { method: 'POST' })
}

export async function transferBetweenAccounts(data: {
  from_account_id: string
  to_account_id: string
  amount: number
  description?: string
}): Promise<Account[]> {
  return req('/accounts/transfer', { method: 'POST', body: JSON.stringify(data) })
}

// ── Recurring Expenses ───────────────────────────────────────────────────────

export async function getRecurringExpenses(): Promise<RecurringExpense[]> {
  return req('/recurring-expenses/')
}
export async function createRecurringExpense(data: Omit<RecurringExpense, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'shares' | 'total_amount'> & { shares?: { person_id: string; amount: number }[] }): Promise<RecurringExpense> {
  return req('/recurring-expenses/', { method: 'POST', body: JSON.stringify(data) })
}
export async function updateRecurringExpense(id: string, data: Partial<Omit<RecurringExpense, 'shares'>> & { shares?: { person_id: string; amount: number }[] }): Promise<RecurringExpense> {
  return req(`/recurring-expenses/${id}`, { method: 'PUT', body: JSON.stringify(data) })
}
export async function deleteRecurringExpense(id: string): Promise<void> {
  return req(`/recurring-expenses/${id}`, { method: 'DELETE' })
}

// ── Installment Purchases ────────────────────────────────────────────────────

export async function getInstallmentPurchases(): Promise<InstallmentPurchase[]> {
  return req('/installment-purchases/')
}
export async function createInstallmentPurchase(data: Omit<InstallmentPurchase, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'paid_month' | 'paid_year' | 'shares' | 'total_monthly'> & { is_new_charge?: boolean; shares?: { person_id: string; monthly_amount: number }[] }): Promise<InstallmentPurchase> {
  return req('/installment-purchases/', { method: 'POST', body: JSON.stringify(data) })
}
export async function updateInstallmentPurchase(id: string, data: Partial<Omit<InstallmentPurchase, 'shares'>> & { shares?: { person_id: string; monthly_amount: number }[] }): Promise<InstallmentPurchase> {
  return req(`/installment-purchases/${id}`, { method: 'PUT', body: JSON.stringify(data) })
}
export async function deleteInstallmentPurchase(id: string): Promise<void> {
  return req(`/installment-purchases/${id}`, { method: 'DELETE' })
}
export async function markMsiPaid(id: string): Promise<InstallmentPurchase> {
  return req(`/installment-purchases/${id}/mark-paid`, { method: 'POST' })
}
export async function liquidateMsi(id: string): Promise<InstallmentPurchase> {
  return req(`/installment-purchases/${id}/liquidate`, { method: 'POST' })
}

// ── Savings Goals ─────────────────────────────────────────────────────────────

export async function getSavingsGoals(): Promise<SavingsGoal[]> {
  return req('/savings-goals/')
}
export async function createSavingsGoal(data: Omit<SavingsGoal, 'id' | 'user_id' | 'estimated_completion_date' | 'created_at' | 'updated_at' | 'contributed_month' | 'contributed_year' | 'last_contribution_amount'>): Promise<SavingsGoal> {
  return req('/savings-goals/', { method: 'POST', body: JSON.stringify(data) })
}
export async function updateSavingsGoal(id: string, data: Partial<SavingsGoal>): Promise<SavingsGoal> {
  return req(`/savings-goals/${id}`, { method: 'PUT', body: JSON.stringify(data) })
}
export async function deleteSavingsGoal(id: string): Promise<void> {
  return req(`/savings-goals/${id}`, { method: 'DELETE' })
}
export async function contributeGoal(id: string, amount: number): Promise<SavingsGoal> {
  return req(`/savings-goals/${id}/contribute`, { method: 'POST', body: JSON.stringify({ amount }) })
}

// ── Settings ──────────────────────────────────────────────────────────────────

export async function getSettings(): Promise<UserSettings> {
  return req('/settings/')
}
export async function updateSettings(data: Partial<UserSettings>): Promise<UserSettings> {
  return req('/settings/', { method: 'PUT', body: JSON.stringify(data) })
}

// ── Monthly Income ────────────────────────────────────────────────────────────

export async function getMonthlyIncome(): Promise<MonthlyIncome> {
  return req('/monthly-income/')
}
export async function setMonthlyIncome(amount: number, cycle_start_day = 1, account_id?: string | null): Promise<MonthlyIncome> {
  return req('/monthly-income/', { method: 'PUT', body: JSON.stringify({ amount, cycle_start_day, account_id: account_id || null }) })
}

// ── Projection ────────────────────────────────────────────────────────────────

export async function getProjection(months = 12): Promise<ProjectionResponse> {
  return req(`/projection/?months=${months}`)
}
export async function simulateProjection(data: {
  name: string
  total_amount: number
  monthly_amount: number
  total_installments: number
  start_date: string
}, months = 12): Promise<SimulationResponse> {
  return req(`/projection/simulate?months=${months}`, { method: 'POST', body: JSON.stringify(data) })
}

// ── Expenses ──────────────────────────────────────────────────────────────────

export async function getExpenses(): Promise<Expense[]> {
  return req('/expenses/')
}
export async function createExpense(data: {
  account_id?: string
  name: string
  amount: number
  date: string
  payment_method: 'cash' | 'debit' | 'credit' | 'savings'
  category?: string
  // `amount` is your part; the rest of the charge is split among these people
  shares?: { person_id: string; amount: number }[]
}): Promise<Expense> {
  return req('/expenses/', { method: 'POST', body: JSON.stringify(data) })
}
export async function updateExpense(id: string, data: {
  account_id?: string
  name?: string
  amount?: number
  date?: string
  payment_method?: 'cash' | 'debit' | 'credit' | 'savings'
  category?: string | null
  // Omit to keep the current split; a list (even empty) replaces it
  shares?: { person_id: string; amount: number }[]
}): Promise<Expense> {
  return req(`/expenses/${id}`, { method: 'PUT', body: JSON.stringify(data) })
}
export async function deleteExpense(id: string): Promise<void> {
  return req(`/expenses/${id}`, { method: 'DELETE' })
}

// ── Credit Payments ───────────────────────────────────────────────────────────

export async function getCreditPayments(): Promise<CreditPayment[]> {
  return req('/credit-payments/')
}
export async function createCreditPayment(data: {
  account_id: string
  amount_paid: number
  payment_date: string
  statement_month: number
  statement_year: number
}): Promise<CreditPayment> {
  return req('/credit-payments/', { method: 'POST', body: JSON.stringify(data) })
}

// ── Incomes ───────────────────────────────────────────────────────────────────

export async function getIncomes(): Promise<Income[]> {
  return req('/incomes/')
}
export async function createIncome(data: {
  description: string
  amount: number
  date: string
  category?: string
  account_id?: string | null
}): Promise<Income> {
  return req('/incomes/', { method: 'POST', body: JSON.stringify(data) })
}
export async function updateIncome(id: string, data: {
  description?: string
  amount?: number
  date?: string
  category?: string | null
  account_id?: string | null
}): Promise<Income> {
  return req(`/incomes/${id}`, { method: 'PATCH', body: JSON.stringify(data) })
}
export async function deleteIncome(id: string): Promise<void> {
  return req(`/incomes/${id}`, { method: 'DELETE' })
}

// ── Push Notifications ────────────────────────────────────────────────────────

export async function getPushVapidKey(): Promise<string> {
  const res = await req<{ public_key: string }>('/push/vapid-public-key')
  return res.public_key
}
export async function registerPushSubscription(data: { endpoint: string; p256dh: string; auth: string }): Promise<void> {
  return req('/push/subscribe', { method: 'POST', body: JSON.stringify(data) })
}
export async function removePushSubscription(data: { endpoint: string; p256dh: string; auth: string }): Promise<void> {
  return req('/push/unsubscribe', { method: 'DELETE', body: JSON.stringify(data) })
}
export async function testPushNotification(): Promise<{ total: number; delivered: number; dead_removed: number; detail: { endpoint_tail: string; delivered: boolean }[] }> {
  return req('/push/test', { method: 'POST' })
}
export async function debugPushSubscriptions(): Promise<{ subscription_count: number; vapid_private_configured: boolean; vapid_public_configured: boolean; vapid_public_key_tail: string | null; vapid_contact: string; subscriptions: { id: string; endpoint_tail: string; created_at: string }[] }> {
  return req('/push/debug')
}

// ── Tasks ─────────────────────────────────────────────────────────────────────

export async function getTasks(params: { is_event?: boolean; label?: string; search?: string } = {}): Promise<Task[]> {
  const qs = new URLSearchParams()
  if (params.is_event !== undefined) qs.set('is_event', String(params.is_event))
  if (params.label) qs.set('label', params.label)
  if (params.search) qs.set('search', params.search)
  return req(`/tasks/?${qs}`)
}

export async function getTask(id: string): Promise<Task> {
  return req(`/tasks/${id}`)
}

export async function createTask(data: {
  title: string
  notes?: string | null
  label?: string | null
  is_event?: boolean
  due_date?: string | null
  due_time?: string | null
  end_date?: string | null
  end_time?: string | null
  location?: string | null
  is_starred?: boolean
  recurrence?: string | null
  reminder_at?: string | null
  remind_day_before?: boolean
}): Promise<Task> {
  return req('/tasks/', { method: 'POST', body: JSON.stringify(data) })
}

export async function updateTask(id: string, data: Partial<{
  title: string
  notes: string | null
  label: string | null
  is_event: boolean
  due_date: string | null
  due_time: string | null
  end_date: string | null
  end_time: string | null
  location: string | null
  is_starred: boolean
  is_completed: boolean
  recurrence: string | null
  reminder_at: string | null
  remind_day_before: boolean
}>): Promise<Task> {
  return req(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(data) })
}

export async function deleteTask(id: string): Promise<void> {
  return req(`/tasks/${id}`, { method: 'DELETE' })
}

export async function toggleTaskComplete(id: string): Promise<Task> {
  return req(`/tasks/${id}/complete`, { method: 'POST' })
}

export async function createSubtask(taskId: string, title: string): Promise<Subtask> {
  return req(`/tasks/${taskId}/subtasks`, { method: 'POST', body: JSON.stringify({ title }) })
}

export async function updateSubtask(taskId: string, subtaskId: string, data: { title?: string; is_completed?: boolean }): Promise<Subtask> {
  return req(`/tasks/${taskId}/subtasks/${subtaskId}`, { method: 'PUT', body: JSON.stringify(data) })
}

export async function deleteSubtask(taskId: string, subtaskId: string): Promise<void> {
  return req(`/tasks/${taskId}/subtasks/${subtaskId}`, { method: 'DELETE' })
}

// ── Notes ─────────────────────────────────────────────────────────────────────

export async function getNotes(params: { label?: string; search?: string } = {}): Promise<Note[]> {
  const qs = new URLSearchParams()
  if (params.label) qs.set('label', params.label)
  if (params.search) qs.set('search', params.search)
  return req(`/notes/?${qs}`)
}

export async function createNote(data: {
  title: string
  content?: string | null
  label?: string | null
  color?: string
  is_pinned?: boolean
}): Promise<Note> {
  return req('/notes/', { method: 'POST', body: JSON.stringify(data) })
}

export async function updateNote(id: string, data: Partial<{
  title: string
  content: string | null
  label: string | null
  color: string
  is_pinned: boolean
}>): Promise<Note> {
  return req(`/notes/${id}`, { method: 'PUT', body: JSON.stringify(data) })
}

export async function deleteNote(id: string): Promise<void> {
  return req(`/notes/${id}`, { method: 'DELETE' })
}

export async function toggleNotePin(id: string): Promise<Note> {
  return req(`/notes/${id}/toggle-pin`, { method: 'POST' })
}

// ── Lists ─────────────────────────────────────────────────────────────────────

export async function getLists(): Promise<UserList[]> {
  return req('/lists/')
}

export async function createList(data: { name: string; emoji: string }): Promise<UserList> {
  return req('/lists/', { method: 'POST', body: JSON.stringify(data) })
}

export async function updateList(id: string, data: Partial<{ name: string; emoji: string }>): Promise<UserList> {
  return req(`/lists/${id}`, { method: 'PUT', body: JSON.stringify(data) })
}

export async function deleteList(id: string): Promise<void> {
  return req(`/lists/${id}`, { method: 'DELETE' })
}

export async function addListItem(listId: string, text: string): Promise<UserList> {
  return req(`/lists/${listId}/items`, { method: 'POST', body: JSON.stringify({ text }) })
}

export async function updateListItem(listId: string, itemId: string, data: Partial<{ text: string; is_done: boolean }>): Promise<UserList> {
  return req(`/lists/${listId}/items/${itemId}`, { method: 'PUT', body: JSON.stringify(data) })
}

export async function deleteListItem(listId: string, itemId: string): Promise<UserList> {
  return req(`/lists/${listId}/items/${itemId}`, { method: 'DELETE' })
}

export async function clearCompletedListItems(listId: string): Promise<UserList> {
  return req(`/lists/${listId}/clear-completed`, { method: 'POST' })
}

// ── Sharing ───────────────────────────────────────────────────────────────────

export type ShareableType = 'task' | 'list' | 'note'

export async function lookupUser(email: string): Promise<SharedUser> {
  return req('/shares/lookup', { method: 'POST', body: JSON.stringify({ email }) })
}

export async function shareResource(type: ShareableType, id: string, email: string): Promise<{ shared_with: SharedUser[] }> {
  return req('/shares/', { method: 'POST', body: JSON.stringify({ resource_type: type, resource_id: id, email }) })
}

export async function unshareResource(type: ShareableType, id: string, userId: string): Promise<{ shared_with: SharedUser[] }> {
  return req(`/shares/${type}/${id}/${userId}`, { method: 'DELETE' })
}

export async function getContacts(): Promise<SharedUser[]> {
  return req('/contacts/')
}

// ── Habits ────────────────────────────────────────────────────────────────────

export async function getHabits(weekStart: string): Promise<import('./types').Habit[]> {
  return req(`/habits/?week_start=${weekStart}`)
}

export async function createHabit(data: { name: string; color?: string; days?: number[] }): Promise<import('./types').Habit> {
  return req('/habits/', { method: 'POST', body: JSON.stringify(data) })
}

export async function updateHabit(id: string, weekStart: string, data: Partial<{ name: string; days: number[] }>): Promise<import('./types').Habit> {
  return req(`/habits/${id}?week_start=${weekStart}`, { method: 'PUT', body: JSON.stringify(data) })
}

export async function deleteHabit(id: string): Promise<void> {
  return req(`/habits/${id}`, { method: 'DELETE' })
}

export async function toggleHabitLog(id: string, date: string): Promise<void> {
  return req(`/habits/${id}/toggle`, { method: 'POST', body: JSON.stringify({ date }) })
}

// ── Categories ────────────────────────────────────────────────────────────────

export async function getCategories(): Promise<CategoriesResponse> {
  return req('/categories/')
}

export async function createCategory(name: string): Promise<CustomCategory> {
  return req('/categories/', { method: 'POST', body: JSON.stringify({ name }) })
}

export async function deleteCategory(id: string): Promise<void> {
  return req(`/categories/${id}`, { method: 'DELETE' })
}

// ── Statistics & weekly summary ──────────────────────────────────────────────

export async function getStats(): Promise<import('./types').Stats> {
  return req('/stats/')
}

export async function getDigestSettings(): Promise<import('./types').DigestSettings> {
  return req('/digest/settings')
}

export async function updateDigestSettings(data: import('./types').DigestSettings): Promise<import('./types').DigestSettings> {
  return req('/digest/settings', { method: 'PUT', body: JSON.stringify(data) })
}

export async function getDigestSummary(kind: 'sunday' | 'friday'): Promise<{ title: string; lines: string[] }> {
  return req(`/digest/preview?kind=${kind}`)
}

export async function sendDigestTest(kind: 'sunday' | 'friday'): Promise<{ title: string; body: string; sent: number }> {
  return req(`/digest/test?kind=${kind}`, { method: 'POST' })
}

// ── People, cobros & cierre ──────────────────────────────────────────────────

export async function getPeople(): Promise<Person[]> {
  return req('/people/')
}

export async function createPerson(name: string): Promise<Person> {
  return req('/people/', { method: 'POST', body: JSON.stringify({ name }) })
}

export async function deletePerson(id: string): Promise<void> {
  return req(`/people/${id}`, { method: 'DELETE' })
}

export async function getPendingDebts(personId: string): Promise<PendingDebt[]> {
  return req(`/people/${personId}/pending`)
}

export async function createPersonPayment(
  personId: string,
  data: { amount: number; date: string; account_id?: string | null; debt_ids?: string[]; note?: string },
): Promise<PersonPayment> {
  return req(`/people/${personId}/payments`, { method: 'POST', body: JSON.stringify(data) })
}

export async function getClosing(month?: number, year?: number): Promise<Closing> {
  const q = month && year ? `?month=${month}&year=${year}` : ''
  return req(`/closing/${q}`)
}

export async function setStatementCheck(data: { account_id: string; month: number; year: number; real_total: number | null }): Promise<void> {
  return req('/closing/check', { method: 'PUT', body: JSON.stringify(data) })
}

// ── Assistant ───────────────────────────────────────────────────────────────

export interface AssistantAction { type: string; args: Record<string, unknown>; title: string; lines: string[] }
export interface AssistantReply { reply: string; actions: AssistantAction[]; notes: string[] }

export async function assistantMessage(text: string, history: { role: 'user' | 'assistant'; text: string }[]): Promise<AssistantReply> {
  return req('/assistant/message', { method: 'POST', body: JSON.stringify({ text, history }) })
}
export async function assistantConfirm(actions: AssistantAction[]): Promise<{ done: { text: string; href: string | null; undo?: Record<string, unknown> | null }[]; failed: string[] }> {
  return req('/assistant/confirm', { method: 'POST', body: JSON.stringify({ actions }) })
}
export async function assistantUndo(undo: Record<string, unknown>): Promise<{ text: string }> {
  return req('/assistant/undo', { method: 'POST', body: JSON.stringify({ undo }) })
}
export async function assistantUsage(): Promise<{ spent_usd: number; limit_usd: number; calls: number; available: boolean }> {
  return req('/assistant/usage')
}

// Apps connected to the MCP connector (Claude widgets)
export async function getConnections(): Promise<Connection[]> {
  return req('/connections/')
}

export async function revokeConnection(id: string): Promise<void> {
  await req(`/connections/${id}`, { method: 'DELETE' })
}

