/**
 * Profile completeness heuristic. Shared so the API and the dashboard always
 * agree on the number shown to the student.
 */

const currentYear = new Date().getFullYear();

export const PROFILE_CHECKS = [
  { key: 'name', label: 'Add your full name', weight: 8, anchor: 'basic' },
  { key: 'education', label: 'Add university, degree and graduation year', weight: 14, anchor: 'education' },
  { key: 'bio', label: 'Write a short bio or headline', weight: 6, anchor: 'basic' },
  { key: 'skills', label: 'Add at least 5 technical skills', weight: 20, anchor: 'skills' },
  { key: 'experience', label: 'Add at least one experience or project', weight: 16, anchor: 'experience' },
  { key: 'interests', label: 'Select at least one career interest', weight: 12, anchor: 'interests' },
  { key: 'locations', label: 'Add preferred locations', weight: 6, anchor: 'interests' },
  { key: 'resume', label: 'Upload your resume', weight: 18, anchor: 'resume' },
];

export function computeProfileCompletion(profile = {}) {
  const has = (value) => typeof value === 'string' && value.trim().length > 0;
  const list = (value) => (Array.isArray(value) ? value : []);
  const graduationYear = Number(profile.graduation_year);

  const done = {
    name: has(profile.full_name),
    education: has(profile.university) && has(profile.degree) && Number.isFinite(graduationYear) && graduationYear >= 1980 && graduationYear <= currentYear + 8,
    bio: has(profile.bio) || has(profile.headline),
    skills: list(profile.skills).length >= 5,
    experience: list(profile.experience).length + list(profile.projects).length >= 1,
    interests: list(profile.career_interests).length >= 1,
    locations: list(profile.preferred_locations).length >= 1,
    resume: has(profile.resume_url),
  };

  let earned = 0;
  const items = PROFILE_CHECKS.map((check) => {
    const isDone = Boolean(done[check.key]);
    if (isDone) earned += check.weight;
    return { ...check, done: isDone };
  });

  const percentage = Math.round((earned / PROFILE_CHECKS.reduce((sum, c) => sum + c.weight, 0)) * 100);

  return {
    percentage,
    items,
    missing: items.filter((item) => !item.done),
    isComplete: percentage === 100,
  };
}
