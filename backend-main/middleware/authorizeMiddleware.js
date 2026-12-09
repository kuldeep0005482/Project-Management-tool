// middleware/authorizeMiddleware.js - authorization helpers
const Repository = require("../models/repoModel");

async function requireRepoOwner(req, res, next) {
  try {
    const repoId = req.params.id || req.params.repoId || req.body.repoId;
    if (!repoId) {
      return res.status(400).json({ error: { code: "MISSING_REPO_ID", message: "Repository ID is required" } });
    }

    const repo = await Repository.findById(repoId).select("owner visibility").lean();
    if (!repo) {
      return res.status(404).json({ error: { code: "REPO_NOT_FOUND", message: "Repository not found" } });
    }

    // Owner always has access
    if (repo.owner.toString() === req.userId) {
      req.repo = repo;
      return next();
    }

    // For private repos, only owner has access
    if (repo.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Private repository - access denied" } });
    }

    // Public repo - allow read access for authenticated users
    req.repo = repo;
    next();
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_REPO_ID", message: "Invalid repository ID" } });
    }
    console.error("requireRepoOwner error:", err);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Authorization check failed" } });
  }
}

function requireSelf(req, res, next) {
  const targetId = req.params.id;
  if (targetId !== req.userId) {
    return res.status(403).json({ error: { code: "FORBIDDEN", message: "You can only access your own resource" } });
  }
  next();
}

function requireRepoAccess(allowPublicRead = true) {
  return async (req, res, next) => {
    try {
      const repoId = req.params.repoId || req.params.id || req.body.repoId;
      if (!repoId) {
        return res.status(400).json({ error: { code: "MISSING_REPO_ID", message: "Repository ID is required" } });
      }

      const repo = await Repository.findById(repoId).select("owner visibility").lean();
      if (!repo) {
        return res.status(404).json({ error: { code: "REPO_NOT_FOUND", message: "Repository not found" } });
      }

      const isOwner = repo.owner.toString() === req.userId;
      const isPublic = repo.visibility === true;

      if (isOwner) {
        req.repo = repo;
        req.isOwner = true;
        return next();
      }

      if (allowPublicRead && isPublic && ["GET"].includes(req.method)) {
        req.repo = repo;
        req.isOwner = false;
        return next();
      }

      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Access denied to this repository" } });
    } catch (err) {
      if (err.name === "CastError") {
        return res.status(400).json({ error: { code: "INVALID_REPO_ID", message: "Invalid repository ID" } });
      }
      console.error("requireRepoAccess error:", err);
      res.status(500).json({ error: { code: "SERVER_ERROR", message: "Authorization check failed" } });
    }
  };
}

module.exports = {
  requireRepoOwner,
  requireSelf,
  requireRepoAccess,
};