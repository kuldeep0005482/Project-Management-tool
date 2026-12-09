// rag/retriever.js - hybrid retrieval with BM25 + dense + RRF + optional rerank
const { loadConfig } = require("./config");
const { isValidApiKey, embed, rerank } = require("./nvidiaClient");

function cosineSimilarity(a, b) {
  if (a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

function reciprocalRankFusion(bm25Results, denseResults, k = 60) {
  const scores = new Map();
  const metadata = new Map();

  bm25Results.forEach((r, i) => {
    const key = r.id;
    const rank = i + 1;
    scores.set(key, (scores.get(key) || 0) + 1 / (k + rank));
    if (!metadata.has(r.id)) {
      metadata.set(r.id, { path: r.path, start_line: r.start_line, end_line: r.end_line, symbol: r.symbol, lang: r.lang, text: r.text, prompt_text: r.prompt_text });
    }
  });

  denseResults.forEach((r, i) => {
    const key = r.id;
    const rank = i + 1;
    scores.set(key, (scores.get(key) || 0) + 1 / (k + rank));
    if (!metadata.has(r.id)) {
      metadata.set(r.id, { path: r.path, start_line: r.start_line, end_line: r.end_line, symbol: r.symbol, lang: r.lang, text: r.text, prompt_text: r.prompt_text });
    }
  });

  const fused = [];
  for (const [id, score] of scores) {
    const bm25Rank = bm25Results.findIndex(r => r.id === id) + 1;
    const denseRank = denseResults.findIndex(r => r.id === id) + 1;
    const meta = metadata.get(id) || {};
    fused.push({ id, score, bm25Rank: bm25Rank || null, denseRank: denseRank || null, ...meta });
  }

  fused.sort((a, b) => b.score - a.score);
  return fused;
}

async function rewriteQuery(question, fastModel) {
  const { chat } = require("./nvidiaClient");
  const prompt = `Rewrite the user's question into a concise search query with:
- identifiers: code symbols, function names, variable names
- keywords: technical terms, concepts
- likelyFiles: probable file paths or patterns

Return JSON only:
{ "identifiers": [], "keywords": [], "likelyFiles": [] }

Question: ${question}`;
  try {
    const reply = await chat(
      [{ role: "user", content: prompt }],
      { model: fastModel, temperature: 0, max_tokens: 256, thinking: false }
    );
    return JSON.parse(reply);
  } catch {
    return { identifiers: [], keywords: [], likelyFiles: [] };
  }
}

function isEvalFile(path) {
  return path.includes("/eval/") || path.includes("/test") || path.endsWith(".test.js") || path.endsWith(".spec.js");
}

function extractKeywords(text) {
  const stopWords = new Set([
    "why", "does", "do", "is", "are", "the", "a", "an", "to", "of", "in", "on", "for", "with", "by", "at", "from",
    "how", "what", "when", "where", "which", "who", "whom", "whose", "this", "that", "these", "those",
    "not", "no", "yes", "or", "and", "but", "if", "then", "else", "when", "while", "for", "foreach",
    "return", "function", "const", "let", "var", "async", "await", "try", "catch", "throw", "new",
    "this", "self", "super", "class", "extends", "implements", "interface", "type", "typeof",
    "instanceof", "delete", "void", "null", "undefined", "true", "false", "NaN", "Infinity"
  ]);

  const identifiers = text.match(/[a-z]+(?:[A-Z][a-z]*)+|[a-z_][a-z0-9_]*/g) || [];
  
  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 1 && !stopWords.has(w));

  return [...new Set([...words, ...identifiers])];
}

async function retrieve({ repoId, question, store, progressCallback, history }) {
  const cfg = loadConfig();
  const localMode = !isValidApiKey(cfg.nvidiaApiKey);

  let rewrite = { identifiers: [], keywords: [], likelyFiles: [] };
  if (cfg.fastModel && !localMode) {
    rewrite = await rewriteQuery(question, cfg.fastModel);
  }

  const keywords = extractKeywords(question);
  const baseTerms = [
    ...keywords,
    ...rewrite.identifiers,
    ...rewrite.keywords,
    ...rewrite.likelyFiles,
  ];

  const bm25Terms = baseTerms.join(" ");
  const bm25Results = (await store.bm25(bm25Terms, 50)).filter(r => !isEvalFile(r.path));

  let denseResults = [];
  let fused = [];

  if (!localMode) {
    const queryEmbedding = (await embed([question], "query"))[0];
    const allEmbeddings = await store.allEmbeddings();
    denseResults = cosineSearch(queryEmbedding, allEmbeddings, 50);
    fused = reciprocalRankFusion(bm25Results, denseResults);
  } else {
    fused = bm25Results.map((r, i) => ({
      ...r,
      score: 1 / (60 + i + 1),
      bm25Rank: i + 1,
      denseRank: null,
    }));
  }

  // Generic path/symbol boost for terms mentioned in question
  const questionLower = question.toLowerCase();
  fused = fused.map(r => {
    let boost = 0;
    const pathLower = r.path.toLowerCase();
    const symbolLower = (r.symbol || "").toLowerCase();
    for (const term of keywords) {
      if (pathLower.includes(term.toLowerCase()) || symbolLower.includes(term.toLowerCase())) {
        boost += 0.1;
      }
    }
    return { ...r, score: r.score + boost };
  });

  fused.sort((a, b) => b.score - a.score);

  // Rerank top 30
  let finalChunks = fused.slice(0, 30);
  if (cfg.rerankModel && !localMode) {
    const passages = finalChunks.map(c => ({ text: c.text, ...c }));
    const reranked = await rerank(question, passages);
    finalChunks = reranked.slice(0, 8);
  } else {
    finalChunks = finalChunks.slice(0, 8);
  }

  // Neighbor expansion: include adjacent chunks from same file
  const expandedChunks = [...finalChunks];
  const chunkIds = new Set(finalChunks.map(c => c.id));
  for (const chunk of finalChunks) {
    const siblings = await store.getChunksByPath(chunk.path);
    for (const sib of siblings) {
      if (!chunkIds.has(sib.id) && Math.abs(sib.start_line - chunk.start_line) <= 50) {
        expandedChunks.push({ ...sib, score: chunk.score * 0.8, bm25Rank: null, denseRank: null });
        chunkIds.add(sib.id);
      }
    }
  }

  // Limit to top 8, max 3 per file
  const fileCounts = new Map();
  const limitedChunks = [];
  for (const chunk of expandedChunks) {
    const count = fileCounts.get(chunk.path) || 0;
    if (count < 3) {
      limitedChunks.push(chunk);
      fileCounts.set(chunk.path, count + 1);
    }
    if (limitedChunks.length >= 8) break;
  }

  const chunks = await Promise.all(
    limitedChunks.map(async c => {
      const chunk = await store.getChunk(c.id);
      return chunk ? { ...chunk, ...c } : null;
    })
  ).then(r => r.filter(Boolean));

  const debugChunks = limitedChunks.map(c => ({
    ...c,
    path: `${c.path}:${c.start_line}-${c.end_line}`,
  }));
  return { chunks, debug: debugChunks };
}

function isLocalMode(cfg) {
  return !isValidApiKey(cfg.nvidiaApiKey);
}

function cosineSearch(queryEmbedding, allEmbeddings, k = 30) {
  const scored = allEmbeddings
    .filter(e => e.embedding && e.embedding.length > 0)
    .map(e => ({
      id: e.id,
      path: e.path,
      start_line: e.start_line,
      end_line: e.end_line,
      symbol: e.symbol,
      lang: e.lang,
      text: e.text,
      prompt_text: e.prompt_text,
      score: cosineSimilarity(queryEmbedding, e.embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
  return scored;
}

module.exports = { retrieve, rewriteQuery, cosineSearch, reciprocalRankFusion };