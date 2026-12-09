const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
console.log("Loaded env vars:", Object.keys(process.env).filter(k => k.startsWith("NVIDIA") || k.startsWith("RAG") || k.startsWith("NEMOTRON")));
const { createStore } = require("./store");

async function test() {
  console.log("CWD:", process.cwd());
  console.log("ENV path:", path.resolve(__dirname, "../.env"));
  const store = await createStore("test-repo");
  // Force WAL checkpoint
  store.db.pragma("wal_checkpoint = TRUNCATE");
  
  // Test direct FTS5 query
  const db = store.db;
  
  // Check what's in the FTS5 table
  const ftsRows = db.prepare("SELECT * FROM chunks_fts_fts LIMIT 10").all();
  console.log("FTS5 table rows:", ftsRows.length);
  if (ftsRows.length > 0) {
    console.log("Sample FTS5 row:", ftsRows[0]);
  }
  
  // Check chunks table
  const chunks = db.prepare("SELECT id, path, start_line, end_line, text FROM chunks LIMIT 5").all();
  console.log("Chunks table rows:", chunks.length);
  if (chunks.length > 0) {
    console.log("Sample chunk:", chunks[0]);
  }
  
  // Test BM25 query manually
  const testQueries = [
    "signup",
    "userId",
    "userController",
    "insertId",
    "insertedId",
    "updateUserProfile",
    "findOneAndUpdate",
    "deleteUserProfile",
    "deleteCount",
    "deletedCount",
    "deleteIssueById",
    "findByIdAndDelete",
    "createIssue",
    "issue.router",
    "S3",
    "aws-config",
    "S3_BUCKET"
  ];
  
  for (const term of testQueries) {
    try {
      const results = store.db.prepare(`
        SELECT c.id, c.path, c.start_line, c.end_line, 
               bm25(chunks_fts_fts) as score
        FROM chunks_fts_fts
        JOIN chunks c ON c.id = chunks_fts_fts.rowid
        WHERE chunks_fts_fts MATCH ?
        ORDER BY score
        LIMIT 5
      `).all(term);
      
      if (results.length > 0) {
        console.log(`\nTerm: "${term}" - ${results.length} results`);
        results.forEach(r => {
          console.log(`  ${r.path}:${r.start_line}-${r.end_line} (score: ${r.score.toFixed(4)})`);
        });
      }
    } catch (err) {
      console.log(`Term "${term}" error:`, err.message);
    }
  }
  
  store.close();
}

test().catch(console.error);