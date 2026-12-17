export type UserRole = 'CUSTOMER' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED';
export type TransactionType = 'TRANSFER' | 'DEPOSIT' | 'WITHDRAWAL';
export type TransactionStatus = 'SUCCESS' | 'PENDING' | 'FAILED';
export type NotificationType = 'CREDIT' | 'DEBIT' | 'ALERT' | 'SECURITY' | 'SYSTEM';

export interface UserProfile {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  role: UserRole;
  avatar_url: string;
  status: string;
  created_at: string;
}

export interface BankAccount {
  id: number;
  user_id: number;
  account_number: string;
  account_type: 'CHECKING' | 'SAVINGS' | 'OPERATIONS';
  balance: number;
  available_balance: number;
  daily_limit: number;
  daily_transferred: number;
  last_transfer_date: string;
  currency: string;
  status: AccountStatus;
  created_at: string;
}

export interface BankTransaction {
  id: number;
  transaction_ref: string;
  sender_account_id: number | null;
  receiver_account_id: number | null;
  sender_account_number: string;
  receiver_account_number: string;
  amount: number;
  type: TransactionType;
  status: TransactionStatus;
  description: string;
  failure_reason: string;
  created_at: string;
}

export interface BankNotification {
  id: number;
  user_id: number;
  title: string;
  message: string;
  type: NotificationType;
  is_read: number;
  reference_id: string;
  created_at: string;
}

export interface LoginHistoryEntry {
  id: number;
  ip_address: string;
  device_info: string;
  status: 'SUCCESS' | 'FAILED';
  created_at: string;
  full_name?: string;
  email?: string;
  role?: UserRole;
}

export interface AuditLogEntry {
  id: number;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string;
  details: string;
  created_at: string;
}

export interface MonthlyChartPoint {
  month: string;
  received: number;
  sent: number;
}

export interface DashboardSummary {
  user: UserProfile;
  account: BankAccount;
  metrics: {
    moneyReceived: number;
    moneySent: number;
    unreadNotifications: number;
  };
  monthlyOverview: MonthlyChartPoint[];
  recentTransactions: BankTransaction[];
}

export interface RecipientDirectoryItem {
  account_number: string;
  account_type: string;
  full_name: string;
}

export interface AdminOverview {
  kpis: {
    totalCustomers: number;
    totalTransactions: number;
    totalVolume: number;
    activeAccounts: number;
    frozenAccounts: number;
    failedTransactions: number;
  };
  volumeSeries: Array<{
    month: string;
    volume: number;
    transactions: number;
    failed: number;
  }>;
}

export interface AdminCustomerRow {
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  user_status: string;
  avatar_url?: string;
  created_at: string;
  account_id: number;
  account_number: string;
  account_type: string;
  balance: number;
  available_balance: number;
  daily_limit: number;
  daily_transferred: number;
  account_status: AccountStatus;
}
