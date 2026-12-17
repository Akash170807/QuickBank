import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Send,
  History,
  Bell,
  User,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
  Users,
  Activity,
  FileCheck2,
  PlusCircle,
  Check,
  Pencil,
  UserPlus,
} from 'lucide-react';
import { api, getAuthToken, onImmediateNotification, setAuthToken } from './services/api';
import type {
  BankAccount,
  BankNotification,
  DashboardSummary,
  UserProfile,
} from './types/banking';
import { AuthScreen } from './components/AuthScreen';
import { CustomerDashboard, type CustomerTab } from './components/CustomerDashboard';
import { TransferMoneyView } from './components/TransferMoneyView';
import { TransactionsView } from './components/TransactionsView';
import { NotificationsView } from './components/NotificationsView';
import { ProfileView } from './components/ProfileView';
import { AddMoneyModal } from './components/AddMoneyModal';
import { AdminDashboard, type AdminTab } from './components/AdminDashboard';
import { QuickBankLogo } from './components/QuickBankLogo';
import { formatRelativeTime } from './utils/format';

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('quickbank_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [user, setUser] = useState<UserProfile | null>(null);
  const [account, setAccount] = useState<BankAccount | null>(null);

  const [customerTab, setCustomerTab] = useState<CustomerTab>('dashboard');
  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [notifications, setNotifications] = useState<BankNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [bellOpen, setBellOpen] = useState(false);
  const [addMoneyOpen, setAddMoneyOpen] = useState(false);
  const [editProfileRequested, setEditProfileRequested] = useState(false);
  const [addCustomerSignal, setAddCustomerSignal] = useState(0);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const [liveToast, setLiveToast] = useState<BankNotification | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const bellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('quickbank_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [darkMode]);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const loadCustomerState = useCallback(async () => {
    if (!user || user.role !== 'CUSTOMER') return;
    setSummaryLoading((prev) => (summary === null ? true : prev));
    try {
      const [sumRes, notifRes] = await Promise.all([api.getSummary(), api.getNotifications()]);
      setSummary(sumRes);
      setAccount(sumRes.account);
      setUser(sumRes.user);
      setNotifications(notifRes.notifications);
      setUnreadCount(notifRes.unreadCount);
    } catch {
      // ignore transient error
    } finally {
      setSummaryLoading(false);
    }
  }, [user?.id, user?.role]);

  const loadNotificationsOnly = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    if (user.role === 'CUSTOMER') {
      loadCustomerState();
    } else {
      loadNotificationsOnly();
    }
  }, [user?.id, user?.role, refreshSignal]);

  const seenToastIdsRef = useRef<Set<number>>(new Set());

  const showNotificationToast = useCallback((incoming: BankNotification) => {
    setNotifications((prev) => {
      if (prev.some((n) => n.id === incoming.id)) return prev;
      setUnreadCount((c) => c + 1);
      return [incoming, ...prev];
    });
    if (!seenToastIdsRef.current.has(incoming.id)) {
      seenToastIdsRef.current.add(incoming.id);
      setLiveToast(incoming);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setLiveToast(null), 2600);
    }
  }, []);

  // Immediate in-app notification listener (zero-ms delay when HTTP response carries notification)
  useEffect(() => {
    return onImmediateNotification((incoming) => {
      showNotificationToast(incoming);
    });
  }, [showNotificationToast]);

  // Real-time WebSocket connection for instant external notifications & balance updates
  useEffect(() => {
    const token = getAuthToken();
    if (!user || !token) return;

    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let closedByLogout = false;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
      ws = new WebSocket(wsUrl);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as { event: string; payload: unknown };
          if (msg.event === 'notification:new') {
            const incoming = msg.payload as BankNotification;
            showNotificationToast(incoming);
            setRefreshSignal((s) => s + 1);
          } else if (msg.event === 'balance:updated' || msg.event === 'account:status' || msg.event === 'admin:transaction') {
            setRefreshSignal((s) => s + 1);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!closedByLogout) {
          reconnectTimer = window.setTimeout(connect, 500);
        }
      };
    };

    connect();

    return () => {
      closedByLogout = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [user?.id, showNotificationToast]);

  const handleAuthenticated = (authedUser: UserProfile, authedAccount: BankAccount) => {
    setUser(authedUser);
    setAccount(authedAccount);
    setCustomerTab('dashboard');
    setAdminTab('overview');
    setSummary(null);
    setRefreshSignal((s) => s + 1);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // proceed with client cleanup
    }
    setAuthToken(null);
    setUser(null);
    setAccount(null);
    setSummary(null);
    setNotifications([]);
    setUnreadCount(0);
    setBellOpen(false);
    setLiveToast(null);
    seenToastIdsRef.current.clear();
  };

  const handleMarkRead = async (id: number) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await api.markNotificationRead(id);
    } catch {
      loadNotificationsOnly();
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    setUnreadCount(0);
    try {
      await api.markAllNotificationsRead();
    } catch {
      loadNotificationsOnly();
    }
  };

  if (!user) {
    return (
      <AuthScreen
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const isAdmin = user.role === 'ADMIN';

  const navItems = isAdmin
    ? [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'customers', label: 'Customers', icon: Users },
        { id: 'transactions', label: 'Transactions', icon: Activity },
        { id: 'logs', label: 'System Logs', icon: FileCheck2 },
        { id: 'profile', label: 'Profile', icon: User },
      ]
    : [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'transfer', label: 'Transfer Money', icon: Send },
        { id: 'transactions', label: 'Transactions', icon: History },
        { id: 'notifications', label: 'Notifications', icon: Bell },
        { id: 'profile', label: 'Profile', icon: User },
      ];

  const openEditProfile = () => {
    setEditProfileRequested(true);
    setMobileMenuOpen(false);
    if (isAdmin) {
      setAdminTab('profile');
    } else {
      setCustomerTab('profile');
    }
  };

  const activeLabel = isAdmin
    ? navItems.find((n) => n.id === adminTab)?.label || 'Overview'
    : navItems.find((n) => n.id === customerTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 dark:bg-slate-900 border-r border-slate-800 text-slate-200 z-30">
        <div className="px-6 py-5 border-b border-slate-800">
          <QuickBankLogo
            size="md"
            tone="dark-surface"
            subtitle={isAdmin ? 'Admin Console' : 'Online Banking'}
          />
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = isAdmin ? adminTab === item.id : customerTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setEditProfileRequested(false);
                  if (isAdmin) setAdminTab(item.id as AdminTab);
                  else setCustomerTab(item.id as CustomerTab);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadCount > 0 && (
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      isActive ? 'text-slate-950' : 'text-cyan-400'
                    }`}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}

          {isAdmin ? (
            <div className="pt-4 mt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setEditProfileRequested(false);
                  setAdminTab('customers');
                  setAddCustomerSignal((s) => s + 1);
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-cyan-300 hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>Add Customer</span>
              </button>
            </div>
          ) : (
            <div className="pt-4 mt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setAddMoneyOpen(true)}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-cyan-300 hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <PlusCircle className="w-4 h-4 shrink-0" />
                <span>Add Money</span>
              </button>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <button
            type="button"
            onClick={openEditProfile}
            className="w-full flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-slate-800 transition-colors text-left group"
            title="Edit Profile"
          >
            <div className="flex items-center gap-3 min-w-0">
              {user.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.full_name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-slate-800 text-cyan-300 font-display font-bold text-xs flex items-center justify-center shrink-0">
                  {user.full_name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{user.full_name}</div>
                <div className="text-[11px] text-slate-400 truncate">{user.email}</div>
              </div>
            </div>
            <Pencil className="w-3.5 h-3.5 text-slate-400 group-hover:text-cyan-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-700 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-slate-900 text-slate-100 flex flex-col justify-between p-5 z-10">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <QuickBankLogo size="sm" tone="dark-surface" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="mt-4 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = isAdmin ? adminTab === item.id : customerTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setEditProfileRequested(false);
                        if (isAdmin) setAdminTab(item.id as AdminTab);
                        else setCustomerTab(item.id as CustomerTab);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                        isActive ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              {isAdmin && (
                <div className="pt-4 mt-4 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setEditProfileRequested(false);
                      setAdminTab('customers');
                      setAddCustomerSignal((s) => s + 1);
                      setMobileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-cyan-300 hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>Add Customer</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-700 text-xs font-semibold text-slate-200"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-8 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">
                {isAdmin ? 'Admin' : 'QuickBank'}
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <h1 className="font-display font-bold text-slate-900 dark:text-white truncate">
                {activeLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Notification Bell + Dropdown */}
            <div className="relative" ref={bellRef}>
              <button
                type="button"
                onClick={() => setBellOpen((o) => !o)}
                className="relative p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-cyan-600 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="animate-slide-in absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-display text-sm font-bold">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.slice(0, 6).map((n) => (
                        <div
                          key={n.id}
                          className={`p-3.5 text-xs space-y-1 ${
                            n.is_read === 0 ? 'bg-cyan-50/40 dark:bg-cyan-950/20' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {n.title}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {formatRelativeTime(n.created_at)}
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                            {n.message}
                          </p>
                          {n.is_read === 0 && (
                            <button
                              type="button"
                              onClick={() => handleMarkRead(n.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-400 hover:underline pt-0.5"
                            >
                              <Check className="w-3 h-3" />
                              <span>Mark read</span>
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                  {!isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setBellOpen(false);
                        setCustomerTab('notifications');
                      }}
                      className="w-full py-2.5 text-center text-xs font-semibold text-cyan-700 dark:text-cyan-400 border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      Open Notification Center
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Light/Dark Toggle */}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
              aria-label="Toggle Light/Dark Mode"
            >
              {darkMode ? <Sun className="w-4 h-4 text-cyan-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Edit Profile Quick Trigger */}
            <button
              type="button"
              onClick={openEditProfile}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span className="hidden sm:inline">Edit Profile</span>
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => {
                  setEditProfileRequested(false);
                  setAdminTab('customers');
                  setAddCustomerSignal((s) => s + 1);
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Customer</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCustomerTab('transfer')}
                className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Transfer</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {isAdmin ? (
            adminTab === 'profile' ? (
              <ProfileView
                user={user}
                account={account}
                startInEditMode={editProfileRequested}
                onProfileUpdated={(updatedUser, updatedAccount) => {
                  setUser(updatedUser);
                  if (updatedAccount) setAccount(updatedAccount);
                  setEditProfileRequested(false);
                  setRefreshSignal((s) => s + 1);
                }}
              />
            ) : (
              <AdminDashboard
                activeTab={adminTab}
                darkMode={darkMode}
                refreshSignal={refreshSignal}
                addCustomerSignal={addCustomerSignal}
                onNavigateTab={(tab) => {
                  setEditProfileRequested(false);
                  setAdminTab(tab);
                }}
              />
            )
          ) : (
            <>
              {customerTab === 'dashboard' && (
                <CustomerDashboard
                  summary={summary}
                  loading={summaryLoading}
                  darkMode={darkMode}
                  onNavigate={(tab) => {
                    if (tab === 'profile') openEditProfile();
                    else {
                      setEditProfileRequested(false);
                      setCustomerTab(tab);
                    }
                  }}
                  onOpenAddMoney={() => setAddMoneyOpen(true)}
                />
              )}

              {customerTab === 'transfer' && account && (
                <TransferMoneyView
                  user={user}
                  account={account}
                  onTransferComplete={() => setRefreshSignal((s) => s + 1)}
                />
              )}

              {customerTab === 'transactions' && account && (
                <TransactionsView
                  user={user}
                  account={account}
                  refreshSignal={refreshSignal}
                />
              )}

              {customerTab === 'notifications' && (
                <NotificationsView
                  notifications={notifications}
                  unreadCount={unreadCount}
                  onMarkRead={handleMarkRead}
                  onMarkAllRead={handleMarkAllRead}
                />
              )}

              {customerTab === 'profile' && (
                <ProfileView
                  user={user}
                  account={account}
                  startInEditMode={editProfileRequested}
                  onProfileUpdated={(updatedUser, updatedAccount) => {
                    setUser(updatedUser);
                    if (updatedAccount) setAccount(updatedAccount);
                    setEditProfileRequested(false);
                    setRefreshSignal((s) => s + 1);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Add Money Simulation Modal */}
      {!isAdmin && account && (
        <AddMoneyModal
          open={addMoneyOpen}
          accountNumber={account.account_number}
          onClose={() => setAddMoneyOpen(false)}
          onSuccess={() => setRefreshSignal((s) => s + 1)}
        />
      )}

      {/* Instant Notification Popup */}
      {liveToast && (
        <div
          key={liveToast.id}
          className="fixed top-[4.5rem] right-4 sm:right-6 z-50 max-w-sm w-[calc(100%-2rem)] rounded-2xl bg-slate-900 dark:bg-slate-800 text-white border border-cyan-500/40 shadow-2xl overflow-hidden animate-slide-in"
        >
          <div className="p-3.5 flex items-start justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-semibold text-cyan-300 truncate">
                {liveToast.title}
              </div>
              <p className="text-xs text-slate-200 leading-snug">{liveToast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="text-slate-400 hover:text-white p-1 shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="h-0.5 w-full bg-slate-800 dark:bg-slate-700">
            <div className="h-full bg-cyan-400 animate-toast-progress" />
          </div>
        </div>
      )}
    </div>
  );
}
