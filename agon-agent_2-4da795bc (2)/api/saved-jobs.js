/**
 * GET    /api/saved-jobs          -> the student's saved jobs (with match scores)
 * POST   /api/saved-jobs {job_id} -> toggle saved state
 * DELETE /api/saved-jobs {job_id} -> remove from saved
 */
import supabase from './db-client.js';
import { applyCors, methodNotAllowed, parseJsonBody, sendError, HttpError } from '../lib/server/http.js';
import { requireUser } from '../lib/server/auth.js';
import { rankJobs } from '../lib/matching/engine.js';
import { serializeJob, serializeMatch } from '../lib/server/serializers.js';

async function assertActiveJob(jobId) {
  const { data: job, error } = await supabase.from('jobs').select('id, is_active').eq('id', jobId).maybeSingle();
  if (error) throw new HttpError(500, `Could not load the job: ${error.message}`);
  if (!job || !job.is_active) throw new HttpError(404, 'This job listing is no longer available.');
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const { user, profile } = await requireUser(req);

    if (req.method === 'GET') {
      const { data: saved, error } = await supabase
        .from('saved_jobs')
        .select('id, job_id, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw new HttpError(500, `Could not load saved jobs: ${error.message}`);
      if (!saved?.length) return res.status(200).json({ saved: [] });

      const jobIds = saved.map((row) => row.job_id);
      const { data: jobs, error: jobsError } = await supabase.from('jobs').select('*').in('id', jobIds);
      if (jobsError) throw new HttpError(500, `Could not load saved jobs: ${jobsError.message}`);

      const { results } = await rankJobs(profile, jobs ?? []);
      const byId = new Map(results.map((result) => [result.job.id, result]));

      return res.status(200).json({
        saved: saved
          .map((row) => {
            const result = byId.get(row.job_id);
            if (!result) return null;
            return {
              id: row.id,
              created_at: row.created_at,
              job: serializeJob(result.job),
              match: serializeMatch(result),
            };
          })
          .filter(Boolean),
      });
    }

    if (req.method === 'POST' || req.method === 'DELETE') {
      const body = parseJsonBody(req);
      const jobId = Number.parseInt(String(body.job_id ?? ''), 10);
      if (!Number.isInteger(jobId) || jobId <= 0) throw new HttpError(400, 'A valid job_id is required.');

      await assertActiveJob(jobId);

      const { data: existing, error: lookupError } = await supabase
        .from('saved_jobs')
        .select('id')
        .eq('user_id', user.id)
        .eq('job_id', jobId)
        .maybeSingle();
      if (lookupError) throw new HttpError(500, `Could not update saved jobs: ${lookupError.message}`);

      if (req.method === 'DELETE' || existing) {
        if (existing) {
          const { error: deleteError } = await supabase.from('saved_jobs').delete().eq('id', existing.id);
          if (deleteError) throw new HttpError(500, `Could not remove the saved job: ${deleteError.message}`);
        }
        return res.status(200).json({ saved: false, job_id: jobId });
      }

      const { error: insertError } = await supabase.from('saved_jobs').insert({ user_id: user.id, job_id: jobId });
      if (insertError) throw new HttpError(500, `Could not save the job: ${insertError.message}`);
      return res.status(201).json({ saved: true, job_id: jobId });
    }

    return methodNotAllowed(res);
  } catch (error) {
    return sendError(res, error);
  }
}
