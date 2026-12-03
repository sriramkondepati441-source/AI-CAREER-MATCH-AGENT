/**
 * Explainable job scoring.
 *
 * A match score is the weighted sum of five transparent components. Every
 * component returns a 0..1 raw value plus a human-readable note, so the UI can
 * show *why* a job scored 78% instead of presenting a black box.
 */
import { RELATED_ROLES, LEVEL_RANK, SCORE_BANDS } from '../../shared/constants.js';
import { canonicalizeSkills, extractSkillsFromText, relatedSkills } from './skills.js';
import { tokenize } from './semantic.js';

export const WEIGHTS = {
  skills: 0.55,
  role: 0.2,
  experience: 0.1,
  semantic: 0.1,
  location: 0.05,
};

const clamp01 = (value) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

function normalizeLocation(value) {
  return String(value ?? '').toLowerCase().trim();
}

function parseYearMonth(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (/^\d{4}$/.test(text)) return new Date(Number(text), 0, 1);
  const match = text.match(/^(\d{4})[-/](\d{1,2})$/);
  if (match) return new Date(Number(match[1]), Number(match[2]) - 1, 1);
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Total years of professional experience (internships count as half). */
export function estimateYearsOfExperience(profile = {}) {
  const now = new Date();
  let months = 0;
  for (const item of profile.experience ?? []) {
    const start = parseYearMonth(item?.start);
    if (!start) continue;
    const end = parseYearMonth(item?.end) ?? now;
    const diff = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
    if (diff <= 0) continue;
    const isInternship = /intern/i.test(item?.title ?? '') || /intern/i.test(item?.type ?? '');
    months += diff * (isInternship ? 0.5 : 1);
  }
  const years = months / 12;
  if (years > 0) return Math.min(years, 15);

  const byLevel = { Internship: 0, 'Entry-level': 0.5, 'Mid-level': 2.5, Senior: 6 };
  return byLevel[profile.experience_level] ?? 0.5;
}

/**
 * Reduce a profile row to the signals the matcher needs. Kept separate so the
 * engine can cheaply build "what if I learned X" variants of the same student.
 */
export function buildStudentSignal(profile = {}) {
  const experience = Array.isArray(profile.experience) ? profile.experience : [];
  const projects = Array.isArray(profile.projects) ? profile.projects : [];

  const skills = canonicalizeSkills([
    ...(profile.skills ?? []),
    ...experience.flatMap((item) => item?.skills ?? []),
    ...projects.flatMap((item) => item?.skills ?? []),
    ...(profile.resume_skills ?? []),
  ]);

  const interests = (profile.career_interests ?? []).filter(Boolean);
  const experienceText = experience
    .map((item) => `${item?.title ?? ''} ${item?.company ?? ''} ${item?.description ?? ''}`)
    .join(' ');
  const projectText = projects
    .map((item) => `${item?.name ?? ''} ${item?.description ?? ''} ${(item?.skills ?? []).join(' ')}`)
    .join(' ');
  const graduationYear = Number(profile.graduation_year);

  return {
    skills,
    skillSet: new Set(skills),
    interests,
    interestTokens: new Set(tokenize(interests.join(' '))),
    experienceTokens: new Set(tokenize(`${experienceText} ${projectText}`)),
    text: [
      profile.headline,
      profile.bio,
      profile.degree,
      profile.university,
      skills.join(' '),
      interests.join(' '),
      experienceText,
      projectText,
    ]
      .filter(Boolean)
      .join(' '),
    yearsOfExperience: estimateYearsOfExperience(profile),
    level: profile.experience_level || 'Entry-level',
    preferredLocations: (profile.preferred_locations ?? []).map(normalizeLocation).filter(Boolean),
    workModePreference: profile.work_mode_preference || 'Any',
    isStudent: Number.isFinite(graduationYear) && graduationYear >= new Date().getFullYear(),
  };
}

/** Return a copy of the signal with extra skills added (for what-if analysis). */
export function withExtraSkills(signal, extraSkills = []) {
  const additions = canonicalizeSkills(extraSkills).filter((skill) => !signal.skillSet.has(skill));
  if (!additions.length) return signal;
  const skills = [...signal.skills, ...additions];
  return {
    ...signal,
    skills,
    skillSet: new Set(skills),
    text: `${signal.text} ${additions.join(' ')}`,
  };
}

/** Canonicalise a job row once per ranking pass. */
export function prepareJob(job = {}) {
  const required = canonicalizeSkills(job.skills ?? []);
  const preferred = canonicalizeSkills(job.preferred_skills ?? []);
  // Jobs without a curated skill list fall back to skills mined from the text.
  const derived = required.length
    ? []
    : extractSkillsFromText([job.title, job.description, (job.requirements ?? []).join(' ')].join(' '));
  const canonicalSkills = required.length ? required : derived;
  const canonicalPreferred = preferred.filter((skill) => !canonicalSkills.includes(skill));

  const text = [
    job.title,
    job.company,
    job.role_category,
    job.location,
    job.description,
    (job.requirements ?? []).join(' '),
    (job.responsibilities ?? []).join(' '),
    canonicalSkills.join(' '),
    canonicalPreferred.join(' '),
  ]
    .filter(Boolean)
    .join(' ');

  return { ...job, canonicalSkills, canonicalPreferred, text };
}

function dimension(raw, weight, note) {
  const value = clamp01(raw);
  return {
    raw: value,
    score: Math.round(value * 100),
    weight: Math.round(weight * 100),
    contribution: Math.round(value * weight * 100),
    note,
  };
}

function scoreSkills(signal, job) {
  const evaluate = (list) => {
    const matched = [];
    const adjacent = [];
    const missing = [];
    let credit = 0;
    for (const skill of list) {
      if (signal.skillSet.has(skill)) {
        matched.push(skill);
        credit += 1;
        continue;
      }
      const via = relatedSkills(skill).find((related) => signal.skillSet.has(related));
      if (via) {
        adjacent.push({ skill, via });
        credit += 0.45;
        continue;
      }
      missing.push(skill);
    }
    return { matched, adjacent, missing, coverage: list.length ? credit / list.length : 1 };
  };

  const required = evaluate(job.canonicalSkills);
  const preferred = evaluate(job.canonicalPreferred);

  const coverage = job.canonicalPreferred.length
    ? required.coverage * 0.8 + preferred.coverage * 0.2
    : required.coverage;

  let note;
  if (!job.canonicalSkills.length) {
    note = 'This role does not list specific technical requirements.';
  } else if (!required.matched.length && !required.adjacent.length) {
    note = `None of the ${job.canonicalSkills.length} required skills are on your profile yet.`;
  } else {
    note = `You cover ${required.matched.length} of ${job.canonicalSkills.length} required skills${
      required.adjacent.length ? ` and are adjacent to ${required.adjacent.length} more` : ''
    }.`;
  }

  return {
    coverage,
    note,
    matchedSkills: [...required.matched, ...preferred.matched],
    matchedRequiredCount: required.matched.length,
    adjacentSkills: [...required.adjacent, ...preferred.adjacent],
    missingSkills: required.missing,
    missingPreferredSkills: preferred.missing,
    requiredCount: job.canonicalSkills.length,
  };
}

function scoreRole(signal, job) {
  const category = job.role_category;
  if (signal.interests.includes(category)) {
    return { score: 1, note: `${category} is one of your career interests.` };
  }
  const related = RELATED_ROLES[category] ?? [];
  if (signal.interests.some((interest) => related.includes(interest))) {
    return { score: 0.65, note: `${category} is closely related to your interests (${signal.interests.join(', ')}).` };
  }
  const titleTokens = tokenize(job.title);
  if (titleTokens.some((token) => signal.interestTokens.has(token))) {
    return { score: 0.6, note: 'The job title overlaps with the roles you are targeting.' };
  }
  if (titleTokens.some((token) => signal.experienceTokens.has(token))) {
    return { score: 0.45, note: 'The title matches the kind of work in your experience or projects.' };
  }
  return { score: 0.15, note: 'This role is outside the career interests on your profile.' };
}

function scoreExperience(signal, job) {
  const required = Number(job.min_experience_years ?? 0) || 0;
  const years = signal.yearsOfExperience;
  let score = 1;
  let note;

  if (required <= 0) {
    note = 'No prior professional experience is required.';
  } else if (years >= required) {
    note = `Your ~${formatYears(years)} of experience meets the ${formatYears(required)} requirement.`;
  } else {
    score = Math.max(0.15, 1 - ((required - years) / Math.max(required, 1)) * 0.85);
    note = `The role asks for ${formatYears(required)}; your profile shows about ${formatYears(years)}.`;
  }

  const jobRank = LEVEL_RANK[job.experience_level] ?? 1;
  const studentRank = LEVEL_RANK[signal.level] ?? 1;
  const gap = jobRank - studentRank;
  if (gap >= 2) score *= 0.6;
  else if (gap === 1) score *= 0.85;

  if (job.employment_type === 'Internship' && signal.isStudent) {
    score = Math.max(score, 0.9);
    note = 'Internships are a strong fit while you are still studying.';
  }

  return { score, note };
}

function formatYears(years) {
  const rounded = Math.round(years * 10) / 10;
  return `${rounded} ${rounded === 1 ? 'year' : 'years'}`;
}

function scoreLocation(signal, job) {
  const jobLocation = normalizeLocation(job.location);
  const remote = job.work_mode === 'Remote';

  if (remote) {
    return { score: 1, note: 'Remote role - no location constraint.' };
  }
  if (signal.preferredLocations.length && signal.preferredLocations.some((loc) => jobLocation.includes(loc) || loc.includes(jobLocation))) {
    return { score: 1, note: `${job.location} is one of your preferred locations.` };
  }
  if (signal.workModePreference === job.work_mode) {
    return { score: 0.8, note: `Matches your ${job.work_mode.toLowerCase()} work preference.` };
  }
  if (signal.preferredLocations.length) {
    return { score: 0.3, note: `${job.location} is outside your preferred locations.` };
  }
  return { score: 0.55, note: 'Add preferred locations to your profile to sharpen location fit.' };
}

export function scoreLabel(score) {
  return SCORE_BANDS.find((band) => score >= band.min) ?? SCORE_BANDS[SCORE_BANDS.length - 1];
}

/**
 * Score one prepared job against a student signal.
 *
 * @param {object} signal   from buildStudentSignal()
 * @param {object} job      from prepareJob()
 * @param {object} [ctx]    { semanticScore, sharedTerms }
 */
export function scoreJob(signal, job, ctx = {}) {
  const skills = scoreSkills(signal, job);
  const role = scoreRole(signal, job);
  const experience = scoreExperience(signal, job);
  const location = scoreLocation(signal, job);
  const semanticScore = ctx.semanticScore ?? 0.5;

  const breakdown = {
    skills: dimension(skills.coverage, WEIGHTS.skills, skills.note),
    role: dimension(role.score, WEIGHTS.role, role.note),
    experience: dimension(experience.score, WEIGHTS.experience, experience.note),
    semantic: dimension(
      semanticScore,
      WEIGHTS.semantic,
      ctx.sharedTerms?.length
        ? `Your profile and this job share context around ${ctx.sharedTerms.slice(0, 4).join(', ')}.`
        : 'Overall language overlap between your profile and the job description.',
    ),
    location: dimension(location.score, WEIGHTS.location, location.note),
  };

  const raw =
    breakdown.skills.raw * WEIGHTS.skills +
    breakdown.role.raw * WEIGHTS.role +
    breakdown.experience.raw * WEIGHTS.experience +
    breakdown.semantic.raw * WEIGHTS.semantic +
    breakdown.location.raw * WEIGHTS.location;

  const score = Math.round(raw * 100);
  const band = scoreLabel(score);

  return {
    jobId: job.id,
    score,
    band: band.key,
    label: band.label,
    breakdown,
    matchedSkills: skills.matchedSkills,
    matchedRequiredCount: skills.matchedRequiredCount,
    adjacentSkills: skills.adjacentSkills,
    missingSkills: skills.missingSkills,
    missingPreferredSkills: skills.missingPreferredSkills,
    requiredCount: skills.requiredCount,
    sharedTerms: ctx.sharedTerms ?? [],
  };
}
