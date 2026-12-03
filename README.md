<<<<<<< HEAD
# AI Career Match Agent

An AI-powered career recommendation platform for college students and fresh graduates. Students build a profile,
upload a resume, and get a **ranked, explainable shortlist of jobs** — with the matching skills, the missing skills,
and a quantified learning roadmap.

> Built as a demonstrable full-stack reference project: React 19 + TypeScript + Tailwind CSS on the front end,
> Vercel serverless functions on the back end, Supabase (Postgres + Auth + Storage) for data.

---

## Table of contents

1. [What it does](#what-it-does)
2. [Architecture](#architecture)
3. [Tech stack](#tech-stack)
4. [Database schema & security](#database-schema--security)
5. [Recommendation engine](#recommendation-engine)
6. [AI integration](#ai-integration)
7. [API reference](#api-reference)
8. [Local setup](#local-setup)
9. [Deployment](#deployment)
10. [Demo accounts](#demo-accounts)
11. [Project structure](#project-structure)
12. [Design decisions & trade-offs](#design-decisions--trade-offs)
13. [Future work](#future-work)

---

## What it does

| Page | Purpose |
| --- | --- |
| **Landing** | Product introduction, features, how it works, live job listings, sign-up / sign-in. |
| **Student dashboard** | Profile completeness checklist, match statistics, top matches, skill gaps, recently viewed jobs. |
| **Student profile** | Education, skills (taxonomy autocomplete), experience, projects, career interests, resume upload + parsing. |
| **Job discovery** | Full-text search, filters (role, location, experience level, work mode, employment type, skills, salary), job detail, save and apply. |
| **AI recommendations** | Ranked matches with a written explanation, matched/adjacent/missing skills, score breakdown, learning roadmap, run history. |
| **Saved & applied** | Bookmarked jobs and an application tracker with status management. |
| **Admin console** | Platform statistics and full CRUD over job listings (admin role required). |

---

## Architecture

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                              Browser (React 19)                              │
│  Landing · Dashboard · Profile · Jobs · Recommendations · Saved · Admin       │
│  AuthContext (Supabase session)  →  typed API client (src/lib/api.ts)        │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │  fetch('/api/...', Authorization: Bearer <jwt>)
┌───────────────────────────────▼──────────────────────────────────────────────┐
│                     Vercel serverless functions (api/*.js)                   │
│                                                                              │
│  api/profile.js      api/jobs.js        api/jobs/[id].js   api/saved-jobs.js │
│  api/applications.js api/resume.js     api/recent-views.js                   │
│  api/recommendations.js                 api/admin/{jobs,overview}.js         │
│                                                                              │
│  lib/server   auth (JWT → profile, admin gate) · validation · serializers    │
│  lib/matching skills · semantic · scorer · engine   ← pure, unit-testable    │
│  lib/ai       prompts · llm client · deterministic fallback                  │
└───────────────┬───────────────────────────────┬──────────────────────────────┘
                │ service-role client           │ service-role client
┌───────────────▼───────────────┐ ┌─────────────▼──────────────────────────────┐
│   Supabase Postgres           │ │  Supabase Auth + Storage                  │
│   profiles, jobs, saved_jobs, │ │  email/password + Google OAuth            │
│   applications, job_views,    │ │  private `resumes` bucket (signed URLs)   │
│   recommendation_history,     │ │                                           │
│   career_insights  (+ RLS)    │ │                                           │
└───────────────────────────────┘ └────────────────────────────────────────────┘
```

**Request flow for a recommendation:**

```
GET /api/recommendations
  → requireUser()          verify Supabase JWT, load (or create) the profile
  → loadActiveJobs()       active listings
  → buildStudentSignal()   canonical skills + text + experience years + interests
  → rankJobs()             semantic similarity → 5-factor score → sort
  → buildSkillGaps()       re-score top matches with each missing skill ("what if")
  → resolveInsights()      cached career_insights, else LLM → deterministic fallback
  → response               scores, explanations, gaps, roadmap, history
```

The matching engine (`lib/matching`) has **no database or network dependencies** — it is a pure library that can be
unit tested, run in a batch job, or swapped for an embedding-first pipeline.

---

## Tech stack

- **Front end:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router 7, lucide-react icons.
- **Back end:** Vercel serverless functions (Node.js, ESM).
- **Database:** Supabase Postgres accessed through `@supabase/supabase-js` (no ORM, no raw SQL).
- **Auth:** Supabase Auth — email/password and Google sign-in.
- **Storage:** Supabase Storage, private bucket with short-lived signed URLs.
- **Resume parsing:** `unpdf` (PDF.js) for PDF, a small built-in ZIP reader for DOCX, plain text for TXT.
- **Charts:** hand-rolled SVG/CSS components (no charting dependency).

---

## Database schema & security

| Table | Purpose | Key columns |
| --- | --- | --- |
| `profiles` | Student profile, one row per user | `user_id` (PK, = auth uid), education, `skills`, `experience`, `projects`, `career_interests`, resume metadata, `is_admin` |
| `jobs` | Job listings | `title`, `company`, `role_category`, `location`, `work_mode`, `experience_level`, salary, `skills`, `preferred_skills`, `is_active` |
| `saved_jobs` | Bookmarks | `user_id` → profiles, `job_id` → jobs |
| `applications` | Application tracker | `user_id`, `job_id`, `status`, `cover_note`, `notes` |
| `job_views` | Recently viewed | `user_id`, `job_id`, `viewed_at` |
| `recommendation_history` | Snapshot of each generated run | `user_id`, `job_id`, `match_score`, `score_breakdown`, matched/missing skills, `explanation` |
| `career_insights` | Cached AI narrative per student | `user_id`, `summary`, `skills_to_learn`, `career_paths`, `job_insights`, `ai_source`, `model` |

**Row Level Security** is enabled on every table:

- `profiles`, `saved_jobs`, `applications`, `job_views`, `recommendation_history`, `career_insights` —
  `auth.uid()::text = user_id` for SELECT / INSERT / UPDATE / DELETE. A student can never read or write another
  student's rows.
- `jobs` — anyone can read active listings; INSERT / UPDATE / DELETE require a profile with `is_admin = true`.

**Defence in depth:** API routes run with the service-role key (which bypasses RLS), so every route re-checks
ownership server-side in `lib/server/auth.js`. The RLS policies are the second layer that protects data if a query
were ever issued with the anon key.

Admin operations (`/api/admin/*`) call `requireAdmin()`, which verifies the JWT **and** the `is_admin` flag on the
caller's profile — the flag cannot be set from the client because profile updates are whitelisted by
`validateProfileUpdate()`.

---

## Recommendation engine

`lib/matching/` is intentionally modular:

| Module | Responsibility |
| --- | --- |
| `skills.js` | Canonical taxonomy (130+ skills, aliases, related skills), normalisation, free-text extraction |
| `semantic.js` | Pluggable similarity provider (TF-IDF lexical default, OpenAI-compatible embeddings optional) |
| `scorer.js` | Student signal construction and the explainable 5-factor score |
| `engine.js` | Ranking, what-if skill simulation, gap report, summary statistics |

### Scoring

```
score = 55% skills coverage
      + 20% role alignment
      + 10% experience fit
      + 10% semantic similarity
      +  5% location / work mode
```

- **Skills (55%)** — required skills are canonicalised, then each is credited `1.0` if the student has it, `0.45` if
  they have a *related* skill (e.g. Docker → Kubernetes), `0` otherwise. Preferred skills are folded in at 20%
  of the component. Jobs without a curated skill list fall back to skills mined from their text.
- **Role (20%)** — 1.0 if the job's role family is an explicit interest, 0.65 if it is in the same family, less
  otherwise (with title-token fallbacks).
- **Experience (10%)** — years of experience (internships count half) versus `min_experience_years`, plus a
  seniority penalty for roles two levels above the student.
- **Semantic (10%)** — cosine similarity between the profile text and the job text, TF-IDF weighted.
- **Location (5%)** — remote roles score full marks; otherwise preferred-location match, then work-mode preference.

Every component returns `{ score, weight, contribution, note }`, so the UI can show the exact arithmetic behind a
match, and `sharedTerms` shows the vocabulary the profile and job have in common.

### Skill-gap simulation ("what if I learned X?")

`buildSkillGaps()` re-scores the top 10 matches with each missing skill added and reports the average and maximum
gain in percentage points. The roadmap is then ordered by `impact = 2 × requiredBy + preferredBy + 2 × averageGain`,
so the skills that unlock the most jobs surface first.

### Pluggable semantics

```js
// lib/matching/semantic.js
provider.name                                  // -> string
await provider.score(profileText, jobTexts)    // -> number[] (0..1)
provider.sharedTerms(profileText, jobText, n)  // -> string[]
```

Set `EMBEDDINGS_PROVIDER=openai` (plus `EMBEDDING_API_KEY`) to switch from lexical TF-IDF to dense embeddings —
the engine calls the provider in a single batch and falls back to lexical if the call fails. Adding pgvector later
means implementing the same three members and swapping `getSemanticProvider()`.

---

## AI integration

`lib/ai/llm.js` is the only place an LLM is called, and it runs **server-side only**. Keys are read from the
server environment and are never exposed to the browser.

| Variable | Purpose |
| --- | --- |
| `LLM_API_KEY` (or `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`) | Enables the LLM narrative |
| `LLM_PROVIDER` | `openai` (default) or `anthropic` |
| `LLM_BASE_URL` | Override for OpenAI-compatible gateways |
| `LLM_MODEL` | Default `gpt-4o-mini` / `claude-3-5-haiku-latest` |
| `LLM_TIMEOUT_MS` | Default `25000` |

**One structured call** per generation: the student profile, the computed matches (scores, matched/adjacent/missing
skills, component notes) and the computed skill gaps are sent as JSON, and the model returns a JSON object with a
summary, per-job explanations, learning priorities and career paths.

**Merging, not trusting:** the model's output is validated and blended into the deterministic baseline — it can
improve wording and add nuance, but it can never invent a job id, drop a computed gap, or remove a field.

**Graceful degradation:** if the key is missing, the request times out, the API errors, or the response is
malformed, `buildFallbackInsights()` produces the same shape from templates. The UI always shows which engine wrote
the narrative ("LLM narrative (model)" vs "Deterministic engine narrative") and why.

Insights are cached in `career_insights` for 7 days; `POST /api/recommendations` forces a fresh run and records a
snapshot in `recommendation_history`.

---

## API reference

All routes send CORS headers and return JSON. Authenticated routes expect `Authorization: Bearer <supabase jwt>`.

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/profile` | user | Own profile + completeness |
| `PUT` | `/api/profile` | user | Update own profile (validated, whitelisted fields) |
| `GET` | `/api/jobs` | public | Search/filter/sort/page jobs; adds match scores when signed in |
| `GET` | `/api/jobs/:id` | public | Job detail, match analysis, narrative, similar jobs; records a view |
| `GET` | `/api/recent-views` | user | Recently viewed jobs |
| `GET/POST/DELETE` | `/api/saved-jobs` | user | List / toggle / remove bookmarks |
| `GET/POST/PATCH/DELETE` | `/api/applications` | user | Application tracker |
| `GET/POST` | `/api/recommendations` | user | Ranked recommendations (POST = regenerate) |
| `GET/POST/DELETE` | `/api/resume` | user | Signed URL / upload + parse / delete |
| `GET/POST/PUT/DELETE` | `/api/admin/jobs` | admin | Job CRUD with usage counts |
| `GET` | `/api/admin/overview` | admin | Platform statistics |

Errors use `{ error: string, details?: { fieldErrors: Record<string, string> } }` so forms can highlight the exact
field that failed validation.

---

## Local setup

```bash
npm install
cp .env.example .env     # then fill in the values below
npm run dev              # http://localhost:5173
```

Required environment variables:

```bash
# client (Vite)
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
VITE_GOOGLE_CLIENT_ID=<google oauth client id>       # optional
VITE_GOOGLE_AUTH_PROXY=<redirect proxy>              # optional

# server (Vercel functions)
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service role key>          # server-only, never expose
LLM_API_KEY=<optional - enables the LLM narrative>
```

Create the tables and policies with `supabase/schema.sql` (run it in the Supabase SQL editor or with the Supabase
CLI), then add job listings — either through the admin console or by inserting rows into `jobs`. The demo database
ships with 30 sample listings across 14 role families.

```bash
npm run test:matching             # offline engine sanity check, no DB required
npm run build                     # type-check + production build
```

---

## Deployment

The app deploys to Vercel with zero configuration:

1. Import the repository into Vercel (framework preset: **Vite**).
2. Add the environment variables above in the project settings.
3. `vercel.json` keeps the SPA fallback rewrite (`/((?!api/).*)` → `/index.html`) so client-side routes survive a
   refresh while `/api/*` keeps hitting serverless functions.
4. `api/recommendations.js` and `api/resume.js` export `config = { maxDuration: 60 }` because parsing and LLM calls
   can exceed the default limit.

---

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Student (rich profile, saved jobs, applications) | `demo@careermatch.ai` | `password123` |
| Student (data science profile) | `maya.lin@careermatch.ai` | `password123` |
| Administrator | `admin@careermatch.ai` | `password123` |

The login page has one-click buttons for the student and admin demo accounts.

---

## Project structure

```
api/                      Vercel serverless routes (one file per resource)
  jobs/[id].js            dynamic route for job detail
  admin/                  admin-gated endpoints
lib/
  matching/               pure recommendation engine
  ai/                     LLM client, prompts, deterministic fallback
  server/                 auth, validation, http helpers, serializers, resume parser
shared/                   constants, skill taxonomy, profile-completeness (used by client + server)
src/
  components/             UI primitives, charts, layout, job card, skill input
  contexts/               AuthContext, ToastContext
  lib/                    supabase client, typed API client, formatting, types
  pages/                  one file per screen
scripts/test-matching.mjs offline engine test
supabase/schema.sql       full DDL + Row Level Security policies
```

---

## Design decisions & trade-offs

- **Explainability over raw accuracy.** A weighted, decomposable score is easier to defend in an interview than a
  single opaque model output, and students can act on it ("learn Kubernetes → +7%").
- **Taxonomy first, embeddings later.** Canonical skills make matching deterministic and auditable. The semantic
  provider interface is the seam where embeddings or pgvector plug in without touching the scorer.
- **Server-side filtering + in-memory ranking.** The catalogue is capped at 300 rows per request. For a large job
  board, move filtering and ranking into Postgres (indexes, `pgvector`, DB-side pagination).
- **Caching AI output.** Insights are stored for 7 days so page loads are fast and token spend is bounded.
- **No charting library.** Small SVG components keep the bundle lean and the markup accessible.
- **Private storage.** Resumes live in a non-public bucket; the client only ever receives a 1-hour signed URL.

---

## Future work

- pgvector-backed semantic search over job embeddings with hybrid keyword + vector ranking.
- Background job ingestion (scheduled crawler + admin approval queue).
- Per-request rate limiting on the LLM endpoint.
- Email digests of new high-match roles (Supabase Edge Functions + Resend).
- Resume feedback: section-level suggestions and ATS keyword coverage.
=======
# AI-CAREER-MATCH-AGENT
AI - POWERED CAREER DISCOVERY PLATFORM FOR STUDENTS

An AI-powered career discovery platform designed to help students explore job opportunities aligned with their skills, interests, qualifications, and career goals.

🚀 Project Overview

AI Career Match Agent aims to simplify career exploration by providing a user-friendly platform where students can create career profiles and discover relevant career opportunities.

The project demonstrates the practical use of AI-assisted development and backend integration to build a career-focused application.

✨ Key Features

- Student-focused career discovery platform
- Career profile management
- Personalised job discovery experience
- User authentication and backend data management

Note: Include only features that are currently implemented and working in your application.

🛠️ Technologies Used

- Supabase – Backend database and authentication
- Frontend technologies – Refer to the project source code
- AI-assisted development tools – Application development
- Arcada – Application deployment

🌐 Live Demo

"AI Career Match Agent" (https://ai-career-match-agent-i1eg.arcada.app)

🎯 Project Objective

To make career exploration easier for students by providing a digital platform that helps them discover opportunities related to their professional interests and goals.

👨‍💻 Developer

Kondepati Sriram

- GitHub: "sriramkondepati441-source" (https://github.com/sriramkondepati441-source)
- LinkedIn: "Connect with me" (https://www.linkedin.com/in/sriram-kondepati-365602381/)

---

Built as a personal project to explore AI-powered application development and career discovery.
>>>>>>> 2d95213519c043b9d396d31948fdf42b7cc5d67f
