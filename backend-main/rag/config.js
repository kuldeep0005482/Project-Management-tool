// rag/config.js - reads and validates all RAG-related environment variables
// Does NOT throw at require time; validates when a function that needs them is called.

let cachedConfig = null;
let validationError = null;

function loadConfig() {
  if (cachedConfig) return cachedConfig;
  if (validationError) throw validationError;

  const required = [
    "NVIDIA_API_KEY",
    "NVIDIA_BASE_URL",
    "NEMOTRON_LLM_MODEL",
    "NEMOTRON_FAST_MODEL",
    "NEMOTRON_EMBED_MODEL",
    "RAG_DATA_DIR",
    "RAG_MAX_FILE_BYTES",
  ];

  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    const err = new Error(`Missing required env vars: ${missing.join(", ")}`);
    validationError = err;
    throw err;
  }

  const maxFileBytes = parseInt(process.env.RAG_MAX_FILE_BYTES, 10);
  if (isNaN(maxFileBytes) || maxFileBytes <= 0) {
    const err = new Error("RAG_MAX_FILE_BYTES must be a positive integer");
    validationError = err;
    throw err;
  }

  const embedInputType = process.env.NEMOTRON_EMBED_INPUT_TYPE === "true";

  cachedConfig = {
    nvidiaApiKey: process.env.NVIDIA_API_KEY,
    nvidiaBaseUrl: process.env.NVIDIA_BASE_URL.replace(/\/$/, ""),
    llmModel: process.env.NEMOTRON_LLM_MODEL,
    fastModel: process.env.NEMOTRON_FAST_MODEL,
    embedModel: process.env.NEMOTRON_EMBED_MODEL,
    rerankModel: process.env.NEMOTRON_RERANK_MODEL || "",
    rerankUrl: process.env.NEMOTRON_RERANK_URL || "",
    ragDataDir: process.env.RAG_DATA_DIR,
    maxFileBytes,
    embedInputType,
    jwtSecret: process.env.JWT_SECRET_KEY,
  };

  return cachedConfig;
}

function getConfig() {
  return loadConfig();
}

function resetConfigForTesting() {
  cachedConfig = null;
  validationError = null;
}

function isRagConfigured() {
  try {
    loadConfig();
    return true;
  } catch {
    return false;
  }
}

module.exports = { loadConfig, getConfig, resetConfigForTesting, isRagConfigured };