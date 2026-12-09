// rag/stacktrace.js - parses stack traces and maps to repo paths
const path = require("path");

function parseStack(text) {
  if (!text) return [];

  const frames = [];
  const lines = text.split("\n");

  // Node.js stack trace formats:
  // at functionName (file.js:line:col)
  // at file.js:line:col
  // at Object.<anonymous> (file.js:line:col)
  const patterns = [
    /at\s+(.+?)\s+\((.*?):(\d+):(\d+)\)/,           // at fn (file:line:col)
    /at\s+(.+?)\s+\((.*?):(\d+)\)/,                   // at fn (file:line)
    /at\s+(.*?):(\d+):(\d+)/,                         // at file:line:col
    /at\s+(.*?):(\d+)/,                               // at file:line
    /^\s*(.*?):(\d+):(\d+)/,                          // file:line:col (no "at")
  ];

  for (const line of lines) {
    for (const pattern of patterns) {
      const match = line.match(pattern);
      if (match) {
        let fn, file, lineNum, col;
        if (match.length === 5) {
          // at fn (file:line:col)
          [, fn, file, lineNum, col] = match;
        } else if (match.length === 4) {
          if (match[1].includes(":")) {
            // at file:line:col
            [, file, lineNum, col] = match;
            fn = "";
          } else {
            // at fn (file:line)
            [, fn, file, lineNum] = match;
            col = 0;
          }
        } else if (match.length === 3) {
          // at file:line
          [, file, lineNum] = match;
          fn = "";
          col = 0;
        }

        if (file && lineNum) {
          frames.push({
            fn: fn || "(anonymous)",
            file: file.trim(),
            line: parseInt(lineNum, 10),
            col: col ? parseInt(col, 10) : 0,
          });
        }
        break;
      }
    }
  }

  return frames;
}

function mapToRepo(frames, indexedPaths) {
  if (!indexedPaths || indexedPaths.length === 0) return frames.map(f => ({ ...f, mapped: false }));

  const normalizedIndexed = indexedPaths.map(p => p.replace(/\\/g, "/"));

  return frames.map(frame => {
    let mapped = false;
    let repoPath = frame.file;

    // Skip node_modules and node: internals
    if (frame.file.includes("node_modules") || frame.file.startsWith("node:")) {
      return { ...frame, mapped: false };
    }

    // Try exact match first
    if (normalizedIndexed.includes(frame.file)) {
      mapped = true;
      repoPath = frame.file;
    } else {
      // Try longest suffix match
      const fileParts = frame.file.split(/[\\/]/);
      for (let i = 1; i <= fileParts.length; i++) {
        const suffix = fileParts.slice(-i).join("/");
        if (normalizedIndexed.includes(suffix)) {
          mapped = true;
          repoPath = suffix;
          break;
        }
      }
    }

    return { ...frame, mapped, repoPath };
  });
}

module.exports = { parseStack, mapToRepo };