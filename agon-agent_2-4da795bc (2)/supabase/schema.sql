-- ===========================================================================
-- AI Career Match Agent - database schema + Row Level Security
-- Run in the Supabase SQL editor (or `supabase db push`).
-- ===========================================================================

-- ---------------------------------------------------------------- profiles --
create table if not exists public.profiles (
  user_id              text primary key,           -- = auth.uid()
  email                text,
  full_name            text,
  headline             text,
  university           text,
  degree               text,
  graduation_year      integer,
  gpa                  numeric,
  location             text,
  bio                  text,
  skills               jsonb not null default '[]'::jsonb,
  experience           jsonb not null default '[]'::jsonb,
  projects             jsonb not null default '[]'::jsonb,
  career_interests     jsonb not null default '[]'::jsonb,
  preferred_locations  jsonb not null default '[]'::jsonb,
  experience_level     text default 'Entry-level',
  work_mode_preference text default 'Any',
  resume_url           text,                        -- storage path
  resume_filename      text,
  resume_size          integer,
  resume_uploaded_at   timestamptz,
  resume_text          text,
  resume_skills        jsonb not null default '[]'::jsonb,
  is_admin             boolean not null default false,
  created_at           timestamptz default now(),
  updated_at           timestamptz default now()
);

-- -------------------------------------------------------------------- jobs --
create table if not exists public.jobs (
  id                   serial primary key,
  title                text not null,
  company              text not null,
  role_category        text not null,
  location             text,
  work_mode            text default 'On-site',
  employment_type      text default 'Full-time',
  experience_level     text default 'Entry-level',
  salary_min           integer,
  salary_max           integer,
  salary_currency      text default 'USD',
  description          text,
  responsibilities     jsonb not null default '[]'::jsonb,
  requirements         jsonb not null default '[]'::jsonb,
  skills               jsonb not null default '[]'::jsonb,
  preferred_skills     jsonb not null default '[]'::jsonb,
  benefits             jsonb not null default '[]'::jsonb,
  min_experience_years numeric default 0,
  apply_url            text,
  is_active            boolean not null default true,
  posted_at            timestamptz default now(),
  deadline             timestamptz,
  created_by           text,
  created_at           timestamptz default now(),
  updated_at           timestamptz default now()
);

create index if not exists jobs_active_idx on public.jobs (is_active, posted_at desc);
create index if not exists jobs_category_idx on public.jobs (role_category);

-- ------------------------------------------------------- per-student tables --
create table if not exists public.saved_jobs (
  id         serial primary key,
  user_id    text not null references public.profiles(user_id) on delete cascade,
  job_id     integer not null references public.jobs(id) on delete cascade,
  created_at timestamptz default now(),
  unique (user_id, job_id)
);

create table if not exists public.applications (
  id         serial primary key,
  user_id    text not null references public.profiles(user_id) on delete cascade,
  job_id     integer not null references public.jobs(id) on delete cascade,
  status     text not null default 'applied',
  cover_note text,
  notes      text,
  applied_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id, job_id)
);

create table if not exists public.job_views (
  id        serial primary key,
  user_id   text not null references public.profiles(user_id) on delete cascade,
  job_id    integer not null references public.jobs(id) on delete cascade,
  viewed_at timestamptz default now()
);

create table if not exists public.recommendation_history (
  id              serial primary key,
  user_id         text not null references public.profiles(user_id) on delete cascade,
  job_id          integer not null references public.jobs(id) on delete cascade,
  match_score     integer,
  score_breakdown jsonb default '{}'::jsonb,
  matched_skills  jsonb default '[]'::jsonb,
  missing_skills  jsonb default '[]'::jsonb,
  explanation     text,
  ai_source       text,
  created_at      timestamptz default now()
);

create table if not exists public.career_insights (
  id              serial primary key,
  user_id         text not null references public.profiles(user_id) on delete cascade,
  summary         text,
  skills_to_learn jsonb default '[]'::jsonb,
  career_paths    jsonb default '[]'::jsonb,
  job_insights    jsonb default '[]'::jsonb,
  ai_source       text default 'fallback',
  model           text,
  created_at      timestamptz default now()
);

-- ===========================================================================
-- Row Level Security
-- ===========================================================================
alter table public.profiles               enable row level security;
alter table public.jobs                   enable row level security;
alter table public.saved_jobs             enable row level security;
alter table public.applications           enable row level security;
alter table public.job_views              enable row level security;
alter table public.recommendation_history enable row level security;
alter table public.career_insights        enable row level security;

-- A student can only ever touch their own rows.
create policy profiles_select_own on public.profiles
  for select using (auth.uid()::text = user_id);
create policy profiles_insert_own on public.profiles
  for insert with check (auth.uid()::text = user_id);
create policy profiles_update_own on public.profiles
  for update using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);

create policy saved_jobs_select_own on public.saved_jobs
  for select using (auth.uid()::text = user_id);
create policy saved_jobs_insert_own on public.saved_jobs
  for insert with check (auth.uid()::text = user_id);
create policy saved_jobs_delete_own on public.saved_jobs
  for delete using (auth.uid()::text = user_id);

create policy applications_select_own on public.applications
  for select using (auth.uid()::text = user_id);
create policy applications_insert_own on public.applications
  for insert with check (auth.uid()::text = user_id);
create policy applications_update_own on public.applications
  for update using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy applications_delete_own on public.applications
  for delete using (auth.uid()::text = user_id);

create policy job_views_own on public.job_views
  for all using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy recommendation_history_own on public.recommendation_history
  for all using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
create policy career_insights_own on public.career_insights
  for all using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);

-- Jobs: public read of active listings, admin-only writes.
create policy jobs_public_read on public.jobs
  for select using (
    is_active = true
    or exists (
      select 1 from public.profiles p
      where p.user_id = auth.uid()::text and p.is_admin
    )
  );
create policy jobs_admin_insert on public.jobs
  for insert with check (
    exists (select 1 from public.profiles p where p.user_id = auth.uid()::text and p.is_admin)
  );
create policy jobs_admin_update on public.jobs
  for update using (
    exists (select 1 from public.profiles p where p.user_id = auth.uid()::text and p.is_admin)
  ) with check (
    exists (select 1 from public.profiles p where p.user_id = auth.uid()::text and p.is_admin)
  );
create policy jobs_admin_delete on public.jobs
  for delete using (
    exists (select 1 from public.profiles p where p.user_id = auth.uid()::text and p.is_admin)
  );

-- ===========================================================================
-- Private storage bucket for resumes (signed URLs only)
-- ===========================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('resumes', 'resumes', false, 4194304)
on conflict (id) do nothing;
