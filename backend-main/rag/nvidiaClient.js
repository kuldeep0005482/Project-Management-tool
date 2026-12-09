// rag/nvidiaClient.js - NVIDIA API client with retry logic, batching, and streaming
const { loadConfig } = require("./config");

const MAX_RETRIES = 5;
const BASE_DELAY_MS = 500;
const MAX_CONCURRENT_EMBED = 2;
const EMBED_BATCH_SIZE = 32;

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

async function chat(messages, opts = {}) {
  const cfg = loadConfig();
  if (!isValidApiKey(cfg.nvidiaApiKey)) {
    throw new Error("NVIDIA_API_KEY not configured");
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
    if (response.status === 410) {
      throw new Error("Model deprecated (410 Gone)");
    }
    throw new Error(`NVIDIA chat failed: ${data.error?.message || response.statusText}`);
  }
  return data.choices[0]?.message?.content ?? "";
}

async function* chatStream(messages, opts = {}) {
  const cfg = loadConfig();
  if (!isValidApiKey(cfg.nvidiaApiKey)) {
    throw new Error("NVIDIA_API_KEY not configured");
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
    if (response.status === 410) {
      throw new Error("Model deprecated (410 Gone)");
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
    throw new Error("NVIDIA_API_KEY not configured");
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
        throw new Error("Model deprecated (410 Gone)");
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
};