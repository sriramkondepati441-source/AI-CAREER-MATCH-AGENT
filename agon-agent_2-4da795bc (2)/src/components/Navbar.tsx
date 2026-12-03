import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Logo from './Logo';

export default function Navbar() {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Logo />

        <nav className="hidden items-center gap-7 md:flex">
          <a href="/#features" className="text-sm font-medium text-slate-600 transition hover:text-navy-900">
            Features
          </a>
          <a href="/#how-it-works" className="text-sm font-medium text-slate-600 transition hover:text-navy-900">
            How it works
          </a>
          <NavLink
            to="/jobs"
            className={({ isActive }) =>
              `text-sm font-medium transition ${isActive ? 'text-brand-700' : 'text-slate-600 hover:text-navy-900'}`
            }
          >
            Browse jobs
          </NavLink>
        </nav>

        <div className="flex items-center gap-2.5">
          {user ? (
            <Link
              to="/dashboard"
              className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-navy-800"
            >
              Open dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-lg px-3 py-2 text-sm font-semibold text-navy-800 transition hover:bg-slate-100"
              >
                Sign in
              </Link>
              <Link
                to="/login?mode=signup"
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-700"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
