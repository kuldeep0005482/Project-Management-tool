// rag/chunker.js - chunks code using Babel for JS/TS, heading-based for MD, fallback for others
const fs = require("fs").promises;
const path = require("path");
const { parse } = require("@babel/parser");
const traverse = require("@babel/traverse").default;

const JS_EXTS = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"]);
const MD_EXTS = new Set([".md", ".mdx"]);

const FALLBACK_WINDOW = 60;
const FALLBACK_OVERLAP = 10;

function getLanguage(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (JS_EXTS.has(ext)) return "javascript";
  if (MD_EXTS.has(ext)) return "markdown";
  if (ext === ".py") return "python";
  if (ext === ".json") return "json";
  if ([".yml", ".yaml"].includes(ext)) return "yaml";
  if ([".html", ".htm"].includes(ext)) return "html";
  if ([".css", ".scss", ".sass"].includes(ext)) return "css";
  return "text";
}

function chunkByLines(lines, window = FALLBACK_WINDOW, overlap = FALLBACK_OVERLAP) {
  const chunks = [];
  for (let i = 0; i < lines.length; i += window - overlap) {
    const end = Math.min(i + window, lines.length);
    if (end - i < 5) break; // skip tiny chunks
    chunks.push({
      startLine: i + 1,
      endLine: end,
      content: lines.slice(i, end).join("\n"),
    });
    if (end === lines.length) break;
  }
  return chunks;
}

function chunkMarkdown(content) {
  const lines = content.split("\n");
  const chunks = [];
  let currentChunk = { startLine: 1, endLine: 1, content: "", heading: "" };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);

    if (headingMatch && currentChunk.content.trim()) {
      // Save previous chunk
      chunks.push({
        startLine: currentChunk.startLine,
        endLine: i,
        content: currentChunk.content.trim(),
        symbol: currentChunk.heading || "(root)",
      });
      currentChunk = {
        startLine: i + 1,
        endLine: i + 1,
        content: line + "\n",
        heading: line.trim(),
      };
    } else {
      currentChunk.endLine = i + 1;
      currentChunk.content += line + "\n";
    }
  }

  if (currentChunk.content.trim()) {
    chunks.push({
      startLine: currentChunk.startLine,
      endLine: currentChunk.endLine,
      content: currentChunk.content.trim(),
      symbol: currentChunk.heading || "(root)",
    });
  }

  return chunks;
}

function extractSymbolFromNode(node) {
  if (node.id?.name) return node.id.name;
  if (node.key?.name) return node.key.name;
  if (node.declarations?.[0]?.id?.name) return node.declarations[0].id.name;
  return "anonymous";
}

function chunkJavaScript(content, filePath) {
  let ast;
  try {
    const isTS = filePath.endsWith(".ts") || filePath.endsWith(".tsx");
    ast = parse(content, {
      sourceType: "module",
      plugins: ["jsx", isTS ? "typescript" : null, "classProperties", "optionalChaining", "nullishCoalescingOperator"].filter(Boolean),
      errorRecovery: true,
    });
  } catch (err) {
    console.warn(`Babel parse failed for ${filePath}, using fallback: ${err.message}`);
    return null;
  }

  const chunks = [];
  const lines = content.split("\n");

  traverse(ast, {
    enter(path) {
      const node = path.node;
      let shouldChunk = false;
      let symbol = "";

      // Function declarations
      if (path.isFunctionDeclaration()) {
        shouldChunk = true;
        symbol = extractSymbolFromNode(node);
      }
      // Class declarations
      else if (path.isClassDeclaration()) {
        shouldChunk = true;
        symbol = extractSymbolFromNode(node);
      }
      // Arrow function assignments: const x = () => {}
      else if (path.isVariableDeclarator() && path.get("init").isArrowFunctionExpression()) {
        shouldChunk = true;
        symbol = extractSymbolFromNode(node);
      }
      // Function expressions assigned: module.exports = function() {}
      else if (path.isExpressionStatement() && path.get("expression").isFunctionExpression()) {
        shouldChunk = true;
        symbol = "function-expression";
      }
      // Export default function
      else if (path.isExportDefaultDeclaration() && path.get("declaration").isFunctionDeclaration()) {
        shouldChunk = true;
        symbol = extractSymbolFromNode(path.get("declaration").node) || "default";
      }
      // Export default class
      else if (path.isExportDefaultDeclaration() && path.get("declaration").isClassDeclaration()) {
        shouldChunk = true;
        symbol = extractSymbolFromNode(path.get("declaration").node) || "default";
      }
      // Router patterns: router.get(...), app.use(...)
      else if (path.isCallExpression()) {
        const callee = path.get("callee");
        if (callee.isMemberExpression()) {
          const prop = callee.get("property");
          if (prop.isIdentifier() && ["get", "post", "put", "patch", "delete", "use", "all"].includes(prop.node.name)) {
            shouldChunk = true;
            symbol = `route-${prop.node.name}`;
          }
        }
      }

      if (shouldChunk) {
        const startLine = node.loc?.start?.line || 1;
        const endLine = node.loc?.end?.line || startLine;
        if (endLine >= startLine && endLine - startLine >= 2) {
          chunks.push({
            startLine,
            endLine,
            content: lines.slice(startLine - 1, endLine).join("\n"),
            symbol,
          });
        }
      }
    },
  });

  // Deduplicate overlapping chunks (keep largest)
  chunks.sort((a, b) => a.startLine - b.startLine || b.endLine - a.endLine);
  const deduped = [];
  for (const chunk of chunks) {
    const overlaps = deduped.find(d => d.startLine <= chunk.endLine && chunk.startLine <= d.endLine);
    if (!overlaps) {
      deduped.push(chunk);
    } else if (chunk.endLine - chunk.startLine > overlaps.endLine - overlaps.startLine) {
      const idx = deduped.indexOf(overlaps);
      deduped[idx] = chunk;
    }
  }

  return deduped;
}

async function chunkFile(filePath, content, { maxFileBytes } = {}) {
  const lang = getLanguage(filePath);

  if (JS_EXTS.has(path.extname(filePath).toLowerCase())) {
    const jsChunks = chunkJavaScript(content, filePath);
    if (jsChunks && jsChunks.length > 0) {
      return jsChunks.map(c => ({
        ...c,
        path: filePath,
        lang: "javascript",
        embedText: `// ${filePath}:${c.startLine}-${c.endLine} — ${c.symbol}\n${c.content}`,
        promptText: c.content.split("\n").map((l, i) => `${c.startLine + i}| ${l}`).join("\n"),
      }));
    }
  }

  if (MD_EXTS.has(path.extname(filePath).toLowerCase())) {
    const mdChunks = chunkMarkdown(content);
    return mdChunks.map(c => ({
      ...c,
      path: filePath,
      lang: "markdown",
      embedText: `// ${filePath}:${c.startLine}-${c.endLine} — ${c.symbol}\n${c.content}`,
      promptText: c.content.split("\n").map((l, i) => `${c.startLine + i}| ${l}`).join("\n"),
    }));
  }

  // Fallback for other languages
  const lines = content.split("\n");
  const fallbackChunks = chunkByLines(lines);
  return fallbackChunks.map(c => ({
    ...c,
    path: filePath,
    lang: "text",
    embedText: `// ${filePath}:${c.startLine}-${c.endLine}\n${c.content}`,
    promptText: c.content.split("\n").map((l, i) => `${c.startLine + i}| ${l}`).join("\n"),
  }));
}

module.exports = { chunkFile, chunkJavaScript, chunkMarkdown, getLanguage, FALLBACK_WINDOW, FALLBACK_OVERLAP };