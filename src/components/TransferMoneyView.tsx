import { useEffect, useState, type FormEvent } from 'react';
import { Send, CheckCircle2, AlertTriangle, Download, Search, Users } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { BankAccount, BankTransaction, RecipientDirectoryItem, UserProfile } from '../types/banking';
import { formatCurrency, formatDateTime } from '../utils/format';
import { downloadTransactionReceiptPdf } from '../utils/pdf';

interface TransferMoneyViewProps {
  user: UserProfile;
  account: BankAccount;
  onTransferComplete: () => void;
}

export function TransferMoneyView({ user, account, onTransferComplete }: TransferMoneyViewProps) {
  const [recipientAccountNumber, setRecipientAccountNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [directory, setDirectory] = useState<RecipientDirectoryItem[]>([]);
  const [verifiedRecipient, setVerifiedRecipient] = useState<{
    accountNumber: string;
    recipientName: string;
    accountType: string;
    status: string;
    isSelf: boolean;
  } | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [checkingLookup, setCheckingLookup] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [transferError, setTransferError] = useState<{ message: string; code?: string } | null>(null);
  const [completedTx, setCompletedTx] = useState<BankTransaction | null>(null);

  useEffect(() => {
    api
      .getRecipientDirectory()
      .then((res) => setDirectory(res.recipients))
      .catch(() => {});
  }, []);

  const handleLookup = async (accNum: string) => {
    const trimmed = accNum.trim().toUpperCase();
    setVerifiedRecipient(null);
    setLookupError('');
    if (!trimmed) return;

    setCheckingLookup(true);
    try {
      const info = await api.lookupAccount(trimmed);
      setVerifiedRecipient(info);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Unable to verify recipient account.');
    } finally {
      setCheckingLookup(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTransferError(null);
    setCompletedTx(null);

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setTransferError({ message: 'Please enter a valid transfer amount greater than ₹0.00.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.transferMoney({
        recipientAccountNumber: recipientAccountNumber.trim().toUpperCase(),
        amount: parsedAmount,
        description: description.trim() || 'Peer-to-Peer Funds Transfer',
      });
      setCompletedTx(res.transaction);
      setAmount('');
      setDescription('');
      onTransferComplete();
    } catch (err) {
      if (err instanceof ApiError) {
        setTransferError({ message: err.message, code: err.errorCode });
      } else {
        setTransferError({ message: 'Transfer failed. Please verify your details.' });
      }
      onTransferComplete();
    } finally {
      setSubmitting(false);
    }
  };

  const dailyRemaining = Math.max(0, account.daily_limit - account.daily_transferred);

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Main Transfer Form */}
      <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Transfer Money
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Atomic account-to-account transfer with daily limit and balance protection.
          </p>
        </div>

        {account.status !== 'ACTIVE' && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              Your account is currently <strong>{account.status}</strong>. Outgoing transfers are paused until reactivated by QuickBank Operations.
            </div>
          </div>
        )}

        {transferError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200"
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Transfer Declined{transferError.code ? ` · ${transferError.code}` : ''}
              </div>
              <div className="mt-0.5 text-xs sm:text-sm">{transferError.message}</div>
            </div>
          </div>
        )}

        {completedTx && (
          <div className="p-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    Transfer Completed Successfully
                  </div>
                  <div className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5 font-mono">
                    {completedTx.transaction_ref} · {formatDateTime(completedTx.created_at)}
                  </div>
                </div>
              </div>
              <div className="font-mono text-base font-bold text-emerald-900 dark:text-emerald-200 tabular-nums">
                {formatCurrency(completedTx.amount)}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-emerald-200/70 dark:border-emerald-800/60 text-xs text-emerald-800 dark:text-emerald-300">
              <span>To: <strong className="font-mono">{completedTx.receiver_account_number}</strong></span>
              <button
                type="button"
                onClick={() => downloadTransactionReceiptPdf(completedTx, account.account_number, user.full_name)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF Receipt</span>
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Recipient Account Number
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={recipientAccountNumber}
                onChange={(e) => {
                  setRecipientAccountNumber(e.target.value);
                  setVerifiedRecipient(null);
                  setLookupError('');
                }}
                placeholder="QB-1002-7391-04"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
              />
              <button
                type="button"
                onClick={() => handleLookup(recipientAccountNumber)}
                disabled={checkingLookup || !recipientAccountNumber.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{checkingLookup ? 'Checking...' : 'Verify'}</span>
              </button>
            </div>

            {verifiedRecipient && (
              <div className="mt-2 text-xs flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Verified: <strong>{verifiedRecipient.recipientName}</strong> · {verifiedRecipient.accountType} ({verifiedRecipient.status})
                </span>
              </div>
            )}

            {lookupError && (
              <div className="mt-2 text-xs text-rose-700 dark:text-rose-400">{lookupError}</div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Transfer Amount (INR · ₹)
              </label>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Available: {formatCurrency(account.available_balance)}
              </span>
            </div>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3.5 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
            <div className="flex flex-wrap items-center gap-2 mt-2.5">
              {['100', '250', '500', '1500'].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(val)}
                  className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300 hover:border-cyan-500 transition-colors"
                >
                  ₹{val}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Transaction Description / Memo
            </label>
            <input
              type="text"
              maxLength={140}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Monthly invoice settlement, shared rent"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || account.status !== 'ACTIVE'}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 disabled:opacity-50 transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Processing Atomic Transfer...' : 'Send Money Securely'}</span>
          </button>
        </form>
      </div>

      {/* Right Rail: Account Limits & Registered Recipients */}
      <div className="lg:col-span-5 space-y-6">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Transfer Safeguards
          </h3>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Source Account</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {account.account_number}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Available Balance</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatCurrency(account.available_balance)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Remaining Daily Limit</span>
              <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums">
                {formatCurrency(dailyRemaining)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-slate-500 dark:text-slate-400">Fraud Screening Cap</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                ₹25,000.00 / txn
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span>QuickBank Recipients</span>
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">Click to select</span>
          </div>

          {directory.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No other active customer accounts found.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {directory.map((rec) => (
                <button
                  key={rec.account_number}
                  type="button"
                  onClick={() => {
                    setRecipientAccountNumber(rec.account_number);
                    handleLookup(rec.account_number);
                  }}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 -mx-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {rec.full_name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {rec.account_number} · {rec.account_type}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 shrink-0">
                    Select
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
