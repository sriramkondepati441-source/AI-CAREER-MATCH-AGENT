import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Briefcase,
  Users,
  Send,
  BookmarkCheck,
  Eye,
  CheckCircle2,
  PauseCircle,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useToast } from '../contexts/ToastContext';
import type { AdminJob, AdminOverview, Job } from '../lib/types';
import JobForm, { EMPTY_JOB_FORM, jobToForm } from '../components/admin/JobForm';
import type { JobFormValues } from '../components/admin/JobForm';
import { ColumnChart, HorizontalBars } from '../components/Charts';
import { Modal } from '../components/ui/Modal';
import { LoadingBlock, Spinner, StatSkeleton } from '../components/ui/Loading';
import { EmptyState, ErrorBanner } from '../components/ui/Feedback';
import { formatRelativeDate, formatSalary } from '../lib/format';

export default function AdminPage() {
  const { toast } = useToast();
  const [jobs, setJobs] = useState<AdminJob[]>([]);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminJob | null>(null);
  const [formInitial, setFormInitial] = useState<JobFormValues>(EMPTY_JOB_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formFieldErrors, setFormFieldErrors] = useState<Record<string, string>>({});

  const [deleting, setDeleting] = useState<AdminJob | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [jobsResponse, overviewResponse] = await Promise.all([api.admin.jobs(), api.admin.overview()]);
      setJobs(jobsResponse.jobs);
      setOverview(overviewResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the admin console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setFormInitial(EMPTY_JOB_FORM);
    setFormError(null);
    setFormFieldErrors({});
    setModalOpen(true);
  };

  const openEdit = (job: AdminJob) => {
    setEditing(job);
    setFormInitial(jobToForm(job));
    setFormError(null);
    setFormFieldErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (payload: Partial<Job>) => {
    setSubmitting(true);
    setFormError(null);
    setFormFieldErrors({});
    try {
      if (editing) {
        await api.admin.updateJob(editing.id, payload);
        toast('Job updated', 'success');
      } else {
        await api.admin.createJob(payload);
        toast('Job created', 'success');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        setFormFieldErrors(err.fieldErrors);
      } else {
        setFormError('Could not save the job.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeletingBusy(true);
    try {
      await api.admin.deleteJob(deleting.id);
      toast('Job deleted', 'success');
      setDeleting(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete the job.', 'error');
    } finally {
      setDeletingBusy(false);
    }
  };

  const filteredJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (statusFilter === 'active' && !job.is_active) return false;
      if (statusFilter === 'inactive' && job.is_active) return false;
      if (categoryFilter !== 'all' && job.role_category !== categoryFilter) return false;
      if (query) {
        const haystack = `${job.title} ${job.company} ${job.location} ${job.role_category}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [jobs, search, statusFilter, categoryFilter]);

  const categories = useMemo(
    () => [...new Set(jobs.map((job) => job.role_category))].sort(),
    [jobs],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900 sm:text-3xl">Admin console</h1>
          <p className="mt-1 text-sm text-slate-600">Manage job listings and monitor platform activity.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          Add job listing
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <StatSkeleton />
      ) : (
        overview && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
            <StatTile icon={Briefcase} label="Total jobs" value={overview.stats.totalJobs} hint={`${overview.stats.activeJobs} active`} />
            <StatTile icon={Users} label="Students" value={overview.stats.students} hint="registered profiles" />
            <StatTile icon={Send} label="Applications" value={overview.stats.applications} hint="all time" />
            <StatTile icon={BookmarkCheck} label="Saved jobs" value={overview.stats.savedJobs} hint="bookmarks" />
            <StatTile icon={Eye} label="Job views" value={overview.stats.jobViews} hint="detail page opens" />
            <StatTile
              icon={CheckCircle2}
              label="Top skill"
              value={overview.topSkills[0]?.value ?? '—'}
              hint={overview.topSkills[0] ? `${overview.topSkills[0].count} listings` : ''}
              small
            />
          </div>
        )
      )}

      {overview && !loading && (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7">
            <h2 className="font-display text-base font-bold text-navy-900">Active listings by role family</h2>
            <div className="mt-4">
              <HorizontalBars items={overview.byCategory.map((item) => ({ label: item.value, value: item.count }))} />
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
            <h2 className="font-display text-base font-bold text-navy-900">Listings by experience level</h2>
            <div className="mt-4">
              <ColumnChart items={overview.byExperienceLevel.map((item) => ({ label: item.value, value: item.count }))} />
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <h2 className="font-display text-base font-bold text-navy-900">Most in-demand skills</h2>
            <p className="mt-1 text-xs text-slate-500">Across active listings.</p>
            <div className="mt-4">
              <HorizontalBars
                items={overview.topSkills.slice(0, 8).map((item) => ({ label: item.value, value: item.count }))}
                accent="bg-navy-700"
              />
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <h2 className="font-display text-base font-bold text-navy-900">Recent applications</h2>
            {overview.recentApplications.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No applications yet.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {overview.recentApplications.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-900">{item.student}</p>
                      <p className="truncate text-xs text-slate-500">
                        {item.job} · {item.company}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">{formatRelativeDate(item.applied_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Jobs table */}
      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-navy-900">Job listings</h2>
            <p className="text-xs text-slate-500">
              {filteredJobs.length} of {jobs.length} listings
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search listings…"
                aria-label="Search listings"
                className="rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm text-navy-900 focus:border-brand-500 focus:outline-none"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filter by category"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-navy-800 focus:border-brand-500 focus:outline-none"
            >
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as 'all' | 'active' | 'inactive')}
              aria-label="Filter by status"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-navy-800 focus:border-brand-500 focus:outline-none"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-6">
            <LoadingBlock label="Loading listings…" />
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No listings match"
              description="Adjust your search or create a new job listing."
              action={
                <button
                  type="button"
                  onClick={openCreate}
                  className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Add job listing
                </button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3">Role</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Level</th>
                  <th className="px-4 py-3">Salary</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Applications</th>
                  <th className="px-4 py-3 text-right">Saved</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJobs.map((job) => (
                  <tr key={job.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-navy-900">{job.title}</p>
                      <p className="text-xs text-slate-500">
                        {job.company} · posted {formatRelativeDate(job.posted_at)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{job.role_category}</td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {job.location}
                      <span className="block text-xs text-slate-400">{job.work_mode}</span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{job.experience_level}</td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {formatSalary(job.salary_min, job.salary_max, job.salary_currency)}
                    </td>
                    <td className="px-4 py-3.5">
                      {job.is_active ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                          <CheckCircle2 className="h-3 w-3" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                          <PauseCircle className="h-3 w-3" />
                          Hidden
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-navy-900">
                      {job.applications_count}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-600">{job.saved_count}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(job)}
                          className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:border-brand-300 hover:text-brand-700"
                          title="Edit listing"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(job)}
                          className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:border-rose-300 hover:text-rose-600"
                          title="Delete listing"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.title}` : 'Add a job listing'}
        description="Listings are scored against every student profile immediately."
        size="xl"
      >
        <JobForm
          key={editing?.id ?? 'new'}
          initial={formInitial}
          submitting={submitting}
          error={formError}
          fieldErrors={formFieldErrors}
          onSubmit={handleSubmit}
          onCancel={() => setModalOpen(false)}
        />
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete this listing?"
        description="Saved jobs and applications for this role will also be removed."
        size="md"
      >
        {deleting && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-semibold text-navy-900">{deleting.title}</p>
              <p className="text-sm text-slate-600">
                {deleting.company} · {deleting.applications_count} applications · {deleting.saved_count} saves
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-navy-800 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deletingBusy}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingBusy && <Spinner className="h-4 w-4 text-white" />}
                Delete listing
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  small = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  hint: string;
  small?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</span>
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <p className={`mt-2 font-display font-bold text-navy-900 ${small ? 'truncate text-base' : 'text-2xl tabular-nums'}`}>{value}</p>
      <p className="mt-0.5 truncate text-xs text-slate-500">{hint}</p>
    </div>
  );
}
