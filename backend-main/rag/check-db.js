require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const Database = require("better-sqlite3");
const path = require("path");

const dbPath = path.resolve(__dirname, "../rag_data/test-repo.db");
console.log("Database path:", dbPath);

const db = new Database(dbPath);

// Check table counts
const chunksCount = require("better-sqlite3").prototype.prepare ? 
  new Database(dbPath).prepare("SELECT COUNT(*) as count FROM chunks").get().count : 0;

const db2 = new Database(dbPath);
const chunksCount2 = db2.prepare("SELECT COUNT(*) as count FROM chunks").get().count;
console.log("Chunks count:", chunksCount2);

const chunksFtsCount = db2.prepare("SELECT COUNT(*) as count FROM chunks_fts").get().count;
console.log("Chunks FTS count:", chunksFtsCount);

const chunksFtsFtsCount = db2.prepare("SELECT COUNT(*) as count FROM chunks_fts_fts").get().count;
console.log("Chunks FTS FTS count:", chunksFtsFtsCount);

// Check files table
const filesCount = db2.prepare("SELECT COUNT(*) as count FROM files").get().count;
console.log("Files count:", filesCount);

// Check meta
const meta = db2.prepare("SELECT key, value FROM meta").all();
console.log("Meta:", meta);

// Try BM25 query
// Test various search terms (escape special FTS5 chars)
function escapeFts5(term) {
  return term.replace(/[?*+\-()":<>@.]/g, ' ');
}

const testTerms = [
  "signup", "userId", "insertId", "insertedId",
  "updateUserProfile", "findOneAndUpdate",
  "deleteUserProfile", "deleteCount", "deletedCount",
  "deleteIssueById", "findByIdAndDelete",
  "createIssue", "issue router", "repository",
  "S3", "aws config", "S3_BUCKET",
  "store", "upsert", "chunk", "embed"
];

for (const term of testTerms) {
  const escaped = escapeFts5(term);
  try {
    const results = db2.prepare(`
      SELECT c.id, c.path, c.start_line, c.end_line
      FROM chunks_fts_fts
      JOIN chunks c ON c.id = chunks_fts_fts.rowid
      WHERE chunks_fts_fts MATCH ?
      LIMIT 3
    `).all(escaped);
    
    if (results.length > 0) {
      console.log(`\nTerm: "${term}" - ${results.length} results`);
      results.forEach(r => console.log(`  ${r.path}:${r.start_line}-${r.end_line}`));
    }
  } catch (err) {
    console.log(`Term "${term}" error:`, err.message);
  }
}

db2.close();