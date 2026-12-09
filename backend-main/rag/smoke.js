// rag/smoke.js - quick sanity check for NVIDIA config and client structure
// Note: Actual API calls require valid NVIDIA_API_KEY. This test verifies config loading and client structure.
require("dotenv").config();
const { loadConfig } = require("./config");
const { chat, embed, getEmbedDim, rerank } = require("./nvidiaClient");

async function main() {
  console.log("=== RAG Smoke Test ===");
  console.log("Verifying config and client structure...\n");

  try {
    // Test 1: Config loading
    console.log("1. Testing config loading...");
    const cfg = loadConfig();
    console.log(`   LLM Model: ${cfg.llmModel}`);
    console.log(`   Fast Model: ${cfg.fastModel}`);
    console.log(`   Embed Model: ${cfg.embedModel}`);
    console.log(`   Rerank Model: ${cfg.rerankModel || "(none)"}`);
    console.log(`   RAG Data Dir: ${cfg.ragDataDir}`);
    console.log(`   Max File Bytes: ${cfg.maxFileBytes}`);
    console.log(`   Embed Input Type: ${cfg.embedInputType}`);
    console.log(`   NVIDIA Base URL: ${cfg.nvidiaBaseUrl}`);

    // Test 2: Client function exports
    console.log("\n2. Testing client function exports...");
    console.log(`   chat: ${typeof chat}`);
    console.log(`   chatStream: ${typeof require("./nvidiaClient").chatStream}`);
    console.log(`   embed: ${typeof embed}`);
    console.log(`   getEmbedDim: ${typeof getEmbedDim}`);
    console.log(`   rerank: ${typeof rerank}`);

    // Test 3: Rerank fallback (no API call needed when no model)
    console.log("\n3. Testing rerank fallback (no model configured)...");
    const testPassages = [{ text: "test 1" }, { text: "test 2" }];
    const ranked = await rerank("test query", testPassages);
    console.log(`   Ranked ${ranked.length} passages with fallback scoring`);

    console.log("\n=== Structure checks passed ===");
    console.log("\nNOTE: Actual API calls require a valid NVIDIA_API_KEY.");
    console.log("Set NVIDIA_API_KEY in .env to test live API connectivity.");
    process.exit(0);
  } catch (err) {
    console.error("\n=== Smoke test FAILED ===");
    console.error(err.message);
    if (err.stack) console.error(err.stack);
    process.exit(1);
  }
}

main();