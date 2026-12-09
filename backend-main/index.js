const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const mongoose = require("mongoose");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const mainRouter = require("./routes/main.router");

const yargs = require("yargs");
const { hideBin } = require("yargs/helpers");

const { initRepo } = require("./controllers/init");
const { addRepo } = require("./controllers/add");
const { commitRepo } = require("./controllers/commit");
const { pushRepo } = require("./controllers/push");
const { pullRepo } = require("./controllers/pull");
const { revertRepo } = require("./controllers/revert");

dotenv.config();

yargs(hideBin(process.argv))
  .command("start", "Starts a new server", {}, startServer)
  .command("init", "Initialise a new repository", {}, initRepo)
  .command(
    "add <file>",
    "Add a file to the repository",
    (yargs) => {
      yargs.positional("file", {
        describe: "File to add to the staging area",
        type: "string",
      });
    },
    (argv) => {
      addRepo(argv.file);
    }
  )
  .command(
    "commit <message>",
    "Commit the staged files",
    (yargs) => {
      yargs.positional("message", {
        describe: "Commit message",
        type: "string",
      });
    },
    (argv) => {
      commitRepo(argv.message);
    }
  )
  .command("push", "Push commits to S3", {}, pushRepo)
  .command("pull", "Pull commits from S3", {}, pullRepo)
  .command(
    "revert <commitID>",
    "Revert to a specific commit",
    (yargs) => {
      yargs.positional("commitID", {
        describe: "Commit ID to revert to",
        type: "string",
      });
    },
    (argv) => {
      revertRepo(argv.commitID);
    }
  )
  .command("log", "Show commit history", {}, () => {
    console.log("Log command not yet implemented");
  })
  .command("status", "Show repository status", {}, () => {
    console.log("Status command not yet implemented");
  })
  .demandCommand(1, "You need at least one command")
  .help().argv;

function startServer() {
  const app = express();
  const port = process.env.PORT || 3002;

  // Security middleware
  app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }));

  // CORS configuration
  const corsOrigin = process.env.CORS_ORIGIN || "http://localhost:5173";
  app.use(cors({
    origin: corsOrigin.split(",").map(o => o.trim()),
    credentials: true,
  }));

  // Rate limiting
  const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: { error: { code: "RATE_LIMITED", message: "Too many requests, please try again later" } },
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use(globalLimiter);

  // Stricter rate limiting for auth endpoints
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { error: { code: "RATE_LIMITED", message: "Too many authentication attempts, please try again later" } },
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Stricter rate limiting for RAG endpoints
  const ragLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 20,
    message: { error: { code: "RATE_LIMITED", message: "Too many RAG requests, please try again later" } },
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  const mongoURI = process.env.MONGODB_URI;

  mongoose
    .connect(mongoURI)
    .then(() => console.log("MongoDB connected!"))
    .catch((err) => console.error("Unable to connect:", err));

  // Health check endpoint (no rate limiting)
  app.get("/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // Apply auth limiter to auth routes
  app.use("/signup", authLimiter);
  app.use("/login", authLimiter);

  // Apply RAG limiter to RAG routes
  app.use("/rag", ragLimiter);

  app.use("/", mainRouter);

  // Global error handler
  app.use((err, req, res, next) => {
    console.error("Unhandled error:", err);
    res.status(500).json({ error: { code: "SERVER_ERROR", message: "Internal server error" } });
  });

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Endpoint not found" } });
  });

  app.listen(port, () => {
    console.log(`Server is running on PORT ${port}`);
  });
}