import { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { Navbar, type AppView } from './components/Navbar';
import { useAppWorkflow } from './hooks/useAppWorkflow';
import { useAuth } from './hooks/useAuth';
import { DashboardPage } from './pages/DashboardPage';
import { DiscoveryPage } from './pages/DiscoveryPage';
import { MatchCenterPage } from './pages/MatchCenterPage';
import { MyReportsPage } from './pages/MyReportsPage';
import { ReportPage } from './pages/ReportPage';
import { VerificationPage } from './pages/VerificationPage';
import type { AppNotification } from './types';

export function App() {
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [selectedMatchReportId, setSelectedMatchReportId] = useState<string | null>(null);
  const [selectedVerifyReportId, setSelectedVerifyReportId] = useState<string | null>(
    null,
  );

  const {
    user,
    authBusy,
    authError,
    firebaseReady,
    loginWithGoogle,
    loginAsGuest,
    logout,
    clearAuthError,
  } = useAuth();

  const workflow = useAppWorkflow(user, firebaseReady);

  const handleOpenNotificationTarget = (notification: AppNotification) => {
    workflow.handleMarkNotificationRead(notification);
    if (notification.type === 'potential_match') {
      setSelectedMatchReportId(notification.reportId);
      setActiveView('match-center');
      return;
    }
    setSelectedVerifyReportId(notification.reportId);
    setActiveView('verification');
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#070b14] text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-emerald-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-950"
      >
        Skip to main content
      </a>

      <Navbar
        activeView={activeView}
        onNavigate={setActiveView}
        user={user}
        firebaseReady={firebaseReady}
        authBusy={authBusy}
        unreadNotificationsCount={workflow.unreadNotificationsCount}
        onLoginGoogle={() => {
          void loginWithGoogle();
        }}
        onLoginGuest={() => {
          void loginAsGuest();
        }}
        onLogout={() => {
          void logout();
        }}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6"
      >
        {authError ? (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <div className="flex items-center gap-2">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-rose-400"
                aria-hidden="true"
              />
              <span>{authError}</span>
            </div>
            <button
              type="button"
              onClick={clearAuthError}
              aria-label="Dismiss authentication message"
              className="text-rose-200 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {activeView === 'dashboard' ? (
          <DashboardPage
            reports={workflow.activeReports}
            loading={workflow.isDemoMode ? false : workflow.publicFeed.loading}
            error={workflow.isDemoMode ? null : workflow.publicFeed.error}
            hasMore={workflow.isDemoMode ? false : workflow.publicFeed.hasMore}
            firebaseReady={firebaseReady}
            onRefresh={() => {
              void workflow.publicFeed.refresh();
            }}
            onLoadMore={workflow.publicFeed.loadMore}
            onReportLost={() => {
              setActiveView('report-lost');
            }}
            onReportFound={() => {
              setActiveView('report-found');
            }}
            onOpenDiscovery={() => {
              setActiveView('discovery');
            }}
          />
        ) : null}

        {activeView === 'report-lost' || activeView === 'report-found' ? (
          <ReportPage
            reportType={activeView === 'report-lost' ? 'lost' : 'found'}
            user={user}
            firebaseReady={firebaseReady}
            authBusy={authBusy}
            onLoginGoogle={() => {
              void loginWithGoogle();
            }}
            onLoginGuest={() => {
              void loginAsGuest();
            }}
            onReportCreated={workflow.handleReportCreated}
            onCreateDemoReport={
              workflow.isDemoMode ? workflow.handleCreateDemoReport : undefined
            }
            onViewDashboard={() => {
              setActiveView('dashboard');
            }}
            onViewMatches={(createdReportId) => {
              setSelectedMatchReportId(createdReportId);
              setActiveView('match-center');
            }}
          />
        ) : null}

        {activeView === 'discovery' ? (
          <DiscoveryPage
            reports={workflow.activeReports}
            isDemoMode={workflow.isDemoMode}
            onInspectInMatchCenter={(reportId) => {
              setSelectedMatchReportId(reportId);
              setActiveView('match-center');
            }}
            onStartClaim={(reportId) => {
              setSelectedVerifyReportId(reportId);
              setActiveView('verification');
            }}
          />
        ) : null}

        {activeView === 'match-center' ? (
          <MatchCenterPage
            reports={workflow.activeReports}
            selectedReportId={selectedMatchReportId}
            onSelectReport={setSelectedMatchReportId}
            onInitiateClaim={(foundReportId) => {
              setSelectedVerifyReportId(foundReportId);
              setActiveView('verification');
            }}
          />
        ) : null}

        {activeView === 'verification' ? (
          <VerificationPage
            reports={workflow.activeReports}
            claims={workflow.activeClaims}
            selectedFoundReportId={selectedVerifyReportId}
            currentUserId={workflow.activeUserId}
            currentUserName={workflow.activeUserName}
            isDemoMode={workflow.isDemoMode}
            onSelectFoundReport={setSelectedVerifyReportId}
            onSubmitClaim={workflow.handleSubmitClaim}
            onSubmitFollowUp={workflow.handleSubmitFollowUp}
            onReviewClaim={workflow.handleReviewClaim}
            onLoadFinderQuestions={workflow.handleLoadFinderQuestions}
            onSaveFinderQuestions={workflow.handleSaveFinderQuestions}
          />
        ) : null}

        {activeView === 'my-reports' ? (
          <MyReportsPage
            user={user}
            firebaseReady={firebaseReady}
            isDemoMode={workflow.isDemoMode}
            authBusy={authBusy}
            reports={workflow.myActiveReports}
            claims={workflow.activeClaims}
            notifications={workflow.activeNotifications}
            loading={workflow.isDemoMode ? false : workflow.myFeed.loading}
            error={workflow.isDemoMode ? null : workflow.myFeed.error}
            onLoginGoogle={() => {
              void loginWithGoogle();
            }}
            onLoginGuest={() => {
              void loginAsGuest();
            }}
            onRefresh={workflow.myFeed.refresh}
            onUpdateStatus={
              workflow.isDemoMode ? workflow.handleUpdateDemoStatus : undefined
            }
            onMarkNotificationRead={workflow.handleMarkNotificationRead}
            onMarkAllNotificationsRead={workflow.handleMarkAllNotificationsRead}
            onOpenNotificationTarget={handleOpenNotificationTarget}
            onOpenVerification={(reportId) => {
              setSelectedVerifyReportId(reportId);
              setActiveView('verification');
            }}
            onReportLost={() => {
              setActiveView('report-lost');
            }}
          />
        ) : null}
      </main>

      <footer className="border-t border-slate-800/80 bg-[#090e1a] py-4 text-center text-xs text-slate-500">
        FINDR.AI &middot; Built on React, TypeScript, Firebase &amp; Gemini
      </footer>
    </div>
  );
}
