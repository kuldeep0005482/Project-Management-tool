const fs = require("fs").promises;
const path = require("path");

async function initRepo() {
  const repoPath = path.resolve(process.cwd(), ".apnaGit");
  const commitsPath = path.join(repoPath, "commits");

  try {
    await fs.mkdir(repoPath, { recursive: true });
    await fs.mkdir(commitsPath, { recursive: true });
    await fs.writeFile(
      path.join(repoPath, "config.json"),
      JSON.stringify({ 
        bucket: process.env.S3_BUCKET,
        localStorage: process.env.LOCAL_STORAGE_PATH || path.join(process.cwd(), ".apnaGitRemote")
      })
    );
    console.log("Repository initialised!");
    console.log("Local storage configured at:", process.env.LOCAL_STORAGE_PATH || path.join(process.cwd(), ".apnaGitRemote"));
  } catch (err) {
    console.error("Error initialising repository", err);
  }
}

module.exports = { initRepo };
