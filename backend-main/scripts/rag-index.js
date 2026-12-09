// scripts/rag-index.js - CLI for indexing repositories
// Usage: node scripts/rag-index.js <repoId> <github-url-or-folder> [--reindex]

require("dotenv").config();
const { createSource } = require("../rag/sources");
const { indexRepo, reindexRepo } = require("../rag/indexer");

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error("Usage: node scripts/rag-index.js <repoId> <github-url-or-folder> [--reindex]");
    console.error("Example: node scripts/rag-index.js my-repo https://github.com/owner/repo");
    console.error("Example: node scripts/rag-index.js my-repo ./local/path --reindex");
    process.exit(1);
  }

  const repoId = args[0];
  const sourceUrl = args[1];
  const forceReindex = args.includes("--reindex");

  if (!repoId.match(/^[a-zA-Z0-9_-]+$/)) {
    console.error("repoId must contain only alphanumeric, underscore, or hyphen");
    process.exit(1);
  }

  const source = createSource(repoId, sourceUrl);
  const isReindex = forceReindex || process.env.RAG_FORCE_REINDEX === "true";

  console.log(`Starting ${isReindex ? "re" : ""}index for repo: ${repoId}`);
  console.log(`Source: ${sourceUrl}`);

  const progressCallback = ({ filesDone, filesTotal, chunksIndexed }) => {
    const pct = filesTotal ? Math.round((filesDone / filesTotal) * 100) : 0;
    process.stdout.write(`\rProgress: ${filesDone}/${filesTotal} files (${pct}%) | ${chunksIndexed} chunks`);
  };

  try {
    const result = isReindex
      ? await reindexRepo({ repoId, source, progressCallback })
      : await indexRepo({ repoId, source, progressCallback });

    console.log("\n\n=== Indexing Complete ===");
    console.log(`Repo ID: ${result.repoId}`);
    console.log(`Commit: ${result.commitSha}`);
    console.log(`Files: ${result.filesTotal} total, ${result.filesChanged} changed, ${result.filesRemoved} removed`);
    console.log(`Chunks indexed: ${result.chunksIndexed}`);
    console.log(`Embedding dim: ${result.embedDim}`);
    console.log(`Embed model: ${result.embedModel}`);

    process.exit(0);
  } catch (err) {
    console.error("\n=== Indexing FAILED ===");
    console.error(err.message);
    if (err.stack) console.error(err.stack);
    process.exit(1);
  }
}

main();