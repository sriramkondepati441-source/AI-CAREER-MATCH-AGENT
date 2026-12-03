/** Domain constants shared by API routes and the React client. */

export const ROLE_CATEGORIES = [
  'Software Engineering',
  'Frontend Engineering',
  'Backend Engineering',
  'Full Stack Engineering',
  'Mobile Engineering',
  'Data Science & ML',
  'Data Analytics',
  'Data Engineering',
  'AI Engineering',
  'DevOps & Cloud',
  'Cybersecurity',
  'Product Management',
  'UI/UX Design',
  'Quality Assurance',
];

export const EXPERIENCE_LEVELS = ['Internship', 'Entry-level', 'Mid-level', 'Senior'];

export const WORK_MODES = ['Remote', 'Hybrid', 'On-site'];

export const EMPLOYMENT_TYPES = ['Full-time', 'Internship', 'Contract', 'Part-time'];

export const APPLICATION_STATUSES = ['applied', 'interviewing', 'offer', 'rejected', 'withdrawn'];

export const WORK_MODE_PREFERENCES = ['Any', 'Remote', 'Hybrid', 'On-site'];

/** Ordinal seniority used by the experience-fit component of the matcher. */
export const LEVEL_RANK = { Internship: 0, 'Entry-level': 1, 'Mid-level': 2, Senior: 3 };

/**
 * Role families. When a job's category is not an explicit interest but sits in
 * the same family, the matcher awards partial role-alignment credit.
 */
export const RELATED_ROLES = {
  'Software Engineering': ['Frontend Engineering', 'Backend Engineering', 'Full Stack Engineering', 'Mobile Engineering', 'DevOps & Cloud', 'AI Engineering', 'Quality Assurance'],
  'Frontend Engineering': ['Full Stack Engineering', 'Software Engineering', 'UI/UX Design', 'Mobile Engineering'],
  'Backend Engineering': ['Full Stack Engineering', 'Software Engineering', 'DevOps & Cloud', 'AI Engineering', 'Data Engineering'],
  'Full Stack Engineering': ['Frontend Engineering', 'Backend Engineering', 'Software Engineering', 'Mobile Engineering'],
  'Mobile Engineering': ['Frontend Engineering', 'Full Stack Engineering', 'Software Engineering'],
  'Data Science & ML': ['AI Engineering', 'Data Analytics', 'Data Engineering'],
  'Data Analytics': ['Data Science & ML', 'Data Engineering', 'Product Management', 'Business Analysis'],
  'Data Engineering': ['Data Science & ML', 'Data Analytics', 'Backend Engineering', 'DevOps & Cloud'],
  'AI Engineering': ['Data Science & ML', 'Backend Engineering', 'Software Engineering', 'Data Engineering'],
  'DevOps & Cloud': ['Backend Engineering', 'Software Engineering', 'Cybersecurity', 'Data Engineering'],
  Cybersecurity: ['DevOps & Cloud', 'Software Engineering', 'Backend Engineering'],
  'Product Management': ['Data Analytics', 'UI/UX Design', 'Business Analysis'],
  'UI/UX Design': ['Frontend Engineering', 'Product Management'],
  'Quality Assurance': ['Software Engineering', 'DevOps & Cloud', 'Frontend Engineering'],
};

/** Match score bands used across the UI. */
export const SCORE_BANDS = [
  { key: 'excellent', label: 'Excellent match', min: 80 },
  { key: 'strong', label: 'Strong match', min: 65 },
  { key: 'moderate', label: 'Moderate match', min: 50 },
  { key: 'stretch', label: 'Stretch role', min: 0 },
];
