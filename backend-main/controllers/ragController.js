// controllers/ragController.js - RAG API endpoints
const { createSource } = require("../rag/sources");
const { indexRepo, reindexRepo: reindexRepoFn } = require("../rag/indexer");
const { answerQuestion } = require("../rag/answer");
const { createStore } = require("../rag/store");
const { healthCheck } = require("../rag/nvidiaClient");
const Repository = require("../models/repoModel");
const { z } = require("zod");

const indexSchema = z.object({
  repoId: z.string().regex(/^[a-zA-Z0-9_-]+$/),
});

const askSchema = z.object({
  repoId: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  question: z.string().min(1).max(2000),
  mode: z.enum(["qa", "debug"]).default("qa"),
  stackTrace: z.string().optional(),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string(),
  })).max(6).optional(),
});

const reindexSchema = z.object({
  repoId: z.string().regex(/^[a-zA-Z0-9_-]+$/),
});

const docsSchema = z.object({
  repoId: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  kind: z.enum(["readme", "api"]),
});

async function startIndex(req, res) {
  const parseResult = indexSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: parseResult.error.flatten().fieldErrors,
      },
    });
  }

  const { repoId } = parseResult.data;

  try {
    // Verify repo exists and user has access
    const repo = await Repository.findById(repoId).select("sourceUrl owner visibility").lean();
    if (!repo) {
      return res.status(404).json({ error: { code: "REPO_NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repo.owner.toString() === req.userId;
    if (!isOwner && repo.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot index private repository" } });
    }

    if (!repo.sourceUrl) {
      return res.status(400).json({ error: { code: "NO_SOURCE_URL", message: "Repository has no GitHub source URL configured" } });
    }

    const source = createSource(repoId, repo.sourceUrl);
    const jobId = `${repoId}-${Date.now()}`;

    // Run indexing in background
    indexRepo({
      repoId,
      source,
      progressCallback: (p) => {
        // Progress is sent via SSE in askRepo, here we just log
        console.log(`Indexing progress for ${repoId}:`, p);
      },
    })
      .then(result => {
        console.log(`Indexing completed for ${repoId}:`, result);
      })
      .catch(err => {
        console.error(`Indexing failed for ${repoId}:`, err);
      });

    res.json({ jobId, status: "started" });
  } catch (err) {
    console.error("startIndex error:", err);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Failed to start indexing" } });
  }
}

async function getIndexStatus(req, res) {
  const { repoId } = req.params;

  try {
    const store = await createStore(repoId);
    try {
      const indexedAt = await store.getMeta("indexedAt");
      const commitSha = await store.getMeta("commitSha");
      const filesCount = await store.getMeta("filesCount");
      const chunksCount = await store.getMeta("chunksCount");
      const embedModel = await store.getMeta("embedModel");
      const embedDim = await store.getMeta("embedDim");

      await store.close();

      if (!indexedAt) {
        return res.json({ status: "not_indexed" });
      }

      // Check if stale (compare with current repo commit)
      const repo = await Repository.findById(repoId).select("sourceUrl").lean();
      let isStale = false;
      if (repo?.sourceUrl && commitSha) {
        // Could fetch latest commit from GitHub and compare
        // For now, just report the stored commit
      }

      res.json({
        status: "indexed",
        commitSha,
        indexedAt: parseInt(indexedAt, 10),
        filesCount: parseInt(filesCount || "0", 10),
        chunksCount: parseInt(chunksCount || "0", 10),
        embedModel,
        embedDim,
        isStale,
      });
    } catch (e) {
      await store.close();
      res.json({ status: "not_indexed" });
    }
  } catch (err) {
    console.error("getIndexStatus error:", err);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Failed to get index status" } });
  }
}

async function askRepo(req, res) {
  const parseResult = askSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: parseResult.error.flatten().fieldErrors,
      },
    });
  }

  const { repoId, question, mode, stackTrace, history } = parseResult.data;

  try {
    // Verify repo exists and user has access
    const repo = await Repository.findById(repoId).select("owner visibility").lean();
    if (!repo) {
      return res.status(404).json({ error: { code: "REPO_NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repo.owner.toString() === req.userId;
    if (!isOwner && repo.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot query private repository" } });
    }

    // Check if indexed
    const store = await createStore(repoId);
    try {
      const indexedAt = await store.getMeta("indexedAt");
      await store.close();
      if (!indexedAt) {
        return res.status(404).json({ error: { code: "NOT_INDEXED", message: "Repository not indexed" } });
      }
    } catch (e) {
      await store.close();
      return res.status(404).json({ error: { code: "NOT_INDEXED", message: "Repository not indexed" } });
    }

    if (mode === "debug" && !stackTrace) {
      return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "stackTrace required for debug mode" } });
    }

    // Set up SSE
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    const send = (event, data) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    const onProgress = (p) => {
      if (p.type === "token") {
        send("token", { token: p.token });
      } else {
        send("progress", p);
      }
    };

    try {
      // First, retrieve and send citations
      const { retrieve } = require("./rag/retriever");
      const store2 = await createStore(repoId);
      const { chunks, debug } = await retrieve({ repoId, question, store: store2, progressCallback: onProgress, history });
      await store2.close();

      send("citations", chunks.map(c => ({
        path: c.path,
        start_line: c.start_line,
        end_line: c.end_line,
        symbol: c.symbol,
        lang: c.lang,
      })));

      // Then stream answer
      const result = await answerQuestion({
        repoId,
        question,
        store: await createStore(repoId),
        mode,
        stackTrace,
        history,
        progressCallback: onProgress,
      });

      send("done", { answer: result.answer, unverified: result.unverified, issues: result.issues, debug: result.debug });
    } catch (err) {
      if (err.message === "RAG_NOT_CONFIGURED") {
        send("error", { code: "RAG_NOT_CONFIGURED", message: "RAG is not configured. Please set NVIDIA_API_KEY in environment variables." });
      } else {
        send("error", { message: err.message });
      }
    } finally {
      res.end();
    }
  } catch (err) {
    console.error("askRepo error:", err);
    if (!res.writableEnded) {
      res.status(500).json({ error: { code: "SERVER_ERROR", message: "Failed to process question" } });
    }
  }
}

async function generateDocs(req, res) {
  const parseResult = docsSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: parseResult.error.flatten().fieldErrors,
      },
    });
  }

  const { repoId, kind } = parseResult.data;

  try {
    const repo = await Repository.findById(repoId).select("owner visibility name description").lean();
    if (!repo) {
      return res.status(404).json({ error: { code: "REPO_NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repo.owner.toString() === req.userId;
    if (!isOwner && repo.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot generate docs for private repository" } });
    }

    // TODO: Implement docs generation
    res.status(501).json({ error: { code: "NOT_IMPLEMENTED", message: "Docs generation not yet implemented" } });
  } catch (err) {
    console.error("generateDocs error:", err);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Failed to generate docs" } });
  }
}

async function reindexRepoHandler(req, res) {
  const parseResult = reindexSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: parseResult.error.flatten().fieldErrors,
      },
    });
  }

  const { repoId } = parseResult.data;

  try {
    const repo = await Repository.findById(repoId).select("sourceUrl owner visibility").lean();
    if (!repo) {
      return res.status(404).json({ error: { code: "REPO_NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repo.owner.toString() === req.userId;
    if (!isOwner) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Only owner can reindex repository" } });
    }

    if (!repo.sourceUrl) {
      return res.status(400).json({ error: { code: "NO_SOURCE_URL", message: "Repository has no GitHub source URL configured" } });
    }

    const source = createSource(repoId, repo.sourceUrl);
    await reindexRepoFn({ repoId, source });

    res.json({ message: "Reindex completed" });
  } catch (err) {
    console.error("reindexRepo error:", err);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Failed to reindex repository" } });
  }
}

async function deleteIndex(req, res) {
  const { repoId } = req.params;

  try {
    const repo = await Repository.findById(repoId).select("owner").lean();
    if (!repo) {
      return res.status(404).json({ error: { code: "REPO_NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repo.owner.toString() === req.userId;
    if (!isOwner) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Only owner can delete index" } });
    }

    const store = await createStore(repoId);
    await store.stmts.deleteAllChunks.run();
    await store.stmts.deleteAllFts.run();
    await store.db.prepare("DELETE FROM files").run();
    await store.stmts.vacuum.run();
    await store.close();

    res.json({ message: "Index deleted" });
  } catch (err) {
    console.error("deleteIndex error:", err);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Failed to delete index" } });
  }
}

async function getFiles(req, res) {
  const { repoId } = req.params;

  try {
    const repo = await Repository.findById(repoId).select("owner visibility").lean();
    if (!repo) {
      return res.status(404).json({ error: { code: "REPO_NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repo.owner.toString() === req.userId;
    if (!isOwner && repo.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot access private repository" } });
    }

    const store = await createStore(repoId);
    const files = await store.getAllFiles();
    await store.close();

    res.json({ files: files.map(f => f.path) });
  } catch (err) {
    console.error("getFiles error:", err);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Failed to get files" } });
  }
}

async function getFile(req, res) {
  const { repoId, path, start, end } = req.query;

  try {
    const repo = await Repository.findById(repoId).select("owner visibility").lean();
    if (!repo) {
      return res.status(404).json({ error: { code: "REPO_NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repo.owner.toString() === req.userId;
    if (!isOwner && repo.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot access private repository" } });
    }

    // Sanitize path
    const resolvedPath = path.replace(/\\/g, "/");
    if (resolvedPath.includes("..") || resolvedPath.startsWith("/")) {
      return res.status(400).json({ error: { code: "INVALID_PATH", message: "Invalid file path" } });
    }

    const store = await createStore(repoId);
    const chunks = await store.getChunksByPath(resolvedPath);
    await store.close();

    let filtered = chunks;
    if (start) {
      const startLine = parseInt(start, 10);
      filtered = filtered.filter(c => c.end_line >= startLine);
    }
    if (end) {
      const endLine = parseInt(end, 10);
      filtered = filtered.filter(c => c.start_line <= endLine);
    }

    res.json({ chunks: filtered });
  } catch (err) {
    console.error("getFile error:", err);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Failed to get file" } });
  }
}

async function ragHealth(req, res) {
  try {
    const results = await healthCheck();
    res.json(results);
  } catch (err) {
    console.error("ragHealth error:", err);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Health check failed" } });
  }
}

module.exports = {
  startIndex,
  getIndexStatus,
  askRepo,
  generateDocs,
  reindexRepo: reindexRepoHandler,
  deleteIndex,
  getFiles,
  getFile,
  ragHealth,
};