const { normalizeMessage } = require('../utils');

const source = 'opencode';
const basePath = '~/.local/share/opencode/storage/message';

function normalizeEntry(entry, filePath, fallbackTimestamp) {
  return normalizeMessage(source, entry, filePath, fallbackTimestamp);
}

module.exports = {
  source,
  basePath,
  normalizeEntry: (src, entry, filePath, fallbackTimestamp) =>
    normalizeEntry(entry, filePath, fallbackTimestamp)
};
