/** Shared TypeScript types mirroring the API responses. */

export interface ExperienceItem {
  title: string;
  company: string;
  start: string;
  end: string;
  description: string;
  skills: string[];
}

export interface ProjectItem {
  name: string;
  description: string;
  link: string;
  skills: string[];
}

export interface Profile {
  user_id: string;
  email: string | null;
  full_name: string | null;
  headline: string | null;
  university: string | null;
  degree: string | null;
  graduation_year: number | null;
  gpa: number | null;
  location: string | null;
  bio: string | null;
  skills: string[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  career_interests: string[];
  preferred_locations: string[];
  experience_level: string;
  work_mode_preference: string;
  resume_url: string | null;
  resume_filename: string | null;
  resume_size: number | null;
  resume_uploaded_at: string | null;
  resume_text: string | null;
  resume_skills: string[];
  is_admin: boolean;
  created_at: string;
  updated_at: string;
}

export interface CompletionItem {
  key: string;
  label: string;
  weight: number;
  anchor: string;
  done: boolean;
}

export interface ProfileCompletion {
  percentage: number;
  items: CompletionItem[];
  missing: CompletionItem[];
  isComplete: boolean;
}

export interface ProfileResponse {
  profile: Profile;
  completion: ProfileCompletion;
}

export interface ScoreDimension {
  raw: number;
  score: number;
  weight: number;
  contribution: number;
  note: string;
}

export type MatchBand = 'excellent' | 'strong' | 'moderate' | 'stretch';

export interface JobMatch {
  score: number;
  band: MatchBand;
  label: string;
  breakdown: {
    skills: ScoreDimension;
    role: ScoreDimension;
    experience: ScoreDimension;
    semantic: ScoreDimension;
    location: ScoreDimension;
  };
  matchedSkills: string[];
  matchedRequiredCount: number;
  adjacentSkills: { skill: string; via: string }[];
  missingSkills: string[];
  missingPreferredSkills: string[];
  requiredCount: number;
  sharedTerms: string[];
}

export interface Job {
  id: number;
  title: string;
  company: string;
  role_category: string;
  location: string;
  work_mode: string;
  employment_type: string;
  experience_level: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  preferred_skills: string[];
  min_experience_years: number;
  benefits: string[];
  apply_url: string | null;
  is_active: boolean;
  posted_at: string;
  deadline: string | null;
  created_at: string;
  updated_at: string;
  match?: JobMatch | null;
}

export interface FacetItem {
  value: string;
  count: number;
}

export interface JobFacets {
  roles: FacetItem[];
  experience_levels: FacetItem[];
  work_modes: FacetItem[];
  employment_types: FacetItem[];
  locations: FacetItem[];
}

export interface JobsResponse {
  jobs: Job[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  personalized: boolean;
  facets: JobFacets;
}

export interface Application {
  id: number;
  job_id: number;
  status: string;
  cover_note: string | null;
  notes: string | null;
  applied_at: string;
  updated_at: string;
  job?: Job | null;
  match?: JobMatch | null;
}

export interface JobNarrative {
  explanation: string;
  strengths: string[];
  gaps: string[];
  next_step: string | null;
  source: string;
}

export interface JobDetailResponse {
  job: Job;
  match: JobMatch | null;
  narrative: JobNarrative | null;
  saved: boolean;
  application: Application | null;
  similar: Job[];
  personalized: boolean;
}

export interface SavedJob {
  id: number;
  created_at: string;
  job: Job;
  match: JobMatch | null;
}

export interface RecentView {
  viewed_at: string;
  job: Job;
  match: JobMatch | null;
}

export interface LearningResource {
  title: string;
  url: string;
  type: string;
}

export interface SkillGap {
  skill: string;
  category: string;
  requiredBy: number;
  preferredBy: number;
  frequency: number;
  averageGain: number;
  maxGain: number;
  impact: number;
  priority: 'high' | 'medium' | 'low';
  unlocks: { id: number; title: string; company: string; gain: number }[];
  resources: LearningResource[];
}

export interface SkillToLearn {
  skill: string;
  why: string;
  priority: string;
  estimated_impact: string;
  project_idea: string;
  resources: LearningResource[];
}

export interface CareerPath {
  path: string;
  fit: number;
  roles: string[];
  rationale: string;
}

export interface Recommendation extends Job {
  match: JobMatch;
  saved: boolean;
  applicationStatus: string | null;
  narrative: {
    explanation: string;
    strengths: string[];
    gaps: string[];
    next_step: string | null;
    source: string;
  };
}

export interface RecommendationRun {
  bucket: string;
  created_at: string;
  ai_source: string;
  items: { job_id: number; match_score: number; title: string; company: string }[];
}

export interface RecommendationsResponse {
  generated_at: string;
  ai: {
    configured: boolean;
    provider: string | null;
    model: string | null;
    source: string;
    cached: boolean;
    reason: string | null;
    generated_at?: string;
    semantic_provider?: string;
  };
  summary: {
    total: number;
    average: number;
    best: number;
    distribution: Record<MatchBand, number>;
  };
  recommendations: Recommendation[];
  gaps: SkillGap[];
  insights: {
    summary: string;
    skills_to_learn: SkillToLearn[];
    career_paths: CareerPath[];
  } | null;
  history: { total: number; runs: RecommendationRun[] };
  profile_skills: string[];
}

export interface ResumeUploadResponse {
  resume: { filename: string; size: number; uploaded_at: string };
  parse: { status: 'parsed' | 'unsupported' | 'failed'; message: string | null };
  detectedSkills: string[];
  extractedText: string;
}

export interface AdminJob extends Job {
  applications_count: number;
  saved_count: number;
}

export interface AdminOverview {
  stats: {
    totalJobs: number;
    activeJobs: number;
    students: number;
    applications: number;
    savedJobs: number;
    jobViews: number;
  };
  byCategory: FacetItem[];
  byExperienceLevel: FacetItem[];
  byWorkMode: FacetItem[];
  topSkills: FacetItem[];
  applicationStatus: FacetItem[];
  recentApplications: {
    id: number;
    status: string;
    applied_at: string;
    student: string;
    job: string;
    company: string;
  }[];
  topSavedJobs: { job_id: number; count: number; title: string; company: string }[];
  recentStudents: {
    user_id: string;
    full_name: string | null;
    email: string | null;
    university: string | null;
    skills: number;
    created_at: string;
  }[];
}
