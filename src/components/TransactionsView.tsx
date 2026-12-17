import { useCallback, useEffect, useState } from 'react';
import { Search, Download, FileText, RotateCcw, X } from 'lucide-react';
import { api } from '../services/api';
import type { BankAccount, BankTransaction, UserProfile } from '../types/banking';
import { formatCurrency, formatDateTime } from '../utils/format';
import { downloadAccountStatementPdf, downloadTransactionReceiptPdf } from '../utils/pdf';
import { TransactionStatusBadge } from './StatusIndicator';

interface TransactionsViewProps {
  user: UserProfile;
  account: BankAccount;
  refreshSignal: number;
}

export function TransactionsView({ user, account, refreshSignal }: TransactionsViewProps) {
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedTx, setSelectedTx] = useState<BankTransaction | null>(null);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getTransactions({
        search,
        type: typeFilter,
        status: statusFilter,
        fromDate,
        toDate,
      });
      setTransactions(res.transactions);
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, statusFilter, fromDate, toDate]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions, refreshSignal]);

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('ALL');
    setStatusFilter('ALL');
    setFromDate('');
    setToDate('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Transaction History
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Search, filter, and download official PDF receipts or account statements.
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadAccountStatementPdf(user, account, transactions)}
          disabled={transactions.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <FileText className="w-4 h-4" />
          <span>Download Account Statement (PDF)</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4">
        <div className="grid md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference ID, account, or memo..."
              className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
          </div>

          <div className="md:col-span-3">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
          </div>

          <div className="md:col-span-3">
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
          </div>

          <div className="md:col-span-1 flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              title="Reset filters"
              className="inline-flex items-center justify-center px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            {(['ALL', 'TRANSFER', 'DEPOSIT'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  typeFilter === t
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t === 'ALL' ? 'All Types' : t === 'TRANSFER' ? 'Transfers' : 'Deposits'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            {(['ALL', 'SUCCESS', 'FAILED', 'PENDING'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === s
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {s === 'ALL' ? 'All Statuses' : s === 'SUCCESS' ? 'Completed' : s === 'FAILED' ? 'Failed' : 'Pending'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Transactions Ledger */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-11 rounded-lg bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              No matching transactions found
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Adjust your search terms or date range to view more ledger entries.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-5 font-semibold">Transaction ID</th>
                  <th className="py-3.5 px-4 font-semibold">Date &amp; Time</th>
                  <th className="py-3.5 px-4 font-semibold">Sender</th>
                  <th className="py-3.5 px-4 font-semibold">Receiver</th>
                  <th className="py-3.5 px-4 font-semibold">Description</th>
                  <th className="py-3.5 px-4 font-semibold">Type</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Amount</th>
                  <th className="py-3.5 px-5 font-semibold text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {transactions.map((tx) => {
                  const isCredit = tx.receiver_account_id === account.id;
                  return (
                    <tr
                      key={tx.id}
                      onClick={() => setSelectedTx(tx)}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="py-3.5 px-5 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {tx.transaction_ref}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateTime(tx.created_at)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {tx.sender_account_number}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {tx.receiver_account_number}
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tx.description}
                        </div>
                        {tx.failure_reason && (
                          <div className="text-xs text-rose-600 dark:text-rose-400 truncate">
                            {tx.failure_reason}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {tx.type}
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
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadTransactionReceiptPdf(tx, account.account_number, user.full_name);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline whitespace-nowrap"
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
      </div>

      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setSelectedTx(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Transaction Details
                </h3>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedTx.transaction_ref}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close transaction details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Status</span>
                <TransactionStatusBadge status={selectedTx.status} />
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Amount</span>
                <span className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {selectedTx.receiver_account_id === account.id ? '+' : '-'}
                  {formatCurrency(selectedTx.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Type</span>
                <span className="font-semibold">{selectedTx.type}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Date &amp; Time</span>
                <span className="font-mono">{formatDateTime(selectedTx.created_at)}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Sender Account</span>
                <span className="font-mono">{selectedTx.sender_account_number}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Receiver Account</span>
                <span className="font-mono">{selectedTx.receiver_account_number}</span>
              </div>
              <div className="py-2">
                <div className="text-slate-500 mb-1">Description</div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {selectedTx.description}
                </div>
                {selectedTx.failure_reason && (
                  <div className="mt-2 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300">
                    {selectedTx.failure_reason}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => downloadTransactionReceiptPdf(selectedTx, account.account_number, user.full_name)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
