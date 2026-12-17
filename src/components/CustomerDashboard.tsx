import { useState } from 'react';
import {
  ArrowUpRight,
  ArrowDownLeft,
  Send,
  PlusCircle,
  History,
  UserCheck,
  Bell,
  Copy,
  Check,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type { DashboardSummary } from '../types/banking';
import { formatCurrency, formatDateTime } from '../utils/format';
import { downloadTransactionReceiptPdf } from '../utils/pdf';
import { AccountStatusLabel, TransactionStatusBadge } from './StatusIndicator';

export type CustomerTab = 'dashboard' | 'transfer' | 'transactions' | 'notifications' | 'profile';

interface CustomerDashboardProps {
  summary: DashboardSummary | null;
  loading: boolean;
  darkMode: boolean;
  onNavigate: (tab: CustomerTab) => void;
  onOpenAddMoney: () => void;
}

export function CustomerDashboard({
  summary,
  loading,
  darkMode,
  onNavigate,
  onOpenAddMoney,
}: CustomerDashboardProps) {
  const [copied, setCopied] = useState(false);

  if (loading || !summary) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
        <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  const { user, account, metrics, monthlyOverview, recentTransactions } = summary;
  const dailyPct = account.daily_limit > 0
    ? Math.min(100, Math.round((account.daily_transferred / account.daily_limit) * 100))
    : 0;

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(account.account_number);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  return (
    <div className="space-y-8">
      {/* Welcome & Primary Account Balance Banner */}
      <section className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-2xl bg-slate-900 dark:bg-slate-900 border border-slate-800 text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-cyan-300 font-medium">
                Welcome back, {user.full_name}
              </p>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="font-mono text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
                  {formatCurrency(account.balance, account.currency)}
                </span>
                <span className="text-xs text-slate-400">Total Balance</span>
              </div>
            </div>

            <div className="text-right">
              <div className="text-xs text-slate-400">Account Status</div>
              <div className="mt-1">
                <AccountStatusLabel status={account.status} />
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-5 border-t border-white/10">
            <div>
              <div className="text-xs text-slate-400">Account Number</div>
              <div className="mt-1 flex items-center gap-2">
                <span className="font-mono text-sm font-semibold text-white tabular-nums">
                  {account.account_number}
                </span>
                <button
                  type="button"
                  onClick={handleCopyAccount}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-white/10 transition-colors"
                  aria-label="Copy account number"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400">Available Balance · {account.account_type}</div>
              <div className="mt-1 font-mono text-sm font-semibold text-cyan-300 tabular-nums">
                {formatCurrency(account.available_balance, account.currency)}
              </div>
            </div>
          </div>
        </div>

        {/* Quick Actions Panel */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Quick Actions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Instant transfers, simulated deposits, and account tools
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('transfer')}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 transition-colors whitespace-nowrap"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>Transfer Money</span>
            </button>

            <button
              type="button"
              onClick={onOpenAddMoney}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 text-xs font-semibold hover:border-cyan-600/50 transition-colors whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span>Add Money</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <History className="w-4 h-4 shrink-0" />
              <span>Transactions</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>Edit Profile</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="w-full flex items-center justify-between py-2.5 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-cyan-500/40 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span>Notification Center</span>
            </span>
            <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums">
              {metrics.unreadNotifications} unread
            </span>
          </button>
        </div>
      </section>

      {/* Financial Flow Metrics */}
      <section className="grid sm:grid-cols-3 gap-5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Money Received</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(metrics.moneyReceived)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Cumulative settled inflows
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Money Sent</span>
            <ArrowUpRight className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(metrics.moneySent)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Cumulative outgoing transfers
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Daily Transfer Limit</span>
            <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">{dailyPct}% used</span>
          </div>
          <div className="mt-3 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(Math.max(0, account.daily_limit - account.daily_transferred))}
          </div>
          <div className="mt-2.5 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                dailyPct >= 90 ? 'bg-amber-500' : 'bg-cyan-600 dark:bg-cyan-400'
              }`}
              style={{ width: `${dailyPct}%` }}
            />
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {formatCurrency(account.daily_transferred)} / {formatCurrency(account.daily_limit)} today
          </div>
        </div>
      </section>

      {/* Monthly Spending & Inflow Overview Chart */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Monthly Spending &amp; Inflow Overview
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              6-month comparison of settled deposits and outgoing transfers
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-cyan-600 dark:bg-cyan-400" />
              Received
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-slate-900 dark:bg-slate-400" />
              Sent
            </span>
          </div>
        </div>

        <div className="h-68 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthlyOverview} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="qbReceived" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0891b2" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#0891b2" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="qbSent" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={darkMode ? '#94a3b8' : '#0f172a'} stopOpacity={0.2} />
                  <stop offset="95%" stopColor={darkMode ? '#94a3b8' : '#0f172a'} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                vertical={false}
              />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 12, fill: darkMode ? '#94a3b8' : '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: darkMode ? '#94a3b8' : '#64748b' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `₹${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                  borderColor: darkMode ? '#1e293b' : '#e2e8f0',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: darkMode ? '#f1f5f9' : '#0f172a',
                }}
                formatter={(value) => formatCurrency(Number(value ?? 0))}
              />
              <Area
                type="monotone"
                dataKey="received"
                name="Received"
                stroke="#0891b2"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#qbReceived)"
              />
              <Area
                type="monotone"
                dataKey="sent"
                name="Sent"
                stroke={darkMode ? '#94a3b8' : '#0f172a'}
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#qbSent)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Recent Transactions */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Recent Transactions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Latest activity across your QuickBank account
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
          >
            View All History
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No transactions recorded yet
            </p>
            <button
              type="button"
              onClick={() => onNavigate('transfer')}
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold"
            >
              Send First Transfer
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6 font-semibold">Reference &amp; Description</th>
                  <th className="py-3 px-4 font-semibold">Counterparty</th>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount</th>
                  <th className="py-3 px-6 font-semibold text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {recentTransactions.map((tx) => {
                  const isCredit = tx.receiver_account_id === account.id;
                  const counterparty = isCredit ? tx.sender_account_number : tx.receiver_account_number;
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-6">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {tx.description}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                          {tx.transaction_ref} · {tx.type}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {counterparty}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateTime(tx.created_at)}
                      </td>
                      <td className="py-3.5 px-4">
                        <TransactionStatusBadge status={tx.status} />
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono font-semibold whitespace-nowrap tabular-nums ${
                          tx.status === 'FAILED'
                            ? 'text-slate-400 line-through'
                            : isCredit
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => downloadTransactionReceiptPdf(tx, account.account_number, user.full_name)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
