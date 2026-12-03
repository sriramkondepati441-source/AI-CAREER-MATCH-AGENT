import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Send, Trash2, ExternalLink } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import type { Application, Job, SavedJob } from '../lib/types';
import { APPLICATION_STATUSES } from '../../shared/constants.js';
import JobCard from '../components/JobCard';
import { CardSkeleton, Spinner } from '../components/ui/Loading';
import { EmptyState, ErrorBanner } from '../components/ui/Feedback';
import { formatRelativeDate, statusLabel } from '../lib/format';

export default function SavedJobsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'saved' | 'applications'>('saved');
  const [saved, setSaved] = useState<SavedJob[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [savedResponse, applicationsResponse] = await Promise.all([api.saved.list(), api.applications.list()]);
      setSaved(savedResponse.saved);
      setApplications(applicationsResponse.applications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your saved jobs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRemoveSaved = async (job: Job) => {
    setBusyId(job.id);
    try {
      await api.saved.remove(job.id);
      setSaved((current) => current.filter((item) => item.job.id !== job.id));
      toast('Removed from saved jobs', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not remove the job.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (application: Application, status: string) => {
    setBusyId(application.id);
    try {
      const response = await api.applications.update(application.id, { status });
      setApplications((current) => current.map((item) => (item.id === application.id ? { ...item, ...response.application } : item)));
      toast('Application updated', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update the application.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdraw = async (application: Application) => {
    setBusyId(application.id);
    try {
      await api.applications.remove(application.id);
      setApplications((current) => current.filter((item) => item.id !== application.id));
      toast('Application withdrawn', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not withdraw the application.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-navy-900 sm:text-3xl">Saved &amp; applied</h1>
        <p className="mt-1 text-sm text-slate-600">Track the roles you are interested in and the ones you have applied to.</p>
      </div>

      <div className="flex w-full max-w-md rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setTab('saved')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
            tab === 'saved' ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-500 hover:text-navy-800'
          }`}
        >
          <Bookmark className="h-4 w-4" />
          Saved ({saved.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('applications')}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
            tab === 'applications' ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-500 hover:text-navy-800'
          }`}
        >
          <Send className="h-4 w-4" />
          Applications ({applications.length})
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading && <CardSkeleton count={3} />}

      {!loading && !error && tab === 'saved' && (
        <>
          {saved.length === 0 ? (
            <EmptyState
              icon={<Bookmark className="h-6 w-6" />}
              title="No saved jobs yet"
              description="Bookmark roles while browsing and they will collect here with their match scores."
              action={
                <Link
                  to="/jobs"
                  className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Browse jobs
                </Link>
              }
            />
          ) : (
            <div className="space-y-4">
              {saved.map((item) => (
                <JobCard
                  key={item.id}
                  job={{ ...item.job, match: item.match }}
                  saved
                  saving={busyId === item.job.id}
                  onToggleSave={handleRemoveSaved}
                />
              ))}
            </div>
          )}
        </>
      )}

      {!loading && !error && tab === 'applications' && (
        <>
          {applications.length === 0 ? (
            <EmptyState
              icon={<Send className="h-6 w-6" />}
              title="No applications yet"
              description="Apply to a role from its detail page and track its status here."
              action={
                <Link
                  to="/recommendations"
                  className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  See your matches
                </Link>
              }
            />
          ) : (
            <div className="space-y-4">
              {applications.map((application) => (
                <article key={application.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                            statusLabel(application.status).classes
                          }`}
                        >
                          {statusLabel(application.status).label}
                        </span>
                        <span className="text-xs text-slate-400">applied {formatRelativeDate(application.applied_at)}</span>
                      </div>
                      {application.job ? (
                        <>
                          <Link
                            to={`/jobs/${application.job.id}`}
                            className="mt-2 block font-display text-base font-bold text-navy-900 hover:text-brand-700"
                          >
                            {application.job.title}
                          </Link>
                          <p className="text-sm text-slate-600">
                            {application.job.company} · {application.job.location}
                          </p>
                        </>
                      ) : (
                        <p className="mt-2 text-sm text-slate-500">This listing has been removed.</p>
                      )}
                      {application.cover_note && (
                        <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                          “{application.cover_note}”
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <label className="sr-only" htmlFor={`status-${application.id}`}>
                        Application status
                      </label>
                      <select
                        id={`status-${application.id}`}
                        value={application.status}
                        disabled={busyId === application.id}
                        onChange={(event) => handleStatusChange(application, event.target.value)}
                        className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-navy-800 focus:border-brand-500 focus:outline-none disabled:opacity-50"
                      >
                        {APPLICATION_STATUSES.filter((status) => status !== 'withdrawn').map((status) => (
                          <option key={status} value={status}>
                            {statusLabel(status).label}
                          </option>
                        ))}
                      </select>
                      {application.job?.apply_url && (
                        <a
                          href={application.job.apply_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl border border-slate-300 p-2 text-slate-500 transition hover:bg-slate-50 hover:text-navy-800"
                          title="Open company application page"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleWithdraw(application)}
                        disabled={busyId === application.id}
                        className="rounded-xl border border-rose-200 p-2 text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                        title="Withdraw application"
                      >
                        {busyId === application.id ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
