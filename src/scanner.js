const fs = require('fs/promises');
const path = require('path');
const opencode = require('./collectors/opencode');
const claude = require('./collectors/claude');
const codex = require('./collectors/codex');
const gemini = require('./collectors/gemini');
const { expandHome, listFilesRecursive, isJsonLike, parseJsonFile, normalizeMessage } = require('./utils');

const collectors = [opencode, claude, codex, gemini];

async function scanCollector(db, collector) {
  const baseDir = expandHome(collector.basePath);
  const files = await listFilesRecursive(baseDir);
  let messagesInserted = 0;
  let filesScanned = 0;

  for (const filePath of files) {
    if (!isJsonLike(filePath)) {
      continue;
    }
    const stat = await fs.stat(filePath);
    const mtime = Math.floor(stat.mtimeMs);
    const shouldScan = await db.shouldScan(filePath, mtime);
    if (!shouldScan) {
      continue;
    }
    const entries = await parseJsonFile(filePath);
    const messages = [];
    for (const entry of entries) {
      const message = (collector.normalizeEntry || normalizeMessage)(
        collector.source,
        entry,
        filePath,
        mtime
      );
      if (message) {
        messages.push(message);
      }
    }
    if (messages.length) {
      messagesInserted += await db.insertMessages(messages);
    }
    filesScanned += 1;
    await db.recordScan(filePath, mtime);
  }

  return {
    source: collector.source,
    files_scanned: filesScanned,
    messages_inserted: messagesInserted
  };
}

async function scanAll(db) {
  const results = [];
  for (const collector of collectors) {
    results.push(await scanCollector(db, collector));
  }
  return results;
}

module.exports = { scanAll };
