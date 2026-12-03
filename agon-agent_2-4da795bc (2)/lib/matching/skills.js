/**
 * Skill normalisation + extraction.
 *
 * Everything the matcher knows about a skill flows through here so that
 * "ReactJS", "react.js" and "React" are treated as the same token, and so a
 * resume or a free-text job description can be turned into canonical skills.
 */
import { SKILL_CATALOG, LEARNING_RESOURCES } from '../../shared/skill-catalog.js';

/** Lowercase, strip punctuation we do not care about, collapse whitespace. */
export function normalizeToken(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D]/g, '')
    .replace(/[^a-z0-9+#./\- ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const tokenIndex = new Map();
const catalogByName = new Map();

for (const entry of SKILL_CATALOG) {
  catalogByName.set(entry.name, entry);
  tokenIndex.set(normalizeToken(entry.name), entry.name);
  for (const alias of entry.aliases ?? []) {
    const token = normalizeToken(alias);
    if (token && !tokenIndex.has(token)) tokenIndex.set(token, entry.name);
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Pre-compiled matchers for free-text extraction. Longer aliases are tried
 * first so "c++" wins over "c" and "node.js" wins over "node".
 * Single-character aliases (C, R) are matched case-sensitively to avoid
 * false positives.
 */
const extractionPatterns = [...tokenIndex.entries()]
  .sort((a, b) => b[0].length - a[0].length)
  .map(([token, canonical]) => {
    const boundary = token.length === 1 ? '[a-zA-Z0-9+#./\\-]' : '[a-z0-9+#./\\-]';
    return {
      canonical,
      regex: new RegExp(`(?<!${boundary})${escapeRegExp(token)}(?!${boundary})`, token.length === 1 ? 'g' : 'gi'),
    };
  });

function overlaps(ranges, start, end) {
  for (const range of ranges) {
    if (start < range[1] && end > range[0]) return true;
  }
  return false;
}

/**
 * Pull canonical skills out of free text (resume text, job descriptions).
 * Returns skills ordered by first appearance in the text.
 */
export function extractSkillsFromText(text, limit = 40) {
  const source = String(text ?? '').slice(0, 200000);
  if (!source) return [];

  const found = new Map();
  const covered = [];

  for (const { regex, canonical } of extractionPatterns) {
    regex.lastIndex = 0;
    let match;
    let guard = 0;
    while ((match = regex.exec(source)) !== null && guard < 60) {
      guard += 1;
      const start = match.index;
      const end = start + match[0].length;
      if (overlaps(covered, start, end)) continue;
      covered.push([start, end]);
      if (!found.has(canonical)) found.set(canonical, start);
    }
  }

  return [...found.entries()]
    .sort((a, b) => a[1] - b[1])
    .slice(0, limit)
    .map(([canonical]) => canonical);
}

/** Map any user-entered skill to its canonical name (or a cleaned custom one). */
export function canonicalizeSkill(raw) {
  const trimmed = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return null;
  return tokenIndex.get(normalizeToken(trimmed)) ?? trimmed.slice(0, 48);
}

/** Canonicalise + de-duplicate a list of skills. */
export function canonicalizeSkills(list) {
  const out = [];
  const seen = new Set();
  for (const item of list ?? []) {
    const canonical = canonicalizeSkill(item);
    if (!canonical) continue;
    const key = normalizeToken(canonical);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(canonical);
  }
  return out;
}

export function isKnownSkill(name) {
  return catalogByName.has(name);
}

export function skillCategory(name) {
  return catalogByName.get(name)?.category ?? 'Other';
}

/** Adjacent skills that earn partial credit when the exact skill is missing. */
export function relatedSkills(name) {
  return (catalogByName.get(name)?.related ?? []).filter((related) => catalogByName.has(related));
}

/** Curated learning resources, with a safe search fallback for custom skills. */
export function resourcesForSkill(name) {
  const curated = LEARNING_RESOURCES[name];
  if (curated?.length) return curated;
  return [
    {
      title: `Find ${name} tutorials`,
      url: `https://www.google.com/search?q=${encodeURIComponent(`${name} tutorial`)}`,
      type: 'search',
    },
  ];
}

/** Autocomplete helper for the API (kept server-side for the admin form). */
export function suggestSkills(prefix, limit = 12) {
  const token = normalizeToken(prefix);
  if (!token) return SKILL_CATALOG.slice(0, limit).map((s) => s.name);
  return SKILL_CATALOG.filter((entry) => {
    if (normalizeToken(entry.name).includes(token)) return true;
    return (entry.aliases ?? []).some((alias) => normalizeToken(alias).includes(token));
  })
    .slice(0, limit)
    .map((s) => s.name);
}
