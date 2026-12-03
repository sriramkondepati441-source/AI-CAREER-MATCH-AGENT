/**
 * GET /api/admin/overview -> platform statistics for the admin dashboard.
 * Read-only, admin-gated.
 */
import supabase from '../db-client.js';
import { applyCors, methodNotAllowed, sendError, HttpError } from '../../lib/server/http.js';
import { requireAdmin } from '../../lib/server/auth.js';

function countBy(rows, key) {
  const map = new Map();
  for (const row of rows) {
    const value = row[key];
    if (!value) continue;
    map.set(value, (map.get(value) ?? 0) + 1);
  }
  return [...map.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count);
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);

  try {
    await requireAdmin(req);

    const [jobsResult, profilesResult, applicationsResult, savedResult, viewsResult] = await Promise.all([
      supabase.from('jobs').select('id, title, company, role_category, experience_level, work_mode, skills, is_active, posted_at').limit(1000),
      supabase.from('profiles').select('user_id, full_name, email, university, skills, is_admin, created_at').limit(1000),
      supabase.from('applications').select('id, job_id, user_id, status, applied_at').limit(2000),
      supabase.from('saved_jobs').select('id, job_id, user_id').limit(2000),
      supabase.from('job_views').select('id').limit(5000),
    ]);

    for (const result of [jobsResult, profilesResult, applicationsResult, savedResult, viewsResult]) {
      if (result.error) throw new HttpError(500, `Could not load platform statistics: ${result.error.message}`);
    }

    const jobs = jobsResult.data ?? [];
    const profiles = profilesResult.data ?? [];
    const applications = applicationsResult.data ?? [];
    const saved = savedResult.data ?? [];

    const skillCounts = new Map();
    for (const job of jobs) {
      if (!job.is_active) continue;
      for (const skill of job.skills ?? []) skillCounts.set(skill, (skillCounts.get(skill) ?? 0) + 1);
    }

    const jobsById = new Map(jobs.map((job) => [job.id, job]));
    const profilesById = new Map(profiles.map((profile) => [profile.user_id, profile]));

    const recentApplications = applications
      .slice()
      .sort((a, b) => new Date(b.applied_at ?? 0).getTime() - new Date(a.applied_at ?? 0).getTime())
      .slice(0, 8)
      .map((row) => ({
        id: row.id,
        status: row.status,
        applied_at: row.applied_at,
        student: profilesById.get(row.user_id)?.full_name ?? 'Student',
        job: jobsById.get(row.job_id)?.title ?? 'Removed job',
        company: jobsById.get(row.job_id)?.company ?? '',
      }));

    const savedCounts = new Map();
    for (const row of saved) savedCounts.set(row.job_id, (savedCounts.get(row.job_id) ?? 0) + 1);

    return res.status(200).json({
      stats: {
        totalJobs: jobs.length,
        activeJobs: jobs.filter((job) => job.is_active).length,
        students: profiles.filter((profile) => !profile.is_admin).length,
        applications: applications.length,
        savedJobs: saved.length,
        jobViews: viewsResult.data?.length ?? 0,
      },
      byCategory: countBy(jobs.filter((job) => job.is_active), 'role_category'),
      byExperienceLevel: countBy(jobs.filter((job) => job.is_active), 'experience_level'),
      byWorkMode: countBy(jobs.filter((job) => job.is_active), 'work_mode'),
      topSkills: [...skillCounts.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count).slice(0, 12),
      applicationStatus: countBy(applications, 'status'),
      recentApplications,
      topSavedJobs: [...savedCounts.entries()]
        .map(([jobId, count]) => ({
          job_id: jobId,
          count,
          title: jobsById.get(jobId)?.title ?? 'Removed job',
          company: jobsById.get(jobId)?.company ?? '',
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5),
      recentStudents: profiles
        .filter((profile) => !profile.is_admin)
        .slice()
        .sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime())
        .slice(0, 6)
        .map((profile) => ({
          user_id: profile.user_id,
          full_name: profile.full_name,
          email: profile.email,
          university: profile.university,
          skills: (profile.skills ?? []).length,
          created_at: profile.created_at,
        })),
    });
  } catch (error) {
    return sendError(res, error);
  }
}
