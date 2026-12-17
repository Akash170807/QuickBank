import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, ArrowRight, ShieldCheck, Sun, Moon, KeyRound, UserPlus, LogIn } from 'lucide-react';
import { api, setAuthToken } from '../services/api';
import type { BankAccount, UserProfile } from '../types/banking';
import { QuickBankLogo } from './QuickBankLogo';

interface AuthScreenProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onAuthenticated: (user: UserProfile, account: BankAccount) => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

const DEMO_ACCOUNTS = [
  {
    label: 'Alex Morgan (Customer)',
    email: 'alex.morgan@quickbank.io',
    pass: 'Alex@2026',
    meta: 'Checking · QB-1001-4829-01',
  },
  {
    label: 'Priya Nair (Customer)',
    email: 'priya.nair@quickbank.io',
    pass: 'Priya@2026',
    meta: 'Checking · QB-1002-7391-04',
  },
  {
    label: 'Sophia Alvarez (Customer)',
    email: 'sophia.alvarez@quickbank.io',
    pass: 'Sophia@2026',
    meta: 'Savings · QB-1004-6182-03',
  },
  {
    label: 'Elena Vance (Admin · Add & Edit Customers)',
    email: 'admin@quickbank.io',
    pass: 'Admin@2026',
    meta: 'Operations Console',
  },
];

export function AuthScreen({ darkMode, onToggleDarkMode, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Login state
  const [email, setEmail] = useState('alex.morgan@quickbank.io');
  const [password, setPassword] = useState('Alex@2026');

  // Register state
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [accountType, setAccountType] = useState<'CHECKING' | 'SAVINGS'>('CHECKING');

  // Forgot password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [simCode, setSimCode] = useState<string | null>(null);
  const [enteredCode, setEnteredCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const data = await api.login(email, password);
      setAuthToken(data.token);
      onAuthenticated(data.user, data.account);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const data = await api.register({
        fullName,
        email: regEmail,
        password: regPassword,
        phone,
        address,
        accountType,
      });
      setAuthToken(data.token);
      onAuthenticated(data.user, data.account);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      if (resetStep === 'request') {
        const res = await api.forgotPassword(forgotEmail);
        setSimCode(res.simulationCode);
        setNotice(res.message);
        if (res.simulationCode) {
          setResetStep('verify');
        }
      } else {
        const res = await api.resetPassword(forgotEmail, enteredCode, newPassword);
        setNotice(res.message);
        setMode('login');
        setEmail(forgotEmail);
        setPassword('');
        setResetStep('request');
        setSimCode(null);
        setEnteredCode('');
        setNewPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process recovery request.');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setNotice('');
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Brand Showcase */}
      <div className="relative hidden lg:flex lg:col-span-6 flex-col justify-between p-12 overflow-hidden bg-slate-950 text-white">
        <img
          src="/src/assets/images/quickbank_auth_backdrop_1797522461513.jpg"
          alt="QuickBank architectural glass financial tower"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-slate-900/50" />

        <div className="relative z-10 flex items-center justify-between">
          <QuickBankLogo size="lg" tone="dark-surface" />
          <span className="text-xs font-medium text-cyan-300 tracking-wide">
            Educational Simulation Platform
          </span>
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <h1 className="font-display text-4xl xl:text-5xl font-bold leading-tight text-balance">
            Banking Made Simple, Secure and Smart.
          </h1>
          <p className="text-slate-300 text-base leading-relaxed">
            Manage checking and savings balances, execute atomic peer-to-peer transfers with daily limit protection, export official PDF receipts, and monitor live account activity over WebSockets.
          </p>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15">
            <div>
              <div className="font-mono text-2xl font-semibold text-cyan-300">256-bit</div>
              <div className="text-xs text-slate-300 mt-1">BCrypt &amp; Signed Sessions</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-cyan-300">Real-Time</div>
              <div className="text-xs text-slate-300 mt-1">WebSocket Alert Stream</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-cyan-300">Atomic</div>
              <div className="text-xs text-slate-300 mt-1">Locked Ledger Transfers</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>Simulated banking environment only — no real bank networks or payment rails connected.</span>
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-white dark:bg-slate-950">
        <div className="flex items-center justify-between">
          <div className="lg:hidden">
            <QuickBankLogo size="sm" />
          </div>
          <div className="hidden lg:block text-sm text-slate-500 dark:text-slate-400">
            Online Banking Portal
          </div>
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
            aria-label="Toggle color theme"
          >
            {darkMode ? <Sun className="w-4 h-4 text-cyan-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-8 space-y-6">
          {/* Segmented Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Open Account</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('forgot')}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'forgot'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span>Reset</span>
            </button>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-900 text-sm text-cyan-900 dark:text-cyan-200">
              {notice}
            </div>
          )}

          {mode === 'login' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Sign in to QuickBank
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Enter your credentials or choose a demo profile below.
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@quickbank.io"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-600"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 font-semibold text-sm hover:bg-slate-800 dark:hover:bg-cyan-400 disabled:opacity-60 transition-colors"
                >
                  <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Quick-Fill Demo Accounts
                </div>
                <div className="grid gap-2">
                  {DEMO_ACCOUNTS.map((demo) => (
                    <button
                      key={demo.email}
                      type="button"
                      onClick={() => {
                        setEmail(demo.email);
                        setPassword(demo.pass);
                        setError('');
                      }}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-cyan-600/50 dark:hover:border-cyan-500/50 bg-slate-50/70 dark:bg-slate-900/60 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {demo.label}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                          {demo.meta}
                        </div>
                      </div>
                      <span className="text-xs font-medium text-cyan-700 dark:text-cyan-400 shrink-0">
                        Use
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {mode === 'register' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Open a QuickBank Account
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Instant simulated checking or savings account with a ₹1,000.00 opening balance.
                </p>
              </div>

              <form onSubmit={handleRegister} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Full Legal Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="jordan@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Account Type
                    </label>
                    <select
                      value={accountType}
                      onChange={(e) => setAccountType(e.target.value as 'CHECKING' | 'SAVINGS')}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                    >
                      <option value="CHECKING">Checking Account</option>
                      <option value="SAVINGS">Savings Account</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 (555) 234-5678"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Password (8+ chars)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Create strong password"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Residential Address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street, City, State"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 font-semibold text-sm hover:bg-slate-800 dark:hover:bg-cyan-400 disabled:opacity-60 transition-colors"
                >
                  <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {mode === 'forgot' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Reset Password
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Request a one-time verification code to restore account access.
                </p>
              </div>

              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Registered Email
                  </label>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="alex.morgan@quickbank.io"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>

                {simCode && (
                  <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                    Simulation Verification Code:{' '}
                    <span className="font-mono font-bold text-cyan-700 dark:text-cyan-400">{simCode}</span>
                  </div>
                )}

                {resetStep === 'verify' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        6-Digit Verification Code
                      </label>
                      <input
                        type="text"
                        required
                        value={enteredCode}
                        onChange={(e) => setEnteredCode(e.target.value)}
                        placeholder="Enter 6-digit code"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        New Password (8+ chars)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new password"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                      />
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 font-semibold text-sm hover:bg-slate-800 dark:hover:bg-cyan-400 disabled:opacity-60 transition-colors"
                >
                  {loading
                    ? 'Processing...'
                    : resetStep === 'request'
                      ? 'Send Verification Code'
                      : 'Update Password'}
                </button>
              </form>
            </div>
          )}
        </div>

        <div className="text-center text-xs text-slate-500 dark:text-slate-500">
          QuickBank Educational Simulation · Protected with BCrypt &amp; Atomic Ledger Transactions
        </div>
      </div>
    </div>
  );
}
