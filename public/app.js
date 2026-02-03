const { useEffect, useMemo, useRef, useState } = React;
const {
  format,
  parseISO,
  startOfWeek,
  eachDayOfInterval,
  startOfYear,
  endOfYear,
  subDays
} = dateFns;

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatCost(value) {
  const amount = Number(value || 0);
  return `$${amount.toFixed(4)}`;
}

function buildQueryParams({ start, end, sources }) {
  const params = new URLSearchParams();
  if (start) params.set('start', start);
  if (end) params.set('end', end);
  if (sources && sources.length) params.set('sources', sources.join(','));
  return params.toString();
}

function ContributionGraph({ dataMap, year, onSelectDate, selectedDate, rangeStart, rangeEnd }) {
  const canvasRef = useRef(null);
  const [tooltip, setTooltip] = useState(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const startDate = startOfYear(new Date(year, 0, 1));
    const endDate = endOfYear(new Date(year, 0, 1));
    const displayStart = startOfWeek(startDate, { weekStartsOn: 0 });
    const days = eachDayOfInterval({ start: displayStart, end: endDate });

    const cell = 12;
    const gap = 3;
    const columns = Math.ceil(days.length / 7);
    const width = columns * (cell + gap) + gap;
    const height = 7 * (cell + gap) + gap;
    canvas.width = width * window.devicePixelRatio;
    canvas.height = height * window.devicePixelRatio;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    ctx.clearRect(0, 0, width, height);

    const values = [];
    days.forEach((day) => {
      const key = format(day, 'yyyy-MM-dd');
      if (day >= rangeStart && day <= rangeEnd) {
        values.push(dataMap[key] || 0);
      }
    });
    const maxValue = Math.max(...values, 0);

    const cells = [];
    days.forEach((day, index) => {
      const row = day.getDay();
      const col = Math.floor(index / 7);
      const x = gap + col * (cell + gap);
      const y = gap + row * (cell + gap);
      const key = format(day, 'yyyy-MM-dd');
      const value = dataMap[key] || 0;
      const outOfRange = day < startDate || day > endDate || day < rangeStart || day > rangeEnd;
      let color = getComputedStyle(document.documentElement).getPropertyValue('--heat-0');
      if (!outOfRange && value > 0 && maxValue > 0) {
        const ratio = value / maxValue;
        if (ratio > 0.75) color = getComputedStyle(document.documentElement).getPropertyValue('--heat-4');
        else if (ratio > 0.5) color = getComputedStyle(document.documentElement).getPropertyValue('--heat-3');
        else if (ratio > 0.25) color = getComputedStyle(document.documentElement).getPropertyValue('--heat-2');
        else color = getComputedStyle(document.documentElement).getPropertyValue('--heat-1');
      }
      ctx.fillStyle = outOfRange ? '#f5f5f5' : color;
      ctx.fillRect(x, y, cell, cell);

      if (!outOfRange) {
        cells.push({ x, y, size: cell, date: key, value });
      }
    });

    canvas.__cells = cells;
  }, [dataMap, year, rangeStart, rangeEnd]);

  function handleMouseMove(event) {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.__cells) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const cell = canvas.__cells.find(
      (item) => x >= item.x && x <= item.x + item.size && y >= item.y && y <= item.y + item.size
    );
    if (cell) {
      setTooltip({
        left: cell.x + cell.size / 2,
        top: cell.y,
        date: cell.date,
        value: cell.value
      });
    } else {
      setTooltip(null);
    }
  }

  function handleMouseLeave() {
    setTooltip(null);
  }

  function handleClick(event) {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.__cells) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const cell = canvas.__cells.find(
      (item) => x >= item.x && x <= item.x + item.size && y >= item.y && y <= item.y + item.size
    );
    if (cell && onSelectDate) {
      onSelectDate(cell.date);
    }
  }

  return (
    <div className="graph-wrapper">
      <canvas
        className="graph-canvas"
        ref={canvasRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        aria-label="Token usage contribution graph"
      />
      {tooltip && (
        <div className="graph-tooltip" style={{ left: tooltip.left, top: tooltip.top }}>
          {tooltip.date} · {formatNumber(tooltip.value)} tokens
        </div>
      )}
    </div>
  );
}

function App() {
  const today = new Date();
  const [range, setRange] = useState('month');
  const [customStart, setCustomStart] = useState(format(subDays(today, 29), 'yyyy-MM-dd'));
  const [customEnd, setCustomEnd] = useState(format(today, 'yyyy-MM-dd'));
  const [year, setYear] = useState(today.getFullYear());
  const [sources, setSources] = useState({
    opencode: true,
    claude: true,
    codex: true,
    gemini: true
  });
  const [stats, setStats] = useState({ total_tokens: 0, total_cost: 0, active_days: 0 });
  const [daily, setDaily] = useState([]);
  const [bySource, setBySource] = useState([]);
  const [graphData, setGraphData] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [detail, setDetail] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(false);

  const activeSources = useMemo(
    () => Object.keys(sources).filter((key) => sources[key]),
    [sources]
  );

  const { start, end } = useMemo(() => {
    if (range === 'today') {
      const value = format(today, 'yyyy-MM-dd');
      return { start: value, end: value };
    }
    if (range === 'week') {
      return { start: format(subDays(today, 6), 'yyyy-MM-dd'), end: format(today, 'yyyy-MM-dd') };
    }
    if (range === 'month') {
      return { start: format(subDays(today, 29), 'yyyy-MM-dd'), end: format(today, 'yyyy-MM-dd') };
    }
    return { start: customStart, end: customEnd };
  }, [range, customStart, customEnd, today]);

  const rangeStartDate = useMemo(() => parseISO(start), [start]);
  const rangeEndDate = useMemo(() => parseISO(end), [end]);

  useEffect(() => {
    setYear(rangeStartDate.getFullYear());
  }, [rangeStartDate]);

  useEffect(() => {
    const query = buildQueryParams({ start, end, sources: activeSources });
    const fetchAll = async () => {
      setLoading(true);
      setError(null);
      try {
        const [statsRes, dailyRes, sourceRes, graphRes] = await Promise.all([
          fetch(`/api/stats?${query}`).then((res) => res.json()),
          fetch(`/api/daily?${query}`).then((res) => res.json()),
          fetch(`/api/by-source?${query}`).then((res) => res.json()),
          fetch(`/api/graph-data?${query}`).then((res) => res.json())
        ]);
        setStats(statsRes);
        setDaily(dailyRes);
        setBySource(sourceRes);
        setGraphData(graphRes);
      } catch (err) {
        setError('Failed to load data. Please try again.');
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, [start, end, activeSources.join(',')]);

  useEffect(() => {
    if (!selectedDate) {
      setDetail(null);
      return;
    }
    const query = buildQueryParams({ sources: activeSources });
    fetch(`/api/daily?date=${selectedDate}&${query}`)
      .then((res) => res.json())
      .then((data) => setDetail(data));
  }, [selectedDate, activeSources.join(',')]);

  const graphMap = useMemo(() => {
    const map = {};
    graphData.forEach((item) => {
      map[item.date] = item.total_tokens;
    });
    return map;
  }, [graphData]);

  async function handleRefresh() {
    setRefreshing(true);
    await fetch('/api/refresh', { method: 'POST' });
    setRefreshing(false);
    const query = buildQueryParams({ start, end, sources: activeSources });
    const [statsRes, dailyRes, sourceRes, graphRes] = await Promise.all([
      fetch(`/api/stats?${query}`).then((res) => res.json()),
      fetch(`/api/daily?${query}`).then((res) => res.json()),
      fetch(`/api/by-source?${query}`).then((res) => res.json()),
      fetch(`/api/graph-data?${query}`).then((res) => res.json())
    ]);
    setStats(statsRes);
    setDaily(dailyRes);
    setBySource(sourceRes);
    setGraphData(graphRes);
  }

  function handleExport(format = 'json') {
    const query = buildQueryParams({ start, end, sources: activeSources });
    window.open(`/api/export?${query}&format=${format}`, '_blank');
  }

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      handleRefresh();
    }, 60000);
    return () => clearInterval(interval);
  }, [autoRefresh, start, end, activeSources.join(',')]);

  return (
    <div className="app">
      <div className="header">
        <div>
          <h1 className="title">tokscale-clone</h1>
          <div className="subtitle">Local token usage across OpenCode, Claude, Codex, Gemini</div>
        </div>
        <div className="cta-row">
          <button className="refresh-btn" onClick={handleRefresh} disabled={refreshing}>
            {refreshing ? 'Scanning...' : 'Rescan Sessions'}
          </button>
          <button className="export-btn" onClick={() => handleExport('json')}>
            Export JSON
          </button>
          <button className="export-btn" onClick={() => handleExport('csv')}>
            Export CSV
          </button>
          <label className="auto-refresh-toggle">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            Auto-refresh
          </label>
          <span className="chip">Range: {start} to {end}</span>
        </div>
      </div>

      {loading && (
        <div className="loading-overlay">
          <div className="loading-spinner"></div>
          <p>Loading data...</p>
        </div>
      )}

      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button onClick={() => window.location.reload()}>Retry</button>
        </div>
      )}

      <div className="layout">
        <div className="panel">
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-label">Total Tokens</div>
              <div className="stat-value">{formatNumber(stats.total_tokens)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Total Cost</div>
              <div className="stat-value">{formatCost(stats.total_cost)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Active Days</div>
              <div className="stat-value">{formatNumber(stats.active_days)}</div>
            </div>
          </div>

          <div className="filters">
            <div className="filter-group">
              {['today', 'week', 'month', 'custom'].map((value) => (
                <button
                  key={value}
                  className={`filter-button ${range === value ? 'active' : ''}`}
                  onClick={() => setRange(value)}
                >
                  {value}
                </button>
              ))}
            </div>
            <div className="filter-group">
              {Object.keys(sources).map((key) => (
                <button
                  key={key}
                  className={`source-toggle ${sources[key] ? 'active' : ''}`}
                  onClick={() => setSources((prev) => ({ ...prev, [key]: !prev[key] }))}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>

          {range === 'custom' && (
            <div className="date-inputs">
              <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} />
              <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} />
            </div>
          )}

          <div className="year-nav">
            <button onClick={() => setYear((prev) => prev - 1)}>&larr; {year - 1}</button>
            <div>
              <strong>{year}</strong>
            </div>
            <button onClick={() => setYear((prev) => prev + 1)}>{year + 1} &rarr;</button>
          </div>

          <ContributionGraph
            dataMap={graphMap}
            year={year}
            rangeStart={rangeStartDate}
            rangeEnd={rangeEndDate}
            onSelectDate={setSelectedDate}
            selectedDate={selectedDate}
          />

          <div className="list" style={{ marginTop: '16px' }}>
            <div className="list-item">
              <strong>Daily Activity</strong>
              <div className="muted">Tap a square to see details.</div>
            </div>
            {daily.slice(-7).reverse().map((item) => (
              <div key={item.date} className="list-item">
                <strong>{item.date}</strong>
                <div className="muted">{formatNumber(item.total_tokens)} tokens · {formatCost(item.total_cost)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="list">
            <div className="list-item">
              <strong>By Platform</strong>
              <div className="muted">Breakdown for selected range</div>
            </div>
            {bySource.map((item) => (
              <div key={item.source} className="list-item">
                <strong>{item.source}</strong>
                <div className="muted">
                  {formatNumber(item.total_tokens)} tokens · {formatCost(item.total_cost)} · {item.active_days} days
                </div>
              </div>
            ))}
          </div>

          <div className="list" style={{ marginTop: '18px' }}>
            <div className="list-item">
              <strong>Daily Detail</strong>
              <div className="muted">{selectedDate || 'Select a date in the graph'}</div>
            </div>
            {detail && (
              <div className="list-item">
                <div className="muted">
                  {formatNumber(detail.total_tokens)} tokens · {formatCost(detail.total_cost)}
                </div>
                <table className="detail-table">
                  <thead>
                    <tr>
                      <th>Source</th>
                      <th>Model</th>
                      <th>Tokens</th>
                      <th>Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.breakdown.map((row, index) => (
                      <tr key={`${row.source}-${row.model_id}-${index}`}>
                        <td>{row.source}</td>
                        <td>{row.model_id}</td>
                        <td>{formatNumber(row.total_tokens)}</td>
                        <td>{formatCost(row.total_cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
