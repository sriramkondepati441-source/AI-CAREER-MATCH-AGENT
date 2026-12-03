import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Upload,
  FileText,
  Download,
  Sparkles,
  Check,
  GraduationCap,
  Briefcase,
  FolderGit2,
  Target,
  UserRound,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { ExperienceItem, Profile, ProjectItem } from '../lib/types';
import { ROLE_CATEGORIES, EXPERIENCE_LEVELS, WORK_MODE_PREFERENCES } from '../../shared/constants.js';
import { SKILL_CATEGORIES, SKILL_CATALOG } from '../../shared/skill-catalog.js';
import SkillInput from '../components/SkillInput';
import { Spinner } from '../components/ui/Loading';
import { ErrorBanner, FieldError } from '../components/ui/Feedback';
import { formatFileSize, formatRelativeDate } from '../lib/format';

interface FormState {
  full_name: string;
  headline: string;
  university: string;
  degree: string;
  graduation_year: string;
  gpa: string;
  location: string;
  bio: string;
  skills: string[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  career_interests: string[];
  preferred_locations: string[];
  experience_level: string;
  work_mode_preference: string;
}

const EMPTY_EXPERIENCE: ExperienceItem = {
  title: '',
  company: '',
  start: '',
  end: '',
  description: '',
  skills: [],
};

const EMPTY_PROJECT: ProjectItem = { name: '', description: '', link: '', skills: [] };

function toForm(profile: Profile): FormState {
  return {
    full_name: profile.full_name ?? '',
    headline: profile.headline ?? '',
    university: profile.university ?? '',
    degree: profile.degree ?? '',
    graduation_year: profile.graduation_year ? String(profile.graduation_year) : '',
    gpa: profile.gpa !== null && profile.gpa !== undefined ? String(profile.gpa) : '',
    location: profile.location ?? '',
    bio: profile.bio ?? '',
    skills: profile.skills ?? [],
    experience: profile.experience ?? [],
    projects: profile.projects ?? [],
    career_interests: profile.career_interests ?? [],
    preferred_locations: profile.preferred_locations ?? [],
    experience_level: profile.experience_level ?? 'Entry-level',
    work_mode_preference: profile.work_mode_preference ?? 'Any',
  };
}

const SUGGESTED_SKILLS = SKILL_CATALOG.filter((skill) => skill.category !== 'Business').slice(0, 14).map((s) => s.name);

export default function ProfilePage() {
  const { profile, completion, setProfile, refreshProfile } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<FormState | null>(null);
  const [initial, setInitial] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [locationDraft, setLocationDraft] = useState('');

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [parseMessage, setParseMessage] = useState<string | null>(null);
  const [detectedSkills, setDetectedSkills] = useState<string[]>([]);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (profile && !form) {
      const next = toForm(profile);
      setForm(next);
      setInitial(next);
    }
  }, [profile, form]);

  const dirty = useMemo(() => Boolean(form && initial && JSON.stringify(form) !== JSON.stringify(initial)), [form, initial]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  };

  const validate = (state: FormState) => {
    const errors: Record<string, string> = {};
    const year = new Date().getFullYear();

    if (state.full_name.trim().length < 2) errors.full_name = 'Please enter your full name.';
    if (state.graduation_year) {
      const value = Number(state.graduation_year);
      if (!Number.isInteger(value) || value < 1970 || value > year + 8) {
        errors.graduation_year = `Enter a year between 1970 and ${year + 8}.`;
      }
    }
    if (state.gpa) {
      const value = Number(state.gpa);
      if (!Number.isFinite(value) || value < 0 || value > 10) errors.gpa = 'Enter a GPA between 0 and 10.';
    }
    if (state.bio.length > 1200) errors.bio = 'Bio must be 1200 characters or fewer.';

    state.experience.forEach((item, index) => {
      if (!item.title.trim()) errors[`experience.${index}.title`] = 'Role title is required.';
      if (!item.company.trim()) errors[`experience.${index}.company`] = 'Company is required.';
      if (item.start && !/^\d{4}(-\d{2})?$/.test(item.start)) errors[`experience.${index}.start`] = 'Use YYYY or YYYY-MM.';
      if (item.end && !/^\d{4}(-\d{2})?$/.test(item.end)) errors[`experience.${index}.end`] = 'Use YYYY or YYYY-MM.';
    });
    state.projects.forEach((item, index) => {
      if (!item.name.trim()) errors[`projects.${index}.name`] = 'Project name is required.';
      if (item.link && !/^https?:\/\//i.test(item.link)) errors[`projects.${index}.link`] = 'Must start with http:// or https://.';
    });

    return errors;
  };

  const handleSave = async () => {
    if (!form) return;
    const errors = validate(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setError('Please fix the highlighted fields before saving.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await api.profile.update({
        ...form,
        graduation_year: form.graduation_year ? Number(form.graduation_year) : null,
        gpa: form.gpa ? Number(form.gpa) : null,
      });
      setProfile(response.profile, response.completion);
      const next = toForm(response.profile);
      setForm(next);
      setInitial(next);
      setFieldErrors({});
      toast('Profile saved', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Could not save your profile.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!initial) return;
    setForm(initial);
    setFieldErrors({});
    setError(null);
  };

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    setParseMessage(null);
    setDetectedSkills([]);

    if (file.size > 4 * 1024 * 1024) {
      setUploadError('Resume must be 4 MB or smaller.');
      return;
    }
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['pdf', 'docx', 'txt'].includes(extension)) {
      setUploadError('Please upload a PDF, DOCX or TXT file.');
      return;
    }

    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
        reader.onerror = () => reject(new Error('Could not read the file.'));
        reader.readAsDataURL(file);
      });

      const response = await api.resume.upload({
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
        fileBase64: base64,
      });

      setDetectedSkills(response.detectedSkills);
      setParseMessage(
        response.parse.status === 'parsed'
          ? `Parsed your resume and detected ${response.detectedSkills.length} skills.`
          : response.parse.message,
      );
      await refreshProfile();
      toast('Resume uploaded', 'success');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const { url } = await api.resume.url();
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not open your resume.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handleDeleteResume = async () => {
    setUploading(true);
    try {
      await api.resume.remove();
      setDetectedSkills([]);
      setParseMessage(null);
      await refreshProfile();
      toast('Resume removed', 'success');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not remove your resume.');
    } finally {
      setUploading(false);
    }
  };

  const addDetectedSkills = () => {
    if (!form) return;
    const existing = new Set(form.skills.map((skill) => skill.toLowerCase()));
    const additions = detectedSkills.filter((skill) => !existing.has(skill.toLowerCase()));
    if (!additions.length) {
      setDetectedSkills([]);
      setParseMessage('Those skills are already on your profile.');
      return;
    }
    update('skills', [...form.skills, ...additions].slice(0, 60));
    setDetectedSkills([]);
    setParseMessage(`Added ${additions.length} skills — remember to save your profile.`);
    toast(`Added ${additions.length} skills from your resume`, 'success');
  };

  if (!form || !profile) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-8">
        <Spinner className="h-5 w-5" />
        <p className="text-sm text-slate-600">Loading your profile…</p>
      </div>
    );
  }

  const toggleInterest = (category: string) => {
    const exists = form.career_interests.includes(category);
    update(
      'career_interests',
      exists ? form.career_interests.filter((item) => item !== category) : [...form.career_interests, category].slice(0, 8),
    );
  };

  const addLocation = () => {
    const value = locationDraft.trim();
    if (!value) return;
    if (form.preferred_locations.some((item) => item.toLowerCase() === value.toLowerCase())) {
      setLocationDraft('');
      return;
    }
    update('preferred_locations', [...form.preferred_locations, value].slice(0, 8));
    setLocationDraft('');
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy-900 sm:text-3xl">Your profile</h1>
          <p className="mt-1 text-sm text-slate-600">
            This is the data the matching engine scores you with. {completion?.percentage ?? 0}% complete.
          </p>
        </div>
        <Link
          to="/recommendations"
          className="inline-flex items-center gap-2 self-start rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
        >
          <Sparkles className="h-4 w-4" />
          See how this scores
        </Link>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Basic */}
      <Section id="basic" icon={UserRound} title="Basic information" description="How employers and the matcher see you.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="full_name">Full name *</Label>
            <input
              id="full_name"
              value={form.full_name}
              onChange={(event) => update('full_name', event.target.value)}
              className={inputClass(fieldErrors.full_name)}
              placeholder="Aarav Sharma"
            />
            <FieldError message={fieldErrors.full_name} />
          </div>
          <div>
            <Label htmlFor="headline">Headline</Label>
            <input
              id="headline"
              value={form.headline}
              onChange={(event) => update('headline', event.target.value)}
              className={inputClass()}
              placeholder="Final-year CS student interested in backend systems"
            />
          </div>
          <div>
            <Label htmlFor="location">Current location</Label>
            <input
              id="location"
              value={form.location}
              onChange={(event) => update('location', event.target.value)}
              className={inputClass()}
              placeholder="Bengaluru, India"
            />
          </div>
          <div>
            <Label htmlFor="experience_level">Experience level</Label>
            <select
              id="experience_level"
              value={form.experience_level}
              onChange={(event) => update('experience_level', event.target.value)}
              className={inputClass()}
            >
              {EXPERIENCE_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="bio">Bio</Label>
            <textarea
              id="bio"
              rows={3}
              value={form.bio}
              onChange={(event) => update('bio', event.target.value)}
              className={inputClass(fieldErrors.bio)}
              placeholder="A couple of sentences about what you build and what you are looking for."
            />
            <div className="mt-1 flex justify-between">
              <FieldError message={fieldErrors.bio} />
              <span className="text-xs text-slate-400">{form.bio.length}/1200</span>
            </div>
          </div>
        </div>
      </Section>

      {/* Education */}
      <Section id="education" icon={GraduationCap} title="Education" description="Used for experience-fit and student detection.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="university">University</Label>
            <input
              id="university"
              value={form.university}
              onChange={(event) => update('university', event.target.value)}
              className={inputClass()}
              placeholder="State University of Technology"
            />
          </div>
          <div>
            <Label htmlFor="degree">Degree</Label>
            <input
              id="degree"
              value={form.degree}
              onChange={(event) => update('degree', event.target.value)}
              className={inputClass()}
              placeholder="B.Tech in Computer Science"
            />
          </div>
          <div>
            <Label htmlFor="graduation_year">Graduation year</Label>
            <input
              id="graduation_year"
              type="number"
              inputMode="numeric"
              value={form.graduation_year}
              onChange={(event) => update('graduation_year', event.target.value)}
              className={inputClass(fieldErrors.graduation_year)}
              placeholder="2027"
            />
            <FieldError message={fieldErrors.graduation_year} />
          </div>
          <div>
            <Label htmlFor="gpa">GPA (optional, 0–10)</Label>
            <input
              id="gpa"
              type="number"
              step="0.01"
              value={form.gpa}
              onChange={(event) => update('gpa', event.target.value)}
              className={inputClass(fieldErrors.gpa)}
              placeholder="8.4"
            />
            <FieldError message={fieldErrors.gpa} />
          </div>
        </div>
      </Section>

      {/* Skills */}
      <Section
        id="skills"
        icon={Sparkles}
        title="Technical skills"
        description="The single biggest driver of your match scores (55% of the weight)."
      >
        <SkillInput value={form.skills} onChange={(next) => update('skills', next)} />
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Quick add</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SUGGESTED_SKILLS.filter((skill) => !form.skills.includes(skill)).map((skill) => (
              <button
                key={skill}
                type="button"
                onClick={() => update('skills', [...form.skills, skill])}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
              >
                <Plus className="h-3 w-3" />
                {skill}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-4 text-xs text-slate-500">
          Skills are normalised to a canonical taxonomy of {SKILL_CATALOG.length} skills across {SKILL_CATEGORIES.length}{' '}
          categories, so “ReactJS” and “React” are treated identically.
        </p>
      </Section>

      {/* Experience & projects */}
      <Section
        id="experience"
        icon={Briefcase}
        title="Experience &amp; projects"
        description="Evidence that turns a skill list into a credible match."
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-navy-900">Work experience</h3>
            <button
              type="button"
              onClick={() => update('experience', [...form.experience, { ...EMPTY_EXPERIENCE }])}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy-800 transition hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add experience
            </button>
          </div>

          {form.experience.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
              No experience yet — internships, part-time work and teaching all count.
            </p>
          )}

          {form.experience.map((item, index) => (
            <div key={index} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor={`exp-title-${index}`}>Role title *</Label>
                  <input
                    id={`exp-title-${index}`}
                    value={item.title}
                    onChange={(event) =>
                      update(
                        'experience',
                        form.experience.map((entry, i) => (i === index ? { ...entry, title: event.target.value } : entry)),
                      )
                    }
                    className={inputClass(fieldErrors[`experience.${index}.title`])}
                    placeholder="Software Engineering Intern"
                  />
                  <FieldError message={fieldErrors[`experience.${index}.title`]} />
                </div>
                <div>
                  <Label htmlFor={`exp-company-${index}`}>Company / organisation *</Label>
                  <input
                    id={`exp-company-${index}`}
                    value={item.company}
                    onChange={(event) =>
                      update(
                        'experience',
                        form.experience.map((entry, i) => (i === index ? { ...entry, company: event.target.value } : entry)),
                      )
                    }
                    className={inputClass(fieldErrors[`experience.${index}.company`])}
                    placeholder="Acme Corp"
                  />
                  <FieldError message={fieldErrors[`experience.${index}.company`]} />
                </div>
                <div>
                  <Label htmlFor={`exp-start-${index}`}>Start (YYYY-MM)</Label>
                  <input
                    id={`exp-start-${index}`}
                    value={item.start}
                    onChange={(event) =>
                      update(
                        'experience',
                        form.experience.map((entry, i) => (i === index ? { ...entry, start: event.target.value } : entry)),
                      )
                    }
                    className={inputClass(fieldErrors[`experience.${index}.start`])}
                    placeholder="2025-06"
                  />
                  <FieldError message={fieldErrors[`experience.${index}.start`]} />
                </div>
                <div>
                  <Label htmlFor={`exp-end-${index}`}>End (blank = current)</Label>
                  <input
                    id={`exp-end-${index}`}
                    value={item.end}
                    onChange={(event) =>
                      update(
                        'experience',
                        form.experience.map((entry, i) => (i === index ? { ...entry, end: event.target.value } : entry)),
                      )
                    }
                    className={inputClass(fieldErrors[`experience.${index}.end`])}
                    placeholder="2025-08"
                  />
                  <FieldError message={fieldErrors[`experience.${index}.end`]} />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor={`exp-desc-${index}`}>What you did</Label>
                  <textarea
                    id={`exp-desc-${index}`}
                    rows={2}
                    value={item.description}
                    onChange={(event) =>
                      update(
                        'experience',
                        form.experience.map((entry, i) => (i === index ? { ...entry, description: event.target.value } : entry)),
                      )
                    }
                    className={inputClass()}
                    placeholder="Built REST APIs in Node.js, cut p95 latency by 30%…"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Skills used</Label>
                  <SkillInput
                    value={item.skills}
                    max={15}
                    onChange={(next) =>
                      update(
                        'experience',
                        form.experience.map((entry, i) => (i === index ? { ...entry, skills: next } : entry)),
                      )
                    }
                  />
                </div>
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => update('experience', form.experience.filter((_, i) => i !== index))}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <FolderGit2 className="h-4 w-4 text-slate-400" />
              Projects
            </h3>
            <button
              type="button"
              onClick={() => update('projects', [...form.projects, { ...EMPTY_PROJECT }])}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy-800 transition hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add project
            </button>
          </div>

          {form.projects.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
              Projects are the strongest signal for students — add at least one.
            </p>
          )}

          {form.projects.map((item, index) => (
            <div key={index} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor={`proj-name-${index}`}>Project name *</Label>
                  <input
                    id={`proj-name-${index}`}
                    value={item.name}
                    onChange={(event) =>
                      update(
                        'projects',
                        form.projects.map((entry, i) => (i === index ? { ...entry, name: event.target.value } : entry)),
                      )
                    }
                    className={inputClass(fieldErrors[`projects.${index}.name`])}
                    placeholder="Campus Events Finder"
                  />
                  <FieldError message={fieldErrors[`projects.${index}.name`]} />
                </div>
                <div>
                  <Label htmlFor={`proj-link-${index}`}>Link (GitHub / live demo)</Label>
                  <input
                    id={`proj-link-${index}`}
                    value={item.link}
                    onChange={(event) =>
                      update(
                        'projects',
                        form.projects.map((entry, i) => (i === index ? { ...entry, link: event.target.value } : entry)),
                      )
                    }
                    className={inputClass(fieldErrors[`projects.${index}.link`])}
                    placeholder="https://github.com/you/project"
                  />
                  <FieldError message={fieldErrors[`projects.${index}.link`]} />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor={`proj-desc-${index}`}>Description</Label>
                  <textarea
                    id={`proj-desc-${index}`}
                    rows={2}
                    value={item.description}
                    onChange={(event) =>
                      update(
                        'projects',
                        form.projects.map((entry, i) => (i === index ? { ...entry, description: event.target.value } : entry)),
                      )
                    }
                    className={inputClass()}
                    placeholder="What it does, the stack, and your role."
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Technologies</Label>
                  <SkillInput
                    value={item.skills}
                    max={15}
                    onChange={(next) =>
                      update(
                        'projects',
                        form.projects.map((entry, i) => (i === index ? { ...entry, skills: next } : entry)),
                      )
                    }
                  />
                </div>
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => update('projects', form.projects.filter((_, i) => i !== index))}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Interests */}
      <Section
        id="interests"
        icon={Target}
        title="Career interests"
        description="Role alignment is 20% of every score. Pick up to 8."
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ROLE_CATEGORIES.map((category) => {
            const selected = form.career_interests.includes(category);
            return (
              <button
                key={category}
                type="button"
                onClick={() => toggleInterest(category)}
                aria-pressed={selected}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  selected
                    ? 'border-brand-500 bg-brand-50 text-brand-800 ring-1 ring-brand-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                {category}
                {selected && <Check className="h-4 w-4 shrink-0 text-brand-600" />}
              </button>
            );
          })}
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="preferred-locations">Preferred locations</Label>
            <div className="flex gap-2">
              <input
                id="preferred-locations"
                value={locationDraft}
                onChange={(event) => setLocationDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addLocation();
                  }
                }}
                className={inputClass()}
                placeholder="Bengaluru, Remote, London…"
              />
              <button
                type="button"
                onClick={addLocation}
                className="shrink-0 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-navy-800 transition hover:bg-slate-50"
              >
                Add
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {form.preferred_locations.map((location) => (
                <span
                  key={location}
                  className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 px-2.5 py-1 text-xs font-semibold text-navy-800"
                >
                  {location}
                  <button
                    type="button"
                    onClick={() => update('preferred_locations', form.preferred_locations.filter((item) => item !== location))}
                    className="text-navy-400 hover:text-navy-900"
                    aria-label={`Remove ${location}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor="work_mode_preference">Work mode preference</Label>
            <select
              id="work_mode_preference"
              value={form.work_mode_preference}
              onChange={(event) => update('work_mode_preference', event.target.value)}
              className={inputClass()}
            >
              {WORK_MODE_PREFERENCES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Section>

      {/* Resume */}
      <Section id="resume" icon={FileText} title="Resume" description="Stored privately. We parse it to detect skills.">
        {profile.resume_url ? (
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
              <div>
                <p className="text-sm font-semibold text-navy-900">{profile.resume_filename}</p>
                <p className="text-xs text-slate-500">
                  {formatFileSize(profile.resume_size)} · uploaded {formatRelativeDate(profile.resume_uploaded_at)}
                </p>
                {profile.resume_skills.length > 0 && (
                  <p className="mt-1 text-xs text-slate-500">
                    {profile.resume_skills.length} skills detected from this file.
                  </p>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-800 transition hover:bg-slate-50 disabled:opacity-50"
              >
                {downloading ? <Spinner className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                Download
              </button>
              <button
                type="button"
                onClick={handleDeleteResume}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files?.[0];
              if (file) void handleFileUpload(file);
            }}
            className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center transition hover:border-brand-400"
          >
            <Upload className="mx-auto h-7 w-7 text-slate-400" />
            <p className="mt-3 text-sm font-semibold text-navy-900">Drop your resume here</p>
            <p className="mt-1 text-xs text-slate-500">PDF, DOCX or TXT · up to 4 MB</p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60"
            >
              {uploading ? <Spinner className="h-4 w-4 text-white" /> : <Upload className="h-4 w-4" />}
              {uploading ? 'Uploading…' : 'Choose file'}
            </button>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleFileUpload(file);
          }}
        />

        {uploadError && <p className="mt-3 text-sm font-medium text-rose-600">{uploadError}</p>}

        {parseMessage && (
          <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50/70 p-4">
            <p className="text-sm font-medium text-brand-900">{parseMessage}</p>
            {detectedSkills.length > 0 && (
              <>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {detectedSkills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-navy-800 ring-1 ring-inset ring-brand-200"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={addDetectedSkills}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add these to my skills
                </button>
              </>
            )}
          </div>
        )}
      </Section>

      {/* Sticky save bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:pl-64">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <p className="text-sm text-slate-600">
            {dirty ? (
              <span className="font-semibold text-amber-700">You have unsaved changes</span>
            ) : (
              <span className="text-slate-500">All changes saved</span>
            )}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleReset}
              disabled={!dirty || saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold text-navy-800 transition hover:bg-slate-50 disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !dirty}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? <Spinner className="h-4 w-4 text-white" /> : <Save className="h-4 w-4" />}
              Save profile
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({
  id,
  icon: Icon,
  title,
  description,
  children,
}: {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
          <Icon className="h-4.5 w-4.5" />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold text-navy-900">{title}</h2>
          <p className="text-sm text-slate-500">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function Label({ htmlFor, children }: { htmlFor?: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-navy-800">
      {children}
    </label>
  );
}

function inputClass(error?: string) {
  return `w-full rounded-xl border px-3 py-2 text-sm text-navy-900 transition focus:outline-none focus:ring-2 ${
    error
      ? 'border-rose-300 bg-rose-50/40 focus:border-rose-400 focus:ring-rose-100'
      : 'border-slate-300 bg-white focus:border-brand-500 focus:ring-brand-100'
  }`;
}
