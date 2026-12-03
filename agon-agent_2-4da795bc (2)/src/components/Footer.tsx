import { Link } from 'react-router-dom';
import Logo from './Logo';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-center">
          <div>
            <Logo />
            <p className="mt-3 max-w-sm text-sm text-slate-500">
              Explainable AI job matching for college students and fresh graduates. Built with Supabase, React and a
              transparent scoring engine.
            </p>
          </div>
          <div className="flex flex-wrap gap-8 text-sm">
            <div className="flex flex-col gap-2">
              <span className="font-semibold text-navy-900">Product</span>
              <a href="/#features" className="text-slate-500 transition hover:text-navy-900">
                Features
              </a>
              <a href="/#how-it-works" className="text-slate-500 transition hover:text-navy-900">
                How it works
              </a>
              <Link to="/jobs" className="text-slate-500 transition hover:text-navy-900">
                Job board
              </Link>
            </div>
            <div className="flex flex-col gap-2">
              <span className="font-semibold text-navy-900">Account</span>
              <Link to="/login" className="text-slate-500 transition hover:text-navy-900">
                Sign in
              </Link>
              <Link to="/login?mode=signup" className="text-slate-500 transition hover:text-navy-900">
                Create account
              </Link>
              <Link to="/dashboard" className="text-slate-500 transition hover:text-navy-900">
                Dashboard
              </Link>
            </div>
          </div>
        </div>
        <p className="mt-8 border-t border-slate-100 pt-6 text-xs text-slate-400">
          © {new Date().getFullYear()} AI Career Match Agent. Match scores are explainable estimates, not hiring guarantees.
        </p>
      </div>
    </footer>
  );
}
