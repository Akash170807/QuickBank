import { useState } from 'react';
import { Bell, CheckCheck, ArrowDownLeft, ArrowUpRight, ShieldAlert, Lock, Info } from 'lucide-react';
import type { BankNotification, NotificationType } from '../types/banking';
import { formatDateTime } from '../utils/format';

interface NotificationsViewProps {
  notifications: BankNotification[];
  unreadCount: number;
  onMarkRead: (id: number) => void;
  onMarkAllRead: () => void;
}

function NotificationIcon({ type }: { type: NotificationType }) {
  switch (type) {
    case 'CREDIT':
      return <ArrowDownLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    case 'DEBIT':
      return <ArrowUpRight className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />;
    case 'ALERT':
      return <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
    case 'SECURITY':
      return <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
    default:
      return <Info className="w-4 h-4 text-slate-600 dark:text-slate-400" />;
  }
}

export function NotificationsView({
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
}: NotificationsViewProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const visible = filter === 'unread' ? notifications.filter((n) => n.is_read === 0) : notifications;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Notification Center
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time WebSocket activity feed for transfers, balance updates, and account security.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                filter === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                filter === 'unread'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <CheckCheck className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span>Mark All Read</span>
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
        {visible.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Bell className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              {filter === 'unread' ? 'All caught up — no unread notifications' : 'No notifications yet'}
            </p>
          </div>
        ) : (
          visible.map((notif) => (
            <div
              key={notif.id}
              className={`p-5 flex items-start justify-between gap-4 transition-colors ${
                notif.is_read === 0 ? 'bg-cyan-50/40 dark:bg-cyan-950/15' : ''
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                  <NotificationIcon type={notif.type} />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">
                      {notif.title}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {formatDateTime(notif.created_at)}
                    </span>
                    {notif.reference_id && (
                      <>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          {notif.reference_id}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {notif.message}
                  </p>
                </div>
              </div>

              {notif.is_read === 0 ? (
                <button
                  type="button"
                  onClick={() => onMarkRead(notif.id)}
                  className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Mark as read
                </button>
              ) : (
                <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">Read</span>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
