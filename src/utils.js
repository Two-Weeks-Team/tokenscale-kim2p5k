const fs = require('fs/promises');
const path = require('path');
const os = require('os');

function expandHome(value) {
  if (!value) {
    return value;
  }
  if (value.startsWith('~')) {
    return path.join(os.homedir(), value.slice(1));
  }
  return value;
}

async function listFilesRecursive(dirPath) {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await listFilesRecursive(fullPath)));
      } else if (entry.isFile()) {
        files.push(fullPath);
      }
    }
    return files;
  } catch (error) {
    return [];
  }
}

function isJsonLike(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ext === '.json' || ext === '.jsonl' || ext === '.ndjson';
}

async function parseJsonFile(filePath) {
  try {
    const content = await fs.readFile(filePath, 'utf8');
    if (!content.trim()) {
      return [];
    }
    return parseJsonContent(content);
  } catch (error) {
    return [];
  }
}

function parseJsonContent(content) {
  try {
    const parsed = JSON.parse(content);
    return extractEntries(parsed);
  } catch (error) {
    const lines = content.split(/\r?\n/).filter((line) => line.trim());
    const entries = [];
    for (const line of lines) {
      try {
        const parsedLine = JSON.parse(line);
        entries.push(...extractEntries(parsedLine));
      } catch (parseError) {
        continue;
      }
    }
    return entries;
  }
}

function extractEntries(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.messages)) {
      return payload.messages;
    }
    if (Array.isArray(payload.items)) {
      return payload.items;
    }
    if (Array.isArray(payload.data)) {
      return payload.data;
    }
    if (Array.isArray(payload.events)) {
      return payload.events;
    }
    if (Array.isArray(payload.sessions)) {
      return payload.sessions;
    }
  }
  return [payload];
}

function pickFirst(obj, keys) {
  if (!obj || typeof obj !== 'object') {
    return undefined;
  }
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) {
      return obj[key];
    }
  }
  return undefined;
}

function toNumber(value) {
  if (value === undefined || value === null) {
    return 0;
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function toInteger(value) {
  return Math.round(toNumber(value));
}

function toTimestamp(value) {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'number') {
    if (value > 1e12) {
      return Math.floor(value);
    }
    if (value > 1e9) {
      return Math.floor(value * 1000);
    }
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function toDateString(timestampMs) {
  const date = new Date(timestampMs);
  return date.toISOString().slice(0, 10);
}

function resolveTimestamp(entry, fallbackTimestamp) {
  const timeObj = entry.time || {};
  const candidate = pickFirst(timeObj, ['created', 'timestamp'])
    ?? pickFirst(entry, [
      'timestamp',
      'created_at',
      'createdAt',
      'time',
      'datetime',
      'date',
      'ts'
    ]);
  const converted = toTimestamp(candidate);
  if (converted) {
    return converted;
  }
  return fallbackTimestamp;
}

function resolveSessionId(entry, filePath) {
  const candidate = pickFirst(entry, [
    'session_id',
    'sessionId',
    'session',
    'conversation_id',
    'thread_id',
    'threadId',
    'chat_id',
    'conversationId'
  ]);
  if (candidate) {
    return String(candidate);
  }
  return path.basename(filePath, path.extname(filePath));
}

function resolveModel(entry) {
  const candidate = pickFirst(entry, [
    'modelID',
    'model',
    'model_id',
    'modelId',
    'model_name',
    'modelName'
  ]);
  if (candidate && typeof candidate === 'string') {
    return candidate;
  }
  if (candidate && typeof candidate === 'object') {
    return candidate.id || candidate.name || String(candidate);
  }
  return 'unknown';
}

function resolveAgent(entry) {
  const candidate = pickFirst(entry, ['agent', 'assistant', 'role', 'actor']);
  if (candidate) {
    return String(candidate);
  }
  return undefined;
}

function resolveUsage(entry) {
  return (
    entry.usage ||
    entry.token_usage ||
    entry.tokens ||
    entry.usage_metadata ||
    entry.usageMetadata ||
    entry.metrics ||
    entry.stats ||
    {}
  );
}

function resolveTokens(entry) {
  const usage = resolveUsage(entry);
  const tokensObj = entry.tokens || {};
  const cacheObj = tokensObj.cache || {};
  
  const input = pickFirst(tokensObj, ['input', 'input_tokens', 'prompt_tokens', 'in_tokens', 'inputTokens', 'promptTokens'])
    ?? pickFirst(usage, ['prompt_tokens', 'input_tokens', 'input', 'in_tokens', 'inputTokens', 'promptTokens'])
    ?? pickFirst(entry, ['input_tokens', 'prompt_tokens']);

  const output = pickFirst(tokensObj, ['output', 'output_tokens', 'completion_tokens', 'out_tokens', 'outputTokens', 'completionTokens'])
    ?? pickFirst(usage, ['completion_tokens', 'output_tokens', 'output', 'out_tokens', 'outputTokens', 'completionTokens'])
    ?? pickFirst(entry, ['output_tokens', 'completion_tokens']);

  const cacheRead = pickFirst(cacheObj, ['read', 'cache_read', 'cache_read_tokens', 'cacheRead', 'cacheReadTokens'])
    ?? pickFirst(usage, ['cache_read', 'cache_read_tokens', 'cacheRead', 'cacheReadTokens'])
    ?? pickFirst(entry, ['cache_read', 'cache_read_tokens']);

  const cacheWrite = pickFirst(cacheObj, ['write', 'cache_write', 'cache_write_tokens', 'cacheWrite', 'cacheWriteTokens'])
    ?? pickFirst(usage, ['cache_write', 'cache_write_tokens', 'cacheWrite', 'cacheWriteTokens'])
    ?? pickFirst(entry, ['cache_write', 'cache_write_tokens']);

  const reasoning = pickFirst(tokensObj, ['reasoning', 'reasoning_tokens', 'reasoningTokens'])
    ?? pickFirst(usage, ['reasoning_tokens', 'reasoningTokens', 'reasoning'])
    ?? pickFirst(entry, ['reasoning_tokens', 'reasoningTokens']);

  return {
    input_tokens: toInteger(input),
    output_tokens: toInteger(output),
    cache_read: toInteger(cacheRead),
    cache_write: toInteger(cacheWrite),
    reasoning_tokens: toInteger(reasoning)
  };
}

function resolveCost(entry) {
  const usage = resolveUsage(entry);
  const candidate = pickFirst(entry, ['cost', 'total_cost', 'price']) ?? pickFirst(usage, ['cost', 'total_cost']);
  return toNumber(candidate);
}

function normalizeMessage(source, entry, filePath, fallbackTimestamp) {
  if (!entry || typeof entry !== 'object') {
    return null;
  }
  const timestamp = resolveTimestamp(entry, fallbackTimestamp);
  if (!timestamp) {
    return null;
  }
  const tokens = resolveTokens(entry);
  const modelId = resolveModel(entry);
  return {
    source,
    model_id: modelId,
    session_id: resolveSessionId(entry, filePath),
    timestamp,
    date: toDateString(timestamp),
    input_tokens: tokens.input_tokens,
    output_tokens: tokens.output_tokens,
    cache_read: tokens.cache_read,
    cache_write: tokens.cache_write,
    reasoning_tokens: tokens.reasoning_tokens,
    cost: resolveCost(entry),
    agent: resolveAgent(entry)
  };
}

module.exports = {
  expandHome,
  listFilesRecursive,
  isJsonLike,
  parseJsonFile,
  normalizeMessage,
  toDateString
};
