// rag/eval/run.js - evaluates debug mode against gold standard bugs
// Usage: node rag/eval/run.js <repoId> <github-url-or-folder>

require("dotenv").config();
const fs = require("fs").promises;
const path = require("path");
const { createSource } = require("../sources");
const { reindexRepo } = require("../indexer");
const { answerQuestion } = require("../answer");
const { createStore } = require("../store");

const GOLD_PATH = path.join(__dirname, "gold.json");

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error("Usage: node rag/eval/run.js <repoId> <github-url-or-folder>");
    process.exit(1);
  }

  const repoId = args[0];
  const sourceUrl = args[1];

  console.log("=== RAG Debug Mode Evaluation ===\n");

  // Load gold standard
  const goldData = JSON.parse(await fs.readFile(GOLD_PATH, "utf8"));
  const bugs = goldData.bugs;

  // Index the repo
  console.log("Indexing repository...");
  const source = createSource(repoId, sourceUrl);
  await reindexRepo({ repoId, source });
  console.log("Indexing complete.\n");

  const store = await require("../store").createStore(repoId);
  const indexedFiles = await store.getAllFiles();
  const indexedPaths = indexedFiles.map(f => f.path);

  let hitAt8 = 0;
  let totalInvalidCitations = 0;
  let totalCitations = 0;

  for (const bug of bugs) {
    console.log(`\n--- Testing: ${bug.id} ---`);
    console.log(`Question: ${bug.question}`);
    console.log(`Expected file: ${bug.file}:${bug.lines.join("-")}`);

    try {
      const result = await require("../answer").answerQuestion({
        repoId,
        question: bug.question,
        store: await require("../store").createStore(repoId),
        mode: "qa",
        stackTrace: "",
      });

      console.log(`\nAnswer:\n${result.answer}`);
      console.log(`\nCitations: ${result.citations.length}`);
      console.log(`Unverified: ${result.unverified}`);
      if (result.issues.length) {
        console.log(`Issues: ${result.issues.join("; ")}`);
      }

      // Check hit@8: is the gold file in retrieved chunks?
      const retrievedPaths = new Set(
        (result.debug?.map?.(d => d.path) || []).filter(p => typeof p === "string")
      );
      console.log(`[eval] Retrieved paths:`, [...retrievedPaths].slice(0, 8));
      // Construct gold path with line numbers for proper matching
      // Handle both single-line (e.g., [147]) and multi-line (e.g., [49, 53]) bugs
      const goldLines = bug.lines.length === 1 ? `${bug.lines[0]}-${bug.lines[0]}` : bug.lines.join("-");
      const goldPath = `${bug.file}:${goldLines}`;
      
      // Parse gold path: "path/to/file.js:start-end"
      const goldMatch = goldPath.match(/^(.+):(\d+)-(\d+)$/);
      const goldFile = goldMatch ? goldMatch[1] : goldPath;
      const goldStart = goldMatch ? parseInt(goldMatch[2], 10) : 0;
      const goldEnd = goldMatch ? parseInt(goldMatch[3], 10) : 0;
      console.log(`[eval] Gold file: ${goldFile}, lines: ${goldStart}-${goldEnd}`);
      
      // Normalize gold file path by removing backend-main/ prefix for comparison
      const normalizedGoldFile = goldFile.replace(/^backend-main\//, '');
      
      // Check if any retrieved chunk overlaps with gold file's line range
      let hit = false;
      for (const retrievedPath of retrievedPaths) {
        const retrievedMatch = retrievedPath.match(/^(.+):(\d+)-(\d+)$/);
        if (!retrievedMatch) {
          console.log(`[eval] Skipping invalid path: ${retrievedPath}`);
          continue;
        }
        
        const retrievedFile = retrievedMatch[1];
        const retrievedStart = parseInt(retrievedMatch[2], 10);
        const retrievedEnd = parseInt(retrievedMatch[3], 10);
        
        console.log(`[eval] Checking: ${retrievedFile}:${retrievedStart}-${retrievedEnd} vs gold ${goldFile}:${goldStart}-${goldEnd}`);
        
        // Check if same file and line ranges overlap (normalize paths for comparison)
        const normalizedRetrievedFile = retrievedFile.replace(/^backend-main\//, '');
        if (normalizedRetrievedFile === normalizedGoldFile) {
          const overlap = !(retrievedEnd < goldStart || retrievedStart > goldEnd);
          if (overlap) {
            console.log(`[eval] HIT: ${retrievedPath} overlaps with ${goldPath}`);
            hit = true;
            break;
          }
        }
      }
      
      if (hit) {
        hitAt8++;
        console.log("✓ HIT@8: Gold file retrieved");
      } else {
        console.log("✗ MISS@8: Gold file NOT retrieved");
      }

      // Citation accuracy
      let bugCitations = 0;
      let bugInvalid = 0;
      for (const cite of result.citations) {
        totalCitations++;
        bugCitations++;
        // Check if citation overlaps gold lines within 5 lines
        const citeLines = { start: cite.start, end: cite.end };
        const goldLines = { start: Math.min(...bug.lines), end: Math.max(...bug.lines) };
        const overlap = !(citeLines.end < goldLines.start - 5 || citeLines.start > goldLines.end + 5);
        if (!overlap && cite.path === bug.file) {
          bugInvalid++;
          totalInvalidCitations++;
          console.log(`  ✗ Invalid citation: ${cite.path}:${cite.start}-${cite.end} (gold: ${goldLines.start}-${goldLines.end})`);
        } else if (cite.path === bug.file) {
          console.log(`  ✓ Valid citation: ${cite.path}:${cite.start}-${cite.end}`);
        }
      }
      console.log(`Citation accuracy for this bug: ${bugCitations - bugInvalid}/${bugCitations}`);

    } catch (err) {
      console.error(`Error testing ${bug.id}:`, err.message);
    }
  }

  console.log("\n=== SUMMARY ===");
  console.log(`Hit@8: ${hitAt8}/${bugs.length} (${Math.round(hitAt8/bugs.length*100)}%)`);
  console.log(`Total citations: ${totalCitations}`);
  console.log(`Invalid citations: ${totalInvalidCitations}`);
  console.log(`Citation accuracy: ${totalCitations > 0 ? Math.round((totalCitations - totalInvalidCitations)/totalCitations*100) : 0}%`);

  if (hitAt8 / bugs.length >= 0.9 && totalInvalidCitations === 0) {
    console.log("\n✓ ACCEPTANCE CRITERIA MET");
    process.exit(0);
  } else {
    console.log("\n✗ ACCEPTANCE CRITERIA NOT MET");
    process.exit(1);
  }
}

main().catch(err => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});