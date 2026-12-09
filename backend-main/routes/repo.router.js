const express = require("express");
const repoController = require("../controllers/repoController");
const { authMiddleware } = require("../middleware/authMiddleware");
const { requireRepoAccess, requireRepoOwner } = require("../middleware/authorizeMiddleware");

const repoRouter = express.Router();

// Public routes (no auth required)
repoRouter.get("/repo/all", repoController.getAllRepositories);
repoRouter.get("/repo/search", repoController.searchRepositories);
repoRouter.get("/repo/name/:name", repoController.fetchRepositoryByName);

// Protected routes
repoRouter.use(authMiddleware);

repoRouter.post("/repo/create", repoController.createRepository);
repoRouter.get("/repo/user/:userID", repoController.fetchRepositoriesForCurrentUser);
repoRouter.get("/repo/:id", repoController.fetchRepositoryById);
repoRouter.put("/repo/update/:id", requireRepoOwner, repoController.updateRepositoryById);
repoRouter.patch("/repo/toggle/:id", requireRepoOwner, repoController.toggleVisibilityById);
repoRouter.delete("/repo/delete/:id", requireRepoOwner, repoController.deleteRepositoryById);
repoRouter.post("/repo/:id/star", repoController.starRepository);
repoRouter.get("/user/:id/starred", repoController.getStarredRepositories);
repoRouter.post("/user/:id/follow", repoController.followUser);
repoRouter.get("/user/:id/activity", repoController.getUserActivity);

module.exports = repoRouter;