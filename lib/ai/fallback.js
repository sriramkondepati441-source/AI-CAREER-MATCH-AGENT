/**
 * Deterministic, template-driven insights. Always available, zero cost.
 * This is what the API returns whenever the LLM is not configured or fails.
 */
import { simulateSkillGain } from '../matching/engine.js';

const PROJECT_IDEAS = {
  Docker: 'Containerise one of your existing projects with a multi-stage Dockerfile and docker-compose, then deploy it to a free tier.',
  Kubernetes: 'Deploy a small two-service app to a local kind/minikube cluster with a Helm chart and a readiness probe.',
  TypeScript: 'Convert one JavaScript project to strict TypeScript and add a shared type package.',
  'Next.js': 'Rebuild one of your projects as a Next.js app with server components and a deployed demo link.',
  React: 'Build a small dashboard with reusable components, custom hooks and a public GitHub Pages demo.',
  'Node.js': 'Ship a REST API with authentication, validation and automated tests, then document it with OpenAPI.',
  PostgreSQL: 'Design a normalised schema for a real-world dataset, write migrations, and add indexes for your slowest query.',
  Python: 'Automate a repetitive task with a Python CLI and publish it as an installable package.',
  SQL: 'Publish a notebook that answers five business questions from a public dataset using window functions and CTEs.',
  'Machine Learning': 'Train, evaluate and deploy a baseline model on a Kaggle dataset, and write up the error analysis.',
  PyTorch: 'Fine-tune a small vision or text model and compare it against a classical baseline.',
  'Large Language Models': 'Build a small assistant with tool calling plus an evaluation set of 30 prompts.',
  RAG: 'Index a set of PDFs into a vector store and build a cited question-answering demo.',
  AWS: 'Deploy a static site plus a serverless API on the AWS free tier with infrastructure as code.',
  Kubernetes_: 'Deploy a small two-service app to a local kind cluster.',
  Terraform: 'Describe a VPC, database and compute stack in Terraform modules and run plan/apply against a sandbox account.',
  'CI/CD': 'Add a pipeline that runs lint, tests and a preview deploy on every pull request.',
  Git: 'Contribute a small fix to an open-source project and document the workflow in your README.',
  'Data Structures & Algorithms': 'Solve 30 curated problems and publish a repository of your solutions with complexity notes.',
  'System Design': 'Write an architecture doc for a URL shortener or chat app, including data model, scaling and trade-offs.',
  Figma: 'Redesign a clunky screen end-to-end: research, wireframes, hi-fi design and an interactive prototype.',
  'UI/UX Design': 'Run a usability test with five people on an existing app and publish the findings with before/after screens.',
  'Product Management': 'Write a one-page PRD for a feature you think is missing in a product you use weekly.',
  Cybersecurity: 'Complete a guided capture-the-flag challenge and write a short write-up of the vulnerability class.',
  'Application Security': 'Audit one of your own apps against the OWASP Top 10 and fix what you find.',
  'Test Automation': 'Add end-to-end tests to an existing app and wire them into CI so failures block merges.',
  'Tailwind CSS': 'Rebuild a landing page from a design screenshot with a reusable Tailwind component set.',
  GraphQL: 'Add a typed GraphQL API with pagination and caching to an existing project.',
  Redis: 'Add caching and rate limiting to an API and measure the latency improvement.',
  'Data Analysis': 'Publish an analysis of a public dataset with charts and a clear recommendation.',
  Tableau: 'Build an interactive dashboard from a public dataset and publish it to Tableau Public.',
};

const GENERIC_PROJECT = (skill) =>
  `Build a small, public project that uses ${skill} end-to-end, write a README explaining your design choices, and deploy or demo it.`;

function list(items, max = 4) {
  const shown = items.slice(0, max);
  if (!shown.length) return '';
  if (shown.length === 1) return shown[0];
  return `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

/**
 * One-paragraph explanation of a single match, built entirely from the score
 * breakdown. Used whenever the LLM is unavailable or has nothing better.
 */
export function explainMatchDeterministic(result, signal) {
  const { job } = result;
  const parts = [];
  const required = result.requiredCount;

  if (!required) {
    parts.push(`${job.company} does not list specific technical requirements for this ${job.title} role, so the score leans on your interests and background.`);
  } else if (result.matchedRequiredCount) {
    parts.push(
      `You match ${result.matchedRequiredCount} of ${required} required skills (${list(result.matchedSkills)}) - the largest single driver of this ${result.score}% match.`,
    );
  } else {
    parts.push(`None of the ${required} required skills appear on your profile yet, which is why this role scores ${result.score}%.`);
  }

  if (result.adjacentSkills.length) {
    const sample = result.adjacentSkills.slice(0, 2).map((item) => `${item.skill} (via ${item.via})`);
    parts.push(`You are already close on ${list(sample)}.`);
  }

  parts.push(result.breakdown.role.note);
  parts.push(result.breakdown.experience.note);

  if (result.missingSkills.length) {
    const topGap = result.missingSkills[0];
    const gain = signal ? simulateSkillGain(signal, result, topGap) : 0;
    parts.push(
      gain > 0
        ? `Closing the biggest gap - ${topGap} - would move this match to roughly ${result.score + gain}%.`
        : `The main gap is ${topGap}.`,
    );
  } else if (required) {
    parts.push('You cover every required skill, so focus your application on concrete project evidence.');
  }

  return parts.join(' ');
}

export function buildFallbackInsights({ profile, signal, results, gaps, summary }) {
  const top = results.slice(0, 5);
  const firstName = (profile?.full_name ?? '').trim().split(' ')[0] || 'there';
  const interests = signal.interests.length ? list(signal.interests, 3) : 'the roles you are exploring';
  const bestTitles = top.slice(0, 3).map((result) => `${result.job.title} at ${result.job.company}`);

  const summaryText = top.length
    ? `Hi ${firstName} - across ${summary.total} open roles your average match is ${summary.average}%, and your strongest fits are ${list(bestTitles, 3)}. `
      + `These rankings lean on your ${signal.skills.length} skills and your interest in ${interests}. `
      + (gaps.length
        ? `The fastest way to raise your scores is to close ${list(gaps.slice(0, 3).map((gap) => gap.skill), 3)}, which appear in most of your top matches.`
        : 'Your profile already covers the core requirements of your top matches, so prioritise applications and interview practice.')
    : `Hi ${firstName} - there are no active job listings right now. Once new roles are posted they will be ranked here automatically.`;

  const jobInsights = top.map((result) => ({
    job_id: result.job.id,
    explanation: explainMatchDeterministic(result, signal),
    strengths: [
      result.matchedRequiredCount ? `Matches ${result.matchedRequiredCount}/${result.requiredCount} required skills` : 'Transferable background',
      result.breakdown.role.note,
      result.breakdown.experience.note,
    ].filter(Boolean),
    gaps: result.missingSkills.length
      ? result.missingSkills.slice(0, 3).map((skill) => `Missing required skill: ${skill}`)
      : ['No required-skill gaps - highlight measurable project impact'],
    next_step: result.missingSkills.length
      ? `Add ${result.missingSkills[0]} to your profile or learn it, then re-run the matcher.`
      : 'Apply with a tailored resume that mirrors this job description.',
  }));

  const skillsToLearn = gaps.slice(0, 6).map((gap) => ({
    skill: gap.skill,
    why:
      gap.requiredBy > 0
        ? `${gap.requiredBy} of your top ${Math.min(10, results.length)} matches require ${gap.skill}${
            gap.averageGain ? `, worth about +${gap.averageGain}% average match` : ''
          }.`
        : `${gap.skill} is listed as a nice-to-have on ${gap.preferredBy} of your top matches.`,
    priority: gap.priority,
    estimated_impact: gap.averageGain ? `+${gap.averageGain}% average match score` : 'Improves keyword coverage',
    project_idea: PROJECT_IDEAS[gap.skill] ?? GENERIC_PROJECT(gap.skill),
    resources: gap.resources,
  }));

  const byCategory = new Map();
  for (const result of results.slice(0, 12)) {
    const entry = byCategory.get(result.job.role_category) ?? { path: result.job.role_category, scores: [], roles: [] };
    entry.scores.push(result.score);
    if (entry.roles.length < 3) entry.roles.push(result.job.title);
    byCategory.set(result.job.role_category, entry);
  }
  const careerPaths = [...byCategory.values()]
    .map((entry) => ({
      path: entry.path,
      fit: Math.round(entry.scores.reduce((sum, value) => sum + value, 0) / entry.scores.length),
      roles: entry.roles,
      rationale: `Average ${Math.round(entry.scores.reduce((sum, value) => sum + value, 0) / entry.scores.length)}% match across ${entry.scores.length} open ${entry.scores.length === 1 ? 'role' : 'roles'}.`,
    }))
    .sort((a, b) => b.fit - a.fit)
    .slice(0, 3);

  return { summary: summaryText, job_insights: jobInsights, skills_to_learn: skillsToLearn, career_paths: careerPaths };
}
