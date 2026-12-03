import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Target,
  FileText,
  BrainCircuit,
  TrendingUp,
  ShieldCheck,
  ArrowRight,
  Search,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import JobCard from '../components/JobCard';
import { LoadingBlock } from '../components/ui/Loading';
import { ErrorBanner } from '../components/ui/Feedback';
import { api } from '../lib/api';
import type { Job } from '../lib/types';

const FEATURES = [
  {
    icon: Target,
    title: 'Explainable match scores',
    description:
      'Every job gets a 0–100 score built from five transparent components: skills coverage, role alignment, experience fit, context similarity and location.',
  },
  {
    icon: BrainCircuit,
    title: 'Skill gap analysis',
    description:
      'See exactly which skills you are missing for a role, which adjacent skills already earn partial credit, and how much each gap costs you.',
  },
  {
    icon: FileText,
    title: 'Resume parsing',
    description:
      'Upload a PDF, DOCX or TXT resume. We extract the text, detect canonical skills and fold them into your profile automatically.',
  },
  {
    icon: Sparkles,
    title: 'AI career coach',
    description:
      'A server-side LLM writes personalised explanations and a learning roadmap. If the model is unavailable, a deterministic engine takes over.',
  },
  {
    icon: TrendingUp,
    title: 'What-if scoring',
    description:
      'Simulate learning a skill before you commit: the engine rescores your top matches and tells you the expected lift in percentage points.',
  },
  {
    icon: ShieldCheck,
    title: 'Private by design',
    description:
      'Row Level Security keeps your profile, saved jobs and applications visible only to you. Resume files live in a private storage bucket.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Build your profile',
    description: 'Add your education, technical skills, projects, experience and the roles you are targeting.',
  },
  {
    step: '02',
    title: 'Upload your resume',
    description: 'We parse it and detect skills you forgot to list, so the matcher sees the whole picture.',
  },
  {
    step: '03',
    title: 'Get ranked matches',
    description: 'Every open role is scored and ranked with a clear explanation of why it fits and what is missing.',
  },
  {
    step: '04',
    title: 'Close the gaps',
    description: 'Follow a prioritised learning roadmap, track applications and watch your scores climb.',
  },
];

export default function LandingPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [total, setTotal] = useState(0);
  const [roleCount, setRoleCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.jobs.list({ limit: 6, sort: 'newest' });
      setJobs(response.jobs);
      setTotal(response.total);
      setRoleCount(response.facets.roles.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load jobs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden bg-navy-900 text-white">
          <div
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              backgroundImage:
                'radial-gradient(circle at 20% 20%, rgba(59,130,246,0.45), transparent 45%), radial-gradient(circle at 80% 0%, rgba(37,99,235,0.35), transparent 40%)',
            }}
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
            <div className="grid items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-brand-100 ring-1 ring-inset ring-white/15">
                  <Sparkles className="h-3.5 w-3.5" />
                  Built for students &amp; fresh graduates
                </span>
                <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
                  Find the roles you actually fit —{' '}
                  <span className="bg-gradient-to-r from-brand-200 to-white bg-clip-text text-transparent">
                    and know why.
                  </span>
                </h1>
                <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-300">
                  AI Career Match Agent scores every job against your real skills, explains the match in plain English,
                  and shows you the fastest skills to learn to move up the rankings.
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Link
                    to="/login?mode=signup"
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-brand-600/30 transition hover:bg-brand-500"
                  >
                    Create your free profile
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-6 py-3.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/15"
                  >
                    Try the demo account
                  </Link>
                </div>
                <dl className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-white/10 pt-8">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Open roles</dt>
                    <dd className="mt-1 font-display text-2xl font-bold">{loading ? '—' : total}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Role families</dt>
                    <dd className="mt-1 font-display text-2xl font-bold">{loading ? '—' : roleCount}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Score factors</dt>
                    <dd className="mt-1 font-display text-2xl font-bold">5</dd>
                  </div>
                </dl>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-white p-6 text-navy-900 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-700">
                      <Compass className="h-3.5 w-3.5" />
                      Live listings
                    </span>
                    <Link to="/jobs" className="text-xs font-semibold text-slate-500 hover:text-brand-700">
                      See all →
                    </Link>
                  </div>

                  {loading && <div className="py-10"><LoadingBlock label="Loading live roles…" /></div>}
                  {error && !loading && <ErrorBanner message={error} onRetry={load} className="mt-4" />}

                  {!loading && !error && (
                    <ul className="mt-4 space-y-3">
                      {jobs.slice(0, 4).map((job) => (
                        <li key={job.id}>
                          <Link
                            to={`/jobs/${job.id}`}
                            className="block rounded-xl border border-slate-200 p-3.5 transition hover:border-brand-300 hover:bg-brand-50/40"
                          >
                            <p className="truncate text-sm font-bold text-navy-900">{job.title}</p>
                            <p className="truncate text-xs text-slate-500">
                              {job.company} · {job.location}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-1">
                              {job.skills.slice(0, 3).map((skill) => (
                                <span
                                  key={skill}
                                  className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}

                  <p className="mt-4 text-center text-xs text-slate-400">
                    Sign in to see your personal match score for each role.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
              Matching you can audit
            </h2>
            <p className="mt-4 text-base text-slate-600">
              No black-box recommendations. Every score is decomposed into the factors that produced it, and every
              suggestion points at a real skill on your profile.
            </p>
          </div>

          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-brand-200 hover:shadow-md"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-navy-900">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{feature.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="border-y border-slate-200 bg-slate-50">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
                From profile to shortlist in four steps
              </h2>
              <p className="mt-4 text-base text-slate-600">
                The whole loop takes a few minutes, and your scores update as your profile grows.
              </p>
            </div>

            <ol className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((item) => (
                <li key={item.step} className="relative rounded-2xl border border-slate-200 bg-white p-6">
                  <span className="font-display text-3xl font-extrabold text-brand-100">{item.step}</span>
                  <h3 className="mt-3 font-display text-lg font-bold text-navy-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Live jobs */}
        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-navy-900">Latest opportunities</h2>
              <p className="mt-2 text-base text-slate-600">
                Real listings from the database — the same ones the matching engine ranks for you.
              </p>
            </div>
            <Link
              to="/jobs"
              className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-navy-800 transition hover:border-navy-400 hover:bg-slate-50"
            >
              <Search className="h-4 w-4" />
              Browse all jobs
            </Link>
          </div>

          <div className="mt-10">
            {loading && <LoadingBlock label="Loading listings…" />}
            {error && !loading && <ErrorBanner message={error} onRetry={load} />}
            {!loading && !error && (
              <div className="grid gap-5 lg:grid-cols-2">
                {jobs.map((job) => (
                  <JobCard key={job.id} job={job} showScore={false} />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* CTA */}
        <section className="bg-navy-900">
          <div className="mx-auto max-w-5xl px-4 py-16 text-center sm:px-6 lg:px-8">
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
              Stop guessing which jobs to apply for
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-300">
              Create a profile in two minutes, upload your resume, and get a ranked shortlist with the reasoning behind
              every score.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                to="/login?mode=signup"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-brand-500"
              >
                Get started free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-6 py-3.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/15"
              >
                Sign in
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-8 gap-y-2 text-sm text-slate-300">
              <li className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-brand-300" /> No credit card
              </li>
              <li className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-brand-300" /> Private profile
              </li>
              <li className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-brand-300" /> Explainable scores
              </li>
            </ul>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
