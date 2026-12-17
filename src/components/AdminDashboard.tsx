import { Fragment, useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Users,
  Activity,
  IndianRupee,
  ShieldCheck,
  AlertOctagon,
  Search,
  Lock,
  Unlock,
  Shield,
  ChevronDown,
  ChevronUp,
  UserPlus,
  Pencil,
  Upload,
  X,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { api } from '../services/api';
import type {
  AdminCustomerRow,
  AdminOverview,
  AuditLogEntry,
  BankTransaction,
  LoginHistoryEntry,
} from '../types/banking';
import { formatCurrency, formatDateTime } from '../utils/format';
import { processProfileImageFile } from '../utils/image';
import { AccountStatusLabel, TransactionStatusBadge } from './StatusIndicator';

export type AdminTab = 'overview' | 'customers' | 'transactions' | 'logs' | 'profile';

interface AdminDashboardProps {
  activeTab: AdminTab;
  darkMode: boolean;
  refreshSignal: number;
  addCustomerSignal?: number;
  onNavigateTab?: (tab: AdminTab) => void;
}

export function AdminDashboard({
  activeTab,
  darkMode,
  refreshSignal,
  addCustomerSignal = 0,
  onNavigateTab,
}: AdminDashboardProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');

  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [txnSearch, setTxnSearch] = useState('');
  const [txnStatus, setTxnStatus] = useState('ALL');
  const [txnType, setTxnType] = useState('ALL');

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loginLogs, setLoginLogs] = useState<LoginHistoryEntry[]>([]);
  const [statusBusyId, setStatusBusyId] = useState<number | null>(null);
  const [expandedCustomerId, setExpandedCustomerId] = useState<number | null>(null);

  // Add / Edit Customer modal state
  const [customerModalMode, setCustomerModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<AdminCustomerRow | null>(null);
  const [custName, setCustName] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custPassword, setCustPassword] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custAccountType, setCustAccountType] = useState<'CHECKING' | 'SAVINGS'>('CHECKING');
  const [custOpeningBalance, setCustOpeningBalance] = useState('10000');
  const [custDailyLimit, setCustDailyLimit] = useState('25000');
  const [custAvatarUrl, setCustAvatarUrl] = useState('');
  const [custSaving, setCustSaving] = useState(false);
  const [custError, setCustError] = useState('');
  const [custBannerMsg, setCustBannerMsg] = useState('');
  const custFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    try {
      if (activeTab === 'overview') {
        const [ovRes, custRes] = await Promise.all([
          api.getAdminOverview(),
          api.getAdminCustomers(''),
        ]);
        setOverview(ovRes);
        setCustomers(custRes.customers);
      } else if (activeTab === 'customers') {
        const res = await api.getAdminCustomers(customerSearch);
        setCustomers(res.customers);
      } else if (activeTab === 'transactions') {
        const res = await api.getAdminTransactions({
          search: txnSearch,
          status: txnStatus,
          type: txnType,
        });
        setTransactions(res.transactions);
      } else if (activeTab === 'logs') {
        const res = await api.getAdminLogs();
        setAuditLogs(res.auditLogs);
        setLoginLogs(res.loginLogs);
      }
    } catch {
      // ignore transient fetch errors
    }
  }, [activeTab, customerSearch, txnSearch, txnStatus, txnType]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshSignal]);

  const openCreateCustomerModal = useCallback(() => {
    setEditingCustomer(null);
    setCustName('');
    setCustEmail('');
    setCustPassword('');
    setCustPhone('');
    setCustAddress('');
    setCustAccountType('CHECKING');
    setCustOpeningBalance('10000');
    setCustDailyLimit('25000');
    setCustAvatarUrl('');
    setCustError('');
    setCustomerModalMode('create');
  }, []);

  useEffect(() => {
    if (addCustomerSignal > 0) {
      openCreateCustomerModal();
    }
  }, [addCustomerSignal, openCreateCustomerModal]);

  const handleToggleAccountStatus = async (accountId: number, currentStatus: string) => {
    const target = currentStatus === 'ACTIVE' ? 'FROZEN' : 'ACTIVE';
    setStatusBusyId(accountId);
    try {
      await api.setAccountStatus(accountId, target);
      await loadData();
    } finally {
      setStatusBusyId(null);
    }
  };

  const openEditCustomerModal = (c: AdminCustomerRow) => {
    setEditingCustomer(c);
    setCustName(c.full_name);
    setCustEmail(c.email);
    setCustPassword('');
    setCustPhone(c.phone || '');
    setCustAddress(c.address || '');
    setCustAccountType(c.account_type === 'SAVINGS' ? 'SAVINGS' : 'CHECKING');
    setCustDailyLimit(String(c.daily_limit));
    setCustAvatarUrl(c.avatar_url || '');
    setCustError('');
    setCustomerModalMode('edit');
  };

  const handleCustomerPhotoPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCustError('');
    try {
      const encoded = await processProfileImageFile(file);
      setCustAvatarUrl(encoded);
    } catch (err) {
      setCustError(err instanceof Error ? err.message : 'Unable to load customer photo.');
    }
  };

  const handleSubmitCustomerModal = async (e: FormEvent) => {
    e.preventDefault();
    setCustError('');
    setCustSaving(true);
    try {
      if (customerModalMode === 'create') {
        const res = await api.createAdminCustomer({
          fullName: custName.trim(),
          email: custEmail.trim(),
          password: custPassword,
          phone: custPhone.trim(),
          address: custAddress.trim(),
          accountType: custAccountType,
          openingBalance: Number(custOpeningBalance),
          dailyLimit: Number(custDailyLimit),
          avatarUrl: custAvatarUrl.trim(),
        });
        setCustBannerMsg(`Customer ${res.customer.full_name} (${res.customer.account_number}) created.`);
        setExpandedCustomerId(res.customer.account_id);
      } else if (customerModalMode === 'edit' && editingCustomer) {
        const res = await api.updateAdminCustomer(editingCustomer.user_id, {
          fullName: custName.trim(),
          email: custEmail.trim(),
          phone: custPhone.trim(),
          address: custAddress.trim(),
          dailyLimit: Number(custDailyLimit),
          avatarUrl: custAvatarUrl.trim(),
        });
        setCustBannerMsg(`Updated contact details for ${res.customer.full_name}.`);
      }
      setCustomerModalMode(null);
      await loadData();
    } catch (err) {
      setCustError(err instanceof Error ? err.message : 'Unable to save customer details.');
    } finally {
      setCustSaving(false);
    }
  };

  const renderCustomerModal = () => {
    if (!customerModalMode) return null;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
        <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {customerModalMode === 'create' ? 'Add New Customer Account' : 'Edit Customer Details'}
            </h3>
            <button
              type="button"
              onClick={() => setCustomerModalMode(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmitCustomerModal} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
            <input
              ref={custFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleCustomerPhotoPick}
              className="hidden"
            />

            {custError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
                {custError}
              </div>
            )}

            <div className="flex items-center gap-4 pb-2">
              {custAvatarUrl ? (
                <img
                  src={custAvatarUrl}
                  alt={custName || 'Customer'}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 font-display font-bold text-sm flex items-center justify-center shrink-0">
                  {(custName || 'QB').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => custFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  <span>Upload Photo</span>
                </button>
                {custAvatarUrl && (
                  <button
                    type="button"
                    onClick={() => setCustAvatarUrl('')}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="Rohan Verma"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                  placeholder="rohan.verma@quickbank.io"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
            </div>

            {customerModalMode === 'create' && (
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Initial Password (8+ chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={custPassword}
                    onChange={(e) => setCustPassword(e.target.value)}
                    placeholder="Customer@2026"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Account Type
                  </label>
                  <select
                    value={custAccountType}
                    onChange={(e) => setCustAccountType(e.target.value === 'SAVINGS' ? 'SAVINGS' : 'CHECKING')}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="CHECKING">CHECKING</option>
                    <option value="SAVINGS">SAVINGS</option>
                  </select>
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  placeholder="+91 98201 44510"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Daily Transfer Limit (₹)
                </label>
                <input
                  type="number"
                  min={1000}
                  max={50000}
                  step={500}
                  required
                  value={custDailyLimit}
                  onChange={(e) => setCustDailyLimit(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
            </div>

            {customerModalMode === 'create' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Opening Balance (INR ₹0 – ₹5,00,000)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500000}
                  step={100}
                  required
                  value={custOpeningBalance}
                  onChange={(e) => setCustOpeningBalance(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Residential Address
              </label>
              <input
                type="text"
                value={custAddress}
                onChange={(e) => setCustAddress(e.target.value)}
                placeholder="Indiranagar 100ft Road, Bengaluru 560038"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCustomerModalMode(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={custSaving}
                className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 disabled:opacity-60"
              >
                {custSaving
                  ? 'Saving...'
                  : customerModalMode === 'create'
                    ? 'Create Customer'
                    : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  let content = null;

  if (activeTab === 'overview') {
    if (!overview) {
      content = (
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 animate-pulse">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      );
    } else {
      const { kpis, volumeSeries } = overview;

      content = (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Operations &amp; Risk Overview
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Real-time platform metrics, customer onboarding, and account monitoring.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('customers')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Users className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  <span>Manage Customers</span>
                </button>
              )}
              <button
                type="button"
                onClick={openCreateCustomerModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Customer</span>
              </button>
            </div>
          </div>

          {custBannerMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between gap-3 text-xs text-emerald-800 dark:text-emerald-200">
              <span>{custBannerMsg}</span>
              <button
                type="button"
                onClick={() => setCustBannerMsg('')}
                className="text-emerald-700 dark:text-emerald-300 hover:underline font-semibold whitespace-nowrap"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Total Customers</span>
                <Users className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              </div>
              <div className="mt-3 font-mono text-2xl font-bold tabular-nums">{kpis.totalCustomers}</div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Total Transactions</span>
                <Activity className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              </div>
              <div className="mt-3 font-mono text-2xl font-bold tabular-nums">{kpis.totalTransactions}</div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Settled Volume</span>
                <IndianRupee className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-3 font-mono text-2xl font-bold tabular-nums">
                {formatCurrency(kpis.totalVolume)}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Active Accounts</span>
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-3 font-mono text-2xl font-bold tabular-nums">
                {kpis.activeAccounts}
                {kpis.frozenAccounts > 0 && (
                  <span className="text-xs font-normal text-rose-600 dark:text-rose-400 ml-2">
                    ({kpis.frozenAccounts} frozen)
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Failed Transactions</span>
                <AlertOctagon className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              </div>
              <div className="mt-3 font-mono text-2xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                {kpis.failedTransactions}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <div className="mb-5">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Monthly Settled Transaction Volume
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Platform-wide cleared INR (₹) volume aggregated by month
              </p>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#1e293b' : '#e2e8f0'} vertical={false} />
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
                    tickFormatter={(v: number) => `₹${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                      borderColor: darkMode ? '#1e293b' : '#e2e8f0',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(value) => formatCurrency(Number(value ?? 0))}
                  />
                  <Bar dataKey="volume" name="Volume" fill="#0891b2" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Customer Directory Quick Add & Edit */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Registered Customers
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Quickly add new customer accounts or edit existing customer contact details.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('customers')}
                    className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline whitespace-nowrap px-2"
                  >
                    View All ({customers.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={openCreateCustomerModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add Customer</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-6 font-semibold">Customer</th>
                    <th className="py-3 px-4 font-semibold">Account</th>
                    <th className="py-3 px-4 font-semibold text-right">Balance</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-6 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                  {customers.slice(0, 6).map((c) => (
                    <tr key={c.account_id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-6">
                        <div className="flex items-center gap-3">
                          {c.avatar_url ? (
                            <img
                              src={c.avatar_url}
                              alt={c.full_name}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-slate-900 dark:bg-slate-800 text-cyan-300 font-display font-bold text-xs flex items-center justify-center shrink-0">
                              {c.full_name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {c.full_name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {c.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">{c.account_number}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                        {formatCurrency(c.balance)}
                      </td>
                      <td className="py-3 px-4">
                        <AccountStatusLabel status={c.account_status} />
                      </td>
                      <td className="py-3 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => openEditCustomerModal(c)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }
  } else if (activeTab === 'customers') {
    content = (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Customer &amp; Account Governance
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Onboard customers, update contact details, and manage account holds. Existing balances remain read-only.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search customer or account..."
                className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <button
              type="button"
              onClick={openCreateCustomerModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Customer</span>
            </button>
          </div>
        </div>

        {custBannerMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between gap-3 text-xs text-emerald-800 dark:text-emerald-200">
            <span>{custBannerMsg}</span>
            <button
              type="button"
              onClick={() => setCustBannerMsg('')}
              className="text-emerald-700 dark:text-emerald-300 hover:underline font-semibold whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
          <Shield className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <span>
            Audit Guardrail: Administrators can onboard new accounts, update customer details, and place or lift status freezes, and cannot alter existing balances.
          </span>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-6 font-semibold">Customer</th>
                  <th className="py-3.5 px-4 font-semibold">Account Number</th>
                  <th className="py-3.5 px-4 font-semibold">Type</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Balance (Read-Only)</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-6 font-semibold text-right">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {customers.map((c) => {
                  const isExpanded = expandedCustomerId === c.account_id;
                  return (
                    <Fragment key={c.account_id}>
                      <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="py-3.5 px-6">
                          <div className="flex items-center gap-3">
                            {c.avatar_url ? (
                              <img
                                src={c.avatar_url}
                                alt={c.full_name}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-slate-900 dark:bg-slate-800 text-cyan-300 font-display font-bold text-xs flex items-center justify-center shrink-0">
                                {c.full_name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {c.full_name}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {c.email}
                                {c.phone ? ` · ${c.phone}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs">{c.account_number}</td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">{c.account_type}</td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums">
                          {formatCurrency(c.balance)}
                        </td>
                        <td className="py-3.5 px-4">
                          <AccountStatusLabel status={c.account_status} />
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditCustomerModal(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setExpandedCustomerId(isExpanded ? null : c.account_id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              <span>Details</span>
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              disabled={statusBusyId === c.account_id}
                              onClick={() => handleToggleAccountStatus(c.account_id, c.account_status)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                                c.account_status === 'ACTIVE'
                                  ? 'border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                                  : 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                              }`}
                            >
                              {c.account_status === 'ACTIVE' ? (
                                <>
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>Freeze</span>
                                </>
                              ) : (
                                <>
                                  <Unlock className="w-3.5 h-3.5" />
                                  <span>Activate</span>
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-50/80 dark:bg-slate-950/50 text-xs">
                          <td colSpan={6} className="px-6 py-4">
                            <div className="grid sm:grid-cols-4 gap-4">
                              <div>
                                <div className="text-slate-500 dark:text-slate-400">Residential Address</div>
                                <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                                  {c.address || 'Not provided'}
                                </div>
                              </div>
                              <div>
                                <div className="text-slate-500 dark:text-slate-400">Phone Number</div>
                                <div className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                                  {c.phone || 'Not provided'}
                                </div>
                              </div>
                              <div>
                                <div className="text-slate-500 dark:text-slate-400">Daily Transfer Limit</div>
                                <div className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                                  {formatCurrency(c.daily_transferred)} / {formatCurrency(c.daily_limit)} used today
                                </div>
                              </div>
                              <div>
                                <div className="text-slate-500 dark:text-slate-400">Member Since</div>
                                <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                                  {formatDateTime(c.created_at)}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  } else if (activeTab === 'transactions') {
    content = (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Global Transaction Monitor
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Live oversight of all customer transfers, deposits, and blocked/failed attempts.
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={txnSearch}
              onChange={(e) => setTxnSearch(e.target.value)}
              placeholder="Search reference, account, memo..."
              className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={txnType}
              onChange={(e) => setTxnType(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
            >
              <option value="ALL">All Types</option>
              <option value="TRANSFER">Transfers</option>
              <option value="DEPOSIT">Deposits</option>
            </select>
            <select
              value={txnStatus}
              onChange={(e) => setTxnStatus(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUCCESS">Completed</option>
              <option value="FAILED">Failed</option>
              <option value="PENDING">Pending</option>
            </select>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-5 font-semibold">Reference</th>
                  <th className="py-3.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-3.5 px-4 font-semibold">From</th>
                  <th className="py-3.5 px-4 font-semibold">To</th>
                  <th className="py-3.5 px-4 font-semibold">Memo / Failure Detail</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-5 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3.5 px-5 font-mono text-xs font-medium whitespace-nowrap">
                      {tx.transaction_ref}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTime(tx.created_at)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs whitespace-nowrap">
                      {tx.sender_account_number}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs whitespace-nowrap">
                      {tx.receiver_account_number}
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="text-xs truncate">{tx.description}</div>
                      {tx.failure_reason && (
                        <div className="text-xs text-rose-600 dark:text-rose-400 truncate">
                          {tx.failure_reason}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <TransactionStatusBadge status={tx.status} />
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                      {formatCurrency(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  } else {
    content = (
      <div className="space-y-8">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            System Activity &amp; Audit Logs
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Immutable audit trail of transfers, security events, and administrative actions.
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-sm font-bold">Audit Events</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6 font-semibold">Time</th>
                  <th className="py-3 px-4 font-semibold">Actor</th>
                  <th className="py-3 px-4 font-semibold">Action</th>
                  <th className="py-3 px-4 font-semibold">Target</th>
                  <th className="py-3 px-6 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 px-6 text-slate-500 whitespace-nowrap">{formatDateTime(log.created_at)}</td>
                    <td className="py-3 px-4 font-mono">{log.actor_email}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-cyan-700 dark:text-cyan-400">{log.action}</td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {log.target_type} · {log.target_id}
                    </td>
                    <td className="py-3 px-6 text-slate-700 dark:text-slate-300">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-sm font-bold">Platform Sign-In History</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6 font-semibold">Time</th>
                  <th className="py-3 px-4 font-semibold">User</th>
                  <th className="py-3 px-4 font-semibold">IP Address</th>
                  <th className="py-3 px-4 font-semibold">Device</th>
                  <th className="py-3 px-6 font-semibold text-right">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {loginLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-6 text-slate-500 whitespace-nowrap">{formatDateTime(l.created_at)}</td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{l.full_name}</span>
                      <span className="text-slate-400 ml-1.5 font-mono">{l.email}</span>
                    </td>
                    <td className="py-3 px-4 font-mono">{l.ip_address}</td>
                    <td className="py-3 px-4 max-w-xs truncate text-slate-500">{l.device_info}</td>
                    <td className="py-3 px-6 text-right font-semibold">
                      <span className={l.status === 'SUCCESS' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>
                        {l.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {content}
      {renderCustomerModal()}
    </>
  );
}
