// rag/answer.js - builds prompt, streams answer, verifies citations
const fs = require("fs").promises;
const path = require("path");
const { chatStream } = require("./nvidiaClient");
const { loadConfig } = require("./config");

const QA_PROMPT = `You are a precise code assistant. Answer the user's question using ONLY the provided context.

## Rules
1. Every factual claim MUST be cited as [path:start-end] using the line numbers printed in the context.
2. If the context is insufficient, say what is missing.
3. Do not hallucinate file names, line numbers, or code that doesn't appear in the context.
4. Be concise but complete.
4. Cite the EXACT line ranges from the context (e.g., [backend-main/controllers/userController.js:49-53]).

## Context Format
Each chunk shows:
- Path and line range: \`// path:start-end\`
- Code with line numbers: \`N| code\`

## Example
User: "How does login work?"
Answer: "Login verifies credentials against MongoDB and returns a JWT. The controller uses bcrypt to compare passwords [backend-main/controllers/userController.js:72-75], then signs a JWT with the user's ID [backend-main/controllers/userController.js:77-80]."

---
Now answer the user's question using the context below.
`;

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

      if (!chunkMap.has(key)) {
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

async function answerQuestion({ repoId, question, store, mode = "qa", stackTrace }) {
  console.log("[answerQuestion] Starting");
  const cfg = loadConfig();

  // Retrieve context
  console.log("[answerQuestion] Retrieving context...");
  const { retrieve } = require("./retriever");
  const { chunks, debug } = await retrieve({ repoId, question, store });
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
      console.log("[answerQuestion] Debug mode - building contextText");
      const { stacktrace } = require("./stacktrace");
      const frames = stackTrace ? stacktrace.parseStack(stackTrace) : [];
      const mapped = frames.map(f => ({ ...f, mapped: false })); // Will be mapped in retriever if needed
      console.log("[answerQuestion] Building contextText from chunks");
      const contextText = chunks.map(c => `// ${c.path}:${c.start_line}-${c.end_line}\n${escapeTemplateLiteral(c.prompt_text || c.text || "")}`).join("\n\n");
      console.log("[answerQuestion] contextText built, length:", contextText.length);
      prompt = `You are a senior engineer debugging a code error.\n\nSTACK TRACE:\n${stackTrace || "(none provided)"}\n\nCONTEXT:\n${contextText}\n\nOUTPUT FORMAT (exactly these sections):\n1. Symptom\n2. Root cause\n3. Exact location (path:start-end)\n4. Why it happens\n5. Fix (unified diff)\n6. How to verify (commands)\n7. Confidence (high|medium|low) and what would raise it\n\nCite lines as [path:start-end]. Only cite lines that appear in context.`;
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
        chunks: chunks  // Pass chunks for local fallback
      }
    )) {
      fullAnswer += token;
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