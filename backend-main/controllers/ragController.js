// controllers/ragController.js - RAG API endpoints
const { createSource } = require("../rag/sources");
const { indexRepo, reindexRepo } = require("../rag/indexer");
const { answerQuestion } = require("../rag/answer");
const { createStore } = require("../rag/store");

const jobStatus = new Map(); // In-memory job tracking

async function startIndex(req, res) {
  const { repoId, sourceUrl } = req.body;
  if (!repoId || !sourceUrl) {
    return res.status(400).json({ error: "repoId and sourceUrl are required" });
  }
  if (!repoId.match(/^[a-zA-Z0-9_-]+$/)) {
    return res.status(400).json({ error: "repoId must be alphanumeric with underscores/hyphens" });
  }

  const source = createSource(repoId, sourceUrl);
  const jobId = `${repoId}-${Date.now()}`;
  jobStatus.set(jobId, { status: "running", progress: 0, startedAt: Date.now() });

  // Run indexing in background
  indexRepo({
    repoId,
    source,
    progressCallback: (p) => {
      jobStatus.set(jobId, {
        status: "running",
        progress: p.filesTotal ? Math.round((p.filesDone / p.filesTotal) * 100) : 0,
        filesDone: p.filesDone,
        filesTotal: p.filesTotal,
        chunksIndexed: p.chunksIndexed,
      });
    },
  })
    .then(result => {
      jobStatus.set(jobId, { status: "completed", progress: 100, result, completedAt: Date.now() });
    })
    .catch(err => {
      jobStatus.set(jobId, { status: "failed", progress: 0, error: err.message, failedAt: Date.now() });
    });

  res.json({ jobId, status: "started" });
}

async function getIndexStatus(req, res) {
  const { jobId } = req.params;
  const job = jobStatus.get(jobId);
  if (!job) return res.status(404).json({ error: "Job not found" });
  res.json(job);
}

async function askRepo(req, res) {
  const { repoId, question, mode = "qa", stackTrace } = req.body;
  if (!repoId || !question) {
    return res.status(400).json({ error: "repoId and question are required" });
  }

  // Verify user owns/has access to repo (simplified - check if repo exists)
  const store = await createStore(repoId);
  try {
    await store.getMeta("indexedAt");
  } catch {
    return res.status(404).json({ error: "Repository not indexed" });
  }

  if (mode === "debug" && !stackTrace) {
    return res.status(400).json({ error: "stackTrace required for debug mode" });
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

  const onProgress = (p) => send("progress", p);

  try {
    const result = await answerQuestion({
      repoId,
      question,
      store: await createStore(repoId),
      mode,
      stackTrace,
      progressCallback: onProgress,
    });

    send("citations", result.citations);
    send("done", { answer: result.answer, unverified: result.unverified, issues: result.issues, debug: result.debug });
  } catch (err) {
    send("error", { message: err.message });
  } finally {
    res.end();
  }
}

async function generateDocs(req, res) {
  const { repoId, kind } = req.body;
  if (!repoId || !kind) {
    return res.status(400).json({ error: "repoId and kind are required" });
  }
  // TODO: Implement in Phase 4
  res.status(501).json({ error: "Not implemented yet" });
}

module.exports = {
  startIndex,
  getIndexStatus,
  askRepo,
  generateDocs,
};