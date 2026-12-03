import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X, ChevronLeft, ChevronRight, Sparkles, Lock } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { Job, JobsResponse } from '../lib/types';
import JobCard from '../components/JobCard';
import SkillInput from '../components/SkillInput';
import { CardSkeleton } from '../components/ui/Loading';
import { EmptyState, ErrorBanner } from '../components/ui/Feedback';

interface Filters {
  q: string;
  roles: string[];
  experience: string[];
  workModes: string[];
  employmentTypes: string[];
  location: string;
  skills: string[];
  salaryMin: string;
  sort: string;
}

const DEFAULT_FILTERS: Filters = {
  q: '',
  roles: [],
  experience: [],
  workModes: [],
  employmentTypes: [],
  location: '',
  skills: [],
  salaryMin: '',
  sort: 'newest',
};

const SALARY_OPTIONS = [
  { value: '', label: 'Any salary' },
  { value: '40000', label: '$40k+' },
  { value: '80000', label: '$80k+' },
  { value: '120000', label: '$120k+' },
  { value: '160000', label: '$160k+' },
];

export default function JobsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [filters, setFilters] = useState<Filters>(() => ({
    ...DEFAULT_FILTERS,
    q: searchParams.get('q') ?? '',
    roles: searchParams.get('role')?.split(',').filter(Boolean) ?? [],
  }));
  const [searchInput, setSearchInput] = useState(filters.q);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<JobsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  const [savingJobId, setSavingJobId] = useState<number | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.jobs.list({
        q: filters.q,
        role: filters.roles,
        experience: filters.experience,
        work_mode: filters.workModes,
        employment_type: filters.employmentTypes,
        location: filters.location,
        skills: filters.skills,
        salary_min: filters.salaryMin ? Number(filters.salaryMin) : undefined,
        sort: filters.sort,
        page,
        limit: 10,
      });
      setData(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load jobs.');
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!user) {
      setSavedIds(new Set());
      return;
    }
    api.saved
      .list()
      .then((response) => setSavedIds(new Set(response.saved.map((item) => item.job.id))))
      .catch(() => setSavedIds(new Set()));
  }, [user]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (filters.q) next.set('q', filters.q);
    if (filters.roles.length) next.set('role', filters.roles.join(','));
    setSearchParams(next, { replace: true });
  }, [filters.q, filters.roles, setSearchParams]);

  const handleToggleSave = async (job: Job) => {
    if (!user) {
      toast('Sign in to save jobs', 'info');
      return;
    }
    setSavingJobId(job.id);
    try {
      const response = await api.saved.toggle(job.id);
      setSavedIds((current) => {
        const next = new Set(current);
        if (response.saved) next.add(job.id);
        else next.delete(job.id);
        return next;
      });
      toast(response.saved ? 'Job saved' : 'Removed from saved jobs', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update saved jobs.', 'error');
    } finally {
      setSavingJobId(null);
    }
  };

  const toggleArrayValue = (key: 'roles' | 'experience' | 'workModes' | 'employmentTypes', value: string) => {
    setPage(1);
    setFilters((current) => ({
      ...current,
      [key]: current[key].includes(value) ? current[key].filter((item) => item !== value) : [...current[key], value],
    }));
  };

  const activeFilterCount = useMemo(
    () =>
      filters.roles.length +
      filters.experience.length +
      filters.workModes.length +
      filters.employmentTypes.length +
      filters.skills.length +
      (filters.location ? 1 : 0) +
      (filters.salaryMin ? 1 : 0),
    [filters],
  );

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSearchInput('');
    setPage(1);
  };

  const filterPanel = (
    <div className="space-y-6">
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-400">Role family</h3>
        <div className="mt-2.5 space-y-1.5">
          {(data?.facets.roles ?? []).map((facet) => (
            <Checkbox
              key={facet.value}
              label={facet.value}
              count={facet.count}
              checked={filters.roles.includes(facet.value)}
              onChange={() => toggleArrayValue('roles', facet.value)}
            />
          ))}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-400">Experience level</h3>
        <div className="mt-2.5 space-y-1.5">
          {(data?.facets.experience_levels ?? []).map((facet) => (
            <Checkbox
              key={facet.value}
              label={facet.value}
              count={facet.count}
              checked={filters.experience.includes(facet.value)}
              onChange={() => toggleArrayValue('experience', facet.value)}
            />
          ))}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-400">Work mode</h3>
        <div className="mt-2.5 space-y-1.5">
          {(data?.facets.work_modes ?? []).map((facet) => (
            <Checkbox
              key={facet.value}
              label={facet.value}
              count={facet.count}
              checked={filters.workModes.includes(facet.value)}
              onChange={() => toggleArrayValue('workModes', facet.value)}
            />
          ))}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-400">Employment type</h3>
        <div className="mt-2.5 space-y-1.5">
          {(data?.facets.employment_types ?? []).map((facet) => (
            <Checkbox
              key={facet.value}
              label={facet.value}
              count={facet.count}
              checked={filters.employmentTypes.includes(facet.value)}
              onChange={() => toggleArrayValue('employmentTypes', facet.value)}
            />
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="filter-location" className="text-xs font-bold uppercase tracking-wide text-slate-400">
          Location
        </label>
        <input
          id="filter-location"
          value={filters.location}
          onChange={(event) => {
            setPage(1);
            setFilters((current) => ({ ...current, location: event.target.value }));
          }}
          placeholder="City or country"
          className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-navy-900 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="filter-salary" className="text-xs font-bold uppercase tracking-wide text-slate-400">
          Minimum salary
        </label>
        <select
          id="filter-salary"
          value={filters.salaryMin}
          onChange={(event) => {
            setPage(1);
            setFilters((current) => ({ ...current, salaryMin: event.target.value }));
          }}
          className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-navy-900 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
        >
          {SALARY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Must-have skills</span>
        <div className="mt-2">
          <SkillInput
            value={filters.skills}
            max={8}
            placeholder="e.g. React"
            onChange={(next) => {
              setPage(1);
              setFilters((current) => ({ ...current, skills: next }));
            }}
          />
        </div>
      </div>

      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={resetFilters}
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-navy-800 transition hover:bg-slate-50"
        >
          Clear all filters ({activeFilterCount})
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900 sm:text-3xl">Discover jobs</h1>
          <p className="mt-1 text-sm text-slate-600">
            {data?.personalized
              ? 'Every listing is scored against your profile — green chips are skills you already have.'
              : 'Browse open roles. Sign in to see your personal match score for each one.'}
          </p>
        </div>
        {user && (
          <Link
            to="/recommendations"
            className="inline-flex items-center gap-2 self-start rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            <Sparkles className="h-4 w-4" />
            View ranked matches
          </Link>
        )}
      </div>

      {!user && (
        <div className="flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50/70 px-5 py-4">
          <Lock className="h-5 w-5 shrink-0 text-brand-600" />
          <p className="text-sm text-brand-900">
            <Link to="/login?redirect=/jobs" className="font-semibold underline">
              Sign in
            </Link>{' '}
            to unlock personal match scores, skill gaps and one-click applications.
          </p>
        </div>
      )}

      {/* Search bar */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setFilters((current) => ({ ...current, q: searchInput.trim() }));
        }}
        className="flex flex-col gap-3 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search title, company, skill or keyword…"
            aria-label="Search jobs"
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-10 text-sm text-navy-900 transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="submit"
            className="rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800"
          >
            Search
          </button>
          <select
            value={filters.sort}
            onChange={(event) => {
              setPage(1);
              setFilters((current) => ({ ...current, sort: event.target.value }));
            }}
            aria-label="Sort jobs"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-navy-800 focus:border-brand-500 focus:outline-none"
          >
            <option value="newest">Newest first</option>
            {user && <option value="match">Best match</option>}
            <option value="salary">Highest salary</option>
          </select>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((open) => !open)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-navy-800 lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" />
            {activeFilterCount > 0 && <span className="text-brand-700">{activeFilterCount}</span>}
          </button>
        </div>
      </form>

      <div className="grid gap-6 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <div className="hidden rounded-2xl border border-slate-200 bg-white p-5 lg:block">{filterPanel}</div>
          {mobileFiltersOpen && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:hidden">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-navy-900">Filters</h2>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close filters"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {filterPanel}
            </div>
          )}
        </aside>

        <section className="lg:col-span-9">
          <div className="mb-3 flex items-center justify-between text-sm text-slate-600">
            <span>
              {loading ? 'Searching…' : `${data?.total ?? 0} ${data?.total === 1 ? 'role' : 'roles'} found`}
            </span>
            {filters.q && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setFilters((current) => ({ ...current, q: '' }));
                }}
                className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
              >
                Clear search “{filters.q}”
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {error && <ErrorBanner message={error} onRetry={load} className="mb-4" />}
          {loading && <CardSkeleton count={4} />}

          {!loading && !error && (data?.jobs.length ?? 0) === 0 && (
            <EmptyState
              title="No jobs match these filters"
              description="Try removing a filter, broadening your search terms, or clearing the skill requirements."
              action={
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Reset filters
                </button>
              }
            />
          )}

          {!loading && !error && (data?.jobs.length ?? 0) > 0 && (
            <div className="space-y-4">
              {data?.jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  saved={savedIds.has(job.id)}
                  saving={savingJobId === job.id}
                  onToggleSave={user ? handleToggleSave : undefined}
                />
              ))}
            </div>
          )}

          {!loading && (data?.totalPages ?? 1) > 1 && (
            <nav className="mt-6 flex items-center justify-between" aria-label="Pagination">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-navy-800 transition hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              <span className="text-sm text-slate-600">
                Page <span className="font-semibold text-navy-900">{data?.page}</span> of {data?.totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(data?.totalPages ?? 1, current + 1))}
                disabled={page >= (data?.totalPages ?? 1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-navy-800 transition hover:bg-slate-50 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}

function Checkbox({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count: number;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-sm text-slate-700 transition hover:bg-slate-50">
      <span className="flex min-w-0 items-center gap-2">
        <input
          type="checkbox"
          checked={checked}
          onChange={onChange}
          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
        />
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 text-xs font-medium text-slate-400">{count}</span>
    </label>
  );
}
