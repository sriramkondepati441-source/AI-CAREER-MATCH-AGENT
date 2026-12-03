import { Link } from 'react-router-dom';
import { Bookmark, MapPin, Briefcase, Clock, Building2, Check, ArrowUpRight } from 'lucide-react';
import type { Job } from '../lib/types';
import { formatRelativeDate, formatSalary } from '../lib/format';
import { MatchScore } from './Charts';

interface JobCardProps {
  job: Job;
  saved?: boolean;
  onToggleSave?: (job: Job) => void;
  saving?: boolean;
  compact?: boolean;
  showScore?: boolean;
}

export default function JobCard({
  job,
  saved = false,
  onToggleSave,
  saving = false,
  compact = false,
  showScore = true,
}: JobCardProps) {
  const match = job.match ?? null;
  const matched = new Set(match?.matchedSkills ?? []);
  const adjacent = new Set(match?.adjacentSkills.map((item) => item.skill) ?? []);
  const missing = new Set(match?.missingSkills ?? []);

  return (
    <article className="group relative rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-brand-300 hover:shadow-md">
      <div className="flex items-start gap-4">
        {showScore && match && <MatchScore score={match.score} band={match.band} size={compact ? 52 : 60} />}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Link
                to={`/jobs/${job.id}`}
                className="block truncate font-display text-base font-bold text-navy-900 transition group-hover:text-brand-700"
              >
                {job.title}
              </Link>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-slate-600">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{job.company}</span>
              </p>
            </div>

            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(job)}
                disabled={saving}
                aria-pressed={saved}
                title={saved ? 'Remove from saved' : 'Save job'}
                className={`shrink-0 rounded-lg border p-2 transition ${
                  saved
                    ? 'border-brand-200 bg-brand-50 text-brand-700'
                    : 'border-slate-200 text-slate-400 hover:border-slate-300 hover:text-navy-700'
                } disabled:opacity-50`}
              >
                <Bookmark className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              {job.location}
            </span>
            <span className="inline-flex items-center gap-1">
              <Briefcase className="h-3.5 w-3.5 text-slate-400" />
              {job.work_mode} · {job.employment_type}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {job.experience_level}
            </span>
            <span className="font-semibold text-navy-800">
              {formatSalary(job.salary_min, job.salary_max, job.salary_currency)}
            </span>
          </div>

          {!compact && job.description && (
            <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-600">{job.description}</p>
          )}

          {job.skills.length > 0 && (
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {job.skills.slice(0, compact ? 4 : 8).map((skill) => {
                const isMatched = matched.has(skill);
                const isAdjacent = adjacent.has(skill);
                const isMissing = missing.has(skill);
                return (
                  <span
                    key={skill}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                      isMatched
                        ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                        : isAdjacent
                          ? 'bg-amber-50 text-amber-800 ring-amber-200'
                          : isMissing
                            ? 'bg-white text-slate-500 ring-slate-200'
                            : 'bg-slate-50 text-slate-700 ring-slate-200'
                    }`}
                    title={
                      isMatched
                        ? 'You have this skill'
                        : isAdjacent
                          ? 'You have a related skill'
                          : isMissing
                            ? 'Missing from your profile'
                            : undefined
                    }
                  >
                    {isMatched && <Check className="h-3 w-3" />}
                    {skill}
                  </span>
                );
              })}
              {job.skills.length > (compact ? 4 : 8) && (
                <span className="rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-500 ring-1 ring-inset ring-slate-200">
                  +{job.skills.length - (compact ? 4 : 8)}
                </span>
              )}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <span className="text-xs text-slate-400">Posted {formatRelativeDate(job.posted_at)}</span>
            <Link
              to={`/jobs/${job.id}`}
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 transition hover:text-brand-800"
            >
              View details
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
