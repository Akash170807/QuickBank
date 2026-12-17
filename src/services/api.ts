import type {
  AdminCustomerRow,
  AdminOverview,
  AuditLogEntry,
  BankAccount,
  BankNotification,
  BankTransaction,
  DashboardSummary,
  LoginHistoryEntry,
  RecipientDirectoryItem,
  UserProfile,
} from '../types/banking';

// Keep auth token strictly in memory (never localStorage or sessionStorage)
let authToken: string | null = null;
type NotificationListener = (notif: BankNotification) => void;
const notificationListeners = new Set<NotificationListener>();

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function onImmediateNotification(listener: NotificationListener): () => void {
  notificationListeners.add(listener);
  return () => {
    notificationListeners.delete(listener);
  };
}

function emitImmediateNotification(notif?: BankNotification | null): void {
  if (!notif || typeof notif.id !== 'number') return;
  for (const listener of notificationListeners) {
    listener(notif);
  }
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly errorCode?: string;

  constructor(message: string, status: number, errorCode?: string) {
    super(message);
    this.status = status;
    this.errorCode = errorCode;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || 'Request failed.', res.status, data.errorCode);
  }

  if (data && typeof data === 'object') {
    if ('notification' in data && data.notification) {
      emitImmediateNotification(data.notification as BankNotification);
    }
    if ('latestNotification' in data && data.latestNotification) {
      emitImmediateNotification(data.latestNotification as BankNotification);
    }
  }

  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: UserProfile; account: BankAccount; latestNotification?: BankNotification }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    address: string;
    accountType: 'CHECKING' | 'SAVINGS';
  }) =>
    request<{ token: string; user: UserProfile; account: BankAccount; latestNotification?: BankNotification }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  forgotPassword: (email: string) =>
    request<{ message: string; simulationCode: string | null }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (email: string, code: string, newPassword: string) =>
    request<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code, newPassword }),
    }),

  logout: () => request<{ message: string }>('/api/auth/logout', { method: 'POST' }),

  getSummary: () => request<DashboardSummary>('/api/accounts/summary'),

  lookupAccount: (accountNumber: string) =>
    request<{
      accountNumber: string;
      accountType: string;
      status: string;
      recipientName: string;
      isSelf: boolean;
    }>(`/api/accounts/lookup?accountNumber=${encodeURIComponent(accountNumber)}`),

  getRecipientDirectory: () =>
    request<{ recipients: RecipientDirectoryItem[] }>('/api/accounts/directory'),

  transferMoney: (payload: { recipientAccountNumber: string; amount: number; description: string }) =>
    request<{
      transaction: BankTransaction;
      newBalance: number;
      availableBalance: number;
      dailyTransferred: number;
      notification?: BankNotification;
    }>('/api/transactions/transfer', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  depositMoney: (payload: { amount: number; description: string }) =>
    request<{
      transaction: BankTransaction;
      newBalance: number;
      availableBalance: number;
      notification?: BankNotification;
    }>('/api/transactions/deposit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getTransactions: (params: {
    search?: string;
    type?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
  }) => {
    const q = new URLSearchParams();
    if (params.search) q.set('search', params.search);
    if (params.type && params.type !== 'ALL') q.set('type', params.type);
    if (params.status && params.status !== 'ALL') q.set('status', params.status);
    if (params.fromDate) q.set('fromDate', params.fromDate);
    if (params.toDate) q.set('toDate', params.toDate);
    return request<{ transactions: BankTransaction[]; accountId: number }>(`/api/transactions?${q.toString()}`);
  },

  getNotifications: () =>
    request<{ notifications: BankNotification[]; unreadCount: number }>('/api/notifications'),

  markNotificationRead: (id: number) =>
    request<{ success: boolean }>(`/api/notifications/${id}/read`, { method: 'PATCH' }),

  markAllNotificationsRead: () =>
    request<{ success: boolean }>('/api/notifications/read-all', { method: 'POST' }),

  updateProfile: (payload: {
    fullName: string;
    email?: string;
    phone: string;
    address: string;
    avatarUrl?: string;
    dailyLimit?: number;
  }) =>
    request<{ user: UserProfile; account: BankAccount | null; notification?: BankNotification | null }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ message: string; notification?: BankNotification }>('/api/profile/password', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getLoginHistory: () => request<{ history: LoginHistoryEntry[] }>('/api/profile/login-history'),

  // Admin APIs
  getAdminOverview: () => request<AdminOverview>('/api/admin/overview'),

  getAdminCustomers: (search = '') =>
    request<{ customers: AdminCustomerRow[] }>(`/api/admin/customers?search=${encodeURIComponent(search)}`),

  createAdminCustomer: (payload: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    address: string;
    accountType: 'CHECKING' | 'SAVINGS';
    openingBalance: number;
    dailyLimit: number;
    avatarUrl?: string;
  }) =>
    request<{ customer: AdminCustomerRow; notification?: BankNotification }>('/api/admin/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdminCustomer: (
    userId: number,
    payload: {
      fullName: string;
      email?: string;
      phone: string;
      address: string;
      dailyLimit: number;
      avatarUrl?: string;
    }
  ) =>
    request<{ customer: AdminCustomerRow; notification?: BankNotification }>(`/api/admin/customers/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getAdminTransactions: (params: { search?: string; type?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (params.search) q.set('search', params.search);
    if (params.type && params.type !== 'ALL') q.set('type', params.type);
    if (params.status && params.status !== 'ALL') q.set('status', params.status);
    return request<{ transactions: BankTransaction[] }>(`/api/admin/transactions?${q.toString()}`);
  },

  setAccountStatus: (accountId: number, status: 'ACTIVE' | 'FROZEN') =>
    request<{ accountId: number; status: 'ACTIVE' | 'FROZEN' }>(`/api/admin/accounts/${accountId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  getAdminLogs: () =>
    request<{ auditLogs: AuditLogEntry[]; loginLogs: LoginHistoryEntry[] }>('/api/admin/logs'),
};
