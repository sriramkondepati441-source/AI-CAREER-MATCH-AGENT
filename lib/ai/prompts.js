/** Prompt construction for the career-insights LLM call. */

const truncate = (value, max) => String(value ?? '').slice(0, max);

export function buildInsightMessages({ profile, signal, results, gaps, summary }) {
  const system = [
    'You are a technical career coach helping college students and fresh graduates choose and win their first tech roles.',
    'You receive a student profile and a pre-computed, explainable match analysis for their best job matches.',
    'Be specific and honest: name concrete skills, projects and gaps from the data. Never invent experience the student does not have.',
    'Write in second person ("you"), plain text, no markdown, no bullet characters, no emojis.',
    'Respond with a single JSON object and nothing else.',
  ].join(' ');

  const jobs = results.slice(0, 6).map((result) => ({
    job_id: result.job.id,
    title: result.job.title,
    company: result.job.company,
    role_category: result.job.role_category,
    location: result.job.location,
    work_mode: result.job.work_mode,
    experience_level: result.job.experience_level,
    match_score: result.score,
    required_skills: result.job.canonicalSkills,
    matched_skills: result.matchedSkills,
    adjacent_skills: result.adjacentSkills.map((item) => `${item.skill} (student has ${item.via})`),
    missing_required_skills: result.missingSkills,
    missing_preferred_skills: result.missingPreferredSkills,
    score_notes: {
      skills: result.breakdown.skills.note,
      role: result.breakdown.role.note,
      experience: result.breakdown.experience.note,
      location: result.breakdown.location.note,
    },
  }));

  const payload = {
    student: {
      name: truncate(profile?.full_name, 80),
      headline: truncate(profile?.headline, 140),
      university: truncate(profile?.university, 120),
      degree: truncate(profile?.degree, 120),
      graduation_year: profile?.graduation_year ?? null,
      experience_level: signal.level,
      years_of_experience: Math.round(signal.yearsOfExperience * 10) / 10,
      skills: signal.skills.slice(0, 40),
      career_interests: signal.interests,
      experience: (profile?.experience ?? []).slice(0, 6).map((item) => ({
        title: truncate(item?.title, 100),
        company: truncate(item?.company, 100),
        description: truncate(item?.description, 220),
      })),
      projects: (profile?.projects ?? []).slice(0, 6).map((item) => ({
        name: truncate(item?.name, 100),
        description: truncate(item?.description, 220),
        skills: (item?.skills ?? []).slice(0, 10),
      })),
    },
    market: {
      open_roles: summary.total,
      average_match: summary.average,
      best_match: summary.best,
    },
    jobs,
    computed_skill_gaps: gaps.slice(0, 6).map((gap) => ({
      skill: gap.skill,
      required_by_top_matches: gap.requiredBy,
      preferred_by_top_matches: gap.preferredBy,
      average_score_gain: gap.averageGain,
      priority: gap.priority,
    })),
  };

  const user = [
    'Here is the student and their computed job matches:',
    JSON.stringify(payload),
    '',
    'Return JSON with exactly this shape:',
    JSON.stringify({
      summary: '2-4 sentences addressed to the student summarising their position in the market and the single most valuable next move.',
      job_insights: [
        {
          job_id: 'number - must be one of the job_id values above',
          explanation: '2-3 sentences explaining why this job fits this student, citing their actual skills and projects.',
          strengths: ['up to 3 short phrases', '...'],
          gaps: ['up to 3 short phrases describing what is missing', '...'],
          next_step: 'one concrete action before applying',
        },
      ],
      skills_to_learn: [
        {
          skill: 'must be one of the computed_skill_gaps skills',
          why: 'one sentence tying the skill to the jobs they want',
          priority: 'high | medium | low',
          project_idea: 'one small portfolio project that would prove the skill',
        },
      ],
      career_paths: [
        { path: 'role family name', fit: 'number 0-100', rationale: 'one sentence' },
      ],
    }),
  ].join('\n');

  return { system, user };
}
