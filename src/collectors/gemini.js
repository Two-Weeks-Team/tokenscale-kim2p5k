const { normalizeMessage } = require('../utils');

const source = 'gemini';
const basePath = '~/.gemini/tmp';

function normalizeEntry(entry, filePath, fallbackTimestamp) {
  if (entry && typeof entry === 'object') {
    if (entry.request && typeof entry.request === 'object') {
      const merged = {
        ...entry.request,
        usage: entry.usage || entry.request.usage || entry.response?.usage,
        model: entry.model || entry.request.model || entry.response?.model,
        timestamp: entry.timestamp || entry.request.timestamp || entry.created_at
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
