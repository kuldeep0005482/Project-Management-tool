// rag/store.js - SQLite storage with FTS5 for BM25 and vector storage
const Database = require("better-sqlite3");
const fs = require("fs").promises;
const path = require("path");
const crypto = require("crypto");
const { loadConfig } = require("./config");

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;

CREATE TABLE IF NOT EXISTS chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  start_line INTEGER NOT NULL,
  end_line INTEGER NOT NULL,
  symbol TEXT,
  lang TEXT,
  file_hash TEXT NOT NULL,
  text TEXT NOT NULL,
  prompt_text TEXT NOT NULL,
  embedding BLOB
);

CREATE TABLE IF NOT EXISTS chunks_fts (
  id INTEGER PRIMARY KEY,
  text TEXT,
  path TEXT,
  symbol TEXT
);

CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts_fts USING fts5(
  text, path, symbol,
  content='chunks_fts', content_rowid='id',
  tokenize='porter unicode61'
);

CREATE TABLE IF NOT EXISTS files (
  path TEXT PRIMARY KEY,
  file_hash TEXT NOT NULL,
  line_count INTEGER NOT NULL,
  summary TEXT,
  updated_at INTEGER DEFAULT (strftime('%s', 'now'))
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Triggers to keep FTS in sync
CREATE TRIGGER IF NOT EXISTS chunks_fts_ai AFTER INSERT ON chunks_fts BEGIN
  INSERT INTO chunks_fts_fts(rowid, text, path, symbol) VALUES (new.id, new.text, new.path, new.symbol);
END;

CREATE TRIGGER IF NOT EXISTS chunks_fts_ad AFTER DELETE ON chunks_fts BEGIN
  INSERT INTO chunks_fts_fts(chunks_fts_fts, rowid, text, path, symbol) VALUES ('delete', old.id, old.text, old.path, old.symbol);
END;

CREATE TRIGGER IF NOT EXISTS chunks_fts_au AFTER UPDATE ON chunks_fts BEGIN
  INSERT INTO chunks_fts_fts(chunks_fts_fts, rowid, text, path, symbol) VALUES ('delete', old.id, old.text, old.path, old.symbol);
  INSERT INTO chunks_fts_fts(rowid, text, path, symbol) VALUES (new.id, new.text, new.path, new.symbol);
END;
`;

class RepoStore {
  constructor(repoId) {
    this.repoId = repoId;
    const cfg = loadConfig();
    this.dbPath = path.join(cfg.ragDataDir, `${repoId}.db`);
    this.db = null;
    this._embeddingCache = null;
    this._cacheValid = false;
  }

  async open() {
    await fs.mkdir(path.dirname(this.dbPath), { recursive: true });
    this.db = new Database(this.dbPath);
    this.db.exec(SCHEMA);
    this._prepareStatements();
    return this;
  }

  _prepareStatements() {
    this.stmts = {
      upsertChunk: this.db.prepare(`
        INSERT INTO chunks (path, start_line, end_line, symbol, lang, file_hash, text, prompt_text, embedding)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `),
      upsertChunkFts: this.db.prepare(`
        INSERT INTO chunks_fts (id, text, path, symbol) VALUES (?, ?, ?, ?)
      `),
      deleteChunksByPath: this.db.prepare(`DELETE FROM chunks WHERE path = ?`),
      deleteChunksFtsByPath: this.db.prepare(`DELETE FROM chunks_fts WHERE path = ?`),
      getChunk: this.db.prepare(`SELECT * FROM chunks WHERE id = ?`),
      getChunksByPath: this.db.prepare(`SELECT * FROM chunks WHERE path = ? ORDER BY start_line`),
      allEmbeddings: this.db.prepare(`SELECT id, path, start_line, end_line, symbol, lang, text, prompt_text, embedding FROM chunks WHERE embedding IS NOT NULL`),
      bm25Search: this.db.prepare(`
        SELECT c.id, c.path, c.start_line, c.end_line, c.symbol, c.lang, c.text, c.prompt_text,
               bm25(chunks_fts_fts) AS bm25_score
        FROM chunks_fts_fts
        JOIN chunks c ON c.id = chunks_fts_fts.rowid
        WHERE chunks_fts_fts MATCH ?
        ORDER BY bm25_score
        LIMIT ?
      `),
      upsertFile: this.db.prepare(`
        INSERT INTO files (path, file_hash, line_count, summary, updated_at)
        VALUES (?, ?, ?, ?, strftime('%s', 'now'))
        ON CONFLICT(path) DO UPDATE SET
          file_hash = excluded.file_hash,
          line_count = excluded.line_count,
          summary = excluded.summary,
          updated_at = excluded.updated_at
      `),
      deleteFile: this.db.prepare(`DELETE FROM files WHERE path = ?`),
      getFile: this.db.prepare(`SELECT * FROM files WHERE path = ?`),
      getAllFiles: this.db.prepare(`SELECT path, file_hash, line_count FROM files`),
      setMeta: this.db.prepare(`
        INSERT INTO meta (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `),
      getMeta: this.db.prepare(`SELECT value FROM meta WHERE key = ?`),
      deleteAllChunks: this.db.prepare(`DELETE FROM chunks`),
      deleteAllFts: this.db.prepare(`DELETE FROM chunks_fts`),
      vacuum: this.db.prepare(`VACUUM`),
    };

    this.txInsertChunks = this.db.transaction((chunks) => {
      for (const c of chunks) {
        const embeddingBuffer = c.embedding
          ? Buffer.from(c.embedding.buffer, c.embedding.byteOffset, c.embedding.byteLength)
          : null;
        const info = this.stmts.upsertChunk.run(
          c.path, c.start_line, c.end_line, c.symbol, c.lang,
          c.file_hash, c.text, c.prompt_text, embeddingBuffer
        );
        const id = info.lastInsertRowid;
        this.stmts.upsertChunkFts.run(id, c.text, c.path, c.symbol || "");
      }
    });

    this.txDeletePath = this.db.transaction((path) => {
      this.stmts.deleteChunksFtsByPath.run(path);
      this.stmts.deleteChunksByPath.run(path);
    });
  }

  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
    this._embeddingCache = null;
    this._cacheValid = false;
  }

  async upsertFile(filePath, fileHash, lineCount, summary = "") {
    this.stmts.upsertFile.run(filePath, fileHash, lineCount, summary);
  }

  async deleteFile(filePath) {
    this.stmts.deleteFile.run(filePath);
    this.txDeletePath(filePath);
  }

  async upsertChunks(chunks) {
    this.txInsertChunks(chunks);
    this._cacheValid = false;
  }

  async deletePath(path) {
    this.txDeletePath(path);
    this._cacheValid = false;
  }

  async getChunk(id) {
    return this.stmts.getChunk.get(id);
  }

  async getChunksByPath(path) {
    return this.stmts.getChunksByPath.all(path);
  }

  async getFile(path) {
    return this.stmts.getFile.get(path);
  }

  async getAllFiles() {
    return this.stmts.getAllFiles.all();
  }

  async allEmbeddings() {
    if (this._cacheValid && this._embeddingCache) {
      return this._embeddingCache;
    }

    const rows = this.stmts.allEmbeddings.all();
    const results = rows.map(row => ({
      ...row,
      embedding: row.embedding
        ? new Float32Array(row.embedding.buffer, row.embedding.byteOffset, row.embedding.byteLength / 4)
        : null,
    }));

    this._embeddingCache = results;
    this._cacheValid = true;
    return results;
  }

  invalidateEmbeddingCache() {
    this._cacheValid = false;
    this._embeddingCache = null;
  }

  async bm25(query, k = 30) {
    const escaped = query
      .replace(/[?*+\-()":<>@]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const terms = escaped
      .split(/\s+/)
      .filter(t => t.length > 0);
    const queryStr = terms.map(t => `"${t.replace(/"/g, '""')}"`).join(" OR ");
    return this.stmts.bm25Search.all(queryStr, k);
  }

  async setMeta(key, value) {
    this.stmts.setMeta.run(key, value);
  }

  async getMeta(key) {
    const row = this.stmts.getMeta.get(key);
    return row?.value ?? null;
  }

  async vacuum() {
    this.stmts.vacuum.run();
  }
}

async function createStore(repoId) {
  const store = new RepoStore(repoId);
  await store.open();
  return store;
}

module.exports = { RepoStore, createStore, SCHEMA };