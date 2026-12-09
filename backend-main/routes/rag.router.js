// routes/rag.router.js - RAG API routes
const express = require("express");
const { authMiddleware } = require("../middleware/authMiddleware");
const ragController = require("../controllers/ragController");

const ragRouter = express.Router();

// All routes require authentication
ragRouter.use(authMiddleware);

ragRouter.post("/rag/index", ragController.startIndex);
ragRouter.get("/rag/index/:jobId", ragController.getIndexStatus);
ragRouter.post("/rag/ask", ragController.askRepo);
ragRouter.post("/rag/docs", ragController.generateDocs);

module.exports = ragRouter;