import { Bell, Check, CheckCircle2, ExternalLink, Sparkles } from 'lucide-react';
import { NOTIFICATION_TYPE_LABELS } from '../lib/notifications';
import type { AppNotification } from '../types';

interface NotificationCenterProps {
  notifications: AppNotification[];
  isDemoMode: boolean;
  onMarkRead: (notification: AppNotification) => void;
  onMarkAllRead: () => void;
  onOpenNotificationTarget: (notification: AppNotification) => void;
}

function formatTimestamp(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return iso || 'Just now';
  }
  return new Date(ms).toLocaleString();
}

export function NotificationCenter({
  notifications,
  isDemoMode,
  onMarkRead,
  onMarkAllRead,
  onOpenNotificationTarget,
}: NotificationCenterProps) {
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <section
      aria-labelledby="notifications-heading"
      className="rounded-2xl border border-slate-800 bg-[#0d1424] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h2 id="notifications-heading" className="text-base font-semibold text-white">
            In-App Notifications ({unreadCount} unread)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] text-slate-300">
            {isDemoMode
              ? 'In-App Session Alerts (No email/SMS/push)'
              : 'Firestore In-App Alerts (No email/SMS/push)'}
          </span>
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          ) : null}
        </div>
      </div>

      {notifications.length === 0 ? (
        <p className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
          No notifications yet. Potential matches, received claims, and verification
          updates will appear here.
        </p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {notifications.map((item) => (
            <li
              key={item.id}
              className={
                item.read
                  ? 'rounded-xl border border-slate-800 bg-slate-950/50 p-3.5'
                  : 'rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-3.5'
              }
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.type === 'recovery_confirmed' ? (
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <Sparkles
                        className="h-3.5 w-3.5 text-emerald-400"
                        aria-hidden="true"
                      />
                    )}
                    <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                      {NOTIFICATION_TYPE_LABELS[item.type]}
                    </span>
                    {!item.read ? (
                      <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-semibold text-slate-950">
                        Unread
                      </span>
                    ) : null}
                    <time
                      dateTime={item.createdAt}
                      className="text-[11px] text-slate-400"
                    >
                      {formatTimestamp(item.createdAt)}
                    </time>
                  </div>
                  <p className="text-sm font-semibold text-white">{item.title}</p>
                  <p className="text-xs text-slate-300">{item.message}</p>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenNotificationTarget(item);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <span>Open</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </button>
                  {!item.read ? (
                    <button
                      type="button"
                      onClick={() => {
                        onMarkRead(item);
                      }}
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                    >
                      Mark read
                    </button>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
