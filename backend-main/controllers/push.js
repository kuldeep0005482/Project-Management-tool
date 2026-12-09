const fs = require("fs").promises;
const path = require("path");
const { uploadFile } = require("../config/local-config");

async function pushRepo() {
  const repoPath = path.resolve(process.cwd(), ".apnaGit");
  const commitsPath = path.join(repoPath, "commits");

  try {
    const commitDirs = await fs.readdir(commitsPath);
    for (const commitDir of commitDirs) {
      const commitPath = path.join(commitsPath, commitDir);
      const files = await fs.readdir(commitPath);

      for (const file of files) {
        const filePath = path.join(commitPath, file);
        const fileContent = await fs.readFile(filePath);
        await uploadFile(commitDir, file, fileContent);
      }
    }

    console.log("All commits pushed to local storage.");
  } catch (err) {
    console.error("Error pushing to local storage : ", err);
  }
}

module.exports = { pushRepo };
