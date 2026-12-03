import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-900 text-white">
        <Compass className="h-7 w-7" />
      </div>
      <h1 className="mt-6 font-display text-3xl font-bold text-navy-900">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        The page you are looking for does not exist or may have moved.
      </p>
      <div className="mt-6 flex gap-3">
        <Link to="/" className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-navy-800 hover:bg-slate-50">
          Back home
        </Link>
        <Link to="/dashboard" className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
