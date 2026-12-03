/**
 * GET /api/profile  -> the signed-in student's profile + completeness
 * PUT /api/profile  -> update the signed-in student's own profile
 */
import supabase from './db-client.js';
import { applyCors, methodNotAllowed, parseJsonBody, sendError, HttpError } from '../lib/server/http.js';
import { requireUser } from '../lib/server/auth.js';
import { validateProfileUpdate } from '../lib/server/validation.js';
import { serializeProfile } from '../lib/server/serializers.js';
import { computeProfileCompletion } from '../shared/profile-completion.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const { user, profile } = await requireUser(req);

    if (req.method === 'GET') {
      return res.status(200).json({
        profile: serializeProfile(profile),
        completion: computeProfileCompletion(profile),
      });
    }

    if (req.method === 'PUT') {
      const updates = validateProfileUpdate(parseJsonBody(req));
      if (!Object.keys(updates).length) {
        throw new HttpError(400, 'No profile fields were provided.');
      }

      const { data, error } = await supabase
        .from('profiles')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (error) throw new HttpError(500, `Could not save your profile: ${error.message}`);

      return res.status(200).json({
        profile: serializeProfile(data),
        completion: computeProfileCompletion(data),
      });
    }

    return methodNotAllowed(res);
  } catch (error) {
    return sendError(res, error);
  }
}
