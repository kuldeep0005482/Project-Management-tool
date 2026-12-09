const fs = require("fs").promises;
const path = require("path");

// Local storage configuration - uses a directory in the user's home folder or project folder
const LOCAL_STORAGE_BASE = process.env.LOCAL_STORAGE_PATH || path.join(process.cwd(), ".apnaGitRemote");

async function ensureStorageExists() {
  await fs.mkdir(LOCAL_STORAGE_BASE, { recursive: true });
  await fs.mkdir(path.join(LOCAL_STORAGE_BASE, "commits"), { recursive: true });
}

async function uploadFile(commitDir, fileName, fileContent) {
  await ensureStorageExists();
  const targetDir = path.join(LOCAL_STORAGE_BASE, "commits", commitDir);
  await fs.mkdir(targetDir, { recursive: true });
  const targetPath = path.join(targetDir, fileName);
  await fs.writeFile(targetPath, fileContent);
  console.log(`Stored: commits/${commitDir}/${fileName}`);
}

async function listAllCommits() {
  await ensureStorageExists();
  const commitsPath = path.join(LOCAL_STORAGE_BASE, "commits");
  try {
    const commitDirs = await fs.readdir(commitsPath);
    const objects = [];
    
    for (const commitDir of commitDirs) {
      const commitPath = path.join(commitsPath, commitDir);
      const files = await fs.readdir(commitPath);
      
      for (const file of files) {
        objects.push({
          Key: `commits/${commitDir}/${file}`,
          CommitDir: commitDir,
          FileName: file
        });
      }
    }
    return { Contents: objects };
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { Contents: [] };
    }
    throw err;
  }
}

async function downloadFile(key) {
  // key format: commits/<commitDir>/<fileName>
  const filePath = path.join(LOCAL_STORAGE_BASE, key);
  const content = await fs.readFile(filePath);
  return { Body: content };
}

module.exports = {
  uploadFile,
  listAllCommits,
  downloadFile,
  LOCAL_STORAGE_BASE
};