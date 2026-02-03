const { normalizeMessage } = require('../utils');

const source = 'claude';
const basePath = '~/.claude/projects';

function normalizeEntry(entry, filePath, fallbackTimestamp) {
  if (entry && typeof entry === 'object') {
    if (entry.message && typeof entry.message === 'object') {
      const merged = {
        ...entry.message,
        usage: entry.usage || entry.message.usage,
        model: entry.model || entry.message.model,
        timestamp: entry.timestamp || entry.message.timestamp || entry.created_at
      };
      return normalizeMessage(source, merged, filePath, fallbackTimestamp);
    }
  }
  return normalizeMessage(source, entry, filePath, fallbackTimestamp);
}

module.exports = {
  source,
  basePath,
  normalizeEntry: (src, entry, filePath, fallbackTimestamp) =>
    normalizeEntry(entry, filePath, fallbackTimestamp)
};
