import { LogIn, ShieldAlert } from 'lucide-react';
import { ReportForm } from '../components/ReportForm';
import { getMissingFirebaseEnvKeys } from '../config/firebase';
import type { AuthUserSummary } from '../services/authService';
import { createReport } from '../services/reportService';
import type { ItemReport, ReportType, VerificationQuestionSecret } from '../types';
import type { ValidatedReportPayload } from '../utils/validation';

interface ReportPageProps {
  reportType: ReportType;
  user: AuthUserSummary | null;
  firebaseReady: boolean;
  authBusy: boolean;
  onLoginGoogle: () => void;
  onLoginGuest: () => void;
  onReportCreated: (report: ItemReport) => void;
  onCreateDemoReport?: (
    payload: ValidatedReportPayload,
    imageFile: File | null,
    submissionToken: string,
    privateQuestions?: VerificationQuestionSecret[],
  ) => ItemReport;
  onViewDashboard: () => void;
  onViewMatches?: (createdReportId: string) => void;
}

export function ReportPage({
  reportType,
  user,
  firebaseReady,
  authBusy,
  onLoginGoogle,
  onLoginGuest,
  onReportCreated,
  onCreateDemoReport,
  onViewDashboard,
  onViewMatches,
}: ReportPageProps) {
  const isLost = reportType === 'lost';
  const isDemoMode = !firebaseReady && Boolean(onCreateDemoReport);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
          {isLost ? 'File Missing Item Case' : 'Log Recovered Item'}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
          {isLost ? 'Report a Lost Item' : 'Report a Found Item'}
        </h1>
        <p className="mt-2 text-sm text-slate-300">
          {isLost
            ? 'Provide accurate details and an optional reference photo so finders and the matching engine can locate your item.'
            : 'Upload a clear photo and description. Avoid posting private identifying secrets in the public description.'}
        </p>
      </div>

      {!firebaseReady ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-sm text-amber-200"
        >
          <ShieldAlert
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-400"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-white">
              {isDemoMode
                ? 'Local Demo Mode — Reports save to browser session only'
                : 'Firebase is not configured yet'}
            </p>
            <p className="mt-1 text-xs text-amber-200/90">
              Add your Firebase Web App credentials in <code>.env.local</code> (local) or
              Vercel <strong>Environment Variables</strong> (hosted, then redeploy without
              build cache) to persist reports and compressed item photos to Cloud
              Firestore.
            </p>
            <p className="mt-1.5 text-[11px] text-amber-300/90">
              Missing in this build:{' '}
              <code>{getMissingFirebaseEnvKeys().join(', ') || 'Unknown'}</code>
            </p>
          </div>
        </div>
      ) : null}

      {firebaseReady && !user ? (
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-[#0d1424] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Sign in required to submit reports
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Firestore security rules tie each report to your authenticated Firebase UID
              so only you can manage or close your case.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={authBusy}
              onClick={onLoginGoogle}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Google Sign-In</span>
            </button>
            <button
              type="button"
              disabled={authBusy}
              onClick={onLoginGuest}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
            >
              Guest Session
            </button>
          </div>
        </div>
      ) : null}

      <ReportForm
        reportType={reportType}
        disabled={firebaseReady ? !user : !isDemoMode}
        onViewDashboard={onViewDashboard}
        onViewMatches={onViewMatches}
        onSubmitReport={async (
          payload: ValidatedReportPayload,
          imageFile: File | null,
          submissionToken: string,
          privateQuestions?: VerificationQuestionSecret[],
        ) => {
          if (!firebaseReady && onCreateDemoReport) {
            const demoCreated = onCreateDemoReport(
              payload,
              imageFile,
              submissionToken,
              privateQuestions,
            );
            onReportCreated(demoCreated);
            return demoCreated;
          }

          if (!user) {
            throw new Error('Please sign in before submitting a report.');
          }
          const created = await createReport({
            payload,
            imageFile,
            user,
            clientSubmissionId: submissionToken,
            privateQuestions,
          });
          onReportCreated(created);
          return created;
        }}
      />
    </div>
  );
}
