/**
 * Offline sanity check for the recommendation engine.
 *   node scripts/test-matching.mjs
 * No database or network access required.
 */
import { rankJobs, buildSkillGaps, summarize } from '../lib/matching/engine.js';
import { buildFallbackInsights } from '../lib/ai/fallback.js';
import { extractSkillsFromText, canonicalizeSkill } from '../lib/matching/skills.js';

const profile = {
  full_name: 'Aarav Sharma',
  headline: 'Final-year Computer Science student',
  degree: 'B.Tech in Computer Science',
  university: 'State University',
  graduation_year: new Date().getFullYear() + 1,
  skills: ['Python', 'React', 'JavaScript', 'SQL', 'Postgres', 'Docker', 'Git'],
  career_interests: ['Backend Engineering', 'Data Science & ML'],
  preferred_locations: ['Bengaluru', 'Remote'],
  experience_level: 'Entry-level',
  work_mode_preference: 'Hybrid',
  experience: [
    {
      title: 'Software Engineering Intern',
      company: 'Acme',
      start: '2025-06',
      end: '2025-08',
      description: 'Built REST APIs in Node.js and PostgreSQL.',
      skills: ['Node.js', 'REST APIs'],
    },
  ],
  projects: [
    {
      name: 'Campus Events Finder',
      description: 'React + Node.js web app with PostgreSQL',
      skills: ['React', 'Node.js', 'PostgreSQL'],
    },
  ],
};

const jobs = [
  {
    id: 1,
    title: 'Backend Software Engineer (New Grad)',
    company: 'Stripe',
    role_category: 'Backend Engineering',
    location: 'Bengaluru, India',
    work_mode: 'Hybrid',
    employment_type: 'Full-time',
    experience_level: 'Entry-level',
    min_experience_years: 0,
    posted_at: '2026-11-20T10:00:00Z',
    description: 'Build resilient payment APIs with Node.js, PostgreSQL and Docker.',
    skills: ['Node.js', 'PostgreSQL', 'Docker', 'REST APIs', 'TypeScript'],
    preferred_skills: ['Kubernetes', 'Redis'],
  },
  {
    id: 2,
    title: 'Machine Learning Engineer',
    company: 'DeepVision',
    role_category: 'Data Science & ML',
    location: 'Remote',
    work_mode: 'Remote',
    employment_type: 'Full-time',
    experience_level: 'Mid-level',
    min_experience_years: 2,
    posted_at: '2026-11-18T10:00:00Z',
    description: 'Train and deploy deep learning models for computer vision.',
    skills: ['Python', 'PyTorch', 'Machine Learning', 'Computer Vision', 'Docker'],
    preferred_skills: ['AWS', 'MLOps'],
  },
  {
    id: 3,
    title: 'Frontend Engineer',
    company: 'Pixelly',
    role_category: 'Frontend Engineering',
    location: 'London, UK',
    work_mode: 'On-site',
    employment_type: 'Full-time',
    experience_level: 'Entry-level',
    min_experience_years: 1,
    posted_at: '2026-11-15T10:00:00Z',
    description: 'Build design-system driven interfaces in React and TypeScript.',
    skills: ['React', 'TypeScript', 'CSS', 'Web Accessibility'],
    preferred_skills: ['Next.js', 'Figma'],
  },
  {
    id: 4,
    title: 'Security Analyst',
    company: 'ShieldOps',
    role_category: 'Cybersecurity',
    location: 'Singapore',
    work_mode: 'On-site',
    employment_type: 'Full-time',
    experience_level: 'Entry-level',
    min_experience_years: 0,
    posted_at: '2026-11-10T10:00:00Z',
    description: 'Monitor SIEM alerts and perform incident response.',
    skills: ['Cybersecurity', 'SIEM', 'Linux', 'Network Security'],
    preferred_skills: ['Python'],
  },
];

const { results, provider, signal } = await rankJobs(profile, jobs);
const gaps = buildSkillGaps(signal, results, { topN: 4, limit: 5 });
const summary = summarize(results);
const insights = buildFallbackInsights({ profile, signal, results, gaps, summary });

console.log('semantic provider:', provider);
console.log('profile skills   :', signal.skills.join(', '));
console.log('years experience :', signal.yearsOfExperience);
console.log('\nRANKING');
for (const result of results) {
  console.log(
    `${String(result.score).padStart(3)}%  ${result.job.title} @ ${result.job.company}  [${result.label}]`,
  );
  console.log(
    `      skills ${result.breakdown.skills.score}% | role ${result.breakdown.role.score}% | exp ${result.breakdown.experience.score}% | sem ${result.breakdown.semantic.score}% | loc ${result.breakdown.location.score}%`,
  );
  console.log(`      matched: ${result.matchedSkills.join(', ') || '-'}`);
  console.log(`      adjacent: ${result.adjacentSkills.map((a) => `${a.skill}~${a.via}`).join(', ') || '-'}`);
  console.log(`      missing: ${result.missingSkills.join(', ') || '-'}`);
}

console.log('\nSKILL GAPS');
for (const gap of gaps) {
  console.log(`- ${gap.skill} (${gap.priority}) required by ${gap.requiredBy}, +${gap.averageGain}% avg`);
}

console.log('\nFALLBACK SUMMARY\n', insights.summary);
console.log('\nEXPLANATION (top job)\n', insights.job_insights[0].explanation);

console.log('\nEXTRACTION CHECK');
console.log(extractSkillsFromText('Built CI/CD pipelines with GitHub Actions, deployed Node.js services on AWS and wrote C++ and C# code.'));
console.log('canonicalize:', canonicalizeSkill('reactjs'), '|', canonicalizeSkill('k8s'), '|', canonicalizeSkill('Rust'));

const pass =
  results[0].job.id === 1 &&
  results[0].matchedSkills.includes('Node.js') &&
  gaps.length > 0 &&
  insights.summary.length > 40;
console.log(`\n${pass ? 'PASS' : 'FAIL'}`);
process.exit(pass ? 0 : 1);
