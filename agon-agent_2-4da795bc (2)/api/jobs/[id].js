/**
 * GET /api/jobs/:id
 *
 * Full job detail. Authenticated students also get their explainable match
 * analysis, saved/applied state, and the view is recorded so it shows up in
 * "recently viewed" on the dashboard.
 */
import supabase from '../db-client.js';
import { applyCors, methodNotAllowed, sendError, HttpError } from '../../lib/server/http.js';
import { getOptionalUser } from '../../lib/server/auth.js';
import { rankJobs } from '../../lib/matching/engine.js';
import { explainMatchDeterministic } from '../../lib/ai/fallback.js';
import { serializeJob, serializeMatch } from '../../lib/server/serializers.js';

async function recordView(userId, jobId) {
  await supabase.from('job_views').delete().eq('user_id', userId).eq('job_id', jobId);
  const { error } = await supabase.from('job_views').insert({ user_id: userId, job_id: jobId });
  if (error) console.warn('[jobs] could not record view:', error.message);
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);

  try {
    const id = Number.parseInt(String(req.query?.id ?? ''), 10);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid job id.');

    const { data: job, error } = await supabase.from('jobs').select('*').eq('id', id).maybeSingle();
    if (error) throw new HttpError(500, `Could not load the job: ${error.message}`);
    if (!job) throw new HttpError(404, 'This job listing no longer exists.');

    const context = await getOptionalUser(req);
    if (!job.is_active && !context?.profile?.is_admin) {
      throw new HttpError(404, 'This job listing is no longer available.');
    }

    const { data: similar } = await supabase
      .from('jobs')
      .select('*')
      .eq('is_active', true)
      .eq('role_category', job.role_category)
      .neq('id', id)
      .order('posted_at', { ascending: false })
      .limit(3);

    if (!context) {
      return res.status(200).json({
        job: serializeJob(job),
        match: null,
        narrative: null,
        saved: false,
        application: null,
        similar: (similar ?? []).map(serializeJob),
        personalized: false,
      });
    }

    const [{ results, signal }, savedResult, applicationResult, insightsResult] = await Promise.all([
      rankJobs(context.profile, [job]),
      supabase.from('saved_jobs').select('id').eq('user_id', context.user.id).eq('job_id', id).maybeSingle(),
      supabase.from('applications').select('*').eq('user_id', context.user.id).eq('job_id', id).maybeSingle(),
      supabase
        .from('career_insights')
        .select('job_insights, ai_source')
        .eq('user_id', context.user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      recordView(context.user.id, id),
    ]);

    const topResult = results[0];
    const storedNarrative = (insightsResult.data?.job_insights ?? []).find(
      (item) => Number(item?.job_id) === Number(id),
    );
    const narrative = topResult
      ? {
          explanation: storedNarrative?.explanation ?? explainMatchDeterministic(topResult, signal),
          strengths: storedNarrative?.strengths ?? [],
          gaps: storedNarrative?.gaps ?? [],
          next_step: storedNarrative?.next_step ?? null,
          source: storedNarrative ? insightsResult.data?.ai_source ?? 'llm' : 'engine',
        }
      : null;

    const similarJobs = similar ?? [];
    const similarRanked = similarJobs.length ? await rankJobs(context.profile, similarJobs) : { results: [] };
    const similarById = new Map(similarRanked.results.map((result) => [result.job.id, result]));

    return res.status(200).json({
      job: serializeJob(job),
      match: serializeMatch(topResult),
      narrative,
      saved: Boolean(savedResult.data),
      application: applicationResult.data ?? null,
      similar: similarJobs.map((item) => ({ ...serializeJob(item), match: serializeMatch(similarById.get(item.id)) })),
      personalized: true,
    });
  } catch (error) {
    return sendError(res, error);
  }
}
