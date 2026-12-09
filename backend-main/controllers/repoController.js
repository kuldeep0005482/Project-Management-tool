const mongoose = require("mongoose");
const Repository = require("../models/repoModel");
const User = require("../models/userModel");
const Issue = require("../models/issueModel");
const { z } = require("zod");

const createRepositorySchema = z.object({
  owner: z.string().regex(/^[a-f0-9]{24}$/),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  visibility: z.boolean().optional(),
  sourceUrl: z.string().url().regex(/^https:\/\/github\.com\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+(\.git)?\/?$/).optional(),
});

const updateRepositorySchema = z.object({
  description: z.string().max(500).optional(),
  content: z.string().optional(),
  sourceUrl: z.string().url().regex(/^https:\/\/github\.com\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+(\.git)?\/?$/).optional(),
}).refine(data => Object.keys(data).length > 0, {
  message: "At least one field must be provided",
});

async function createRepository(req, res) {
  const parseResult = createRepositorySchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: parseResult.error.flatten().fieldErrors,
      },
    });
  }

  const { owner, name, description, visibility, sourceUrl } = parseResult.data;

  try {
    if (!mongoose.Types.ObjectId.isValid(owner)) {
      return res.status(400).json({ error: { code: "INVALID_USER_ID", message: "Invalid User ID" } });
    }

    const user = await User.findById(owner);
    if (!user) {
      return res.status(404).json({ error: { code: "USER_NOT_FOUND", message: "User not found" } });
    }

    // Only owner can create repos for themselves (or admin)
    if (owner !== req.userId) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot create repository for another user" } });
    }

    const newRepository = new Repository({
      name,
      description: description || "",
      visibility: visibility ?? true, // default to public
      owner,
      sourceUrl: sourceUrl || "",
      content: [],
      issues: [],
    });

    const result = await newRepository.save();

    // Add repo to user's repositories
    user.repositories.push(result._id);
    await user.save();

    res.status(201).json({
      message: "Repository created!",
      repositoryID: result._id,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: { code: "DUPLICATE", message: "Repository name already exists" } });
    }
    console.error("Error during repository creation:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function getAllRepositories(req, res) {
  try {
    const repositories = await Repository.find({ visibility: true })
      .populate("owner", "username")
      .populate("issues")
      .sort({ updatedAt: -1 });

    res.json(repositories);
  } catch (err) {
    console.error("Error during fetching repositories:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function fetchRepositoryById(req, res) {
  const { id } = req.params;

  try {
    const repository = await Repository.findById(id)
      .populate("owner", "username")
      .populate("issues");

    if (!repository) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repository.owner._id.toString() === req.userId;
    if (!isOwner && repository.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Private repository" } });
    }

    res.json(repository);
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid repository ID" } });
    }
    console.error("Error during fetching repository:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function fetchRepositoryByName(req, res) {
  const { name } = req.params;

  try {
    const repository = await Repository.findOne({ name })
      .populate("owner", "username")
      .populate("issues");

    if (!repository) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repository.owner._id.toString() === req.userId;
    if (!isOwner && repository.visibility === false) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Private repository" } });
    }

    res.json(repository);
  } catch (err) {
    console.error("Error during fetching repository:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function fetchRepositoriesForCurrentUser(req, res) {
  const { userID } = req.params;

  try {
    const repositories = await Repository.find({ owner: userID });

    res.json({ repositories });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_USER_ID", message: "Invalid user ID" } });
    }
    console.error("Error during fetching user repositories:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function updateRepositoryById(req, res) {
  const { id } = req.params;

  const parseResult = updateRepositorySchema.safeParse(req.body);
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
    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repository.owner.toString() === req.userId;
    if (!isOwner) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Only owner can update repository" } });
    }

    const { content, description, sourceUrl } = parseResult.data;
    if (content !== undefined) repository.content = content;
    if (description !== undefined) repository.description = description;
    if (sourceUrl !== undefined) repository.sourceUrl = sourceUrl;

    const updatedRepository = await repository.save();

    res.json({
      message: "Repository updated successfully!",
      repository: updatedRepository,
    });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid repository ID" } });
    }
    if (err.code === 11000) {
      return res.status(409).json({ error: { code: "DUPLICATE", message: "Repository name already exists" } });
    }
    console.error("Error during updating repository:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function toggleVisibilityById(req, res) {
  const { id } = req.params;

  try {
    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Repository not found" } });
    }

    const isOwner = repository.owner.toString() === req.userId;
    if (!isOwner) {
      return res.status(403).json({ error: { code: "FORBIDDEN", message: "Only owner can toggle visibility" } });
    }

    repository.visibility = !repository.visibility;

    const updatedRepository = await repository.save();

    res.json({
      message: "Repository visibility toggled successfully!",
      repository: updatedRepository,
    });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid repository ID" } });
    }
    console.error("Error during toggling visibility:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function deleteRepositoryById(req, res) {
  const { id } = req.params;

  try {
    const repository = await Repository.findByIdAndDelete(id);
    if (!repository) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Repository not found" } });
    }

    // Remove from user's repositories
    await User.findByIdAndUpdate(repository.owner, { $pull: { repositories: repository._id } });

    // Delete associated issues
    await Issue.deleteMany({ repository: repository._id });

    res.json({ message: "Repository deleted successfully!" });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid repository ID" } });
    }
    console.error("Error during deleting repository:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function starRepository(req, res) {
  const { id } = req.params;

  try {
    const repository = await Repository.findById(id);
    if (!repository) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Repository not found" } });
    }

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ error: { code: "USER_NOT_FOUND", message: "User not found" } });
    }

    const isStarred = user.starRepos.some(repoId => repoId.toString() === id);
    if (isStarred) {
      user.starRepos = user.starRepos.filter(repoId => repoId.toString() !== id);
    } else {
      user.starRepos.push(repository._id);
    }

    await user.save();

    res.json({ message: isStarred ? "Repository unstarred" : "Repository starred", starred: !isStarred });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid repository ID" } });
    }
    console.error("Error during starring repository:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function getStarredRepositories(req, res) {
  const { userId } = req.params;

  try {
    const user = await User.findById(userId).populate({
      path: "starRepos",
      populate: { path: "owner", select: "username" },
    });

    if (!user) {
      return res.status(404).json({ error: { code: "USER_NOT_FOUND", message: "User not found" } });
    }

    res.json({ repositories: user.starRepos || [] });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_USER_ID", message: "Invalid user ID" } });
    }
    console.error("Error during fetching starred repositories:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function followUser(req, res) {
  const { id } = req.params;

  try {
    if (id === req.userId) {
      return res.status(400).json({ error: { code: "SELF_FOLLOW", message: "Cannot follow yourself" } });
    }

    const targetUser = await User.findById(id);
    if (!targetUser) {
      return res.status(404).json({ error: { code: "USER_NOT_FOUND", message: "User not found" } });
    }

    const currentUser = await User.findById(req.userId);
    const isFollowing = currentUser.followedUsers.some(uId => uId.toString() === id);

    if (isFollowing) {
      currentUser.followedUsers = currentUser.followedUsers.filter(uId => uId.toString() !== id);
      targetUser.followedUsers = targetUser.followedUsers.filter(uId => uId.toString() !== req.userId);
    } else {
      currentUser.followedUsers.push(targetUser._id);
      targetUser.followedUsers.push(currentUser._id);
    }

    await currentUser.save();
    await targetUser.save();

    res.json({
      message: isFollowing ? "Unfollowed user" : "Followed user",
      following: !isFollowing,
      followersCount: targetUser.followedUsers.length,
      followingCount: currentUser.followedUsers.length,
    });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_ID", message: "Invalid user ID" } });
    }
    console.error("Error during follow:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function getUserActivity(req, res) {
  const { userId } = req.params;

  try {
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ error: { code: "USER_NOT_FOUND", message: "User not found" } });
    }

    // Get all repos owned by user
    const repos = await Repository.find({ owner: userId }).select("createdAt updatedAt");
    const repoIds = repos.map(r => r._id);

    // Get all issues created by user (via repos)
    const issues = await Issue.find({ repository: { $in: repoIds } }).select("createdAt updatedAt");

    // Aggregate activity by date
    const activityMap = new Map();

    function addActivity(date) {
      const day = date.toISOString().split("T")[0];
      activityMap.set(day, (activityMap.get(day) || 0) + 1);
    }

    repos.forEach(r => addActivity(r.createdAt));
    repos.forEach(r => addActivity(r.updatedAt));
    issues.forEach(i => addActivity(i.createdAt));
    issues.forEach(i => addActivity(i.updatedAt));

    const activity = Array.from(activityMap.entries()).map(([date, count]) => ({ date, count }));

    res.json({ activity });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: { code: "INVALID_USER_ID", message: "Invalid user ID" } });
    }
    console.error("Error during fetching user activity:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

async function searchRepositories(req, res) {
  const { q, page = 1, limit = 20 } = req.query;

  if (!q || q.trim().length === 0) {
    return res.status(400).json({ error: { code: "MISSING_QUERY", message: "Search query is required" } });
  }

  try {
    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10)));
    const skip = (pageNum - 1) * limitNum;

    const searchRegex = new RegExp(q.trim(), "i");

    const [repositories, total] = await Promise.all([
      Repository.find({
        visibility: true,
        $or: [
          { name: searchRegex },
          { description: searchRegex },
        ],
      })
        .populate("owner", "username")
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Repository.countDocuments({
        visibility: true,
        $or: [
          { name: searchRegex },
          { description: searchRegex },
        ],
      }),
    ]);

    res.json({
      repositories,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    console.error("Error during repository search:", err.message);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Server error" } });
  }
}

module.exports = {
  createRepository,
  getAllRepositories,
  fetchRepositoryById,
  fetchRepositoryByName,
  fetchRepositoriesForCurrentUser,
  updateRepositoryById,
  toggleVisibilityById,
  deleteRepositoryById,
  starRepository,
  getStarredRepositories,
  followUser,
  getUserActivity,
  searchRepositories,
};