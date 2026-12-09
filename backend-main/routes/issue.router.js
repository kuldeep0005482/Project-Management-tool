const express = require("express");
const issueController = require("../controllers/issueController");
const { authMiddleware } = require("../middleware/authMiddleware");
const { requireRepoAccess } = require("../middleware/authorizeMiddleware");

const issueRouter = express.Router();

// All routes require authentication
issueRouter.use(authMiddleware);

issueRouter.post("/issue/create", issueController.createIssue);
issueRouter.put("/issue/update/:id", issueController.updateIssueById);
issueRouter.delete("/issue/delete/:id", issueController.deleteIssueById);
issueRouter.get("/repo/:repoId/issues", requireRepoAccess(true), issueController.getIssuesByRepo);
issueRouter.get("/issue/:id", issueController.getIssueById);

module.exports = issueRouter;