import {
  ClipboardList,
  FolderHeart,
  GitCompare,
  LogIn,
  LogOut,
  PlusCircle,
  Radar,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { AuthUserSummary } from '../services/authService';

export type AppView =
  | 'dashboard'
  | 'report-lost'
  | 'report-found'
  | 'discovery'
  | 'match-center'
  | 'verification'
  | 'my-reports';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: AuthUserSummary | null;
  firebaseReady: boolean;
  authBusy: boolean;
  unreadNotificationsCount?: number;
  onLoginGoogle: () => void;
  onLoginGuest: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Search }> = [
  { id: 'dashboard', label: 'Dashboard', icon: Search },
  { id: 'report-lost', label: 'Report Lost', icon: PlusCircle },
  { id: 'report-found', label: 'Report Found', icon: ClipboardList },
  { id: 'discovery', label: 'AI Discovery', icon: Sparkles },
  { id: 'match-center', label: 'Match Center', icon: GitCompare },
  { id: 'verification', label: 'Verify', icon: ShieldCheck },
  { id: 'my-reports', label: 'My Reports', icon: FolderHeart },
];

export function Navbar({
  activeView,
  onNavigate,
  user,
  firebaseReady,
  authBusy,
  unreadNotificationsCount = 0,
  onLoginGoogle,
  onLoginGuest,
  onLogout,
}: NavbarProps) {
  return (
    <header className="border-b border-slate-800/80 bg-[#0b1120]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
              aria-hidden="true"
            >
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-semibold tracking-tight text-white">
                FINDR<span className="text-emerald-400">.AI</span>
              </p>
              <p className="text-xs text-slate-400">The Lost &amp; Found Detective</p>
            </div>
          </div>

          <div
            className="inline-flex items-center gap-2 rounded-full border border-slate-700/80 bg-slate-900/80 px-3 py-1 text-xs font-medium text-slate-300 lg:hidden"
            role="status"
          >
            <span
              className={
                firebaseReady
                  ? 'h-2 w-2 rounded-full bg-emerald-400'
                  : 'h-2 w-2 rounded-full bg-amber-400'
              }
              aria-hidden="true"
            />
            <span>{firebaseReady ? 'Firebase Env' : 'Demo Mode'}</span>
          </div>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex flex-wrap items-center gap-1.5"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onNavigate(id);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={
                  isActive
                    ? 'inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 transition-colors'
                    : 'inline-flex items-center gap-1.5 rounded-lg border border-transparent px-3 py-2 text-xs font-medium text-slate-300 hover:border-slate-700 hover:bg-slate-800/70 hover:text-white transition-colors'
                }
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
                {id === 'my-reports' && unreadNotificationsCount > 0 ? (
                  <span
                    aria-label={`${String(unreadNotificationsCount)} unread notifications`}
                    className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-slate-950"
                  >
                    {unreadNotificationsCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="hidden lg:inline-flex items-center gap-2 rounded-full border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300"
            role="status"
          >
            <span
              className={
                firebaseReady
                  ? 'h-2 w-2 rounded-full bg-emerald-400'
                  : 'h-2 w-2 rounded-full bg-amber-400'
              }
              aria-hidden="true"
            />
            <span>{firebaseReady ? 'Firebase Config Loaded' : 'Sample / Demo Mode'}</span>
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200">
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>{user.displayName}</span>
              </span>
              <button
                type="button"
                disabled={authBusy}
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!firebaseReady || authBusy}
                onClick={onLoginGoogle}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Google Sign-In</span>
              </button>
              <button
                type="button"
                disabled={!firebaseReady || authBusy}
                onClick={onLoginGuest}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>Guest Session</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
