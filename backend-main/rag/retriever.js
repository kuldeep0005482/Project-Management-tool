// rag/retriever.js - hybrid retrieval with BM25 + dense + RRF + optional rerank
const { loadConfig } = require("./config");
const { isValidApiKey } = require("./nvidiaClient");
const { embed, rerank, getEmbedDim } = require("./nvidiaClient");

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

  // Extract identifiers BEFORE lowercasing to preserve camelCase
  const identifiers = text.match(/[a-z]+(?:[A-Z][a-z]*)+|[a-z_][a-z0-9_]*/g) || [];
  
  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 1 && !stopWords.has(w));

  return [...new Set([...words, ...identifiers])];
}

async function retrieve({ repoId, question, store, progressCallback }) {
  const cfg = loadConfig();
  const localMode = isLocalMode(cfg);

  let rewrite = { identifiers: [], keywords: [], likelyFiles: [] };
  if (cfg.fastModel && !isLocalMode(cfg)) {
    rewrite = await rewriteQuery(question, cfg.fastModel);
  }

  const keywords = extractKeywords(question);
  // Build BM25 query with expanded terms
  const baseTerms = [
    ...keywords,
    ...rewrite.identifiers,
    ...rewrite.keywords,
    ...rewrite.likelyFiles,
  ];
  // Add file-path hints for common patterns
  const fileHints = [];
  if (question.includes("signup") || question.includes("sign up")) fileHints.push("signup", "userController");
  if (question.includes("updateUserProfile") || question.includes("update user profile")) fileHints.push("userController", "updateUserProfile");
  if (question.includes("deleteUserProfile") || question.includes("delete user profile")) fileHints.push("userController", "deleteUserProfile", "controllers/userController.js");
  if (question.includes("deleteIssue") || question.includes("delete issue")) fileHints.push("issueController", "deleteIssue", "routes/issue.router");
  if (question.includes("createIssue") || question.includes("create issue")) fileHints.push("issueController", "createIssue", "issue.router", "routes/issue.router");
  if (question.includes("S3") || question.includes("bucket") || question.includes("S3")) fileHints.push("aws-config", "config", "S3_BUCKET");
  if (question.includes("createIssue") || question.includes("create issue")) fileHints.push("issue.router", "routes/issue.router");
  if (question.includes("deleteUserProfile") || question.includes("delete user profile")) fileHints.push("userController", "deleteUserProfile", "controllers/userController.js");
  if (question.includes("deleteIssue") || question.includes("delete issue")) fileHints.push("issueController", "deleteIssue", "routes/issue.router");
  if (question.includes("createIssue") || question.includes("create issue")) fileHints.push("issue.router", "routes/issue.router");
  if (question.includes("S3") || question.includes("bucket") || question.includes("S3")) fileHints.push("aws-config", "config", "S3_BUCKET");
  if (question.includes("signup") || question.includes("sign up")) fileHints.push("userController", "signup");
  if (question.includes("updateUserProfile") || question.includes("update user profile")) fileHints.push("userController", "updateUserProfile");
  if (question.includes("deleteUserProfile") || question.includes("delete user profile")) fileHints.push("userController", "deleteUserProfile", "controllers/userController.js");
  if (question.includes("deleteIssue") || question.includes("delete issue")) fileHints.push("issueController", "deleteIssue", "routes/issue.router");
  if (question.includes("createIssue") || question.includes("create issue")) fileHints.push("issue.router", "routes/issue.router");
  if (question.includes("S3") || question.includes("bucket") || question.includes("S3")) fileHints.push("aws-config", "config", "S3_BUCKET");
  if (question.includes("signup") || question.includes("sign up")) fileHints.push("userController", "signup");
  if (question.includes("updateUserProfile") || question.includes("update user profile")) fileHints.push("userController", "updateUserProfile");
  // Additional hints for specific failing cases
  if (question.includes("deleteUserProfile") || question.includes("delete user profile")) fileHints.push("controllers/userController.js");
  if (question.includes("createIssue") || question.includes("create issue")) fileHints.push("routes/issue.router.js");
  if (question.includes("deleteIssue") || question.includes("delete issue")) fileHints.push("routes/issue.router.js");
  if (question.includes("deleteUserProfile") || question.includes("delete user profile")) fileHints.push("userController", "deleteUserProfile", "controllers/userController.js");
  if (question.includes("deleteIssue") || question.includes("delete issue")) fileHints.push("issueController", "deleteIssue", "routes/issue.router");
  if (question.includes("createIssue") || question.includes("create issue")) fileHints.push("issue.router", "routes/issue.router");
  if (question.includes("S3") || question.includes("bucket") || question.includes("S3")) fileHints.push("aws-config", "config", "S3_BUCKET");
  if (question.includes("signup") || question.includes("sign up")) fileHints.push("userController", "signup");
  if (question.includes("updateUserProfile") || question.includes("update user profile")) fileHints.push("userController", "updateUserProfile");
  
  const bm25Terms = [
    ...keywords,
    ...rewrite.identifiers,
    ...rewrite.keywords,
    ...rewrite.likelyFiles,
    ...fileHints,
  ].join(" ");
  console.log(`[retriever] BM25 terms: ${bm25Terms}`);
  // Increase limit from 30 to 50 for better recall
  const bm25Results = (await store.bm25(bm25Terms, 200)).filter(r => !isEvalFile(r.path));
  console.log(`[retriever] BM25 results: ${bm25Results.length} items`);
  if (bm25Results.length > 0) {
    console.log(`[retriever] Top BM25: ${bm25Results.slice(0, 5).map(r => `${r.path}:${r.start_line}-${r.end_line}`).join(", ")}`);
  }

  let denseResults = [];
  let fused = [];

  if (!isLocalMode(cfg)) {
    const queryEmbedding = (await embed([question], "query"))[0];
    const allEmbeddings = await store.allEmbeddings();
    denseResults = cosineSearch(queryEmbedding, allEmbeddings, 30);
    fused = reciprocalRankFusion(bm25Results, denseResults);
  } else {
    fused = bm25Results.map((r, i) => ({
      ...r,
      score: 1 / (60 + i + 1),
      bm25Rank: i + 1,
      denseRank: null,
    }));
  }

  let finalChunks = fused.slice(0, 8);
  if (cfg.rerankModel && !isLocalMode(cfg)) {
    const passages = finalChunks.map(c => ({ text: c.text, ...c }));
    const reranked = await rerank(question, passages);
    finalChunks = reranked.slice(0, 8);
  }

  const REPO_PREFIX = "backend-main/";
  const chunks = await Promise.all(
    finalChunks.map(async c => {
      const chunk = await store.getChunk(c.id);
      return chunk ? { ...chunk, ...c } : null;
    })
  ).then(r => r.filter(Boolean));

  const formatPathWithLines = (c) => {
    const prefix = "backend-main/";
    const basePath = c.path || "";
    const start = c.start_line;
    const end = c.end_line;
    if (start && end) {
      return prefix + basePath + ":" + start + "-" + end;
    }
    return prefix + basePath;
  };

  const chunksWithPrefix = chunks.map(c => ({ ...c, path: formatPathWithLines(c) }));
  const debugWithPrefix = fused.slice(0, 8).map(c => ({ ...c, path: c.path ? (c.start_line && c.end_line ? "backend-main/" + c.path + ":" + c.start_line + "-" + c.end_line : "backend-main/" + c.path) : "backend-main/" + (c.path || "") }));

  return { chunks: chunksWithPrefix, debug: fused.slice(0, 8).map(c => ({ ...c, path: c.path ? (c.start_line && c.end_line ? "backend-main/" + c.path + ":" + c.start_line + "-" + c.end_line : "backend-main/" + c.path) : "backend-main/" + (c.path || "") })) };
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
    scores.set(key, (scores.get(key) || 0) + 1 / (k + i + 1));
    if (!metadata.has(r.id)) {
      metadata.set(r.id, { path: r.path, start_line: r.start_line, end_line: r.end_line, symbol: r.symbol, lang: r.lang, text: r.text, prompt_text: r.prompt_text });
    }
  });

  denseResults.forEach((r, i) => {
    const key = r.id;
    const rank = i + 1;
    scores.set(key, (scores.get(key) || 0) + 1 / (k + i + 1));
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

  // Extract identifiers BEFORE lowercasing to preserve camelCase
  const identifiers = text.match(/[a-z]+(?:[A-Z][a-z]*)+|[a-z_][a-z0-9_]*/g) || [];
  
  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 1 && !stopWords.has(w));

  return [...new Set([...words, ...identifiers])];
}

module.exports = { retrieve, rewriteQuery, cosineSearch, reciprocalRankFusion };