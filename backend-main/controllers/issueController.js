const mongoose = require("mongoose");
const Repository = require("../models/repoModel");
const Issue = require("../models/issueModel");
const { z } = require("zod");

const createIssueSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(5000),
  repository: z.string().regex(/^[a-f0-9]{24}$/),
});

const updateIssueSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().min(1).max(5000).optional(),
  status: z.enum(["open", "closed"]).optional(),
}).refine(data => Object.keys(data).length > 0, {
  message: "At least one field must be provided",
});

async function createIssue(req, res) {
  const parseResult = createIssueSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: parseResult.error.flatten().fieldErrors,
      },
    });
  }

  const { title, description, repository } = parseResult.data;

  try {
    const repo = await Repository.findById(repository);
    if (!repo) {
      return res.status(404).json({ error: { code: "REPO_NOT_FOUND", message: "Repository not found" } });
    }

    // Check if user has access to repo (owner or public)
    const isOwner = repo.owner.toString() === req.userId;
    if (!isOwner && repo.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot create issue in private repository" } });
    }

    const issue = new Issue({
      title,
      description,
      repository,
    });

    await issue.save();

    // Add issue to repository
    repo.issues.push(issue._id);
    await repo.save();

    res.status(201).json(issue);
  } catch (err) {
    console.error("Error during issue creation:", err.message);
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_REPO_ID", message: "Invalid repository ID" } });
    }
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function updateIssueById(req, res) {
  const { id } = req.params;

  const parseResult = updateIssueSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: parseResult.error.flatten().fieldErrors,
      },
    });
  }

  try {
    const issue = await Issue.findById(id).populate("repository");
    if (!issue) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Issue not found" } });
    }

    // Check access to repository
    const repo = issue.repository;
    const isOwner = repo.owner.toString() === req.userId;
    if (!isOwner && repo.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot update issue in private repository" } });
    }

    const { title, description, status } = parseResult.data;
    if (title !== undefined) issue.title = title;
    if (description !== undefined) issue.description = description;
    if (status !== undefined) issue.status = status;

    await issue.save();

    res.json(issue);
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid issue ID" } });
    }
    console.error("Error during issue updation:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function deleteIssueById(req, res) {
  const { id } = req.params;

  try {
    const issue = await Issue.findByIdAndDelete(id);

    if (!issue) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Issue not found" } });
    }

    // Also remove from repository
    await Repository.findByIdAndUpdate(issue.repository, { $pull: { issues: issue._id } });

    res.json({ message: "Issue deleted" });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid issue ID" } });
    }
    console.error("Error during issue deletion:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function getIssuesByRepo(req, res) {
  const { repoId } = req.params;
  const { status } = req.query;

  try {
    const repo = await Repository.findById(repoId);
    if (!repo) {
      return res.status(404).json({ error: { code: "REPO_NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repo.owner.toString() === req.userId;
    if (!isOwner && repo.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot access issues in private repository" } });
    }

    const filter = { repository: repoId };
    if (status && ["open", "closed"].includes(status)) {
      filter.status = status;
    }

    const issues = await Issue.find(filter).sort({ createdAt: -1 });
    res.json(issues);
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_REPO_ID", message: "Invalid repository ID" } });
    }
    console.error("Error during issue fetching:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function getIssueById(req, res) {
  const { id } = req.params;

  try {
    const issue = await Issue.findById(id).populate("repository");
    if (!issue) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Issue not found" } });
    }

    const repo = issue.repository;
    const isOwner = repo.owner.toString() === req.userId;
    if (!isOwner && repo.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot access issue in private repository" } });
    }

    res.json(issue);
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid issue ID" } });
    }
    console.error("Error during issue fetching:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

module.exports = {
  createIssue,
  updateIssueById,
  deleteIssueById,
  getIssuesByRepo,
  getIssueById,
};