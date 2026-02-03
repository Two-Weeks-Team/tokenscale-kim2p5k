const path = require('path');
const sqlite3 = require('sqlite3').verbose();

function buildWhere(filters, params) {
  const clauses = [];
  if (filters.start) {
    clauses.push('date >= ?');
    params.push(filters.start);
  }
  if (filters.end) {
    clauses.push('date <= ?');
    params.push(filters.end);
  }
  if (filters.sources && filters.sources.length) {
    clauses.push(`source IN (${filters.sources.map(() => '?').join(', ')})`);
    params.push(...filters.sources);
  }
  if (!clauses.length) {
    return '';
  }
  return `WHERE ${clauses.join(' AND ')}`;
}

class Database {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.db = new sqlite3.Database(dbPath);
  }

  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function (error) {
        if (error) {
          reject(error);
          return;
        }
        resolve(this);
      });
    });
  }

  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (error, row) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(row);
      });
    });
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (error, rows) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(rows);
      });
    });
  }

  async init() {
    await this.run('PRAGMA journal_mode = WAL');
    await this.run('PRAGMA foreign_keys = ON');

    await this.run(
      `CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source TEXT NOT NULL,
        model_id TEXT NOT NULL,
        session_id TEXT,
        timestamp INTEGER NOT NULL,
        date TEXT NOT NULL,
        input_tokens INTEGER DEFAULT 0,
        output_tokens INTEGER DEFAULT 0,
        cache_read INTEGER DEFAULT 0,
        cache_write INTEGER DEFAULT 0,
        reasoning_tokens INTEGER DEFAULT 0,
        cost REAL DEFAULT 0,
        agent TEXT
      )`
    );

    await this.run('CREATE INDEX IF NOT EXISTS idx_date ON messages(date)');
    await this.run('CREATE INDEX IF NOT EXISTS idx_source ON messages(source)');
    await this.run('CREATE INDEX IF NOT EXISTS idx_model ON messages(model_id)');
    await this.run('CREATE INDEX IF NOT EXISTS idx_timestamp ON messages(timestamp)');
    await this.run('CREATE INDEX IF NOT EXISTS idx_source_date ON messages(source, date)');

    await this.run(
      `CREATE TABLE IF NOT EXISTS scans (
        file_path TEXT PRIMARY KEY,
        mtime INTEGER NOT NULL
      )`
    );
  }

  async shouldScan(filePath, mtime) {
    const row = await this.get('SELECT mtime FROM scans WHERE file_path = ?', [filePath]);
    if (!row) {
      return true;
    }
    return mtime > row.mtime;
  }

  async recordScan(filePath, mtime) {
    await this.run(
      'INSERT INTO scans (file_path, mtime) VALUES (?, ?) ON CONFLICT(file_path) DO UPDATE SET mtime = excluded.mtime',
      [filePath, mtime]
    );
  }

  async insertMessages(messages) {
    if (!messages.length) {
      return 0;
    }
    const sql =
      'INSERT INTO messages (source, model_id, session_id, timestamp, date, input_tokens, output_tokens, cache_read, cache_write, reasoning_tokens, cost, agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';

    await this.run('BEGIN TRANSACTION');
    try {
      for (const message of messages) {
        await this.run(sql, [
          message.source,
          message.model_id,
          message.session_id,
          message.timestamp,
          message.date,
          message.input_tokens,
          message.output_tokens,
          message.cache_read,
          message.cache_write,
          message.reasoning_tokens,
          message.cost,
          message.agent
        ]);
      }
      await this.run('COMMIT');
    } catch (error) {
      await this.run('ROLLBACK');
      throw error;
    }
    return messages.length;
  }

  async getStats(filters = {}) {
    const params = [];
    const whereClause = buildWhere(filters, params);
    const row = await this.get(
      `SELECT
        COALESCE(SUM(input_tokens + output_tokens + cache_read + cache_write + reasoning_tokens), 0) AS total_tokens,
        COALESCE(SUM(cost), 0) AS total_cost,
        COALESCE(COUNT(DISTINCT date), 0) AS active_days
      FROM messages
      ${whereClause}`,
      params
    );
    return row || { total_tokens: 0, total_cost: 0, active_days: 0 };
  }

  async getDaily(filters = {}) {
    const params = [];
    const whereClause = buildWhere(filters, params);
    return this.all(
      `SELECT
        date,
        COALESCE(SUM(input_tokens + output_tokens + cache_read + cache_write + reasoning_tokens), 0) AS total_tokens,
        COALESCE(SUM(cost), 0) AS total_cost
      FROM messages
      ${whereClause}
      GROUP BY date
      ORDER BY date ASC`,
      params
    );
  }

  async getBySource(filters = {}) {
    const params = [];
    const whereClause = buildWhere(filters, params);
    return this.all(
      `SELECT
        source,
        COALESCE(SUM(input_tokens + output_tokens + cache_read + cache_write + reasoning_tokens), 0) AS total_tokens,
        COALESCE(SUM(cost), 0) AS total_cost,
        COALESCE(COUNT(DISTINCT date), 0) AS active_days
      FROM messages
      ${whereClause}
      GROUP BY source
      ORDER BY total_tokens DESC`,
      params
    );
  }

  async getGraphData(filters = {}) {
    return this.getDaily(filters);
  }

  async getDailyDetail(date, sources) {
    const filters = { start: date, end: date, sources };
    const params = [];
    const whereClause = buildWhere(filters, params);

    const total = await this.get(
      `SELECT
        COALESCE(SUM(input_tokens + output_tokens + cache_read + cache_write + reasoning_tokens), 0) AS total_tokens,
        COALESCE(SUM(cost), 0) AS total_cost
      FROM messages
      ${whereClause}`,
      params
    );

    const bySource = await this.all(
      `SELECT
        source,
        model_id,
        COALESCE(SUM(input_tokens + output_tokens + cache_read + cache_write + reasoning_tokens), 0) AS total_tokens,
        COALESCE(SUM(cost), 0) AS total_cost,
        COUNT(*) AS messages
      FROM messages
      ${whereClause}
      GROUP BY source, model_id
      ORDER BY total_tokens DESC`,
      params
    );

    return {
      date,
      total_tokens: total ? total.total_tokens : 0,
      total_cost: total ? total.total_cost : 0,
      breakdown: bySource
    };
  }

  async exportData(filters = {}) {
    const params = [];
    const whereClause = buildWhere(filters, params);
    return this.all(
      `SELECT
        source,
        model_id,
        session_id,
        timestamp,
        date,
        input_tokens,
        output_tokens,
        cache_read,
        cache_write,
        reasoning_tokens,
        cost,
        agent
      FROM messages
      ${whereClause}
      ORDER BY timestamp DESC`,
      params
    );
  }
}

module.exports = { Database };
