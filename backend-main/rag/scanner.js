// rag/scanner.js - walks directory, honors .gitignore, filters files
const fs = require("fs").promises;
const path = require("path");
const crypto = require("crypto");
const ignore = require("ignore");

const ALLOWED_EXTENSIONS = new Set([
  ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs",
  ".json", ".md", ".yml", ".yaml", ".css", ".html",
  ".py", ".rb", ".go", ".java", ".cpp", ".c", ".h",
  ".rs", ".php", ".swift", ".kt", ".scala", ".clj",
  ".sh", ".bash", ".zsh", ".fish", ".ps1",
  ".dockerfile", ".gitignore", ".env.example",
]);

const DENY_DIRS = new Set([
  "node_modules", ".git", "dist", "build", "coverage",
  ".rag", ".next", ".nuxt", ".cache", "target",
  "vendor", "bower_components", "jspm_packages",
  "__pycache__", ".pytest_cache", ".mypy_cache",
  ".tox", ".venv", "venv", "env", ".env",
  ".apnaGit", ".apnaGitRemote",
]);

const DENY_FILES = new Set([
  "package-lock.json", "yarn.lock", "pnpm-lock.yaml",
  "bun.lockb", "composer.lock", "Gemfile.lock",
  "Cargo.lock", "go.sum", "pom.xml", "gradle.lockfile",
]);

const DENY_PATTERNS = [
  "*.map", "*.min.js", "*.min.css", "*.svg", "*.png", "*.jpg", "*.jpeg",
  "*.gif", "*.webp", "*.ico", "*.woff", "*.woff2", "*.ttf", "*.eot",
  "*.pdf", "*.zip", "*.tar", "*.gz", "*.rar", "*.7z",
  "*.DS_Store", "*.env*", "*.log", "*.sqlite", "*.db",
];

function createIgnoreFilter() {
  const ig = ignore();
  // Add deny dirs
  for (const dir of DENY_DIRS) {
    ig.add(dir);
    ig.add(`${dir}/**`);
  }
  // Add deny patterns
  for (const pattern of DENY_PATTERNS) {
    ig.add(pattern);
  }
  return ig;
}

function isAllowedExtension(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext);
}

function isDeniedFile(fileName) {
  if (DENY_FILES.has(fileName)) return true;
  for (const pattern of DENY_PATTERNS) {
    if (pattern.startsWith("*.")) {
      const ext = pattern.slice(1);
      if (fileName.endsWith(ext)) return true;
    }
  }
  return false;
}

async function readGitignore(dir) {
  const gitignorePath = path.join(dir, ".gitignore");
  try {
    const content = await fs.readFile(gitignorePath, "utf8");
    return content;
  } catch {
    return "";
  }
}

async function scanDirectory(rootDir, { maxFileBytes } = {}) {
  const ig = createIgnoreFilter();
  const rootGitignore = await readGitignore(rootDir);
  if (rootGitignore) ig.add(rootGitignore);

  const results = [];
  let totalBytes = 0;

  async function walk(dir, relBase = "") {
    const entries = await fs.readdir(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relPath = path.join(relBase, entry.name).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        if (ig.ignores(relPath + "/")) continue;
        if (DENY_DIRS.has(entry.name)) continue;
        await walk(fullPath, relPath);
      } else if (entry.isFile()) {
        if (isDeniedFile(entry.name)) continue;
        if (!isAllowedExtension(entry.name)) continue;
        if (ig.ignores(relPath)) continue;

        try {
          const stats = await fs.stat(fullPath);
          if (stats.size > maxFileBytes) {
            console.warn(`Skipping large file: ${relPath} (${stats.size} bytes > ${maxFileBytes})`);
            continue;
          }
          if (stats.size === 0) continue;

          const content = await fs.readFile(fullPath, "utf8");
          const hash = crypto.createHash("sha256").update(content).digest("hex");
          const lineCount = content.split("\n").length;

          results.push({
            path: relPath,
            content,
            hash,
            lineCount,
            size: stats.size,
          });
          totalBytes += stats.size;
        } catch (err) {
          console.warn(`Failed to read ${relPath}: ${err.message}`);
        }
      }
    }
  }

  await walk(rootDir);

  console.log(`Scanned ${results.length} files (${Math.round(totalBytes / 1024)} KB total)`);
  return results;
}

module.exports = { scanDirectory, isAllowedExtension, DENY_DIRS, DENY_FILES, DENY_PATTERNS };