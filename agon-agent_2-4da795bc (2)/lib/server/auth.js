/**
 * Authentication + authorisation for API routes.
 *
 * The API runs with the Supabase service-role key (it bypasses RLS), so every
 * route MUST enforce ownership itself. `requireUser` verifies the caller's JWT
 * and loads *their* profile; `requireAdmin` additionally checks the
 * `is_admin` flag. Row Level Security in Postgres is the second layer that
 * protects data if anything were ever queried with the anon key directly.
 */
import supabase from '../../api/db-client.js';
import { HttpError } from './http.js';

function readBearerToken(req) {
  const header = req.headers?.authorization ?? req.headers?.Authorization;
  if (typeof header !== 'string') return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token.trim() : null;
}

/** Create the profile row on first sign-in. Safe against concurrent calls. */
export async function ensureProfile(user) {
  const { data: existing, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) throw new HttpError(500, `Could not load your profile: ${error.message}`);
  if (existing) return existing;

  const metadata = user.user_metadata ?? {};
  const fallbackName =
    metadata.full_name || metadata.name || (user.email ? user.email.split('@')[0].replace(/[._-]+/g, ' ') : 'Student');

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .insert({
      user_id: user.id,
      email: user.email ?? null,
      full_name: String(fallbackName).slice(0, 80),
      headline: 'Student looking for opportunities',
      experience_level: 'Entry-level',
    })
    .select('*')
    .single();

  if (insertError) {
    // Another request may have created it a millisecond ago - re-read.
    const { data: retry } = await supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle();
    if (retry) return retry;
    throw new HttpError(500, `Could not create your profile: ${insertError.message}`);
  }

  return created;
}

/** Resolve the caller, or null when the request is anonymous/invalid. */
export async function getOptionalUser(req) {
  const token = readBearerToken(req);
  if (!token) return null;

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;

  const profile = await ensureProfile(data.user);
  return { user: data.user, profile };
}

export async function requireUser(req) {
  const context = await getOptionalUser(req);
  if (!context) throw new HttpError(401, 'Please sign in to continue.');
  return context;
}

export async function requireAdmin(req) {
  const context = await requireUser(req);
  if (!context.profile?.is_admin) {
    throw new HttpError(403, 'Administrator access is required for this action.');
  }
  return context;
}
