/**
 * GET /api/jobs
 *
 * Public job discovery endpoint with filtering, search, sorting and paging.
 * When the caller is authenticated every returned job also carries an
 * explainable match score for that student.
 */
import supabase from './db-client.js';
import { applyCors, intParam, listParam, methodNotAllowed, sendError, HttpError } from '../lib/server/http.js';
import { getOptionalUser } from '../lib/server/auth.js';
import { rankJobs } from '../lib/matching/engine.js';
import { canonicalizeSkills } from '../lib/matching/skills.js';
import { serializeJob, serializeMatch } from '../lib/server/serializers.js';

const MAX_FETCH = 300;

function buildFacets(rows) {
  const count = (key) => {
    const map = new Map();
    for (const row of rows) {
      const value = row[key];
      if (!value) continue;
      map.set(value, (map.get(value) ?? 0) + 1);
    }
    return [...map.entries()].map(([value, total]) => ({ value, count: total })).sort((a, b) => b.count - a.count);
  };
  return {
    roles: count('role_category'),
    experience_levels: count('experience_level'),
    work_modes: count('work_mode'),
    employment_types: count('employment_type'),
    locations: count('location').slice(0, 12),
  };
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);

  try {
    const {
      q,
      role,
      location,
      experience,
      work_mode,
      employment_type,
      skills,
      salary_min,
      sort = 'newest',
      page,
      limit,
    } = req.query ?? {};

    const roles = listParam(role);
    const levels = listParam(experience);
    const workModes = listParam(work_mode);
    const employmentTypes = listParam(employment_type);
    const locations = listParam(location).map((value) => value.toLowerCase());
    const requiredSkills = canonicalizeSkills(listParam(skills));
    const minSalary = Number(salary_min) > 0 ? Number(salary_min) : 0;
    const search = String(q ?? '').trim().toLowerCase().slice(0, 80);
    const searchTerms = search ? search.split(/\s+/).filter(Boolean) : [];

    let query = supabase.from('jobs').select('*').eq('is_active', true);
    if (roles.length) query = query.in('role_category', roles);
    if (levels.length) query = query.in('experience_level', levels);
    if (workModes.length) query = query.in('work_mode', workModes);
    if (employmentTypes.length) query = query.in('employment_type', employmentTypes);

    const [{ data: jobs, error }, { data: facetRows, error: facetError }] = await Promise.all([
      query.order('posted_at', { ascending: false }).limit(MAX_FETCH),
      supabase
        .from('jobs')
        .select('role_category, experience_level, work_mode, employment_type, location')
        .eq('is_active', true)
        .limit(1000),
    ]);

    if (error) throw new HttpError(500, `Could not load jobs: ${error.message}`);
    if (facetError) throw new HttpError(500, `Could not load job filters: ${facetError.message}`);

    const filtered = (jobs ?? []).filter((job) => {
      if (searchTerms.length) {
        const haystack = [
          job.title,
          job.company,
          job.role_category,
          job.location,
          job.description,
          ...(job.skills ?? []),
          ...(job.requirements ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!searchTerms.every((term) => haystack.includes(term))) return false;
      }
      if (locations.length) {
        const jobLocation = String(job.location ?? '').toLowerCase();
        if (!locations.some((value) => jobLocation.includes(value))) return false;
      }
      if (requiredSkills.length) {
        const jobSkills = new Set(canonicalizeSkills(job.skills ?? []));
        if (!requiredSkills.every((skill) => jobSkills.has(skill))) return false;
      }
      if (minSalary && (job.salary_max ?? 0) < minSalary) return false;
      return true;
    });

    const context = await getOptionalUser(req);
    let results = filtered.map((job) => ({ job, analysis: null }));

    if (context) {
      const ranked = await rankJobs(context.profile, filtered);
      const byId = new Map(ranked.results.map((result) => [result.job.id, result]));
      results = filtered.map((job) => ({ job, analysis: byId.get(job.id) ?? null }));
    }

    const effectiveSort = sort === 'relevance' ? (context ? 'match' : 'newest') : sort;
    if (effectiveSort === 'match' && context) {
      results.sort((a, b) => (b.analysis?.score ?? 0) - (a.analysis?.score ?? 0));
    } else if (effectiveSort === 'salary') {
      results.sort((a, b) => (b.job.salary_max ?? 0) - (a.job.salary_max ?? 0));
    } else {
      results.sort((a, b) => new Date(b.job.posted_at ?? 0).getTime() - new Date(a.job.posted_at ?? 0).getTime());
    }

    const pageSize = intParam(limit, 12, { min: 1, max: 50 });
    const currentPage = intParam(page, 1, { min: 1 });
    const total = results.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (Math.min(currentPage, totalPages) - 1) * pageSize;

    return res.status(200).json({
      jobs: results.slice(start, start + pageSize).map((item) => ({
        ...serializeJob(item.job),
        match: serializeMatch(item.analysis),
      })),
      total,
      page: Math.min(currentPage, totalPages),
      limit: pageSize,
      totalPages,
      personalized: Boolean(context),
      facets: buildFacets(facetRows ?? []),
    });
  } catch (error) {
    return sendError(res, error);
  }
}
