// routes/rag.router.js - RAG API routes
const express = require("express");
const { authMiddleware } = require("../middleware/authMiddleware");
const ragController = require("../controllers/ragController");

const ragRouter = express.Router();

// All routes require authentication
ragRouter.use(authMiddleware);

ragRouter.post("/rag/index", ragController.startIndex);
ragRouter.get("/rag/index/:repoId", ragController.getIndexStatus);
ragRouter.post("/rag/reindex", ragController.reindexRepo);
ragRouter.delete("/rag/index/:repoId", ragController.deleteIndex);
ragRouter.post("/rag/ask", ragController.askRepo);
ragRouter.post("/rag/docs", ragController.generateDocs);
ragRouter.get("/rag/files/:repoId", ragController.getFiles);
ragRouter.get("/rag/file", ragController.getFile);
ragRouter.get("/rag/health", ragController.ragHealth);

module.exports = ragRouter;