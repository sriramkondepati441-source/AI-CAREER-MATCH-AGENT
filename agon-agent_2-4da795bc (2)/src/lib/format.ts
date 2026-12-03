/** Formatting helpers used across the UI. */

export function formatSalary(
  min: number | null | undefined,
  max: number | null | undefined,
  currency = 'USD',
): string {
  if (!min && !max) return 'Salary not listed';
  const symbol = currency === 'USD' ? '$' : currency === 'INR' ? '₹' : currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : `${currency} `;
  const compact = (value: number) => {
    if (value >= 1000) {
      const thousands = value / 1000;
      return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}k`;
    }
    return String(value);
  };
  if (min && max && min !== max) return `${symbol}${compact(min)} – ${symbol}${compact(max)}`;
  return `${symbol}${compact((max ?? min) as number)}`;
}

export function formatRelativeDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const day = 24 * 60 * 60 * 1000;
  const days = Math.floor(diffMs / day);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)} week${days < 14 ? '' : 's'} ago`;
  if (days < 365) return `${Math.floor(days / 30)} month${days < 60 ? '' : 's'} ago`;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short' });
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function initials(name: string | null | undefined): string {
  if (!name) return 'ST';
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || 'ST';
}

export function bandColor(band: string): { text: string; bg: string; ring: string; stroke: string } {
  switch (band) {
    case 'excellent':
      return { text: 'text-emerald-700', bg: 'bg-emerald-50', ring: 'ring-emerald-200', stroke: '#059669' };
    case 'strong':
      return { text: 'text-brand-700', bg: 'bg-brand-50', ring: 'ring-brand-200', stroke: '#2563eb' };
    case 'moderate':
      return { text: 'text-amber-700', bg: 'bg-amber-50', ring: 'ring-amber-200', stroke: '#d97706' };
    default:
      return { text: 'text-slate-600', bg: 'bg-slate-100', ring: 'ring-slate-200', stroke: '#64748b' };
  }
}

export function statusLabel(status: string): { label: string; classes: string } {
  switch (status) {
    case 'applied':
      return { label: 'Applied', classes: 'bg-brand-50 text-brand-700 ring-brand-200' };
    case 'interviewing':
      return { label: 'Interviewing', classes: 'bg-amber-50 text-amber-700 ring-amber-200' };
    case 'offer':
      return { label: 'Offer', classes: 'bg-emerald-50 text-emerald-700 ring-emerald-200' };
    case 'rejected':
      return { label: 'Rejected', classes: 'bg-rose-50 text-rose-700 ring-rose-200' };
    case 'withdrawn':
      return { label: 'Withdrawn', classes: 'bg-slate-100 text-slate-600 ring-slate-200' };
    default:
      return { label: status, classes: 'bg-slate-100 text-slate-600 ring-slate-200' };
  }
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
