// rag/answer.js - builds prompt, streams answer, verifies citations
const fs = require("fs");
const path = require("path");
const { chatStream, isValidApiKey, loadConfig } = require("./nvidiaClient");

const QA_PROMPT = fs.readFileSync(path.join(__dirname, "prompts", "qa.md"), "utf8");
const DEBUG_PROMPT = fs.readFileSync(path.join(__dirname, "prompts", "debug.md"), "utf8");

function escapeTemplateLiteral(str) {
  return str.replace(/\$\{/g, '\\${').replace(/`/g, '\\`');
}

function buildPrompt(chunks, question) {
  let context = "";
  for (const chunk of chunks) {
    const path = chunk.path;
    const start = chunk.start_line;
    const end = chunk.end_line;
    const promptText = escapeTemplateLiteral(chunk.prompt_text || chunk.text || "");
    context += `// ${path}:${start}-${end}\n${promptText}\n\n`;
  }

  return `${QA_PROMPT}

CONTEXT:
${context}

QUESTION: ${question}

ANSWER:`;
}

function verifyCitations(answer, chunks) {
  try {
    const citationRegex = /\[([^\]]+):(\d+)-(\d+)\]/g;
    const citations = [];
    let match;

    const chunkMap = new Map();
    for (const c of chunks) {
      const key = `${c.path}:${c.start_line}-${c.end_line}`;
      chunkMap.set(key, c);
    }

    const issues = [];
    while ((match = citationRegex.exec(answer)) !== null) {
      const citePath = match[1];
      const start = parseInt(match[2], 10);
      const end = parseInt(match[3], 10);
      const key = `${citePath}:${start}-${end}`;

      let valid = false;
      for (const [chunkKey, chunk] of chunkMap) {
        if (chunk.path === citePath) {
          // Check if citation range overlaps with chunk range
          const overlap = !(end < chunk.start_line || start > chunk.end_line);
          if (overlap) {
            valid = true;
            break;
          }
        }
      }

      if (!valid) {
        issues.push(`Invalid citation: ${citePath}:${start}-${end} not found in context`);
      } else {
        citations.push({ path: citePath, start, end });
      }
    }

    return { citations, issues };
  } catch (err) {
    console.error("verifyCitations error:", err);
    throw err;
  }
}

async function answerQuestion({ repoId, question, store, mode = "qa", stackTrace, history, progressCallback }) {
  console.log("[answerQuestion] Starting");
  const cfg = loadConfig();

  // Check if RAG is configured
  if (!isValidApiKey(cfg.nvidiaApiKey)) {
    throw new Error("RAG_NOT_CONFIGURED: NVIDIA_API_KEY not configured. Please set NVIDIA_API_KEY in environment variables.");
  }

  // Retrieve context
  console.log("[answerQuestion] Retrieving context...");
  const { retrieve } = require("./retriever");
  const { chunks, debug } = await retrieve({ repoId, question, store, progressCallback, history });
  console.log(`[answerQuestion] Retrieved ${chunks.length} chunks`);

  if (chunks.length === 0) {
    return {
      answer: "I couldn't find any relevant code for your question. The repository may not be indexed, or the question may be about something not in the codebase.",
      citations: [],
      unverified: true,
      debug,
    };
  }

  // Build prompt based on mode
  console.log("[answerQuestion] Building prompt...");
  let prompt;
  try {
    if (mode === "debug") {
      if (!stackTrace) {
        throw new Error("stackTrace required for debug mode");
      }
      const { parseStack } = require("./stacktrace");
      const frames = parseStack(stackTrace);
      const contextText = chunks.map(c => `// ${c.path}:${c.start_line}-${c.end_line}\n${escapeTemplateLiteral(c.prompt_text || c.text || "")}`).join("\n\n");
      prompt = `${DEBUG_PROMPT}

STACK TRACE:
${stackTrace}

CONTEXT:
${contextText}`;
    } else {
      prompt = buildPrompt(chunks, question);
    }
  } catch (promptErr) {
    console.error("[answerQuestion] Error building prompt:", promptErr);
    throw promptErr;
  }
  console.log("[answerQuestion] Prompt built, length:", prompt.length);

  // Stream answer
  console.log("[answerQuestion] Starting chatStream...");
  let fullAnswer = "";
  try {
    for await (const token of chatStream(
      [{ role: "user", content: prompt }],
      { 
        model: cfg.llmModel, 
        temperature: 0.2, 
        max_tokens: 2048, 
        thinking: mode === "debug",
      }
    )) {
      fullAnswer += token;
      if (progressCallback) {
        progressCallback({ type: "token", token });
      }
    }
  } catch (streamErr) {
    console.error("chatStream error:", streamErr);
    throw streamErr;
  }
  console.log("[answerQuestion] chatStream completed, answer length:", fullAnswer.length);

  // Verify citations
  let citations = [];
  let issues = [];
  let unverified = false;
  try {
    const verified = verifyCitations(fullAnswer, chunks);
    citations = verified.citations;
    issues = verified.issues;
    unverified = issues.length > 0;
  } catch (verifyErr) {
    console.error("verifyCitations error:", verifyErr);
    throw verifyErr;
  }

  console.log("[answerQuestion] Completed successfully");
  return {
    answer: fullAnswer.trim(),
    citations,
    unverified,
    issues,
    debug,
  };
}

module.exports = { answerQuestion, verifyCitations, buildPrompt };