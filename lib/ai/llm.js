/**
 * Secure server-side LLM integration.
 *
 * The API key is read from the server environment only (LLM_API_KEY /
 * OPENAI_API_KEY / ANTHROPIC_API_KEY) and is never sent to the browser. Every
 * failure mode - missing key, timeout, HTTP error, malformed JSON - degrades to
 * the deterministic insights in ./fallback.js so the product always works.
 */
import { buildFallbackInsights } from './fallback.js';
import { buildInsightMessages } from './prompts.js';

const DEFAULT_TIMEOUT_MS = 25000;

export function getLlmConfig() {
  const apiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY || '';
  if (!apiKey) return null;

  const explicitProvider = (process.env.LLM_PROVIDER || '').toLowerCase();
  const provider =
    explicitProvider ||
    (process.env.ANTHROPIC_API_KEY && !process.env.OPENAI_API_KEY ? 'anthropic' : 'openai');

  if (provider === 'anthropic') {
    return {
      provider,
      apiKey,
      baseUrl: (process.env.LLM_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, ''),
      model: process.env.LLM_MODEL || 'claude-3-5-haiku-latest',
      timeoutMs: Number(process.env.LLM_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
    };
  }

  return {
    provider: 'openai',
    apiKey,
    baseUrl: (process.env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: process.env.LLM_MODEL || 'gpt-4o-mini',
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
  };
}

/** Safe, key-free description of the AI configuration for the UI. */
export function getAiStatus() {
  const config = getLlmConfig();
  return {
    configured: Boolean(config),
    provider: config?.provider ?? null,
    model: config?.model ?? null,
  };
}

async function callOpenAI(config, { system, user }) {
  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.4,
      max_tokens: 1800,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    signal: AbortSignal.timeout(config.timeoutMs),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`LLM request failed with status ${response.status} ${detail.slice(0, 200)}`);
  }
  const payload = await response.json();
  return payload?.choices?.[0]?.message?.content ?? '';
}

async function callAnthropic(config, { system, user }) {
  const response = await fetch(`${config.baseUrl}/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 1800,
      temperature: 0.4,
      system,
      messages: [{ role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(config.timeoutMs),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`LLM request failed with status ${response.status} ${detail.slice(0, 200)}`);
  }
  const payload = await response.json();
  return (payload?.content ?? []).map((part) => part?.text ?? '').join('');
}

function parseJsonObject(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const withoutFences = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const start = withoutFences.indexOf('{');
  const end = withoutFences.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(withoutFences.slice(start, end + 1));
  } catch {
    return null;
  }
}

const cleanText = (value, max) => {
  if (typeof value !== 'string') return '';
  return value.replace(/^[\s\-*•]+/, '').replace(/\s+/g, ' ').trim().slice(0, max);
};

const cleanList = (value, maxItems, maxLen) =>
  (Array.isArray(value) ? value : [])
    .map((item) => cleanText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);

/**
 * Blend the model's output into the deterministic baseline. The model can
 * improve wording and add nuance, but it can never remove fields, invent job
 * ids, or drop the computed skill gaps.
 */
function mergeInsights(modelOutput, fallback, results) {
  if (!modelOutput || typeof modelOutput !== 'object') return null;

  const summary = cleanText(modelOutput.summary, 1200);
  if (summary.length < 40) return null;

  const allowedJobIds = new Set(results.slice(0, 6).map((result) => result.job.id));
  const modelJobs = new Map();
  for (const item of Array.isArray(modelOutput.job_insights) ? modelOutput.job_insights : []) {
    const id = Number(item?.job_id);
    if (!allowedJobIds.has(id) || modelJobs.has(id)) continue;
    modelJobs.set(id, item);
  }

  const jobInsights = fallback.job_insights.map((base) => {
    const model = modelJobs.get(base.job_id);
    if (!model) return base;
    const explanation = cleanText(model.explanation, 700);
    return {
      job_id: base.job_id,
      explanation: explanation.length >= 40 ? explanation : base.explanation,
      strengths: cleanList(model.strengths, 4, 160).length ? cleanList(model.strengths, 4, 160) : base.strengths,
      gaps: cleanList(model.gaps, 4, 160).length ? cleanList(model.gaps, 4, 160) : base.gaps,
      next_step: cleanText(model.next_step, 240) || base.next_step,
    };
  });

  const modelSkills = new Map();
  for (const item of Array.isArray(modelOutput.skills_to_learn) ? modelOutput.skills_to_learn : []) {
    const skill = cleanText(item?.skill, 60);
    if (skill) modelSkills.set(skill.toLowerCase(), item);
  }

  const skillsToLearn = fallback.skills_to_learn.map((base) => {
    const model = modelSkills.get(base.skill.toLowerCase());
    if (!model) return base;
    const priority = ['high', 'medium', 'low'].includes(model.priority) ? model.priority : base.priority;
    return {
      ...base,
      why: cleanText(model.why, 300) || base.why,
      project_idea: cleanText(model.project_idea, 300) || base.project_idea,
      priority,
    };
  });

  const careerPaths = fallback.career_paths.map((base) => {
    const model = (Array.isArray(modelOutput.career_paths) ? modelOutput.career_paths : []).find(
      (item) => cleanText(item?.path, 80).toLowerCase() === base.path.toLowerCase(),
    );
    return model ? { ...base, rationale: cleanText(model.rationale, 300) || base.rationale } : base;
  });

  return { summary, job_insights: jobInsights, skills_to_learn: skillsToLearn, career_paths: careerPaths };
}

/**
 * Generate personalised career insights.
 *
 * @returns {Promise<{source: 'llm'|'fallback', model: string|null, provider: string|null, reason?: string, data: object}>}
 */
export async function generateCareerInsights(payload) {
  const fallback = buildFallbackInsights(payload);
  const config = getLlmConfig();

  if (!config) {
    return { source: 'fallback', reason: 'not_configured', model: null, provider: null, data: fallback };
  }

  try {
    const messages = buildInsightMessages(payload);
    const raw = config.provider === 'anthropic' ? await callAnthropic(config, messages) : await callOpenAI(config, messages);
    const parsed = parseJsonObject(raw);
    const merged = mergeInsights(parsed, fallback, payload.results ?? []);
    if (!merged) throw new Error('Model returned an unusable response');
    return { source: 'llm', model: config.model, provider: config.provider, data: merged };
  } catch (error) {
    console.warn('[ai] falling back to deterministic insights:', error.message);
    return { source: 'fallback', reason: error.message, model: config.model, provider: config.provider, data: fallback };
  }
}
