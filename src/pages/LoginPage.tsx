import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Mail, Lock, ArrowRight, Sparkles, CheckCircle2, UserRound, ShieldCheck } from 'lucide-react';
import supabase from '../lib/supabase';
import { signInWithGoogle } from '../lib/googleAuth';
import Logo from '../components/Logo';
import { Spinner } from '../components/ui/Loading';
import { FieldError } from '../components/ui/Feedback';

const DEMO_STUDENT = { email: 'demo@careermatch.ai', password: 'password123' };
const DEMO_ADMIN = { email: 'admin@careermatch.ai', password: 'password123' };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const mode = searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const redirect = searchParams.get('redirect') || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setFieldErrors({});
    setError(null);
    setNotice(null);
  }, [mode]);

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!email.trim()) errors.email = 'Email is required.';
    else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Enter a valid email address.';
    if (!password) errors.password = 'Password is required.';
    else if (password.length < 6) errors.password = 'Password must be at least 6 characters.';
    if (mode === 'signup' && fullName.trim().length < 2) errors.fullName = 'Please enter your name.';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() } },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          navigate(redirect, { replace: true });
        } else {
          setNotice('Account created. Check your inbox to confirm your email, then sign in.');
          setPassword('');
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
        navigate(redirect, { replace: true });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Authentication failed.';
      setError(
        message.toLowerCase().includes('invalid login')
          ? 'Incorrect email or password. Try again or use a demo account below.'
          : message,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const signInWithDemo = async (credentials: { email: string; password: string }) => {
    setError(null);
    setNotice(null);
    setEmail(credentials.email);
    setPassword(credentials.password);
    setSubmitting(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword(credentials);
      if (signInError) throw signInError;
      navigate(redirect, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in with the demo account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left brand panel */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-navy-900 p-12 text-white lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              'radial-gradient(circle at 15% 15%, rgba(59,130,246,0.45), transparent 45%), radial-gradient(circle at 85% 85%, rgba(37,99,235,0.35), transparent 45%)',
          }}
          aria-hidden="true"
        />
        <div className="relative">
          <Logo variant="light" />
        </div>

        <div className="relative max-w-md">
          <h1 className="font-display text-4xl font-extrabold tracking-tight">
            Your first job, matched on evidence — not vibes.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            Build a profile, upload your resume and get a ranked shortlist with explainable scores, missing skills and
            a learning roadmap.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-200">
            {[
              'Transparent 5-factor match scoring',
              'Skill gaps quantified in percentage points',
              'Resume parsing for PDF, DOCX and TXT',
              'Private profile protected by Row Level Security',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-300" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-400">
          Demo accounts are pre-seeded with a realistic student profile and job listings.
        </p>
      </div>

      {/* Form panel */}
      <div className="flex w-full flex-col justify-center px-4 py-10 sm:px-6 lg:w-1/2 lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <div className="mb-6 flex rounded-xl bg-slate-100 p-1">
              {(['signin', 'signup'] as const).map((value) => (
                <Link
                  key={value}
                  to={value === 'signup' ? `/login?mode=signup${redirect !== '/dashboard' ? `&redirect=${encodeURIComponent(redirect)}` : ''}` : `/login${redirect !== '/dashboard' ? `?redirect=${encodeURIComponent(redirect)}` : ''}`}
                  className={`flex-1 rounded-lg py-2 text-center text-sm font-semibold transition ${
                    mode === value ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-500 hover:text-navy-800'
                  }`}
                >
                  {value === 'signin' ? 'Sign in' : 'Create account'}
                </Link>
              ))}
            </div>

            <h2 className="font-display text-xl font-bold text-navy-900">
              {mode === 'signin' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {mode === 'signin'
                ? 'Sign in to see your matches and saved jobs.'
                : 'It takes less than a minute to get your first shortlist.'}
            </p>

            {error && (
              <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
                {error}
              </div>
            )}
            {notice && (
              <div role="status" className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
                {notice}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              {mode === 'signup' && (
                <div>
                  <label htmlFor="fullName" className="block text-sm font-semibold text-navy-800">
                    Full name
                  </label>
                  <div className="relative mt-1.5">
                    <UserRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="fullName"
                      type="text"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      placeholder="Aarav Sharma"
                      autoComplete="name"
                      className="w-full rounded-xl border border-slate-300 py-2.5 pr-3 pl-9 text-sm text-navy-900 transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
                    />
                  </div>
                  <FieldError message={fieldErrors.fullName} />
                </div>
              )}

              <div>
                <label htmlFor="email" className="block text-sm font-semibold text-navy-800">
                  Email
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@university.edu"
                    autoComplete="email"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-3 pl-9 text-sm text-navy-900 transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
                  />
                </div>
                <FieldError message={fieldErrors.email} />
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-semibold text-navy-800">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="At least 6 characters"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-3 pl-9 text-sm text-navy-900 transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
                  />
                </div>
                <FieldError message={fieldErrors.password} />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? <Spinner className="h-4 w-4 text-white" /> : null}
                {mode === 'signin' ? 'Sign in' : 'Create account'}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs font-medium uppercase tracking-wide text-slate-400">or</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <button
              type="button"
              onClick={() => signInWithGoogle('AI Career Match Agent')}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-navy-800 transition hover:bg-slate-50"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-brand-600" />
                Instant demo access
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => signInWithDemo(DEMO_STUDENT)}
                  className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-navy-800 transition hover:border-brand-300 hover:bg-brand-50 disabled:opacity-50"
                >
                  <UserRound className="h-3.5 w-3.5 text-brand-600" />
                  Student demo
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => signInWithDemo(DEMO_ADMIN)}
                  className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-navy-800 transition hover:border-brand-300 hover:bg-brand-50 disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
                  Admin demo
                </button>
              </div>
              <p className="mt-2.5 text-[11px] text-slate-500">
                demo@careermatch.ai · admin@careermatch.ai — password: password123
              </p>
            </div>
          </div>

          <p className="mt-6 text-center text-sm text-slate-500">
            <Link to="/" className="font-semibold text-brand-700 hover:text-brand-800">
              ← Back to home
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
