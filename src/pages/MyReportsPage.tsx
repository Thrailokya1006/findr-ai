import { useState } from 'react';
import {
  AlertTriangle,
  FolderOpen,
  Loader2,
  LogIn,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { NotificationCenter } from '../components/NotificationCenter';
import { ReportCard } from '../components/ReportCard';
import { getMissingFirebaseEnvKeys } from '../config/firebase';
import { CLAIM_STATUS_LABELS } from '../lib/verificationWorkflow';
import type { AuthUserSummary } from '../services/authService';
import { updateReportStatus } from '../services/reportService';
import type { AppNotification, ClaimRecord, ItemReport, ItemStatus } from '../types';

interface MyReportsPageProps {
  user: AuthUserSummary | null;
  firebaseReady: boolean;
  isDemoMode: boolean;
  authBusy: boolean;
  reports: ItemReport[];
  claims?: ClaimRecord[];
  notifications?: AppNotification[];
  loading: boolean;
  error: string | null;
  onLoginGoogle: () => void;
  onLoginGuest: () => void;
  onRefresh: () => Promise<void>;
  onUpdateStatus?: (report: ItemReport, nextStatus: ItemStatus) => Promise<void>;
  onMarkNotificationRead?: (notification: AppNotification) => void;
  onMarkAllNotificationsRead?: () => void;
  onOpenNotificationTarget?: (notification: AppNotification) => void;
  onOpenVerification?: (reportId: string) => void;
  onReportLost: () => void;
}

export function MyReportsPage({
  user,
  firebaseReady,
  isDemoMode,
  authBusy,
  reports,
  claims = [],
  notifications = [],
  loading,
  error,
  onLoginGoogle,
  onLoginGuest,
  onRefresh,
  onUpdateStatus,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenNotificationTarget,
  onOpenVerification,
  onReportLost,
}: MyReportsPageProps) {
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const openCount = reports.filter((r) => r.status === 'open').length;
  const pendingCount = reports.filter((r) => r.status === 'claim_pending').length;
  const returnedCount = reports.filter((r) => r.status === 'returned').length;

  const handleStatusChange = async (report: ItemReport, nextStatus: ItemStatus) => {
    if (onUpdateStatus) {
      setUpdatingId(report.id);
      setActionError(null);
      try {
        await onUpdateStatus(report, nextStatus);
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : 'Unable to update report status.',
        );
      } finally {
        setUpdatingId(null);
      }
      return;
    }

    if (!user) {
      return;
    }

    setUpdatingId(report.id);
    setActionError(null);
    try {
      await updateReportStatus(
        report.id,
        nextStatus,
        user.uid,
        report.reporterId,
        report.status,
      );
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update report status.',
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const canViewReports = Boolean(user) || isDemoMode;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Case Ownership &amp; Recovery Tracking
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
            My Reports &amp; Recovery Tracking
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Track notifications, submitted Lost &amp; Found reports, active ownership
            claims, and confirmed returns.
          </p>
        </div>

        {canViewReports && firebaseReady ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              void onRefresh();
            }}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw
              className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        ) : null}
      </div>

      {canViewReports &&
      onMarkNotificationRead &&
      onMarkAllNotificationsRead &&
      onOpenNotificationTarget ? (
        <NotificationCenter
          notifications={notifications}
          isDemoMode={isDemoMode}
          onMarkRead={onMarkNotificationRead}
          onMarkAllRead={onMarkAllNotificationsRead}
          onOpenNotificationTarget={onOpenNotificationTarget}
        />
      ) : null}

      {canViewReports ? (
        <section aria-label="Recovery summary" className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-4">
            <p className="text-xs text-slate-400">Open Cases</p>
            <p className="mt-1 text-2xl font-semibold text-white">{openCount}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-4">
            <p className="text-xs text-slate-400">Claim Pending</p>
            <p className="mt-1 text-2xl font-semibold text-amber-300">{pendingCount}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-4">
            <p className="text-xs text-slate-400">Confirmed Returned</p>
            <p className="mt-1 text-2xl font-semibold text-emerald-400">
              {returnedCount}
            </p>
          </div>
        </section>
      ) : null}

      {!firebaseReady ? (
        <div
          role="status"
          className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-sm text-amber-200"
        >
          <p className="font-semibold text-white">
            Sample / Demo Mode — Firebase not connected yet
          </p>
          <p className="mt-1 text-xs text-amber-200/90">
            Showing sample user cases and local session updates. Configure{' '}
            <code>.env.local</code> (local) or Vercel{' '}
            <strong>Environment Variables</strong> (hosted) to persist reports, claims,
            and notifications to Firestore.
          </p>
          <p className="mt-1.5 text-[11px] text-amber-300/90">
            Missing in this build:{' '}
            <code>{getMissingFirebaseEnvKeys().join(', ') || 'Unknown'}</code>
          </p>
        </div>
      ) : null}

      {firebaseReady && !user ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0d1424] p-8 text-center">
          <h2 className="text-base font-semibold text-white">
            Sign in to view your reports
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs text-slate-400">
            Your reports, claims, and notifications are linked to your Firebase
            Authentication UID.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={authBusy}
              onClick={onLoginGoogle}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Google Sign-In</span>
            </button>
            <button
              type="button"
              disabled={authBusy}
              onClick={onLoginGuest}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
            >
              Guest Session
            </button>
          </div>
        </div>
      ) : null}

      {actionError || error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-rose-400"
            aria-hidden="true"
          />
          <span>{actionError ?? error}</span>
        </div>
      ) : null}

      {canViewReports && loading && reports.length === 0 ? (
        <div
          role="status"
          className="flex items-center justify-center gap-2.5 rounded-2xl border border-slate-800 bg-[#0d1424] py-14 text-sm text-slate-300"
        >
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" aria-hidden="true" />
          <span>Loading your reports...</span>
        </div>
      ) : null}

      {canViewReports && !loading && !error && reports.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-[#0d1424] px-6 py-14 text-center">
          <FolderOpen className="h-10 w-10 text-slate-500" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-white">
            You have not filed any reports yet
          </h2>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            When you report a lost or found item, it will appear here so you can track and
            update its status.
          </p>
          <button
            type="button"
            onClick={onReportLost}
            className="mt-4 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
          >
            File your first report
          </button>
        </div>
      ) : null}

      {canViewReports && reports.length > 0 ? (
        <section aria-labelledby="my-filed-reports-heading" className="space-y-3">
          <h2 id="my-filed-reports-heading" className="text-sm font-semibold text-white">
            My Filed Reports ({reports.length})
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reports.map((report) => (
              <ReportCard
                key={report.id}
                report={report}
                showOwnerActions
                updatingStatus={updatingId === report.id}
                onStatusChange={(targetReport, nextStatus) => {
                  void handleStatusChange(targetReport, nextStatus);
                }}
              />
            ))}
          </div>
        </section>
      ) : null}

      {canViewReports && claims.length > 0 ? (
        <section aria-labelledby="claim-tracking-heading" className="space-y-3">
          <h2 id="claim-tracking-heading" className="text-sm font-semibold text-white">
            Verification &amp; Recovery Activity ({claims.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {claims.map((claim) => (
              <article
                key={claim.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0d1424] p-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                      <ShieldCheck
                        className="h-3.5 w-3.5 text-emerald-400"
                        aria-hidden="true"
                      />
                      <span>Report {claim.reportId}</span>
                    </span>
                    <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                      {CLAIM_STATUS_LABELS[claim.status]}
                    </span>
                  </div>
                  <p className="text-slate-400">
                    Updated: {new Date(claim.updatedAt).toLocaleString()}
                  </p>
                  {claim.reviewerNote ? (
                    <p className="text-slate-200">Note: {claim.reviewerNote}</p>
                  ) : null}
                </div>

                {onOpenVerification ? (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenVerification(claim.reportId);
                    }}
                    className="mt-3 self-start rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    Open in Verify
                  </button>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
