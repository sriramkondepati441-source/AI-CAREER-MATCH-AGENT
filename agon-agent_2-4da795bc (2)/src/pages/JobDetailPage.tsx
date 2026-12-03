import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  MapPin,
  Briefcase,
  Building2,
  Send,
  ExternalLink,
  Check,
  Sparkles,
  Lock,
  CheckCircle2,
  AlertCircle,
  Calendar,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { JobDetailResponse } from '../lib/types';
import { MatchScore, ScoreBreakdown } from '../components/Charts';
import { Modal } from '../components/ui/Modal';
import { LoadingBlock, Spinner } from '../components/ui/Loading';
import { ErrorBanner, FieldError } from '../components/ui/Feedback';
import { formatDate, formatRelativeDate, formatSalary, statusLabel } from '../lib/format';

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { toast } = useToast();

  const [data, setData] = useState<JobDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [coverNote, setCoverNote] = useState('');
  const [coverError, setCoverError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const response = await api.jobs.get(id);
      setData(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this job.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleSave = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const response = await api.saved.toggle(data.job.id);
      setData({ ...data, saved: response.saved });
      toast(response.saved ? 'Job saved' : 'Removed from saved jobs', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update saved jobs.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleApply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!data) return;
    setCoverError(null);
    if (coverNote.length > 1500) {
      setCoverError('Cover note must be 1500 characters or fewer.');
      return;
    }

    setApplying(true);
    try {
      const response = await api.applications.create(data.job.id, coverNote.trim());
      setData({ ...data, application: response.application });
      setApplyOpen(false);
      setCoverNote('');
      toast('Application submitted', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        setCoverError(err.fieldErrors.cover_note ?? err.message);
      } else {
        setCoverError('Could not submit your application.');
      }
    } finally {
      setApplying(false);
    }
  };

  const handleWithdraw = async () => {
    if (!data?.application) return;
    setWithdrawing(true);
    try {
      await api.applications.remove(data.application.id);
      setData({ ...data, application: null });
      toast('Application withdrawn', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not withdraw.', 'error');
    } finally {
      setWithdrawing(false);
    }
  };

  if (loading) return <LoadingBlock label="Loading job details…" />;
  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link to="/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
          <ArrowLeft className="h-4 w-4" />
          Back to jobs
        </Link>
        <ErrorBanner message={error ?? 'Job not found.'} onRetry={load} />
      </div>
    );
  }

  const { job, match, narrative, similar } = data;
  const matched = new Set(match?.matchedSkills ?? []);
  const adjacent = new Map(match?.adjacentSkills.map((item) => [item.skill, item.via]) ?? []);
  const missing = new Set(match?.missingSkills ?? []);

  return (
    <div className="space-y-6">
      <Link to="/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
        <ArrowLeft className="h-4 w-4" />
        Back to jobs
      </Link>

      {/* Header */}
      <header className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-navy-50 px-2.5 py-1 text-xs font-semibold text-navy-700">{job.role_category}</span>
              {!job.is_active && (
                <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">Inactive</span>
              )}
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold text-navy-900 sm:text-3xl">{job.title}</h1>
            <p className="mt-1.5 flex items-center gap-2 text-base font-medium text-slate-600">
              <Building2 className="h-4 w-4 text-slate-400" />
              {job.company}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-slate-400" />
                {job.location}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Briefcase className="h-4 w-4 text-slate-400" />
                {job.work_mode} · {job.employment_type} · {job.experience_level}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-slate-400" />
                Posted {formatRelativeDate(job.posted_at)}
              </span>
            </div>

            <p className="mt-4 font-display text-lg font-bold text-navy-900">
              {formatSalary(job.salary_min, job.salary_max, job.salary_currency)}
              {job.min_experience_years > 0 && (
                <span className="ml-3 text-sm font-normal text-slate-500">
                  · {job.min_experience_years}+ years experience
                </span>
              )}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={handleToggleSave}
                  disabled={saving}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                    data.saved
                      ? 'border-brand-200 bg-brand-50 text-brand-700'
                      : 'border-slate-300 bg-white text-navy-800 hover:bg-slate-50'
                  } disabled:opacity-50`}
                >
                  <Bookmark className={`h-4 w-4 ${data.saved ? 'fill-current' : ''}`} />
                  {data.saved ? 'Saved' : 'Save job'}
                </button>

                {data.application ? (
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-xl px-3.5 py-2.5 text-sm font-semibold ring-1 ring-inset ${
                        statusLabel(data.application.status).classes
                      }`}
                    >
                      {statusLabel(data.application.status).label}
                    </span>
                    <button
                      type="button"
                      onClick={handleWithdraw}
                      disabled={withdrawing}
                      className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      Withdraw
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setApplyOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-700"
                  >
                    <Send className="h-4 w-4" />
                    Apply now
                  </button>
                )}
              </>
            ) : (
              <Link
                to={`/login?redirect=/jobs/${job.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
              >
                <Lock className="h-4 w-4" />
                Sign in to apply
              </Link>
            )}

            {job.apply_url && (
              <a
                href={job.apply_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-navy-800 transition hover:bg-slate-50"
              >
                Company site
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-lg font-bold text-navy-900">About the role</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">{job.description}</p>

            {job.responsibilities.length > 0 && (
              <>
                <h3 className="mt-6 font-display text-base font-bold text-navy-900">What you will do</h3>
                <ul className="mt-3 space-y-2">
                  {job.responsibilities.map((item) => (
                    <li key={item} className="flex gap-2.5 text-sm text-slate-700">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                      {item}
                    </li>
                  ))}
                </ul>
              </>
            )}

            {job.requirements.length > 0 && (
              <>
                <h3 className="mt-6 font-display text-base font-bold text-navy-900">Requirements</h3>
                <ul className="mt-3 space-y-2">
                  {job.requirements.map((item) => (
                    <li key={item} className="flex gap-2.5 text-sm text-slate-700">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-navy-400" />
                      {item}
                    </li>
                  ))}
                </ul>
              </>
            )}

            {job.benefits.length > 0 && (
              <>
                <h3 className="mt-6 font-display text-base font-bold text-navy-900">Benefits</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {job.benefits.map((benefit) => (
                    <span
                      key={benefit}
                      className="rounded-full bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200"
                    >
                      {benefit}
                    </span>
                  ))}
                </div>
              </>
            )}

            {job.deadline && <p className="mt-6 text-xs text-slate-500">Applications close {formatDate(job.deadline)}.</p>}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-lg font-bold text-navy-900">Skills this role looks for</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {job.skills.map((skill) => {
                const isMatched = matched.has(skill);
                const via = adjacent.get(skill);
                const isMissing = missing.has(skill);
                return (
                  <span
                    key={skill}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${
                      isMatched
                        ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                        : via
                          ? 'bg-amber-50 text-amber-800 ring-amber-200'
                          : isMissing
                            ? 'bg-white text-slate-600 ring-slate-300'
                            : 'bg-slate-50 text-slate-700 ring-slate-200'
                    }`}
                  >
                    {isMatched && <Check className="h-3.5 w-3.5" />}
                    {skill}
                    {via && <span className="font-normal">(you have {via})</span>}
                  </span>
                );
              })}
            </div>
            {job.preferred_skills.length > 0 && (
              <>
                <h3 className="mt-6 text-xs font-bold uppercase tracking-wide text-slate-400">Nice to have</h3>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {job.preferred_skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>

        {/* Match panel */}
        <aside className="space-y-6 lg:col-span-5">
          {match ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-4">
                <MatchScore score={match.score} band={match.band} size={76} thickness={7} />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Your match</p>
                  <p className="font-display text-lg font-bold text-navy-900">{match.label}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {match.matchedRequiredCount} of {match.requiredCount} required skills covered
                  </p>
                </div>
              </div>

              {narrative && (
                <div className="mt-5 rounded-xl bg-navy-50/70 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-navy-700">
                    <Sparkles className="h-3.5 w-3.5" />
                    Why this matches you
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-navy-900">{narrative.explanation}</p>
                  {narrative.next_step && (
                    <p className="mt-3 border-t border-navy-100 pt-3 text-xs font-medium text-navy-700">
                      Next step: {narrative.next_step}
                    </p>
                  )}
                </div>
              )}

              <div className="mt-6">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-400">Score breakdown</h3>
                <div className="mt-3">
                  <ScoreBreakdown match={match} />
                </div>
              </div>

              {match.missingSkills.length > 0 && (
                <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Missing skills
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {match.missingSkills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 ring-1 ring-inset ring-amber-200"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                  <Link
                    to="/recommendations#roadmap"
                    className="mt-3 inline-block text-xs font-semibold text-amber-900 underline underline-offset-2"
                  >
                    See your learning roadmap →
                  </Link>
                </div>
              )}
            </section>
          ) : (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
              <Lock className="mx-auto h-6 w-6 text-slate-400" />
              <h2 className="mt-3 font-display text-base font-bold text-navy-900">Unlock your match score</h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Sign in to see how this role scores against your skills, what is missing and what to learn next.
              </p>
              <Link
                to={`/login?redirect=/jobs/${job.id}`}
                className="mt-4 inline-flex rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Sign in
              </Link>
            </section>
          )}

          {similar.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-navy-900">Similar roles</h2>
              <ul className="mt-3 space-y-2.5">
                {similar.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={`/jobs/${item.id}`}
                      className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-brand-300 hover:bg-brand-50/40"
                    >
                      {item.match && <MatchScore score={item.match.score} band={item.match.band} size={44} thickness={5} />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-navy-900">{item.title}</p>
                        <p className="truncate text-xs text-slate-500">
                          {item.company} · {item.location}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      <Modal
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        title={`Apply to ${job.title}`}
        description={`${job.company} · your profile and resume are attached automatically.`}
        size="md"
      >
        <form onSubmit={handleApply} className="space-y-4">
          <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
            Applying records this role in your application tracker. {job.apply_url ? 'You can also finish on the company site afterwards.' : ''}
          </div>
          <div>
            <label htmlFor="cover-note" className="mb-1.5 block text-sm font-semibold text-navy-800">
              Cover note (optional)
            </label>
            <textarea
              id="cover-note"
              rows={5}
              value={coverNote}
              onChange={(event) => setCoverNote(event.target.value)}
              placeholder="Two or three sentences on why this role fits and what you have built…"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-navy-900 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
            />
            <div className="mt-1 flex justify-between">
              <FieldError message={coverError ?? undefined} />
              <span className="text-xs text-slate-400">{coverNote.length}/1500</span>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setApplyOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-navy-800 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={applying}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {applying ? <Spinner className="h-4 w-4 text-white" /> : <Send className="h-4 w-4" />}
              Submit application
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
