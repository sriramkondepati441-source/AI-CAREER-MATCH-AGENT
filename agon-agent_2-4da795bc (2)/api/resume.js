/**
 * POST   /api/resume  -> upload a resume to private Supabase Storage, parse it
 *                        and extract skills
 * GET    /api/resume  -> short-lived signed URL for the stored file
 * DELETE /api/resume  -> delete the stored file and clear profile metadata
 */
import supabase from './db-client.js';
import { applyCors, methodNotAllowed, parseJsonBody, sendError, HttpError } from '../lib/server/http.js';
import { requireUser } from '../lib/server/auth.js';
import { parseResume } from '../lib/server/resume-parser.js';

export const config = { maxDuration: 60 };

const BUCKET = 'resumes';
const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['pdf', 'docx', 'txt'];

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const { user, profile } = await requireUser(req);

    if (req.method === 'GET') {
      if (!profile.resume_url) throw new HttpError(404, 'You have not uploaded a resume yet.');
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(profile.resume_url, 3600);
      if (error) throw new HttpError(500, `Could not create a download link: ${error.message}`);
      return res.status(200).json({ url: data.signedUrl, expiresIn: 3600 });
    }

    if (req.method === 'POST') {
      const body = parseJsonBody(req);
      const fileName = String(body.fileName ?? '').trim();
      const contentType = String(body.contentType ?? '').trim();
      const fileBase64 = String(body.fileBase64 ?? '').trim();

      if (!fileName) throw new HttpError(400, 'A file name is required.');
      if (!fileBase64) throw new HttpError(400, 'The uploaded file was empty.');

      const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
      if (!ALLOWED_EXTENSIONS.includes(extension)) {
        throw new HttpError(400, 'Please upload a PDF, DOCX or TXT file.');
      }

      const buffer = Buffer.from(fileBase64, 'base64');
      if (!buffer.length) throw new HttpError(400, 'The uploaded file was empty.');
      if (buffer.length > MAX_BYTES) throw new HttpError(413, 'Resume must be 4 MB or smaller.');

      const safeName = fileName.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-80);
      const path = `${user.id}/${Date.now()}-${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, buffer, { contentType: contentType || 'application/octet-stream', upsert: true });
      if (uploadError) throw new HttpError(500, `Could not upload your resume: ${uploadError.message}`);

      const parsed = await parseResume(buffer, { fileName: safeName, contentType });

      const { data: updated, error: updateError } = await supabase
        .from('profiles')
        .update({
          resume_url: path,
          resume_filename: fileName.slice(0, 160),
          resume_size: buffer.length,
          resume_uploaded_at: new Date().toISOString(),
          resume_text: parsed.text || null,
          resume_skills: parsed.skills,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id)
        .select('*')
        .single();

      if (updateError) throw new HttpError(500, `Could not save your resume details: ${updateError.message}`);

      // Best-effort cleanup of the previous file.
      if (profile.resume_url && profile.resume_url !== path) {
        await supabase.storage.from(BUCKET).remove([profile.resume_url]).catch(() => {});
      }

      return res.status(201).json({
        resume: {
          filename: updated.resume_filename,
          size: updated.resume_size,
          uploaded_at: updated.resume_uploaded_at,
        },
        parse: { status: parsed.status, message: parsed.message ?? null },
        detectedSkills: parsed.skills,
        extractedText: parsed.text ? parsed.text.slice(0, 4000) : '',
      });
    }

    if (req.method === 'DELETE') {
      if (!profile.resume_url) return res.status(200).json({ ok: true });

      const { error: removeError } = await supabase.storage.from(BUCKET).remove([profile.resume_url]);
      if (removeError) console.warn('[resume] could not delete stored file:', removeError.message);

      const { error } = await supabase
        .from('profiles')
        .update({
          resume_url: null,
          resume_filename: null,
          resume_size: null,
          resume_uploaded_at: null,
          resume_text: null,
          resume_skills: [],
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', user.id);
      if (error) throw new HttpError(500, `Could not remove your resume: ${error.message}`);

      return res.status(200).json({ ok: true });
    }

    return methodNotAllowed(res);
  } catch (error) {
    return sendError(res, error);
  }
}
