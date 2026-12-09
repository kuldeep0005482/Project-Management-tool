// rag/indexer.js - incremental indexing pipeline
const { scanDirectory } = require("./scanner");
const { chunkFile } = require("./chunker");
const { createStore } = require("./store");
const { embed, getEmbedDim } = require("./nvidiaClient");
const { loadConfig } = require("./config");
const crypto = require("crypto");

async function indexRepo({ repoId, source, progressCallback }) {
  const cfg = loadConfig();
  const store = await createStore(repoId);

  // Check if embed model matches
  const storedEmbedModel = await store.getMeta("embedModel");
  const currentEmbedModel = cfg.embedModel;
  if (storedEmbedModel && storedEmbedModel !== currentEmbedModel) {
    await store.close();
    await source.cleanup();
    throw new Error(`Embed model mismatch: stored="${storedEmbedModel}", current="${currentEmbedModel}". Requires full reindex.`);
  }

  // Get existing file hashes
  const existingFiles = await store.getAllFiles();
  const existingHashes = new Map(existingFiles.map(f => [f.path, f.file_hash]));

  // Prepare source
  const { path: repoPath, commitSha } = await source.prepare();
  console.log(`Indexing repo: ${repoId} at ${repoPath} (commit: ${commitSha})`);

  // Scan files
  const files = await scanDirectory(repoPath, { maxFileBytes: cfg.maxFileBytes });
  console.log(`Found ${files.length} files to process`);

  let filesDone = 0;
  let chunksIndexed = 0;
  let filesChanged = 0;
  let filesRemoved = 0;

  // Process each file
  for (const file of files) {
    const existingHash = existingHashes.get(file.path);
    const isNew = !existingHash;
    const isChanged = existingHash && existingHash !== file.hash;

    if (isNew || isChanged) {
      if (isChanged) {
        await store.deletePath(file.path);
        filesChanged++;
      } else {
        filesChanged++; // count new as changed for reporting
      }

      // Chunk the file
      const chunks = await chunkFile(file.path, file.content, { maxFileBytes: cfg.maxFileBytes });

      // Filter out empty chunks
      const validChunks = chunks.filter(c => c.content && typeof c.content === "string" && c.content.trim().length > 0);

      if (validChunks.length === 0) {
        console.warn(`No valid chunks for ${file.path}, skipping`);
        await store.upsertFile(file.path, file.hash, file.lineCount);
        continue;
      }

      // Generate embeddings for chunks - fail if embeddings fail
      const embedTexts = validChunks.map(c => c.embedText);
      const embeddings = await embed(embedTexts, "passage");

      if (embeddings.length !== validChunks.length) {
        throw new Error(`Embedding count mismatch: expected ${validChunks.length}, got ${embeddings.length}`);
      }

      const chunksWithEmbeddings = validChunks.map((c, i) => ({
        ...c,
        start_line: c.startLine,
        end_line: c.endLine,
        text: c.content,
        prompt_text: c.promptText || c.text || c.content,
        file_hash: file.hash,
        embedding: new Float32Array(embeddings[i]),
      }));

      if (chunksWithEmbeddings.length > 0) {
        console.log(`[indexer] Upserting ${chunksWithEmbeddings.length} chunks for ${file.path}`);
        await store.upsertChunks(chunksWithEmbeddings);
        console.log(`[indexer] Upserted ${chunksWithEmbeddings.length} chunks for ${file.path}`);
        chunksIndexed += chunksWithEmbeddings.length;
      }
      await store.upsertFile(file.path, file.hash, file.lineCount);
    } else {
      // File unchanged, but ensure it's in files table
      await store.upsertFile(file.path, file.hash, file.lineCount);
    }

    // Remove from existing to track what's left (deleted files)
    existingHashes.delete(file.path);

    filesDone++;
    if (progressCallback) {
      progressCallback({ filesDone, filesTotal: files.length, chunksIndexed });
    }
  }

  // Remove deleted files
  for (const [removedPath] of existingHashes) {
    await store.deleteFile(removedPath);
    filesRemoved++;
  }

  const embedDim = getEmbedDim();

  // Store metadata
  await store.setMeta("embedModel", currentEmbedModel);
  await store.setMeta("embedDim", embedDim ? embedDim.toString() : "unknown");
  await store.setMeta("commitSha", commitSha);
  await store.setMeta("indexedAt", Date.now().toString());
  await store.setMeta("filesCount", files.length.toString());
  await store.setMeta("chunksCount", chunksIndexed.toString());

  await store.vacuum();
  // Force WAL checkpoint to ensure data is visible to other connections
  store.db.pragma("wal_checkpoint = TRUNCATE");
  await store.close();
  await source.cleanup();

  const result = {
    repoId,
    commitSha,
    filesTotal: files.length,
    filesChanged,
    filesRemoved,
    chunksIndexed,
    embedDim: embedDim || "unknown",
    embedModel: currentEmbedModel,
  };

  console.log("Indexing complete:", result);
  return result;
}

async function reindexRepo({ repoId, source, progressCallback }) {
  const cfg = loadConfig();
  const store = await createStore(repoId);
  // Clear all data including files table for full reindex
  await store.stmts.deleteAllChunks.run();
  await store.stmts.deleteAllFts.run();
  await store.db.prepare("DELETE FROM files").run();
  await store.stmts.vacuum.run();
  // Reset metadata
  await store.setMeta("embedModel", "");
  await store.close();
  return indexRepo({ repoId, source, progressCallback });
}

module.exports = { indexRepo, reindexRepo };