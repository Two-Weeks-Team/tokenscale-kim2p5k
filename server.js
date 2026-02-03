const path = require('path');
const express = require('express');
const { Database } = require('./src/database');
const { scanAll } = require('./src/scanner');

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;

function logError(context, error) {
  const timestamp = new Date().toISOString();
  console.error(`[${timestamp}] ERROR in ${context}:`, error.message);
  if (process.env.DEBUG) {
    console.error(error.stack);
  }
}

function parseFilters(query) {
  const start = typeof query.start === 'string' ? query.start : undefined;
  const end = typeof query.end === 'string' ? query.end : undefined;
  const sources = typeof query.sources === 'string'
    ? query.sources.split(',').map((value) => value.trim()).filter(Boolean)
    : undefined;
  return { start, end, sources };
}

async function startServer() {
  const dbPath = path.join(__dirname, 'data', 'tokenscale-kim2p5k.sqlite');
  const db = new Database(dbPath);
  await db.init();

  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  app.get('/api/stats', async (req, res) => {
    try {
      const data = await db.getStats(parseFilters(req.query));
      res.json(data);
    } catch (error) {
      logError('GET /api/stats', error);
      res.status(500).json({ error: 'Failed to load stats', message: error.message });
    }
  });

  app.get('/api/daily', async (req, res) => {
    try {
      const filters = parseFilters(req.query);
      if (typeof req.query.date === 'string') {
        const detail = await db.getDailyDetail(req.query.date, filters.sources);
        res.json(detail);
        return;
      }
      const data = await db.getDaily(filters);
      res.json(data);
    } catch (error) {
      logError('GET /api/daily', error);
      res.status(500).json({ error: 'Failed to load daily data', message: error.message });
    }
  });

  app.get('/api/by-source', async (req, res) => {
    try {
      const data = await db.getBySource(parseFilters(req.query));
      res.json(data);
    } catch (error) {
      logError('GET /api/by-source', error);
      res.status(500).json({ error: 'Failed to load source data', message: error.message });
    }
  });

  app.get('/api/graph-data', async (req, res) => {
    try {
      const data = await db.getGraphData(parseFilters(req.query));
      res.json(data);
    } catch (error) {
      logError('GET /api/graph-data', error);
      res.status(500).json({ error: 'Failed to load graph data', message: error.message });
    }
  });

  app.post('/api/refresh', async (req, res) => {
    try {
      const result = await scanAll(db);
      res.json({ ok: true, result });
    } catch (error) {
      logError('POST /api/refresh', error);
      res.status(500).json({ ok: false, error: 'Failed to rescan', message: error.message });
    }
  });

  app.get('/api/export', async (req, res) => {
    try {
      const filters = parseFilters(req.query);
      const format = req.query.format || 'json';
      const data = await db.exportData(filters);

      if (format === 'csv') {
        const headers = ['source', 'model_id', 'session_id', 'timestamp', 'date', 'input_tokens', 'output_tokens', 'cache_read', 'cache_write', 'reasoning_tokens', 'cost', 'agent'];
        const csvRows = [headers.join(',')];
        for (const row of data) {
          csvRows.push(headers.map(h => JSON.stringify(row[h] || '')).join(','));
        }
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="tokenscale-export-${new Date().toISOString().split('T')[0]}.csv"`);
        res.send(csvRows.join('\n'));
      } else {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="tokenscale-export-${new Date().toISOString().split('T')[0]}.json"`);
        res.json(data);
      }
    } catch (error) {
      logError('GET /api/export', error);
      res.status(500).json({ error: 'Failed to export data', message: error.message });
    }
  });

  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  app.listen(PORT, async () => {
    await scanAll(db);
    console.log(`tokenscale-kim2p5k by kimi2p5k running on http://localhost:${PORT}`);
  });
}

startServer();
