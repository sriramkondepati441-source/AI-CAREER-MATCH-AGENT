/**
 * GET  /api/recommendations -> ranked, explainable job recommendations
 * POST /api/recommendations -> force a fresh AI run and persist history
 *
 * Pipeline: profile -> student signal -> semantic scoring -> weighted,
 * explainable match score -> ranking -> skill-gap simulation -> AI narrative
 * (LLM when configured, deterministic fallback otherwise).
 */
import supabase from './db-client.js';
import { applyCors, methodNotAllowed, sendError, HttpError } from '../lib/server/http.js';
import { requireUser } from '../lib/server/auth.js';
import { rankJobs, buildSkillGaps, summarize } from '../lib/matching/engine.js';
import { generateCareerInsights, getAiStatus } from '../lib/ai/llm.js';
import { explainMatchDeterministic } from '../lib/ai/fallback.js';
import { serializeJob, serializeMatch } from '../lib/server/serializers.js';

export const config = { maxDuration: 60 };

const INSIGHT_TTL_DAYS = 7;
const HISTORY_LIMIT = 10;
const RESULT_LIMIT = 20;

const isFresh = (isoDate, days) => {
  const timestamp = new Date(isoDate ?? 0).getTime();
  return Number.isFinite(timestamp) && Date.now() - timestamp < days * 24 * 60 * 60 * 1000;
};

async function loadActiveJobs() {
  const { data, error } = await supabase
    .from('jobs')
    .select('*')
    .eq('is_active', true)
    .order('posted_at', { ascending: false })
    .limit(300);
  if (error) throw new HttpError(500, `Could not load jobs: ${error.message}`);
  return data ?? [];
}

async function loadUserState(userId) {
  const [saved, applications] = await Promise.all([
    supabase.from('saved_jobs').select('job_id').eq('user_id', userId),
    supabase.from('applications').select('job_id, status').eq('user_id', userId),
  ]);
  return {
    savedJobIds: new Set((saved.data ?? []).map((row) => row.job_id)),
    applicationsByJob: new Map((applications.data ?? []).map((row) => [row.job_id, row.status])),
  };
}

async function resolveInsights(profile, context, force) {
  const { data: latest } = await supabase
    .from('career_insights')
    .select('*')
    .eq('user_id', profile.user_id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!force && latest && isFresh(latest.created_at, INSIGHT_TTL_DAYS)) {
    return { insight: latest, cached: true, reason: null };
  }

  const generated = await generateCareerInsights(context);
  const { data: inserted, error } = await supabase
    .from('career_insights')
    .insert({
      user_id: profile.user_id,
      summary: generated.data.summary,
      skills_to_learn: generated.data.skills_to_learn,
      career_paths: generated.data.career_paths,
      job_insights: generated.data.job_insights,
      ai_source: generated.source,
      model: generated.model,
    })
    .select('*')
    .single();

  if (error) throw new HttpError(500, `Could not store recommendations: ${error.message}`);
  return { insight: inserted, cached: false, reason: generated.reason ?? null };
}

async function loadHistory(userId) {
  const { data: rows } = await supabase
    .from('recommendation_history')
    .select('id, job_id, match_score, ai_source, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(40);

  const history = rows ?? [];
  const jobIds = [...new Set(history.map((row) => row.job_id))];
  const { data: jobs } = jobIds.length
    ? await supabase.from('jobs').select('id, title, company').in('id', jobIds)
    : { data: [] };
  const jobsById = new Map((jobs ?? []).map((job) => [job.id, job]));

  // Group rows into runs by minute so the UI can show "previous runs".
  const runs = [];
  for (const row of history) {
    const bucket = row.created_at?.slice(0, 16) ?? 'unknown';
    let run = runs.find((item) => item.bucket === bucket);
    if (!run) {
      run = { bucket, created_at: row.created_at, ai_source: row.ai_source, items: [] };
      runs.push(run);
    }
    run.items.push({
      job_id: row.job_id,
      match_score: row.match_score,
      title: jobsById.get(row.job_id)?.title ?? 'Removed job',
      company: jobsById.get(row.job_id)?.company ?? '',
    });
  }

  return { total: history.length, runs: runs.slice(0, 5) };
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res);

  try {
    const { user, profile } = await requireUser(req);
    const force = req.method === 'POST';

    const jobs = await loadActiveJobs();
    if (!jobs.length) {
      return res.status(200).json({
        generated_at: new Date().toISOString(),
        ai: { ...getAiStatus(), source: 'fallback', cached: false, reason: 'no_jobs' },
        summary: { total: 0, average: 0, best: 0, distribution: { excellent: 0, strong: 0, moderate: 0, stretch: 0 } },
        recommendations: [],
        gaps: [],
        insights: null,
        history: { total: 0, runs: [] },
        profile_skills: [],
      });
    }

    const { signal, provider, results } = await rankJobs(profile, jobs);
    const gaps = buildSkillGaps(signal, results, { topN: 10, limit: 8 });
    const summary = summarize(results);
    const state = await loadUserState(user.id);

    const { insight, cached, reason } = await resolveInsights(profile, { profile, signal, results, gaps, summary }, force);
    const narrativeByJob = new Map((insight.job_insights ?? []).map((item) => [Number(item.job_id), item]));

    const recommendations = results.slice(0, RESULT_LIMIT).map((result) => {
      const narrative = narrativeByJob.get(Number(result.job.id));
      return {
        ...serializeJob(result.job),
        match: serializeMatch(result),
        saved: state.savedJobIds.has(result.job.id),
        applicationStatus: state.applicationsByJob.get(result.job.id) ?? null,
        narrative: {
          explanation: narrative?.explanation ?? explainMatchDeterministic(result, signal),
          strengths: narrative?.strengths ?? [],
          gaps: narrative?.gaps ?? [],
          next_step: narrative?.next_step ?? null,
          source: narrative ? insight.ai_source : 'engine',
        },
      };
    });

    if (force) {
      const rows = recommendations.slice(0, HISTORY_LIMIT).map((item) => ({
        user_id: user.id,
        job_id: item.id,
        match_score: item.match.score,
        score_breakdown: item.match.breakdown,
        matched_skills: item.match.matchedSkills,
        missing_skills: item.match.missingSkills,
        explanation: item.narrative.explanation,
        ai_source: item.narrative.source,
      }));
      if (rows.length) {
        const { error } = await supabase.from('recommendation_history').insert(rows);
        if (error) console.warn('[recommendations] could not persist history:', error.message);
      }
    }

    return res.status(200).json({
      generated_at: new Date().toISOString(),
      ai: {
        ...getAiStatus(),
        source: insight.ai_source,
        model: insight.model,
        cached,
        reason,
        generated_at: insight.created_at,
        semantic_provider: provider,
      },
      summary,
      recommendations,
      gaps,
      insights: {
        summary: insight.summary,
        skills_to_learn: insight.skills_to_learn ?? [],
        career_paths: insight.career_paths ?? [],
      },
      history: await loadHistory(user.id),
      profile_skills: signal.skills,
    });
  } catch (error) {
    return sendError(res, error);
  }
}
