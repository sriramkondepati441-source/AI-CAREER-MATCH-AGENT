import { Link } from 'react-router-dom';

/** Brand mark: a node graph resolving into a target - "match found". */
export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} role="img" aria-label="AI Career Match Agent">
      <defs>
        <linearGradient id="acm-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#acm-gradient)" />
      <circle cx="20" cy="20" r="9.5" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeOpacity="0.9" />
      <circle cx="20" cy="20" r="3.4" fill="#ffffff" />
      <path d="M27.5 12.5 33 7" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="33.5" cy="6.5" r="2.6" fill="#ffffff" />
    </svg>
  );
}

export default function Logo({
  to = '/',
  variant = 'dark',
  className = '',
}: {
  to?: string;
  variant?: 'dark' | 'light';
  className?: string;
}) {
  return (
    <Link to={to} className={`group inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className="h-8 w-8 transition-transform duration-200 group-hover:scale-105" />
      <span className="flex flex-col leading-none">
        <span
          className={`font-display text-base font-bold tracking-tight ${
            variant === 'light' ? 'text-white' : 'text-navy-900'
          }`}
        >
          CareerMatch
        </span>
        <span className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${variant === 'light' ? 'text-brand-200' : 'text-brand-600'}`}>
          AI Agent
        </span>
      </span>
    </Link>
  );
}
