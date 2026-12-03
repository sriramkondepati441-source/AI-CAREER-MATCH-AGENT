import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  RefreshCw,
  BookOpen,
  Compass,
  ExternalLink,
  Check,
  Bookmark,
  ArrowUpRight,
  History,
  Cpu,
  AlertCircle,
  Lightbulb,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { Job, RecommendationsResponse } from '../lib/types';
import { MatchScore, BandDistribution } from '../components/Charts';
import { CardSkeleton, Spinner } from '../components/ui/Loading';
import { EmptyState, ErrorBanner } from '../components/ui/Feedback';
import { formatRelativeDate, formatSalary } from '../lib/format';

const PRIORITY_STYLES: Record<string, string> = {
  high: 'bg-rose-50 text-rose-700 ring-rose-200',
  medium: 'bg-amber-50 text-amber-700 ring-amber-200',
  low: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export default function RecommendationsPage() {
  const { refreshProfile } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<RecommendationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savingJobId, setSavingJobId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.recommendations.get());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load recommendations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const response = await api.recommendations.regenerate();
      setData(response);
      await refreshProfile();
      toast(
        response.ai.source === 'llm' ? 'Fresh AI recommendations generated' : 'Recommendations refreshed',
        'success',
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not refresh recommendations.', 'error');
    } finally {
      setRegenerating(false);
    }
  };

  const handleToggleSave = async (job: Job) => {
    setSavingJobId(job.id);
    try {
      const response = await api.saved.toggle(job.id);
      setData((current) =>
        current
          ? {
              ...current,
              recommendations: current.recommendations.map((item) =>
                item.id === job.id ? { ...item, saved: response.saved } : item,
              ),
            }
          : current,
      );
      toast(response.saved ? 'Job saved' : 'Removed from saved jobs', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update saved jobs.', 'error');
    } finally {
      setSavingJobId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <HeaderSkeleton />
        <CardSkeleton count={4} />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorBanner message={error ?? 'No recommendations available.'} onRetry={load} />;
  }

  const { ai, summary, recommendations, insights, gaps, history } = data;
  const aiLive = ai.source === 'llm';

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900 sm:text-3xl">AI recommendations</h1>
          <p className="mt-1 text-sm text-slate-600">
            {summary.total} open roles ranked for you · average match {summary.average}% · best {summary.best}%
          </p>
        </div>
        <button
          type="button"
          onClick={handleRegenerate}
          disabled={regenerating}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-700 disabled:opacity-60"
        >
          {regenerating ? <Spinner className="h-4 w-4 text-white" /> : <RefreshCw className="h-4 w-4" />}
          {regenerating ? 'Regenerating…' : 'Regenerate with AI'}
        </button>
      </div>

      {/* AI status */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              aiLive ? 'bg-emerald-50 text-emerald-600' : 'bg-navy-50 text-navy-700'
            }`}
          >
            <Cpu className="h-4.5 w-4.5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-navy-900">
              {aiLive ? `LLM narrative (${ai.model})` : 'Deterministic engine narrative'}
            </p>
            <p className="text-xs text-slate-500">
              {aiLive
                ? 'Explanations were written by the configured language model.'
                : ai.reason === 'not_configured'
                  ? 'No LLM API key is configured on the server, so explanations come from the rule-based engine. Scores are identical either way.'
                  : `The AI service was unavailable (${ai.reason ?? 'unknown error'}), so the rule-based engine produced these explanations.`}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3 text-xs text-slate-500">
          {ai.semantic_provider && <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium">semantic: {ai.semantic_provider}</span>}
          {ai.generated_at && <span>generated {formatRelativeDate(ai.generated_at)}</span>}
        </div>
      </div>

      {/* Summary */}
      {insights && (
        <section className="rounded-2xl bg-navy-900 p-6 text-white">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-brand-200">
            <Sparkles className="h-4 w-4" />
            Your career snapshot
          </p>
          <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-100">{insights.summary}</p>

          {insights.career_paths.length > 0 && (
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {insights.career_paths.map((path) => (
                <div key={path.path} className="rounded-xl bg-white/8 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">{path.path}</span>
                    <span className="rounded-full bg-brand-500/30 px-2 py-0.5 text-xs font-bold text-brand-100">
                      {path.fit}% fit
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">{path.rationale}</p>
                  <p className="mt-2 truncate text-[11px] text-slate-400">{path.roles.join(' · ')}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Distribution */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-sm font-bold uppercase tracking-wide text-slate-500">Match distribution</h2>
        <div className="mt-4">
          <BandDistribution distribution={summary.distribution} total={summary.total} />
        </div>
      </section>

      {/* Roadmap */}
      <section id="roadmap" className="scroll-mt-20">
        <div className="mb-3">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-navy-900">
            <BookOpen className="h-5 w-5 text-brand-600" />
            Your learning roadmap
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Each skill is ranked by how often it blocks your top matches and how much it would move your scores.
          </p>
        </div>

        {(insights?.skills_to_learn ?? []).length === 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-sm text-emerald-900">
            You already cover the required skills in your top matches. Focus on applications and interview practice.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {(insights?.skills_to_learn ?? []).map((item) => {
              const gap = gaps.find((entry) => entry.skill === item.skill);
              return (
                <article key={item.skill} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-navy-900">{item.skill}</h3>
                      <p className="mt-1 text-sm text-slate-600">{item.why}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold uppercase ring-1 ring-inset ${
                        PRIORITY_STYLES[item.priority] ?? PRIORITY_STYLES.low
                      }`}
                    >
                      {item.priority}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full bg-brand-50 px-2.5 py-1 font-semibold text-brand-700">
                      {item.estimated_impact}
                    </span>
                    {gap && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600">
                        required by {gap.requiredBy} top {gap.requiredBy === 1 ? 'match' : 'matches'}
                      </span>
                    )}
                  </div>

                  <p className="mt-3 flex gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                    {item.project_idea}
                  </p>

                  {item.resources.length > 0 && (
                    <ul className="mt-3 space-y-1">
                      {item.resources.slice(0, 2).map((resource) => (
                        <li key={resource.url}>
                          <a
                            href={resource.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
                          >
                            {resource.title}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Ranked matches */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-navy-900">
            <Compass className="h-5 w-5 text-brand-600" />
            Ranked matches
          </h2>
          <Link to="/jobs" className="text-sm font-semibold text-brand-700 hover:underline">
            Browse all jobs
          </Link>
        </div>

        {recommendations.length === 0 ? (
          <EmptyState
            title="No recommendations yet"
            description="There are no active job listings, or your profile has no skills to match against."
            action={
              <Link
                to="/profile"
                className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Update profile
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {recommendations.map((job, index) => (
              <article key={job.id} className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-brand-200">
                <div className="flex items-start gap-4">
                  <div className="flex flex-col items-center gap-1">
                    <MatchScore score={job.match.score} band={job.match.band} size={64} thickness={6} />
                    <span className="text-[11px] font-semibold text-slate-400">#{index + 1}</span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          to={`/jobs/${job.id}`}
                          className="font-display text-base font-bold text-navy-900 transition hover:text-brand-700"
                        >
                          {job.title}
                        </Link>
                        <p className="mt-0.5 text-sm text-slate-600">
                          {job.company} · {job.location} · {job.work_mode}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {formatSalary(job.salary_min, job.salary_max, job.salary_currency)} · {job.experience_level} ·
                          posted {formatRelativeDate(job.posted_at)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {job.applicationStatus && (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                            Applied
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleSave(job)}
                          disabled={savingJobId === job.id}
                          aria-pressed={job.saved}
                          className={`rounded-lg border p-2 transition ${
                            job.saved
                              ? 'border-brand-200 bg-brand-50 text-brand-700'
                              : 'border-slate-200 text-slate-400 hover:border-slate-300 hover:text-navy-700'
                          } disabled:opacity-50`}
                          title={job.saved ? 'Remove from saved' : 'Save job'}
                        >
                          <Bookmark className={`h-4 w-4 ${job.saved ? 'fill-current' : ''}`} />
                        </button>
                        <Link
                          to={`/jobs/${job.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-navy-800"
                        >
                          Details
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>

                    <div className="mt-4 rounded-xl bg-navy-50/70 p-4">
                      <p className="text-xs font-bold uppercase tracking-wide text-navy-700">Why this matches you</p>
                      <p className="mt-1.5 text-sm leading-relaxed text-navy-900">{job.narrative.explanation}</p>
                      {job.narrative.next_step && (
                        <p className="mt-2.5 border-t border-navy-100 pt-2.5 text-xs font-medium text-navy-700">
                          Next step: {job.narrative.next_step}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-400">You have</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {job.match.matchedSkills.length === 0 && (
                            <span className="text-xs text-slate-400">No direct skill overlap yet</span>
                          )}
                          {job.match.matchedSkills.slice(0, 8).map((skill) => (
                            <span
                              key={skill}
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200"
                            >
                              <Check className="h-3 w-3" />
                              {skill}
                            </span>
                          ))}
                          {job.match.adjacentSkills.slice(0, 4).map((item) => (
                            <span
                              key={item.skill}
                              className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200"
                              title={`You have ${item.via}`}
                            >
                              {item.skill} ~
                            </span>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Missing</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {job.match.missingSkills.length === 0 ? (
                            <span className="text-xs text-emerald-700">Nothing required is missing</span>
                          ) : (
                            job.match.missingSkills.slice(0, 8).map((skill) => (
                              <span
                                key={skill}
                                className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-300"
                              >
                                <AlertCircle className="h-3 w-3 text-slate-400" />
                                {skill}
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {Object.entries(job.match.breakdown).map(([key, dimension]) => (
                        <div key={key} className="rounded-lg bg-slate-50 px-2.5 py-2">
                          <p className="truncate text-[11px] font-medium capitalize text-slate-500">{key}</p>
                          <p className="text-sm font-bold tabular-nums text-navy-900">{dimension.score}%</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* History */}
      {history.runs.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-navy-900">
            <History className="h-4 w-4 text-slate-400" />
            Previous runs
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {history.total} recommendation snapshots stored in your history.
          </p>
          <ul className="mt-4 space-y-3">
            {history.runs.map((run) => (
              <li key={run.bucket} className="rounded-xl border border-slate-200 p-3.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-navy-800">{formatRelativeDate(run.created_at)}</span>
                  <span>{run.ai_source === 'llm' ? 'AI narrative' : 'Engine narrative'}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {run.items.slice(0, 5).map((item) => (
                    <Link
                      key={item.job_id}
                      to={`/jobs/${item.job_id}`}
                      className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-brand-50 hover:text-brand-700"
                    >
                      {item.title} · {item.match_score}%
                    </Link>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function HeaderSkeleton() {
  return (
    <div className="animate-pulse space-y-3">
      <div className="h-8 w-64 rounded bg-slate-200" />
      <div className="h-4 w-96 rounded bg-slate-100" />
      <div className="h-32 rounded-2xl bg-slate-200" />
    </div>
  );
}
