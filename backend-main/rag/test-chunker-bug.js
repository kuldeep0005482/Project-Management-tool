const { chunkFile } = require("./chunker");
const fs = require("fs").promises;

async function test() {
  const files = [
    "controllers/userController.js",
    "controllers/issueController.js",
    "routes/issue.router.js",
    "config/aws-config.js",
  ];
  
  for (const file of files) {
    try {
      const content = await fs.readFile(file, "utf8");
      console.log(`\n--- ${file} (${content.length} chars, ${content.split('\n').length} lines) ---`);
      const chunks = await chunkFile(file, content);
      console.log(`Chunks: ${chunks.length}`);
      chunks.forEach((c, i) => {
        console.log(`  Chunk ${i}: ${c.startLine}-${c.endLine} (${c.content?.length} chars) symbol: ${c.symbol}`);
        console.log(`  Preview: ${c.content?.substring(0, 100)}...`);
      });
    } catch (err) {
      console.log(`Error reading ${file}:`, err.message);
    }
  }
}

test().catch(console.error);