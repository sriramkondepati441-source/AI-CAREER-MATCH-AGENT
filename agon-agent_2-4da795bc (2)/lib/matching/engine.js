/**
 * Recommendation engine orchestrator.
 *
 *   rankJobs()       profile + jobs -> ranked, explainable matches
 *   buildSkillGaps() what to learn next, quantified by score impact
 *   summarize()      headline statistics for the dashboard
 *
 * The engine is deliberately pure (no database access) so it can be unit
 * tested, reused in a batch job, or swapped for an embedding-first pipeline.
 */
import { buildStudentSignal, prepareJob, scoreJob, withExtraSkills } from './scorer.js';
import { getSemanticProvider } from './semantic.js';
import { resourcesForSkill, skillCategory } from './skills.js';

export async function rankJobs(profile, jobs = [], options = {}) {
  const signal = options.signal ?? buildStudentSignal(profile);
  const prepared = jobs.map(prepareJob);
  const provider = options.provider ?? getSemanticProvider(prepared.map((job) => job.text));

  const semanticScores = await provider.score(
    signal.text,
    prepared.map((job) => job.text),
  );

  const results = prepared.map((job, index) => {
    const sharedTerms = provider.sharedTerms ? provider.sharedTerms(signal.text, job.text, 6) : [];
    const analysis = scoreJob(signal, job, { semanticScore: semanticScores[index], sharedTerms });
    return { job, ...analysis };
  });

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return new Date(b.job.posted_at ?? 0).getTime() - new Date(a.job.posted_at ?? 0).getTime();
  });

  return { signal, provider: provider.name, results };
}

/**
 * Simulate learning a skill: rescore a job with the skill added and report the
 * score delta. Powers the "learn X -> +N% match" roadmap.
 */
export function simulateSkillGain(signal, result, skill) {
  const boosted = withExtraSkills(signal, [skill]);
  if (boosted === signal) return 0;
  const rescored = scoreJob(boosted, result.job, {
    semanticScore: result.breakdown.semantic.raw,
    sharedTerms: result.sharedTerms,
  });
  return Math.max(0, rescored.score - result.score);
}

export function buildSkillGaps(signal, results, { topN = 10, limit = 8 } = {}) {
  const top = results.slice(0, topN);
  const gaps = new Map();

  for (const result of top) {
    const missing = [
      ...result.missingSkills.map((skill) => ({ skill, required: true })),
      ...result.missingPreferredSkills.map((skill) => ({ skill, required: false })),
    ];
    for (const { skill, required } of missing) {
      const gain = simulateSkillGain(signal, result, skill);
      const entry = gaps.get(skill) ?? {
        skill,
        category: skillCategory(skill),
        requiredBy: 0,
        preferredBy: 0,
        totalGain: 0,
        maxGain: 0,
        jobs: [],
        resources: resourcesForSkill(skill),
      };
      if (required) entry.requiredBy += 1;
      else entry.preferredBy += 1;
      entry.totalGain += gain;
      entry.maxGain = Math.max(entry.maxGain, gain);
      entry.jobs.push({ id: result.job.id, title: result.job.title, company: result.job.company, gain });
      gaps.set(skill, entry);
    }
  }

  return [...gaps.values()]
    .map((entry) => {
      const frequency = entry.requiredBy + entry.preferredBy;
      const averageGain = frequency ? entry.totalGain / frequency : 0;
      const impact = entry.requiredBy * 2 + entry.preferredBy + averageGain * 2;
      return {
        skill: entry.skill,
        category: entry.category,
        requiredBy: entry.requiredBy,
        preferredBy: entry.preferredBy,
        frequency,
        averageGain: Math.round(averageGain),
        maxGain: Math.round(entry.maxGain),
        impact: Math.round(impact * 10) / 10,
        priority: entry.requiredBy >= 3 || averageGain >= 6 ? 'high' : entry.requiredBy >= 2 ? 'medium' : 'low',
        unlocks: entry.jobs.sort((a, b) => b.gain - a.gain).slice(0, 3),
        resources: entry.resources,
      };
    })
    .sort((a, b) => b.impact - a.impact)
    .slice(0, limit);
}

export function summarize(results = []) {
  const scores = results.map((result) => result.score);
  const distribution = { excellent: 0, strong: 0, moderate: 0, stretch: 0 };
  for (const result of results) distribution[result.band] = (distribution[result.band] ?? 0) + 1;

  const average = scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : 0;

  return {
    total: results.length,
    average,
    best: scores.length ? Math.max(...scores) : 0,
    distribution,
  };
}
