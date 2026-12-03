import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  UserRound,
  Compass,
  Sparkles,
  BookmarkCheck,
  ShieldCheck,
  Menu,
  X,
  LogOut,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { initials } from '../../lib/format';
import Logo from '../Logo';
import Navbar from '../Navbar';
import Footer from '../Footer';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/profile', label: 'My profile', icon: UserRound },
  { to: '/jobs', label: 'Discover jobs', icon: Compass },
  { to: '/recommendations', label: 'AI matches', icon: Sparkles },
  { to: '/saved', label: 'Saved & applied', icon: BookmarkCheck },
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { profile, completion, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="flex h-full flex-col bg-navy-900 text-slate-300">
      <div className="flex h-16 items-center px-5">
        <Logo variant="light" />
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive ? 'bg-white/12 text-white shadow-xs' : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`
              }
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              {item.label}
            </NavLink>
          );
        })}

        {profile?.is_admin && (
          <NavLink
            to="/admin"
            onClick={onNavigate}
            className={({ isActive }) =>
              `mt-2 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive ? 'bg-brand-600 text-white' : 'text-brand-200 hover:bg-white/6 hover:text-white'
              }`
            }
          >
            <ShieldCheck className="h-4.5 w-4.5 shrink-0" />
            Admin console
          </NavLink>
        )}

        {completion && completion.percentage < 100 && (
          <div className="mt-6 rounded-xl bg-white/6 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">Profile strength</span>
              <span className="font-semibold text-brand-200">{completion.percentage}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
              <div
                className="h-full rounded-full bg-brand-400 transition-all duration-500"
                style={{ width: `${completion.percentage}%` }}
              />
            </div>
            <Link
              to="/profile"
              onClick={onNavigate}
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-brand-200 transition hover:text-white"
            >
              Complete your profile
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        )}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
            {initials(profile?.full_name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{profile?.full_name ?? 'Student'}</p>
            <p className="truncate text-xs text-slate-400">{profile?.email ?? ''}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-white/6 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );
}

/** Authenticated shell (sidebar) with a public fallback for signed-out visitors. */
export default function AppLayout() {
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50">
        <Navbar />
        <main className="flex-1">
          <Outlet />
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <SidebarContent />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-navy-950/60" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <div className="relative z-10 h-full w-72 max-w-[85vw]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-3 z-20 rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-navy-800 transition hover:bg-slate-100"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Logo />
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
