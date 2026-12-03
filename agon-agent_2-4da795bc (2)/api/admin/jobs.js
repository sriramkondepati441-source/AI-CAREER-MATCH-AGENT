/**
 * Admin job management. Every operation requires an authenticated user whose
 * profile has is_admin = true.
 *
 * GET    /api/admin/jobs            -> all listings (including inactive) + usage counts
 * POST   /api/admin/jobs            -> create a listing
 * PUT    /api/admin/jobs {id, ...}  -> update a listing
 * DELETE /api/admin/jobs {id}       -> delete a listing
 */
import supabase from '../db-client.js';
import { applyCors, methodNotAllowed, parseJsonBody, sendError, HttpError } from '../../lib/server/http.js';
import { requireAdmin } from '../../lib/server/auth.js';
import { validateJobPayload } from '../../lib/server/validation.js';
import { serializeJob } from '../../lib/server/serializers.js';

async function loadUsageCounts() {
  const [applications, saved] = await Promise.all([
    supabase.from('applications').select('job_id'),
    supabase.from('saved_jobs').select('job_id'),
  ]);
  const counts = new Map();
  for (const row of applications.data ?? []) {
    const entry = counts.get(row.job_id) ?? { applications: 0, saved: 0 };
    entry.applications += 1;
    counts.set(row.job_id, entry);
  }
  for (const row of saved.data ?? []) {
    const entry = counts.get(row.job_id) ?? { applications: 0, saved: 0 };
    entry.saved += 1;
    counts.set(row.job_id, entry);
  }
  return counts;
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const { user } = await requireAdmin(req);

    if (req.method === 'GET') {
      const { data: jobs, error } = await supabase
        .from('jobs')
        .select('*')
        .order('posted_at', { ascending: false })
        .limit(500);
      if (error) throw new HttpError(500, `Could not load jobs: ${error.message}`);

      const counts = await loadUsageCounts();
      return res.status(200).json({
        jobs: (jobs ?? []).map((job) => ({
          ...serializeJob(job),
          applications_count: counts.get(job.id)?.applications ?? 0,
          saved_count: counts.get(job.id)?.saved ?? 0,
        })),
      });
    }

    if (req.method === 'POST') {
      const payload = validateJobPayload(parseJsonBody(req));
      const { data, error } = await supabase
        .from('jobs')
        .insert({ ...payload, created_by: user.id, posted_at: new Date().toISOString() })
        .select('*')
        .single();
      if (error) throw new HttpError(500, `Could not create the job: ${error.message}`);
      return res.status(201).json({ job: serializeJob(data) });
    }

    if (req.method === 'PUT') {
      const body = parseJsonBody(req);
      const id = Number.parseInt(String(body.id ?? ''), 10);
      if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'A valid job id is required.');

      const payload = validateJobPayload(body);
      const { data, error } = await supabase
        .from('jobs')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error) throw new HttpError(500, `Could not update the job: ${error.message}`);
      if (!data) throw new HttpError(404, 'Job listing not found.');
      return res.status(200).json({ job: serializeJob(data) });
    }

    if (req.method === 'DELETE') {
      const body = parseJsonBody(req);
      const id = Number.parseInt(String(body.id ?? req.query?.id ?? ''), 10);
      if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'A valid job id is required.');

      const { error } = await supabase.from('jobs').delete().eq('id', id);
      if (error) throw new HttpError(500, `Could not delete the job: ${error.message}`);
      return res.status(200).json({ ok: true, id });
    }

    return methodNotAllowed(res);
  } catch (error) {
    return sendError(res, error);
  }
}
