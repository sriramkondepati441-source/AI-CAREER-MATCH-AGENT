/** Response shapes for jobs and match analysis (keeps payloads tidy). */

export function serializeJob(job) {
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    role_category: job.role_category,
    location: job.location,
    work_mode: job.work_mode,
    employment_type: job.employment_type,
    experience_level: job.experience_level,
    salary_min: job.salary_min,
    salary_max: job.salary_max,
    salary_currency: job.salary_currency,
    description: job.description,
    responsibilities: job.responsibilities ?? [],
    requirements: job.requirements ?? [],
    skills: job.skills ?? [],
    preferred_skills: job.preferred_skills ?? [],
    min_experience_years: job.min_experience_years ?? 0,
    benefits: job.benefits ?? [],
    apply_url: job.apply_url ?? null,
    is_active: job.is_active,
    posted_at: job.posted_at,
    deadline: job.deadline ?? null,
    created_at: job.created_at,
    updated_at: job.updated_at,
  };
}

export function serializeMatch(analysis) {
  if (!analysis) return null;
  return {
    score: analysis.score,
    band: analysis.band,
    label: analysis.label,
    breakdown: analysis.breakdown,
    matchedSkills: analysis.matchedSkills,
    matchedRequiredCount: analysis.matchedRequiredCount ?? analysis.matchedSkills.length,
    adjacentSkills: analysis.adjacentSkills,
    missingSkills: analysis.missingSkills,
    missingPreferredSkills: analysis.missingPreferredSkills,
    requiredCount: analysis.requiredCount,
    sharedTerms: analysis.sharedTerms,
  };
}

export function serializeProfile(profile) {
  return {
    user_id: profile.user_id,
    email: profile.email,
    full_name: profile.full_name,
    headline: profile.headline,
    university: profile.university,
    degree: profile.degree,
    graduation_year: profile.graduation_year,
    gpa: profile.gpa,
    location: profile.location,
    bio: profile.bio,
    skills: profile.skills ?? [],
    experience: profile.experience ?? [],
    projects: profile.projects ?? [],
    career_interests: profile.career_interests ?? [],
    preferred_locations: profile.preferred_locations ?? [],
    experience_level: profile.experience_level,
    work_mode_preference: profile.work_mode_preference,
    resume_url: profile.resume_url,
    resume_filename: profile.resume_filename,
    resume_size: profile.resume_size,
    resume_uploaded_at: profile.resume_uploaded_at,
    resume_text: profile.resume_text,
    resume_skills: profile.resume_skills ?? [],
    is_admin: Boolean(profile.is_admin),
    created_at: profile.created_at,
    updated_at: profile.updated_at,
  };
}
