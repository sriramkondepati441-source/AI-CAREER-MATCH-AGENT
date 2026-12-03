/**
 * GET    /api/applications               -> the student's applications
 * POST   /api/applications {job_id,...}  -> apply to a job
 * PATCH  /api/applications {id,...}      -> update status / notes
 * DELETE /api/applications {id}          -> withdraw
 */
import supabase from './db-client.js';
import { applyCors, methodNotAllowed, parseJsonBody, sendError, HttpError } from '../lib/server/http.js';
import { requireUser } from '../lib/server/auth.js';
import { rankJobs } from '../lib/matching/engine.js';
import { validateApplicationUpdate, validateCoverNote } from '../lib/server/validation.js';
import { serializeJob, serializeMatch } from '../lib/server/serializers.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const { user, profile } = await requireUser(req);

    if (req.method === 'GET') {
      const { data: applications, error } = await supabase
        .from('applications')
        .select('*')
        .eq('user_id', user.id)
        .order('applied_at', { ascending: false });

      if (error) throw new HttpError(500, `Could not load applications: ${error.message}`);
      if (!applications?.length) return res.status(200).json({ applications: [] });

      const jobIds = applications.map((row) => row.job_id);
      const { data: jobs, error: jobsError } = await supabase.from('jobs').select('*').in('id', jobIds);
      if (jobsError) throw new HttpError(500, `Could not load applications: ${jobsError.message}`);

      const { results } = await rankJobs(profile, jobs ?? []);
      const byId = new Map(results.map((result) => [result.job.id, result]));

      return res.status(200).json({
        applications: applications.map((row) => {
          const result = byId.get(row.job_id);
          return {
            id: row.id,
            job_id: row.job_id,
            status: row.status,
            cover_note: row.cover_note,
            notes: row.notes,
            applied_at: row.applied_at,
            updated_at: row.updated_at,
            job: result ? serializeJob(result.job) : null,
            match: result ? serializeMatch(result) : null,
          };
        }),
      });
    }

    if (req.method === 'POST') {
      const body = parseJsonBody(req);
      const jobId = Number.parseInt(String(body.job_id ?? ''), 10);
      if (!Number.isInteger(jobId) || jobId <= 0) throw new HttpError(400, 'A valid job_id is required.');

      const { data: job, error: jobError } = await supabase.from('jobs').select('id, is_active').eq('id', jobId).maybeSingle();
      if (jobError) throw new HttpError(500, `Could not load the job: ${jobError.message}`);
      if (!job || !job.is_active) throw new HttpError(404, 'This job listing is no longer accepting applications.');

      const { data: existing } = await supabase
        .from('applications')
        .select('id')
        .eq('user_id', user.id)
        .eq('job_id', jobId)
        .maybeSingle();
      if (existing) throw new HttpError(409, 'You have already applied to this job.');

      const coverNote = validateCoverNote(body.cover_note);
      const { data: created, error } = await supabase
        .from('applications')
        .insert({ user_id: user.id, job_id: jobId, cover_note: coverNote || null, status: 'applied' })
        .select('*')
        .single();

      if (error) throw new HttpError(500, `Could not submit your application: ${error.message}`);
      return res.status(201).json({ application: created });
    }

    if (req.method === 'PATCH') {
      const body = parseJsonBody(req);
      const id = Number.parseInt(String(body.id ?? ''), 10);
      if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'A valid application id is required.');

      const updates = validateApplicationUpdate(body);
      if (!Object.keys(updates).length) throw new HttpError(400, 'Nothing to update.');

      const { data, error } = await supabase
        .from('applications')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', user.id)
        .select('*')
        .maybeSingle();

      if (error) throw new HttpError(500, `Could not update the application: ${error.message}`);
      if (!data) throw new HttpError(404, 'Application not found.');
      return res.status(200).json({ application: data });
    }

    if (req.method === 'DELETE') {
      const body = parseJsonBody(req);
      const id = Number.parseInt(String(body.id ?? ''), 10);
      if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'A valid application id is required.');

      const { error } = await supabase.from('applications').delete().eq('id', id).eq('user_id', user.id);
      if (error) throw new HttpError(500, `Could not withdraw the application: ${error.message}`);
      return res.status(200).json({ ok: true, id });
    }

    return methodNotAllowed(res);
  } catch (error) {
    return sendError(res, error);
  }
}
