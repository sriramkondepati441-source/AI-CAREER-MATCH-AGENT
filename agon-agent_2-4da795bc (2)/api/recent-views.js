/**
 * GET /api/recent-views -> the student's recently viewed jobs (dashboard).
 */
import supabase from './db-client.js';
import { applyCors, methodNotAllowed, sendError, HttpError } from '../lib/server/http.js';
import { requireUser } from '../lib/server/auth.js';
import { rankJobs } from '../lib/matching/engine.js';
import { serializeJob, serializeMatch } from '../lib/server/serializers.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);

  try {
    const { user, profile } = await requireUser(req);

    const { data: views, error } = await supabase
      .from('job_views')
      .select('job_id, viewed_at')
      .eq('user_id', user.id)
      .order('viewed_at', { ascending: false })
      .limit(30);

    if (error) throw new HttpError(500, `Could not load recent views: ${error.message}`);
    if (!views?.length) return res.status(200).json({ recent: [] });

    const unique = [];
    const seen = new Set();
    for (const view of views) {
      if (seen.has(view.job_id)) continue;
      seen.add(view.job_id);
      unique.push(view);
      if (unique.length >= 6) break;
    }

    const { data: jobs, error: jobsError } = await supabase
      .from('jobs')
      .select('*')
      .in('id', unique.map((view) => view.job_id))
      .eq('is_active', true);

    if (jobsError) throw new HttpError(500, `Could not load recent views: ${jobsError.message}`);

    const { results } = await rankJobs(profile, jobs ?? []);
    const byId = new Map(results.map((result) => [result.job.id, result]));

    return res.status(200).json({
      recent: unique
        .map((view) => {
          const result = byId.get(view.job_id);
          if (!result) return null;
          return {
            viewed_at: view.viewed_at,
            job: serializeJob(result.job),
            match: serializeMatch(result),
          };
        })
        .filter(Boolean),
    });
  } catch (error) {
    return sendError(res, error);
  }
}
