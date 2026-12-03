import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  BookmarkCheck,
  Send,
  Target,
  ArrowRight,
  History,
  CheckCircle2,
  Circle,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { Application, Job, RecentView, RecommendationsResponse, SavedJob } from '../lib/types';
import JobCard from '../components/JobCard';
import { BandDistribution, HorizontalBars, MatchScore } from '../components/Charts';
import { CardSkeleton, Spinner, StatSkeleton } from '../components/ui/Loading';
import { EmptyState, ErrorBanner } from '../components/ui/Feedback';

interface DashboardData {
  recommendations: RecommendationsResponse;
  saved: SavedJob[];
  applications: Application[];
  recent: RecentView[];
}

export default function DashboardPage() {
  const { profile, completion } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingJobId, setSavingJobId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [recommendations, saved, applications, recent] = await Promise.all([
        api.recommendations.get(),
        api.saved.list(),
        api.applications.list(),
        api.jobs.recentViews(),
      ]);
      setData({ recommendations, saved: saved.saved, applications: applications.applications, recent: recent.recent });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleSave = async (job: Job) => {
    setSavingJobId(job.id);
    try {
      const response = await api.saved.toggle(job.id);
      setData((current) => {
        if (!current) return current;
        const recommendations = current.recommendations.recommendations.map((item) =>
          item.id === job.id ? { ...item, saved: response.saved } : item,
        );
        const saved = response.saved
          ? [{ id: Date.now(), created_at: new Date().toISOString(), job, match: job.match ?? null }, ...current.saved]
          : current.saved.filter((item) => item.job.id !== job.id);
        return { ...current, recommendations: { ...current.recommendations, recommendations }, saved };
      });
      toast(response.saved ? 'Job saved' : 'Removed from saved jobs', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update saved jobs.', 'error');
    } finally {
      setSavingJobId(null);
    }
  };

  const firstName = (profile?.full_name ?? '').split(' ')[0] || 'there';
  const recommendations = data?.recommendations.recommendations ?? [];
  const summary = data?.recommendations.summary;
  const gaps = data?.recommendations.gaps ?? [];
  const completionPercentage = completion?.percentage ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900 sm:text-3xl">Welcome back, {firstName}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {profile?.headline || 'Complete your profile to unlock sharper recommendations.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/profile"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy-800 transition hover:border-navy-400"
          >
            Edit profile
          </Link>
          <Link
            to="/recommendations"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
          >
            <Sparkles className="h-4 w-4" />
            View AI matches
          </Link>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {/* Top row: completion + stats */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center gap-4">
            <MatchScore
              score={completionPercentage}
              band={completionPercentage >= 80 ? 'excellent' : completionPercentage >= 55 ? 'strong' : 'moderate'}
              size={72}
              thickness={7}
            />
            <div>
              <h2 className="font-display text-base font-bold text-navy-900">Profile completeness</h2>
              <p className="mt-0.5 text-sm text-slate-600">
                {completionPercentage >= 100
                  ? 'Your profile is complete — scores are as accurate as they can be.'
                  : 'Every field you add sharpens your match scores.'}
              </p>
            </div>
          </div>

          <ul className="mt-5 space-y-2">
            {(completion?.items ?? []).map((item) => (
              <li key={item.key} className="flex items-start gap-2.5 text-sm">
                {item.done ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                )}
                {item.done ? (
                  <span className="text-slate-500">{item.label}</span>
                ) : (
                  <Link
                    to={`/profile#${item.anchor}`}
                    className="font-medium text-navy-800 underline-offset-2 hover:text-brand-700 hover:underline"
                  >
                    {item.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="lg:col-span-7">
          {loading ? (
            <StatSkeleton />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <StatTile
                icon={Target}
                label="Roles scored"
                value={summary?.total ?? 0}
                hint={`Best match ${summary?.best ?? 0}%`}
              />
              <StatTile
                icon={Sparkles}
                label="Average match"
                value={`${summary?.average ?? 0}%`}
                hint={`${summary?.distribution.excellent ?? 0} excellent fits`}
              />
              <StatTile icon={BookmarkCheck} label="Saved jobs" value={data?.saved.length ?? 0} hint="Ready to apply" />
              <StatTile
                icon={Send}
                label="Applications"
                value={data?.applications.length ?? 0}
                hint={`${data?.applications.filter((item) => item.status === 'interviewing').length ?? 0} interviewing`}
              />
            </div>
          )}

          {!loading && data && (
            <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="font-display text-sm font-bold uppercase tracking-wide text-slate-500">Match distribution</h2>
              <div className="mt-4">
                <BandDistribution distribution={summary?.distribution ?? {}} total={summary?.total ?? 0} />
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Matches + gaps */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-navy-900">Top matches for you</h2>
            <Link to="/recommendations" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
              See all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading && <CardSkeleton count={3} />}

          {!loading && !error && recommendations.length === 0 && (
            <EmptyState
              title="No matches yet"
              description="Add skills and career interests to your profile so the engine can rank jobs for you."
              action={
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Complete profile
                </Link>
              }
            />
          )}

          {!loading && recommendations.length > 0 && (
            <div className="space-y-4">
              {recommendations.slice(0, 4).map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  saved={job.saved}
                  saving={savingJobId === job.id}
                  onToggleSave={handleToggleSave}
                />
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-navy-900">Skills to unlock</h2>
              <Link to="/recommendations#roadmap" className="text-sm font-semibold text-brand-700 hover:text-brand-800">
                Full roadmap
              </Link>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Simulated impact on your top matches if you add each skill.
            </p>

            {loading && (
              <div className="mt-6 flex items-center gap-2 text-sm text-slate-500">
                <Spinner className="h-4 w-4" />
                Simulating skill impact…
              </div>
            )}

            {!loading && gaps.length === 0 && (
              <p className="mt-6 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                You cover the core requirements of your top matches. Focus on applications and interview prep.
              </p>
            )}

            {!loading && gaps.length > 0 && (
              <div className="mt-5">
                <HorizontalBars
                  items={gaps.slice(0, 6).map((gap) => ({
                    label: gap.skill,
                    value: Math.max(gap.averageGain, 1),
                    hint: `${gap.requiredBy} role${gap.requiredBy === 1 ? '' : 's'}`,
                  }))}
                  valueFormatter={(value) => `+${value}%`}
                  accent="bg-brand-500"
                />
                <p className="mt-4 flex items-start gap-2 text-xs text-slate-500">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  Estimates come from re-scoring your top 10 matches with each skill added.
                </p>
              </div>
            )}
          </div>

          {/* Recently viewed */}
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-400" />
              <h2 className="font-display text-lg font-bold text-navy-900">Recently viewed</h2>
            </div>

            {loading && (
              <div className="mt-4 space-y-3">
                {[0, 1, 2].map((item) => (
                  <div key={item} className="h-14 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            )}

            {!loading && (data?.recent.length ?? 0) === 0 && (
              <p className="mt-4 text-sm text-slate-500">
                Jobs you open will appear here.{' '}
                <Link to="/jobs" className="font-semibold text-brand-700 hover:underline">
                  Browse jobs
                </Link>
              </p>
            )}

            {!loading && (data?.recent.length ?? 0) > 0 && (
              <ul className="mt-4 space-y-2.5">
                {data?.recent.map((view) => (
                  <li key={view.job.id}>
                    <Link
                      to={`/jobs/${view.job.id}`}
                      className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-brand-300 hover:bg-brand-50/40"
                    >
                      {view.match && <MatchScore score={view.match.score} band={view.match.band} size={44} thickness={5} />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-navy-900">{view.job.title}</p>
                        <p className="truncate text-xs text-slate-500">
                          {view.job.company} · {view.job.location}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 font-display text-3xl font-bold tabular-nums text-navy-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  );
}
