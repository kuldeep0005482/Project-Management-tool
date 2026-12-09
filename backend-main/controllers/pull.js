const fs = require("fs").promises;
const path = require("path");
const { listAllCommits, downloadFile } = require("../config/local-config");

async function pullRepo() {
  const repoPath = path.resolve(process.cwd(), ".apnaGit");
  const commitsPath = path.join(repoPath, "commits");

  try {
    const data = await listAllCommits();
    const objects = data.Contents;

    for (const object of objects) {
      const key = object.Key;
      const commitDir = path.join(
        commitsPath,
        path.dirname(key).split("/").pop()
      );

      await fs.mkdir(commitDir, { recursive: true });

      const fileContent = await downloadFile(key);
      await fs.writeFile(path.join(repoPath, key), fileContent.Body);

      console.log(`Pulled: ${key}`);
    }
    console.log("All commits pulled from local storage.");
  } catch (err) {
    console.error("Unable to pull : ", err);
  }
}

module.exports = { pullRepo };
