import { useState } from 'react';
import type { Job } from '../../lib/types';
import { ROLE_CATEGORIES, EXPERIENCE_LEVELS, WORK_MODES, EMPLOYMENT_TYPES } from '../../../shared/constants.js';
import SkillInput from '../SkillInput';
import { Spinner } from '../ui/Loading';
import { FieldError } from '../ui/Feedback';

export interface JobFormValues {
  title: string;
  company: string;
  role_category: string;
  location: string;
  work_mode: string;
  employment_type: string;
  experience_level: string;
  salary_min: string;
  salary_max: string;
  salary_currency: string;
  min_experience_years: string;
  description: string;
  responsibilities: string;
  requirements: string;
  benefits: string;
  skills: string[];
  preferred_skills: string[];
  apply_url: string;
  deadline: string;
  is_active: boolean;
}

const toLines = (value: string) =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

export function jobToForm(job: Job): JobFormValues {
  return {
    title: job.title ?? '',
    company: job.company ?? '',
    role_category: job.role_category ?? ROLE_CATEGORIES[0],
    location: job.location ?? '',
    work_mode: job.work_mode ?? 'On-site',
    employment_type: job.employment_type ?? 'Full-time',
    experience_level: job.experience_level ?? 'Entry-level',
    salary_min: job.salary_min ? String(job.salary_min) : '',
    salary_max: job.salary_max ? String(job.salary_max) : '',
    salary_currency: job.salary_currency ?? 'USD',
    min_experience_years: String(job.min_experience_years ?? 0),
    description: job.description ?? '',
    responsibilities: (job.responsibilities ?? []).join('\n'),
    requirements: (job.requirements ?? []).join('\n'),
    benefits: (job.benefits ?? []).join('\n'),
    skills: job.skills ?? [],
    preferred_skills: job.preferred_skills ?? [],
    apply_url: job.apply_url ?? '',
    deadline: job.deadline ? job.deadline.slice(0, 10) : '',
    is_active: job.is_active ?? true,
  };
}

export const EMPTY_JOB_FORM: JobFormValues = {
  title: '',
  company: '',
  role_category: ROLE_CATEGORIES[0],
  location: '',
  work_mode: 'Hybrid',
  employment_type: 'Full-time',
  experience_level: 'Entry-level',
  salary_min: '',
  salary_max: '',
  salary_currency: 'USD',
  min_experience_years: '0',
  description: '',
  responsibilities: '',
  requirements: '',
  benefits: '',
  skills: [],
  preferred_skills: [],
  apply_url: '',
  deadline: '',
  is_active: true,
};

export default function JobForm({
  initial,
  submitting,
  error,
  fieldErrors,
  onSubmit,
  onCancel,
}: {
  initial: JobFormValues;
  submitting: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  onSubmit: (payload: Partial<Job>) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<JobFormValues>(initial);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});

  const update = <K extends keyof JobFormValues>(key: K, value: JobFormValues[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const errors = { ...fieldErrors, ...localErrors };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (form.title.trim().length < 3) nextErrors.title = 'Job title must be at least 3 characters.';
    if (form.company.trim().length < 2) nextErrors.company = 'Company name is required.';
    if (form.location.trim().length < 2) nextErrors.location = 'Location is required.';
    if (form.description.trim().length < 30) nextErrors.description = 'Description must be at least 30 characters.';
    if (!form.skills.length) nextErrors.skills = 'Add at least one required skill.';

    const min = form.salary_min ? Number(form.salary_min) : null;
    const max = form.salary_max ? Number(form.salary_max) : null;
    if (min !== null && (!Number.isInteger(min) || min < 0)) nextErrors.salary_min = 'Enter a whole number.';
    if (max !== null && (!Number.isInteger(max) || max < 0)) nextErrors.salary_max = 'Enter a whole number.';
    if (min !== null && max !== null && max < min) nextErrors.salary_max = 'Maximum must be ≥ minimum.';
    if (form.apply_url && !/^https?:\/\//i.test(form.apply_url)) nextErrors.apply_url = 'Must start with http:// or https://.';

    setLocalErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    onSubmit({
      title: form.title.trim(),
      company: form.company.trim(),
      role_category: form.role_category,
      location: form.location.trim(),
      work_mode: form.work_mode,
      employment_type: form.employment_type,
      experience_level: form.experience_level,
      salary_min: min,
      salary_max: max,
      salary_currency: form.salary_currency,
      min_experience_years: Number(form.min_experience_years) || 0,
      description: form.description.trim(),
      responsibilities: toLines(form.responsibilities),
      requirements: toLines(form.requirements),
      benefits: toLines(form.benefits),
      skills: form.skills,
      preferred_skills: form.preferred_skills,
      apply_url: form.apply_url.trim() || null,
      deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
      is_active: form.is_active,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label>Job title *</Label>
          <input value={form.title} onChange={(e) => update('title', e.target.value)} className={input(errors.title)} placeholder="Backend Software Engineer (New Grad)" />
          <FieldError message={errors.title} />
        </div>
        <div>
          <Label>Company *</Label>
          <input value={form.company} onChange={(e) => update('company', e.target.value)} className={input(errors.company)} placeholder="Stripe" />
          <FieldError message={errors.company} />
        </div>
        <div>
          <Label>Role category *</Label>
          <select value={form.role_category} onChange={(e) => update('role_category', e.target.value)} className={input()}>
            {ROLE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label>Location *</Label>
          <input value={form.location} onChange={(e) => update('location', e.target.value)} className={input(errors.location)} placeholder="Bengaluru, India" />
          <FieldError message={errors.location} />
        </div>
        <div>
          <Label>Work mode</Label>
          <select value={form.work_mode} onChange={(e) => update('work_mode', e.target.value)} className={input()}>
            {WORK_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label>Employment type</Label>
          <select value={form.employment_type} onChange={(e) => update('employment_type', e.target.value)} className={input()}>
            {EMPLOYMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label>Experience level</Label>
          <select value={form.experience_level} onChange={(e) => update('experience_level', e.target.value)} className={input()}>
            {EXPERIENCE_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label>Minimum experience (years)</Label>
          <input
            type="number"
            step="0.5"
            min="0"
            value={form.min_experience_years}
            onChange={(e) => update('min_experience_years', e.target.value)}
            className={input(errors.min_experience_years)}
          />
        </div>
        <div>
          <Label>Application deadline</Label>
          <input type="date" value={form.deadline} onChange={(e) => update('deadline', e.target.value)} className={input(errors.deadline)} />
        </div>
        <div>
          <Label>Salary min</Label>
          <input type="number" value={form.salary_min} onChange={(e) => update('salary_min', e.target.value)} className={input(errors.salary_min)} placeholder="80000" />
          <FieldError message={errors.salary_min} />
        </div>
        <div>
          <Label>Salary max</Label>
          <input type="number" value={form.salary_max} onChange={(e) => update('salary_max', e.target.value)} className={input(errors.salary_max)} placeholder="120000" />
          <FieldError message={errors.salary_max} />
        </div>
        <div>
          <Label>Currency</Label>
          <select value={form.salary_currency} onChange={(e) => update('salary_currency', e.target.value)} className={input()}>
            {['USD', 'INR', 'GBP', 'EUR'].map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <Label>Description *</Label>
        <textarea
          rows={4}
          value={form.description}
          onChange={(e) => update('description', e.target.value)}
          className={input(errors.description)}
          placeholder="What the team builds, what this role owns, and why it matters…"
        />
        <FieldError message={errors.description} />
      </div>

      <div>
        <Label>Required skills *</Label>
        <SkillInput value={form.skills} onChange={(next) => update('skills', next)} max={20} />
        <FieldError message={errors.skills} />
      </div>

      <div>
        <Label>Preferred skills</Label>
        <SkillInput value={form.preferred_skills} onChange={(next) => update('preferred_skills', next)} max={15} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Responsibilities (one per line)</Label>
          <textarea rows={4} value={form.responsibilities} onChange={(e) => update('responsibilities', e.target.value)} className={input()} placeholder={'Design and ship APIs\nWrite tests and review code'} />
        </div>
        <div>
          <Label>Requirements (one per line)</Label>
          <textarea rows={4} value={form.requirements} onChange={(e) => update('requirements', e.target.value)} className={input()} placeholder={'Final-year student or recent graduate\nFamiliar with relational databases'} />
        </div>
        <div>
          <Label>Benefits (one per line)</Label>
          <textarea rows={3} value={form.benefits} onChange={(e) => update('benefits', e.target.value)} className={input()} placeholder={'Health insurance\nLearning stipend'} />
        </div>
        <div>
          <Label>Application URL</Label>
          <input value={form.apply_url} onChange={(e) => update('apply_url', e.target.value)} className={input(errors.apply_url)} placeholder="https://company.com/careers/123" />
          <FieldError message={errors.apply_url} />
        </div>
      </div>

      <label className="flex items-center gap-2.5 text-sm font-medium text-navy-800">
        <input
          type="checkbox"
          checked={form.is_active}
          onChange={(e) => update('is_active', e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
        />
        Visible to students (active listing)
      </label>

      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-navy-800 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {submitting && <Spinner className="h-4 w-4 text-white" />}
          Save job
        </button>
      </div>
    </form>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <span className="mb-1.5 block text-sm font-semibold text-navy-800">{children}</span>;
}

function input(error?: string) {
  return `w-full rounded-xl border px-3 py-2 text-sm text-navy-900 transition focus:outline-none focus:ring-2 ${
    error
      ? 'border-rose-300 bg-rose-50/40 focus:border-rose-400 focus:ring-rose-100'
      : 'border-slate-300 bg-white focus:border-brand-500 focus:ring-brand-100'
  }`;
}
