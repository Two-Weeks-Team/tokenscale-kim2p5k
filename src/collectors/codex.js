const { normalizeMessage } = require('../utils');

const source = 'codex';
const basePath = '~/.codex/sessions';

function normalizeEntry(entry, filePath, fallbackTimestamp) {
  if (entry && typeof entry === 'object') {
    if (entry.response && typeof entry.response === 'object') {
      const merged = {
        ...entry.response,
        usage: entry.usage || entry.response.usage,
        model: entry.model || entry.response.model,
        timestamp: entry.timestamp || entry.response.timestamp || entry.created_at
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
