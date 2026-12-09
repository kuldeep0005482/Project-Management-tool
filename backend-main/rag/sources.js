// rag/sources.js - GitSource and LocalSource for fetching repository content
const { execFile } = require("child_process");
const fs = require("fs").promises;
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const { loadConfig } = require("./config");

const GITHUB_URL_REGEX = /^https:\/\/github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)(?:\.git)?\/?$/;

function validateGitHubUrl(url) {
  const match = url.match(GITHUB_URL_REGEX);
  if (!match) throw new Error("Invalid GitHub URL format. Expected: https://github.com/<owner>/<repo>");
  return { owner: match[1], repo: match[2] };
}

async function execGit(args, cwd, timeout = 60000) {
  return new Promise((resolve, reject) => {
    const proc = execFile("git", args, { cwd, timeout, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        if (err.killed && err.signal === "SIGTERM") {
          return reject(new Error("Git command timed out"));
        }
        return reject(new Error(`Git failed: ${stderr || err.message}`));
      }
      resolve(stdout.trim());
    });
  });
}

class GitSource {
  constructor(repoId, githubUrl) {
    this.repoId = repoId;
    this.githubUrl = githubUrl;
    const cfg = loadConfig();
    this.workDir = path.join(cfg.ragDataDir, "work", repoId);
  }

  async prepare() {
    await fs.mkdir(this.workDir, { recursive: true });
    const { owner, repo } = validateGitHubUrl(this.githubUrl);
    const repoPath = path.join(this.workDir, repo);

    try {
      await fs.access(repoPath);
      // Repo exists, fetch latest
      await execGit(["fetch", "origin", "--depth=1"], repoPath);
      await execGit(["reset", "--hard", "origin/HEAD"], repoPath);
    } catch {
      // Fresh clone
      await execGit(["clone", "--depth", "1", this.githubUrl, repoPath], this.workDir);
    }

    const commitSha = await execGit(["rev-parse", "HEAD"], repoPath);
    this.repoPath = repoPath;
    this.commitSha = commitSha;
    return { path: repoPath, commitSha };
  }

  async cleanup() {
    // Optionally remove work dir after indexing
    // await fs.rm(this.workDir, { recursive: true, force: true });
  }
}

class LocalSource {
  constructor(localPath) {
    this.localPath = path.resolve(localPath);
  }

  async prepare() {
    try {
      await fs.access(this.localPath);
    } catch {
      throw new Error(`Local path does not exist: ${this.localPath}`);
    }
    this.repoPath = this.localPath;
    // Try to get commit SHA if it's a git repo
    try {
      this.commitSha = await execGit(["rev-parse", "HEAD"], this.localPath);
    } catch {
      this.commitSha = "local-" + Date.now();
    }
    return { path: this.localPath, commitSha: this.commitSha };
  }

  async cleanup() {
    // No cleanup needed for local source
  }
}

function createSource(repoId, sourceUrl) {
  if (GITHUB_URL_REGEX.test(sourceUrl)) {
    return new GitSource(repoId, sourceUrl);
  }
  return new LocalSource(sourceUrl);
}

module.exports = { GitSource, LocalSource, createSource, validateGitHubUrl };