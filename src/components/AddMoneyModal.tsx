import { useState, type FormEvent } from 'react';
import { X, PlusCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { formatCurrency } from '../utils/format';

interface AddMoneyModalProps {
  open: boolean;
  accountNumber: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function AddMoneyModal({ open, accountNumber, onClose, onSuccess }: AddMoneyModalProps) {
  const [amount, setAmount] = useState('500');
  const [description, setDescription] = useState('Simulated Instant ACH Deposit');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [doneAmount, setDoneAmount] = useState<number | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0 || num > 50000) {
      setError('Enter an amount between ₹0.01 and ₹50,000.00.');
      return;
    }

    setLoading(true);
    try {
      await api.depositMoney({ amount: num, description });
      setDoneAmount(num);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add funds.');
    } finally {
      setLoading(false);
    }
  };

  const resetAndClose = () => {
    setDoneAmount(null);
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Add Money (Simulation)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
              Target Account · {accountNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {doneAmount !== null ? (
          <div className="space-y-4 py-2 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
            <div>
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                {formatCurrency(doneAmount)} Credited
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Your simulated balance and transaction ledger have been updated.
              </p>
            </div>
            <button
              type="button"
              onClick={resetAndClose}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 font-semibold text-sm"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Amount (INR · ₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                max="50000"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono text-base font-semibold focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
              />
              <div className="flex items-center gap-2 mt-2">
                {['250', '500', '1000', '5000'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(preset)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-300 hover:border-cyan-500 transition-colors"
                  >
                    +₹{preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Deposit Note
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Payroll, savings top-up, etc."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
              />
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={resetAndClose}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 disabled:opacity-60"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{loading ? 'Processing...' : 'Add Funds'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
