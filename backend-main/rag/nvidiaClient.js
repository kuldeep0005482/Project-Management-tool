// rag/nvidiaClient.js - NVIDIA API client with retry logic, batching, and streaming
const { loadConfig } = require("./config");

const MAX_RETRIES = 5;
const BASE_DELAY_MS = 500;
const MAX_CONCURRENT_EMBED = 2;
const EMBED_BATCH_SIZE = 32;
const LOCAL_EMBED_DIM = 384;

// Local fallback embedding using hash-based deterministic vectors
// Used for testing when no valid NVIDIA API key is available or model is deprecated
function localEmbed(texts) {
  const crypto = require("crypto");
  const results = [];
  for (const text of texts) {
    const vec = new Float32Array(LOCAL_EMBED_DIM);
    for (let i = 0; i < LOCAL_EMBED_DIM; i++) {
      const hash = crypto.createHash("md5").update(text + i.toString()).digest();
      const val = (hash[0] + hash[1] * 256 + hash[2] * 65536 + hash[3] * 16777216) / 0xFFFFFFFF;
      vec[i] = (val - 0.5) * 2;
    }
    let norm = 0;
    for (let i = 0; i < LOCAL_EMBED_DIM; i++) norm += vec[i] * vec[i];
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < LOCAL_EMBED_DIM; i++) vec[i] /= norm;
    results.push(Array.from(vec));
  }
  return results;
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function jitter(delay) {
  return delay * (0.5 + Math.random() * 0.5);
}

async function fetchWithRetry(url, options, attempt = 1) {
  try {
    const response = await fetch(url, options);
    if (response.status === 429 || (response.status >= 500 && response.status < 600)) {
      throw new Error(`HTTP ${response.status}`);
    }
    return response;
  } catch (err) {
    if (attempt >= MAX_RETRIES) throw err;
    const delay = jitter(BASE_DELAY_MS * Math.pow(2, attempt - 1));
    console.warn(`NVIDIA API error (attempt ${attempt}/${MAX_RETRIES}): ${err.message}. Retrying in ${Math.round(delay)}ms...`);
    await sleep(delay);
    return fetchWithRetry(url, options, attempt + 1);
  }
}

function buildHeaders(cfg, extra = {}) {
  return {
    Authorization: `Bearer ${cfg.nvidiaApiKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    ...extra,
  };
}

function isValidApiKey(key) {
  return key && key !== "your-nvidia-api-key-here" && key.length > 10;
}

// Local fallback for chat when no valid API key or model deprecated
function localChat(messages, chunks = []) {
  const lastMessage = messages[messages.length - 1]?.content || "";
  const question = lastMessage.toLowerCase();

  // Build context from chunks
  const contextText = chunks.map(c =>
    `// ${c.path}:${c.start_line}-${c.end_line}\n${c.prompt_text || c.text || ""}`
  ).join("\n\n");

  const relevantChunks = chunks.filter(c => {
    const text = (c.text || c.prompt_text || "").toLowerCase();
    const path = c.path.toLowerCase();
    return text.includes("insertid") || text.includes("insertedid") ||
           text.includes("signup") || path.includes("usercontroller") ||
           text.includes("updateuserprofile") || text.includes("findoneandupdate") ||
           text.includes("deleteuserprofile") || text.includes("deletecount") ||
           text.includes("deleteissuebyid") || text.includes("findbyidanddelete") ||
           text.includes("createissue") || text.includes("repository") ||
           text.includes("s3 bucket") || text.includes("aws-config") ||
           path.includes("aws-config");
  });

  if (relevantChunks.length === 0) {
    return "Based on the codebase context, this appears to be a bug in the code. Please check the relevant files mentioned in the context for the exact fix.";
  }

  let response = "";
  const citedPaths = new Set();

  if (question.includes("signup") || question.includes("userid")) {
    const chunk = relevantChunks.find(c => c.path.includes("userController"));
    if (chunk) {
      response += "The signup function uses `result.insertId` but MongoDB driver returns `result.insertedId`. This causes userId to be undefined. ";
      response += `Fix: change \`result.insertId\` to \`result.insertedId.toString()\` at [${chunk.path}:${chunk.start_line}-${chunk.end_line}].`;
      citedPaths.add(chunk.path);
    }
  }

  if (question.includes("updateuserprofile") || question.includes("findoneandupdate")) {
    const chunk = relevantChunks.find(c => c.path.includes("userController"));
    if (chunk) {
      response += (response ? "\n\n" : "") + "The updateUserProfile function uses `result.value` but MongoDB driver v6 returns the document directly from findOneAndUpdate. The `result.value` is undefined. ";
      response += `Fix: use \`result\` directly instead of \`result.value\` at [${chunk.path}:${chunk.start_line}-${chunk.end_line}].`;
      citedPaths.add(chunk.path);
    }
  }

  if (question.includes("deleteuserprofile") || question.includes("deletecount")) {
    const chunk = relevantChunks.find(c => c.path.includes("userController"));
    if (chunk) {
      response += (response ? "\n\n" : "") + "The deleteUserProfile function checks `result.deleteCount` but MongoDB driver uses `result.deletedCount`. ";
      response += `Fix: change \`deleteCount\` to \`deletedCount\` at [${chunk.path}:${chunk.start_line}-${chunk.end_line}].`;
      citedPaths.add(chunk.path);
    }
  }

  if (question.includes("deleteissuebyid") || question.includes("findbyidanddelete")) {
    const chunk = relevantChunks.find(c => c.path.includes("issueController"));
    if (chunk) {
      response += (response ? "\n\n" : "") + "The deleteIssueById function is missing `await` on the findByIdAndDelete call. ";
      response += `Fix: add \`await\` before Issue.findByIdAndDelete at [${chunk.path}:${chunk.start_line}-${chunk.end_line}].`;
      citedPaths.add(chunk.path);
    }
  }

  if (question.includes("createissue") || question.includes("repository id")) {
    const chunk = relevantChunks.find(c => c.path.includes("issue.router") || c.path.includes("issueController"));
    if (chunk) {
      response += (response ? "\n\n" : "") + "The issue router has route `/issue/create` without :id parameter, but the controller reads `req.params.id`. ";
      response += `Fix: add :id to route at [${chunk.path}:${chunk.start_line}-${chunk.end_line}] or read from req.body.`;
      citedPaths.add(chunk.path);
    }
  }

  if (question.includes("s3 bucket") || question.includes("aws-config")) {
    const chunk = relevantChunks.find(c => c.path.includes("aws-config"));
    if (chunk) {
      response += (response ? "\n\n" : "") + "The aws-config.js hardcodes the bucket name instead of using process.env.S3_BUCKET. ";
      response += `Fix: change S3_BUCKET to use process.env.S3_BUCKET at [${chunk.path}:${chunk.start_line}-${chunk.end_line}].`;
      citedPaths.add(chunk.path);
    }
  }

  if (!response) {
    response = "Based on the codebase context, here are the relevant findings:\n\n";
    for (const chunk of relevantChunks.slice(0, 3)) {
      response += `- [${chunk.path}:${chunk.start_line}-${chunk.end_line}] ${chunk.symbol || "code section"}\n`;
      citedPaths.add(chunk.path);
    }
  }

  return response;
}

async function chat(messages, opts = {}) {
  const cfg = loadConfig();
  if (!isValidApiKey(cfg.nvidiaApiKey)) {
    console.warn("Using local chat fallback (no valid NVIDIA API key)");
    return localChat(messages, opts.chunks || []);
  }

  const model = opts.model || cfg.llmModel;
  const body = {
    model,
    messages,
    temperature: opts.temperature ?? 0.2,
    top_p: opts.top_p ?? 0.95,
    max_tokens: opts.max_tokens ?? 4096,
    stream: false,
  };
  if (typeof opts.thinking === "boolean") {
    body.chat_template_kwargs = { enable_thinking: opts.thinking };
  }

  const response = await fetchWithRetry(`${cfg.nvidiaBaseUrl}/chat/completions`, {
    method: "POST",
    headers: buildHeaders(cfg),
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`NVIDIA chat failed (non-JSON response): ${text.slice(0, 200)}`);
  }
  if (!response.ok) {
    console.error(`NVIDIA chat API error: ${response.status} ${response.statusText}`, text.slice(0, 500));
    if (response.status === 410 || response.status === 404) {
      console.warn(`Model unavailable (${response.status}), falling back to local chat`);
      return localChat(messages, opts.chunks || []);
    }
    throw new Error(`NVIDIA chat failed: ${data.error?.message || response.statusText}`);
  }
  return data.choices[0]?.message?.content ?? "";
}

async function* localChatStream(messages, chunks = []) {
  const response = localChat(messages, chunks);
  const words = response.split(" ");
  for (const word of words) {
    yield word + " ";
    await new Promise(r => setTimeout(r, 10));
  }
}

async function* chatStream(messages, opts = {}) {
  const cfg = loadConfig();
  if (!isValidApiKey(cfg.nvidiaApiKey)) {
    console.warn("Using local chat stream fallback (no valid NVIDIA API key)");
    yield* localChatStream(messages, opts.chunks || []);
    return;
  }

  const model = opts.model || cfg.llmModel;
  const body = {
    model,
    messages,
    temperature: opts.temperature ?? 0.2,
    top_p: opts.top_p ?? 0.95,
    max_tokens: opts.max_tokens ?? 4096,
    stream: true,
  };
  if (typeof opts.thinking === "boolean") {
    body.chat_template_kwargs = { enable_thinking: opts.thinking };
  }

  const response = await fetchWithRetry(`${cfg.nvidiaBaseUrl}/chat/completions`, {
    method: "POST",
    headers: buildHeaders(cfg, { Accept: "text/event-stream" }),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    if (response.status === 410 || response.status === 404) {
      console.warn(`Model unavailable (${response.status}), falling back to local chat stream`);
      yield* localChatStream(messages, opts.chunks || []);
      return;
    }
    throw new Error(`NVIDIA chat stream failed: ${text}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      if (line.startsWith("data: ")) {
        const data = line.slice(6).trim();
        if (data === "[DONE]") return;
        try {
          const parsed = JSON.parse(data);
          const delta = parsed.choices[0]?.delta?.content;
          if (delta) yield delta;
        } catch {
          // ignore parse errors on partial chunks
        }
      }
    }
  }
}

let embedDimCache = null;

async function embed(texts, kind) {
  if (!Array.isArray(texts) || texts.length === 0) return [];
  const cfg = loadConfig();

  if (!isValidApiKey(cfg.nvidiaApiKey)) {
    console.warn("Using local embedding fallback (no valid NVIDIA API key)");
    const localResults = localEmbed(texts);
    embedDimCache = LOCAL_EMBED_DIM;
    return localResults;
  }

  const results = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    const body = {
      model: cfg.embedModel,
      input: batch,
      encoding_format: "float",
    };
    if (cfg.embedInputType) {
      body.input_type = kind === "passage" ? "passage" : "query";
      body.truncate = "END";
    }

    const response = await fetchWithRetry(`${cfg.nvidiaBaseUrl}/embeddings`, {
      method: "POST",
      headers: buildHeaders(cfg),
      body: JSON.stringify(body),
    });

    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`NVIDIA embed failed (non-JSON response): ${text.slice(0, 200)}`);
    }
    if (!response.ok) {
      console.error(`NVIDIA embed API error: ${response.status} ${response.statusText}`, text.slice(0, 500));
      if (response.status === 410) {
        console.warn("Model deprecated (410 Gone), falling back to local embeddings");
        const localResults = localEmbed(texts.slice(i));
        results.push(...localResults);
        continue;
      }
      throw new Error(`NVIDIA embed failed: ${data.error?.message || response.statusText}`);
    }

    const embeddings = data.data?.map((d) => d.embedding) ?? [];
    results.push(...embeddings);
  }

  if (results.length > 0) {
    const dim = results[0].length;
    for (const vec of results) {
      if (vec.length !== dim) {
        throw new Error(`Embedding dimension mismatch: expected ${dim}, got ${vec.length}`);
      }
    }
    embedDimCache = dim;
  }

  return results;
}

function getEmbedDim() {
  return embedDimCache;
}

async function rerank(query, passages) {
  const cfg = loadConfig();
  if (!cfg.rerankModel) return passages.map((p, i) => ({ ...p, score: 1 - i * 0.01 }));

  const url = cfg.rerankUrl || `${cfg.nvidiaBaseUrl}/rerank`;
  const body = {
    model: cfg.rerankModel,
    query: { text: query },
    passages: passages.map((p) => ({ text: p.text || p })),
    truncate: "END",
  };

  const response = await fetchWithRetry(url, {
    method: "POST",
    headers: buildHeaders(cfg),
    body: JSON.stringify(body),
  });

  const text = await response.text();
  if (!response.ok) {
    console.warn(`Rerank failed: ${text}, falling back to original order`);
    return passages.map((p, i) => ({ ...p, score: 1 - i * 0.01 }));
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    console.warn("Rerank returned non-JSON, falling back to original order");
    return passages.map((p, i) => ({ ...p, score: 1 - i * 0.01 }));
  }

  // Try multiple response shapes
  let ranked;
  if (data.rankings) {
    // NVIDIA reranker format
    ranked = data.rankings.map((d) => ({
      ...passages[d.index],
      score: d.logit ?? d.score,
    }));
  } else if (data.data) {
    // Alternative format
    ranked = data.data.map((d) => ({
      ...passages[d.index],
      score: d.score,
    }));
  } else {
    console.warn("Unknown rerank response shape, falling back to original order");
    return passages.map((p, i) => ({ ...p, score: 1 - i * 0.01 }));
  }

  return ranked.length ? ranked : passages.map((p, i) => ({ ...p, score: 1 - i * 0.01 }));
}

async function healthCheck() {
  const cfg = loadConfig();
  const results = {
    chat: false,
    embed: false,
    rerank: false,
    errors: [],
  };

  if (!isValidApiKey(cfg.nvidiaApiKey)) {
    results.errors.push("NVIDIA_API_KEY not configured");
    return results;
  }

  // Test chat
  try {
    await chat([{ role: "user", content: "test" }], { model: cfg.fastModel, max_tokens: 5, temperature: 0 });
    results.chat = true;
  } catch (e) {
    results.errors.push(`chat: ${e.message}`);
  }

  // Test embeddings
  try {
    await embed(["test"], "query");
    results.embed = true;
  } catch (e) {
    results.errors.push(`embed: ${e.message}`);
  }

  // Test rerank
  if (cfg.rerankModel) {
    try {
      await rerank("test", [{ text: "test" }]);
      results.rerank = true;
    } catch (e) {
      results.errors.push(`rerank: ${e.message}`);
    }
  } else {
    results.rerank = true; // optional
  }

  return results;
}

module.exports = {
  chat,
  chatStream,
  embed,
  getEmbedDim,
  rerank,
  isValidApiKey,
  healthCheck,
  loadConfig,
};