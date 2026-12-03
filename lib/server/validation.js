/**
 * Request validation. Every mutating route funnels user input through here so
 * the database only ever receives clean, bounded, typed values.
 */
import { HttpError } from './http.js';
import {
  ROLE_CATEGORIES,
  EXPERIENCE_LEVELS,
  WORK_MODES,
  EMPLOYMENT_TYPES,
  WORK_MODE_PREFERENCES,
  APPLICATION_STATUSES,
} from '../../shared/constants.js';
import { canonicalizeSkills } from '../matching/skills.js';

const currentYear = new Date().getFullYear();

class FieldErrors {
  constructor() {
    this.errors = {};
  }

  add(field, message) {
    if (!this.errors[field]) this.errors[field] = message;
  }

  throwIfAny() {
    if (Object.keys(this.errors).length) {
      throw new HttpError(400, 'Please correct the highlighted fields.', { fieldErrors: this.errors });
    }
  }
}

function cleanString(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/\s+/g, ' ').trim();
  return trimmed.length ? trimmed : null;
}

function cleanStringArray(value, { field, maxItems, maxLength, errors }) {
  if (!Array.isArray(value)) {
    errors.add(field, 'Expected a list of values.');
    return [];
  }
  if (value.length > maxItems) {
    errors.add(field, `You can add up to ${maxItems} items.`);
    return [];
  }
  const out = [];
  for (const item of value) {
    const cleaned = cleanString(item);
    if (!cleaned) continue;
    if (cleaned.length > maxLength) {
      errors.add(field, `Each entry must be ${maxLength} characters or fewer.`);
      continue;
    }
    out.push(cleaned);
  }
  return out;
}

const isHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

const DATE_PATTERN = /^\d{4}(-\d{2})?$/;

/** Validate a (partial) student profile update. Only supplied keys are returned. */
export function validateProfileUpdate(body = {}) {
  const errors = new FieldErrors();
  const out = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(body, key);

  if (has('full_name')) {
    const value = cleanString(body.full_name);
    if (!value || value.length < 2) errors.add('full_name', 'Please enter your full name (at least 2 characters).');
    else if (value.length > 80) errors.add('full_name', 'Name must be 80 characters or fewer.');
    else out.full_name = value;
  }

  for (const [key, max] of [
    ['headline', 140],
    ['university', 120],
    ['degree', 120],
    ['location', 100],
  ]) {
    if (!has(key)) continue;
    const value = cleanString(body[key]);
    if (value && value.length > max) errors.add(key, `Must be ${max} characters or fewer.`);
    else out[key] = value;
  }

  if (has('bio')) {
    const value = cleanString(body.bio);
    if (value && value.length > 1200) errors.add('bio', 'Bio must be 1200 characters or fewer.');
    else out.bio = value;
  }

  if (has('graduation_year')) {
    const raw = body.graduation_year;
    const value = raw === null || raw === '' ? null : Number(raw);
    if (value !== null && (!Number.isInteger(value) || value < 1970 || value > currentYear + 8)) {
      errors.add('graduation_year', `Enter a year between 1970 and ${currentYear + 8}.`);
    } else out.graduation_year = value;
  }

  if (has('gpa')) {
    const raw = body.gpa;
    const value = raw === null || raw === '' ? null : Number(raw);
    if (value !== null && (!Number.isFinite(value) || value < 0 || value > 10)) {
      errors.add('gpa', 'Enter a GPA between 0 and 10.');
    } else out.gpa = value;
  }

  if (has('skills')) {
    const list = cleanStringArray(body.skills, { field: 'skills', maxItems: 60, maxLength: 48, errors });
    out.skills = canonicalizeSkills(list).slice(0, 60);
  }

  if (has('experience')) {
    if (!Array.isArray(body.experience)) {
      errors.add('experience', 'Experience must be a list.');
    } else if (body.experience.length > 15) {
      errors.add('experience', 'You can add up to 15 experience entries.');
    } else {
      out.experience = body.experience.map((item, index) => {
        const title = cleanString(item?.title);
        const company = cleanString(item?.company);
        const start = cleanString(item?.start) ?? '';
        const end = cleanString(item?.end) ?? '';
        const description = cleanString(item?.description) ?? '';
        if (!title) errors.add(`experience.${index}.title`, 'Role title is required.');
        if (!company) errors.add(`experience.${index}.company`, 'Company or organisation is required.');
        if (start && !DATE_PATTERN.test(start)) errors.add(`experience.${index}.start`, 'Use YYYY or YYYY-MM.');
        if (end && !DATE_PATTERN.test(end)) errors.add(`experience.${index}.end`, 'Use YYYY or YYYY-MM.');
        if (start && end && end < start) errors.add(`experience.${index}.end`, 'End date cannot be before the start date.');
        if (description.length > 800) errors.add(`experience.${index}.description`, 'Description must be 800 characters or fewer.');
        return {
          title: title?.slice(0, 100) ?? '',
          company: company?.slice(0, 100) ?? '',
          start,
          end,
          description: description.slice(0, 800),
          skills: canonicalizeSkills(Array.isArray(item?.skills) ? item.skills : []).slice(0, 15),
        };
      });
    }
  }

  if (has('projects')) {
    if (!Array.isArray(body.projects)) {
      errors.add('projects', 'Projects must be a list.');
    } else if (body.projects.length > 15) {
      errors.add('projects', 'You can add up to 15 projects.');
    } else {
      out.projects = body.projects.map((item, index) => {
        const name = cleanString(item?.name);
        const description = cleanString(item?.description) ?? '';
        const link = cleanString(item?.link) ?? '';
        if (!name) errors.add(`projects.${index}.name`, 'Project name is required.');
        if (link && !isHttpUrl(link)) errors.add(`projects.${index}.link`, 'Link must start with http:// or https://.');
        if (description.length > 800) errors.add(`projects.${index}.description`, 'Description must be 800 characters or fewer.');
        return {
          name: name?.slice(0, 100) ?? '',
          description: description.slice(0, 800),
          link: link.slice(0, 300),
          skills: canonicalizeSkills(Array.isArray(item?.skills) ? item.skills : []).slice(0, 15),
        };
      });
    }
  }

  if (has('career_interests')) {
    const list = cleanStringArray(body.career_interests, { field: 'career_interests', maxItems: 8, maxLength: 60, errors });
    const invalid = list.filter((item) => !ROLE_CATEGORIES.includes(item));
    if (invalid.length) errors.add('career_interests', `Unknown career interest: ${invalid[0]}.`);
    else out.career_interests = list;
  }

  if (has('preferred_locations')) {
    out.preferred_locations = cleanStringArray(body.preferred_locations, {
      field: 'preferred_locations',
      maxItems: 8,
      maxLength: 80,
      errors,
    });
  }

  if (has('experience_level')) {
    if (!EXPERIENCE_LEVELS.includes(body.experience_level)) errors.add('experience_level', 'Choose a valid experience level.');
    else out.experience_level = body.experience_level;
  }

  if (has('work_mode_preference')) {
    if (!WORK_MODE_PREFERENCES.includes(body.work_mode_preference)) errors.add('work_mode_preference', 'Choose a valid work mode.');
    else out.work_mode_preference = body.work_mode_preference;
  }

  errors.throwIfAny();
  return out;
}

/** Validate a job listing created or edited by an administrator. */
export function validateJobPayload(body = {}) {
  const errors = new FieldErrors();
  const out = {};

  const title = cleanString(body.title);
  if (!title || title.length < 3) errors.add('title', 'Job title must be at least 3 characters.');
  else if (title.length > 120) errors.add('title', 'Job title must be 120 characters or fewer.');
  else out.title = title;

  const company = cleanString(body.company);
  if (!company || company.length < 2) errors.add('company', 'Company name is required.');
  else if (company.length > 80) errors.add('company', 'Company name must be 80 characters or fewer.');
  else out.company = company;

  if (!ROLE_CATEGORIES.includes(body.role_category)) errors.add('role_category', 'Choose a role category.');
  else out.role_category = body.role_category;

  const location = cleanString(body.location);
  if (!location || location.length < 2) errors.add('location', 'Location is required (use "Remote" for remote roles).');
  else if (location.length > 100) errors.add('location', 'Location must be 100 characters or fewer.');
  else out.location = location;

  if (!WORK_MODES.includes(body.work_mode)) errors.add('work_mode', 'Choose a work mode.');
  else out.work_mode = body.work_mode;

  if (!EMPLOYMENT_TYPES.includes(body.employment_type)) errors.add('employment_type', 'Choose an employment type.');
  else out.employment_type = body.employment_type;

  if (!EXPERIENCE_LEVELS.includes(body.experience_level)) errors.add('experience_level', 'Choose an experience level.');
  else out.experience_level = body.experience_level;

  const description = cleanString(body.description);
  if (!description || description.length < 30) errors.add('description', 'Description must be at least 30 characters.');
  else if (description.length > 6000) errors.add('description', 'Description must be 6000 characters or fewer.');
  else out.description = description;

  const skills = cleanStringArray(body.skills, { field: 'skills', maxItems: 20, maxLength: 48, errors });
  const canonicalSkills = canonicalizeSkills(skills);
  if (!canonicalSkills.length) errors.add('skills', 'Add at least one required skill.');
  else out.skills = canonicalSkills;

  out.preferred_skills = canonicalizeSkills(
    cleanStringArray(body.preferred_skills ?? [], { field: 'preferred_skills', maxItems: 15, maxLength: 48, errors }),
  ).filter((skill) => !out.skills?.includes(skill));

  out.responsibilities = cleanStringArray(body.responsibilities ?? [], {
    field: 'responsibilities',
    maxItems: 12,
    maxLength: 300,
    errors,
  });
  out.requirements = cleanStringArray(body.requirements ?? [], {
    field: 'requirements',
    maxItems: 12,
    maxLength: 300,
    errors,
  });
  out.benefits = cleanStringArray(body.benefits ?? [], { field: 'benefits', maxItems: 10, maxLength: 160, errors });

  const salaryMin = body.salary_min === null || body.salary_min === '' ? null : Number(body.salary_min);
  const salaryMax = body.salary_max === null || body.salary_max === '' ? null : Number(body.salary_max);
  for (const [key, value] of [['salary_min', salaryMin], ['salary_max', salaryMax]]) {
    if (value !== null && (!Number.isInteger(value) || value < 0 || value > 1_000_000)) {
      errors.add(key, 'Salary must be a whole number between 0 and 1,000,000.');
    }
  }
  if (salaryMin !== null && salaryMax !== null && salaryMax < salaryMin) {
    errors.add('salary_max', 'Maximum salary must be greater than or equal to the minimum.');
  }
  out.salary_min = salaryMin;
  out.salary_max = salaryMax;
  out.salary_currency = cleanString(body.salary_currency)?.toUpperCase().slice(0, 3) || 'USD';

  const minYears = body.min_experience_years === null || body.min_experience_years === '' ? 0 : Number(body.min_experience_years);
  if (!Number.isFinite(minYears) || minYears < 0 || minYears > 15) {
    errors.add('min_experience_years', 'Minimum experience must be between 0 and 15 years.');
  } else out.min_experience_years = minYears;

  const applyUrl = cleanString(body.apply_url);
  if (applyUrl && !isHttpUrl(applyUrl)) errors.add('apply_url', 'Application link must start with http:// or https://.');
  else out.apply_url = applyUrl;

  const deadline = cleanString(body.deadline);
  if (deadline) {
    const parsed = new Date(deadline);
    if (Number.isNaN(parsed.getTime())) errors.add('deadline', 'Enter a valid date.');
    else out.deadline = parsed.toISOString();
  } else out.deadline = null;

  out.is_active = body.is_active === undefined ? true : Boolean(body.is_active);

  errors.throwIfAny();
  return out;
}

export function validateApplicationUpdate(body = {}) {
  const errors = new FieldErrors();
  const out = {};

  if (body.status !== undefined) {
    if (!APPLICATION_STATUSES.includes(body.status)) errors.add('status', 'Choose a valid application status.');
    else out.status = body.status;
  }
  if (body.notes !== undefined) {
    const notes = cleanString(body.notes) ?? '';
    if (notes.length > 1000) errors.add('notes', 'Notes must be 1000 characters or fewer.');
    else out.notes = notes;
  }
  errors.throwIfAny();
  return out;
}

export function validateCoverNote(value) {
  const note = cleanString(value) ?? '';
  if (note.length > 1500) {
    throw new HttpError(400, 'Please correct the highlighted fields.', {
      fieldErrors: { cover_note: 'Cover note must be 1500 characters or fewer.' },
    });
  }
  return note;
}
