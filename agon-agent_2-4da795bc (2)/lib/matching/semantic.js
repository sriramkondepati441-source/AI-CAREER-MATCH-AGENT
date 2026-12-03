/**
 * Semantic similarity layer.
 *
 * The recommendation engine talks to a small provider interface:
 *
 *   provider.name                                  -> string
 *   provider.score(profileText, jobTexts)          -> Promise<number[]>  (0..1)
 *   provider.sharedTerms(profileText, jobText, n)  -> string[]
 *
 * Two implementations ship today:
 *
 *   LexicalSemanticProvider    TF-IDF cosine similarity. Deterministic, free,
 *                              no external calls - the default.
 *   OpenAIEmbeddingProvider    Real dense embeddings through any
 *                              OpenAI-compatible /embeddings endpoint. Enabled
 *                              by setting EMBEDDINGS_PROVIDER=openai.
 *
 * Adding another provider (Cohere, Voyage, a pgvector-backed SQL function)
 * only requires implementing the same three members and registering it in
 * `getSemanticProvider`.
 */

const STOPWORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'all', 'also', 'am', 'an', 'and', 'any', 'are', 'as', 'at', 'be', 'because',
  'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by', 'can', 'company', 'could', 'did', 'do', 'does',
  'doing', 'down', 'during', 'each', 'etc', 'few', 'for', 'from', 'further', 'had', 'has', 'have', 'having', 'he',
  'her', 'here', 'hers', 'him', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'just', 'me', 'more',
  'most', 'my', 'no', 'nor', 'not', 'now', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our', 'ours', 'out',
  'over', 'own', 'role', 'same', 'she', 'should', 'so', 'some', 'such', 'team', 'than', 'that', 'the', 'their',
  'theirs', 'them', 'then', 'there', 'these', 'they', 'this', 'those', 'through', 'to', 'too', 'under', 'until',
  'up', 'use', 'using', 'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'while', 'who', 'whom',
  'why', 'will', 'with', 'work', 'working', 'would', 'you', 'your', 'yours', 'experience', 'years', 'strong',
  'ability', 'skills', 'skill', 'job', 'position', 'looking', 'join', 'help', 'build', 'building', 'new', 'well',
]);

/** Lowercase word tokens, keeping "c++"/"c#" intact and dropping stopwords. */
export function tokenize(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

function buildIdf(documents) {
  const docCount = documents.length || 1;
  const documentFrequency = new Map();
  for (const doc of documents) {
    for (const term of new Set(tokenize(doc))) {
      documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
    }
  }
  const idf = new Map();
  for (const [term, frequency] of documentFrequency) {
    idf.set(term, Math.log((docCount + 1) / (frequency + 1)) + 1);
  }
  return { idf, defaultIdf: Math.log(docCount + 1) + 1 };
}

function vectorize(text, idf, defaultIdf) {
  const counts = new Map();
  for (const token of tokenize(text)) counts.set(token, (counts.get(token) ?? 0) + 1);

  const vector = new Map();
  let norm = 0;
  for (const [term, count] of counts) {
    const weight = (1 + Math.log(count)) * (idf.get(term) ?? defaultIdf);
    vector.set(term, weight);
    norm += weight * weight;
  }
  norm = Math.sqrt(norm) || 1;
  for (const [term, weight] of vector) vector.set(term, weight / norm);
  return vector;
}

function cosine(a, b) {
  if (a.size > b.size) [a, b] = [b, a];
  let dot = 0;
  for (const [term, weight] of a) {
    const other = b.get(term);
    if (other) dot += weight * other;
  }
  return dot;
}

export class LexicalSemanticProvider {
  constructor(corpus = []) {
    const { idf, defaultIdf } = buildIdf(corpus);
    this.idf = idf;
    this.defaultIdf = defaultIdf;
    this.name = 'lexical-tfidf';
    this.vectorCache = new Map();
  }

  vector(text) {
    const key = String(text ?? '').slice(0, 4000);
    let vector = this.vectorCache.get(key);
    if (!vector) {
      vector = vectorize(key, this.idf, this.defaultIdf);
      this.vectorCache.set(key, vector);
    }
    return vector;
  }

  /** @returns {Promise<number[]>} similarity of profileText to each job text, 0..1 */
  async score(profileText, jobTexts) {
    const profileVector = this.vector(profileText);
    return jobTexts.map((jobText) => {
      const similarity = cosine(profileVector, this.vector(jobText));
      // Raw cosine on short documents lands around 0.05-0.35; rescale so the
      // semantic component uses the full 0..1 range.
      return Math.min(1, similarity / 0.3);
    });
  }

  /** Highest-weight terms present in both texts - used to explain a match. */
  sharedTerms(profileText, jobText, limit = 6) {
    const a = this.vector(profileText);
    const b = this.vector(jobText);
    const shared = [];
    for (const [term, weight] of a) {
      const other = b.get(term);
      if (other) shared.push([term, weight * other]);
    }
    return shared
      .sort((x, y) => y[1] - x[1])
      .slice(0, limit)
      .map(([term]) => term);
  }
}

export class OpenAIEmbeddingProvider {
  constructor({ apiKey, baseUrl, model }) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.model = model;
    this.name = `embeddings:${model}`;
  }

  async embed(inputs) {
    const response = await fetch(`${this.baseUrl}/embeddings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: this.model, input: inputs }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      throw new Error(`Embeddings request failed with status ${response.status}`);
    }
    const payload = await response.json();
    return payload.data.map((item) => item.embedding);
  }

  async score(profileText, jobTexts) {
    const vectors = await this.embed([profileText, ...jobTexts]);
    const [profileVector, ...jobVectors] = vectors;
    const norm = (v) => Math.sqrt(v.reduce((sum, x) => sum + x * x, 0)) || 1;
    const profileNorm = norm(profileVector);
    return jobVectors.map((jobVector) => {
      let dot = 0;
      for (let i = 0; i < jobVector.length; i += 1) dot += jobVector[i] * profileVector[i];
      return Math.min(1, Math.max(0, dot / (profileNorm * norm(jobVector))));
    });
  }

  sharedTerms() {
    // Dense embeddings have no directly readable vocabulary.
    return [];
  }
}

/**
 * Factory used by the engine. Falls back to the lexical provider whenever an
 * embedding provider is not configured or errors at runtime.
 */
export function getSemanticProvider(corpus = []) {
  const provider = (process.env.EMBEDDINGS_PROVIDER || '').toLowerCase();
  const apiKey = process.env.EMBEDDING_API_KEY || process.env.OPENAI_API_KEY;

  if (provider === 'openai' && apiKey) {
    const embeddingProvider = new OpenAIEmbeddingProvider({
      apiKey,
      baseUrl: process.env.EMBEDDING_BASE_URL || 'https://api.openai.com/v1',
      model: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
    });
    const fallback = new LexicalSemanticProvider(corpus);
    return {
      name: embeddingProvider.name,
      async score(profileText, jobTexts) {
        try {
          return await embeddingProvider.score(profileText, jobTexts);
        } catch (error) {
          console.warn('[semantic] embeddings unavailable, using lexical provider:', error.message);
          return fallback.score(profileText, jobTexts);
        }
      },
      sharedTerms: (profileText, jobText, limit) => fallback.sharedTerms(profileText, jobText, limit),
    };
  }

  return new LexicalSemanticProvider(corpus);
}
