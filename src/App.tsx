import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  KeyRound,
  Minus,
  Moon,
  MousePointer2,
  MoveUpRight,
  PanelRight,
  Search,
  SlidersHorizontal,
  Square,
  Sun,
  Trash2,
  TrendingUp,
  Undo2,
  X,
} from 'lucide-react';
import {
  ApiKeys,
  Candle,
  DrawingItem,
  DrawingTool,
  FeedStatus,
  IndicatorSettings,
  MarketType,
  SymbolItem,
  ThemeMode,
  TickerStats,
  Timeframe,
} from './types';
import { ALL_SYMBOLS, CRYPTO_SYMBOLS, TIMEFRAMES, US_STOCK_SYMBOLS } from './data/symbols';
import { computeTickerFromCandles, subscribeMarketFeed } from './data/marketFeed';
import { ChartWorkspace } from './components/ChartWorkspace';
import { SettingsModal } from './components/SettingsModal';

const STORAGE_THEME = 'pulsechart_theme';
const STORAGE_KEYS = 'pulsechart_api_keys';
const STORAGE_DRAWINGS = 'pulsechart_drawings_v1';

const DRAWING_TOOLS: { id: DrawingTool; label: string; icon: React.ReactNode }[] = [
  { id: 'cursor', label: '十字光标', icon: <MousePointer2 size={16} /> },
  { id: 'trendline', label: '趋势线', icon: <TrendingUp size={16} /> },
  { id: 'hline', label: '水平线', icon: <Minus size={16} /> },
  { id: 'ray', label: '射线', icon: <MoveUpRight size={16} /> },
  { id: 'rect', label: '矩形区间', icon: <Square size={16} /> },
  { id: 'fib', label: '斐波那契', icon: <SlidersHorizontal size={16} /> },
];

function loadSavedKeys(): ApiKeys {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS);
    if (raw) return { alpacaKey: '', alpacaSecret: '', twelveDataKey: '', finnhubKey: '', ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return { alpacaKey: '', alpacaSecret: '', twelveDataKey: '', finnhubKey: '' };
}

function loadSavedDrawings(): Record<string, DrawingItem[]> {
  try {
    const raw = localStorage.getItem(STORAGE_DRAWINGS);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(STORAGE_THEME);
    return saved === 'light' ? 'light' : 'dark';
  });
  const [marketTab, setMarketTab] = useState<MarketType>('crypto');
  const [activeSymbol, setActiveSymbol] = useState<SymbolItem>(CRYPTO_SYMBOLS[0]);
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [candles, setCandles] = useState<Candle[]>([]);
  const [ticker, setTicker] = useState<TickerStats | null>(null);
  const [feedStatus, setFeedStatus] = useState<FeedStatus>('connecting');
  const [sourceLabel, setSourceLabel] = useState<string>('连接中...');

  const [indicators, setIndicators] = useState<IndicatorSettings>({
    ma: true,
    ema: false,
    boll: false,
    vol: true,
    macd: true,
    rsi: true,
  });

  const [activeTool, setActiveTool] = useState<DrawingTool>('cursor');
  const [drawingsBySymbol, setDrawingsBySymbol] = useState<Record<string, DrawingItem[]>>(loadSavedDrawings);
  const [apiKeys, setApiKeys] = useState<ApiKeys>(loadSavedKeys);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [watchlistOpen, setWatchlistOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Sync theme to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_THEME, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0B0E14' : '#F4F6FA');
  }, [theme]);

  // Persist drawings
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DRAWINGS, JSON.stringify(drawingsBySymbol));
    } catch {
      // ignore storage quota
    }
  }, [drawingsBySymbol]);

  // Subscribe to real-time feed
  useEffect(() => {
    setCandles([]);
    const unsubscribe = subscribeMarketFeed(activeSymbol, timeframe, apiKeys, {
      onHistory: (history, initialTicker, label, status) => {
        setCandles(history);
        setTicker(initialTicker);
        setSourceLabel(label);
        setFeedStatus(status);
      },
      onUpdate: (liveCandle) => {
        setCandles((prev) => {
          if (prev.length === 0) return [liveCandle];
          const last = prev[prev.length - 1];
          let next: Candle[];
          if (liveCandle.time === last.time) {
            next = [...prev.slice(0, -1), liveCandle];
          } else if (liveCandle.time > last.time) {
            next = [...prev, liveCandle];
          } else {
            return prev;
          }
          setTicker((prevTicker) => {
            if (!prevTicker) return computeTickerFromCandles(next);
            const baseOpen = prevTicker.price - prevTicker.change;
            const change = liveCandle.close - baseOpen;
            const changePercent = baseOpen ? (change / baseOpen) * 100 : 0;
            return {
              ...prevTicker,
              price: liveCandle.close,
              change,
              changePercent,
              high24h: Math.max(prevTicker.high24h, liveCandle.high),
              low24h: prevTicker.low24h > 0 ? Math.min(prevTicker.low24h, liveCandle.low) : liveCandle.low,
            };
          });
          return next;
        });
      },
      onStatus: (status, label) => {
        setFeedStatus(status);
        if (label) setSourceLabel(label);
      },
    });
    return unsubscribe;
  }, [activeSymbol, timeframe, apiKeys]);

  const currentDrawings = drawingsBySymbol[activeSymbol.symbol] ?? [];

  const handleAddDrawing = useCallback(
    (drawing: DrawingItem) => {
      setDrawingsBySymbol((prev) => ({
        ...prev,
        [activeSymbol.symbol]: [...(prev[activeSymbol.symbol] ?? []), drawing],
      }));
    },
    [activeSymbol.symbol]
  );

  const handleDeleteDrawing = useCallback(
    (id: string) => {
      setDrawingsBySymbol((prev) => ({
        ...prev,
        [activeSymbol.symbol]: (prev[activeSymbol.symbol] ?? []).filter((d) => d.id !== id),
      }));
    },
    [activeSymbol.symbol]
  );

  const handleUndoDrawing = () => {
    setDrawingsBySymbol((prev) => {
      const list = prev[activeSymbol.symbol] ?? [];
      if (list.length === 0) return prev;
      return { ...prev, [activeSymbol.symbol]: list.slice(0, -1) };
    });
  };

  const handleClearDrawings = () => {
    setDrawingsBySymbol((prev) => ({ ...prev, [activeSymbol.symbol]: [] }));
  };

  const handleSaveKeys = (keys: ApiKeys) => {
    setApiKeys(keys);
    localStorage.setItem(STORAGE_KEYS, JSON.stringify(keys));
  };

  const toggleIndicator = (key: keyof IndicatorSettings) => {
    setIndicators((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const filteredSymbols = useMemo(() => {
    const base = marketTab === 'crypto' ? CRYPTO_SYMBOLS : US_STOCK_SYMBOLS;
    const q = searchQuery.trim().toUpperCase();
    if (!q) return base;
    return ALL_SYMBOLS.filter(
      (s) => s.symbol.includes(q) || s.display.includes(q) || s.name.toUpperCase().includes(q)
    );
  }, [marketTab, searchQuery]);

  const handleSelectSymbol = (item: SymbolItem) => {
    setActiveSymbol(item);
    setMarketTab(item.market);
    setMobileDrawerOpen(false);
  };

  const handleCustomTickerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchQuery.trim().toUpperCase().replace('/', '');
    if (!raw) return;
    const existing = ALL_SYMBOLS.find((s) => s.symbol === raw);
    if (existing) {
      handleSelectSymbol(existing);
      return;
    }
    const isCrypto = marketTab === 'crypto' || raw.endsWith('USDT');
    const sym = isCrypto && !raw.endsWith('USDT') ? `${raw}USDT` : raw;
    handleSelectSymbol({
      symbol: sym,
      display: isCrypto ? `${sym.slice(0, -4)}/USDT` : sym,
      name: isCrypto ? '自定义加密对' : '自定义美股标的',
      market: isCrypto ? 'crypto' : 'us_stock',
      basePrice: 100,
      decimals: isCrypto ? 4 : 2,
    });
    setSearchQuery('');
  };

  const isUp = (ticker?.changePercent ?? 0) >= 0;

  const formatCompactVolume = (v?: number) => {
    if (!v) return '--';
    if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
    if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
    return v.toFixed(0);
  };

  const watchlistContent = (
    <>
      <div className="watchlist-tabs">
        <button
          type="button"
          className={`market-tab ${marketTab === 'crypto' ? 'active' : ''}`}
          onClick={() => setMarketTab('crypto')}
        >
          加密货币
        </button>
        <button
          type="button"
          className={`market-tab ${marketTab === 'us_stock' ? 'active' : ''}`}
          onClick={() => setMarketTab('us_stock')}
        >
          美股市场
        </button>
      </div>

      <form className="watchlist-search" onSubmit={handleCustomTickerSubmit}>
        <Search size={14} />
        <input
          type="text"
          placeholder={marketTab === 'crypto' ? '搜索或输入币种 (如 PEPE)' : '搜索或输入代码 (如 PLTR)'}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        {searchQuery && (
          <button type="button" className="clear-search" onClick={() => setSearchQuery('')}>
            <X size={13} />
          </button>
        )}
      </form>

      <div className="watchlist-items">
        {filteredSymbols.map((item) => {
          const isActive = item.symbol === activeSymbol.symbol;
          return (
            <button
              key={item.symbol}
              type="button"
              className={`watchlist-row ${isActive ? 'active' : ''}`}
              onClick={() => handleSelectSymbol(item)}
            >
              <div className="wl-left">
                <span className="wl-symbol">{item.display}</span>
                <span className="wl-name">{item.name}</span>
              </div>
              <span className={`wl-badge ${item.market === 'crypto' ? 'crypto' : 'stock'}`}>
                {item.market === 'crypto' ? 'Crypto' : 'US'}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );

  return (
    <div className="app-shell">
      {/* Level 1: Primary Top Navigation & Ticker Bar */}
      <header className="top-header">
        <div className="header-left">
          <div className="brand">
            <span className="brand-mark">
              <Activity size={16} />
            </span>
            <span className="brand-name">PulseChart</span>
          </div>

          <button
            type="button"
            className="symbol-trigger"
            onClick={() => setMobileDrawerOpen(true)}
            title="切换标的"
          >
            <span className="symbol-main">{activeSymbol.display}</span>
            <span className={`market-pill ${activeSymbol.market === 'crypto' ? 'crypto' : 'stock'}`}>
              {activeSymbol.market === 'crypto' ? '加密' : '美股'}
            </span>
            <ChevronDown size={14} className="mobile-only-inline" />
          </button>

          {/* Primary Price Readout */}
          <div className="ticker-primary">
            <span className={`ticker-price ${isUp ? 'up' : 'down'}`}>
              {ticker ? ticker.price.toFixed(activeSymbol.decimals) : '--'}
            </span>
            <span className={`ticker-change ${isUp ? 'up' : 'down'}`}>
              {ticker ? `${isUp ? '+' : ''}${ticker.changePercent.toFixed(2)}%` : '--'}
            </span>
          </div>

          {/* Secondary 24h Stats (Desktop) */}
          <div className="ticker-metrics desktop-only-flex">
            <div className="metric-item">
              <span className="metric-label">24H 最高</span>
              <span className="metric-val">{ticker ? ticker.high24h.toFixed(activeSymbol.decimals) : '--'}</span>
            </div>
            <div className="metric-item">
              <span className="metric-label">24H 最低</span>
              <span className="metric-val">{ticker ? ticker.low24h.toFixed(activeSymbol.decimals) : '--'}</span>
            </div>
            <div className="metric-item">
              <span className="metric-label">成交量</span>
              <span className="metric-val">{formatCompactVolume(ticker?.volume24h)}</span>
            </div>
          </div>
        </div>

        <div className="header-right">
          <button
            type="button"
            className={`status-pill status-${feedStatus}`}
            onClick={() => setSettingsOpen(true)}
            title="点击配置免费美股数据源"
          >
            <span className="status-dot" />
            <span className="status-text">{sourceLabel}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            title="API 数据源设置"
            aria-label="API 数据源设置"
          >
            <KeyRound size={16} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? '切换白天模式' : '切换黑夜模式'}
            aria-label="切换主题"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <button
            type="button"
            className={`icon-btn desktop-only-inline ${watchlistOpen ? 'active' : ''}`}
            onClick={() => setWatchlistOpen((o) => !o)}
            title="展开/收起自选列表"
            aria-label="切换自选列表"
          >
            <PanelRight size={16} />
          </button>
        </div>
      </header>

      {/* Level 2: Secondary Control Strip (Timeframes & Indicators) */}
      <div className="sub-toolbar">
        <div className="toolbar-group">
          <span className="group-label desktop-only-inline">周期</span>
          <div className="pill-strip">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.value}
                type="button"
                className={`pill-btn ${timeframe === tf.value ? 'active' : ''}`}
                onClick={() => setTimeframe(tf.value)}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>

        <div className="toolbar-divider" />

        <div className="toolbar-group">
          <span className="group-label desktop-only-inline">指标</span>
          <div className="pill-strip">
            {(
              [
                ['ma', 'MA'],
                ['ema', 'EMA'],
                ['boll', 'BOLL'],
                ['vol', 'VOL'],
                ['macd', 'MACD'],
                ['rsi', 'RSI'],
              ] as [keyof IndicatorSettings, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`pill-btn ind-btn ${indicators[key] ? 'active' : ''}`}
                onClick={() => toggleIndicator(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Workspace Area */}
      <div className="workspace-body">
        {/* Left Vertical Drawing Rail (Desktop) */}
        <aside className="drawing-rail desktop-only-flex" aria-label="画线工具栏">
          {DRAWING_TOOLS.map((tool) => (
            <button
              key={tool.id}
              type="button"
              className={`rail-btn ${activeTool === tool.id ? 'active' : ''}`}
              onClick={() => setActiveTool(tool.id)}
              title={tool.label}
            >
              {tool.icon}
            </button>
          ))}
          <div className="rail-divider" />
          <button
            type="button"
            className="rail-btn"
            onClick={handleUndoDrawing}
            disabled={currentDrawings.length === 0}
            title="撤销上一条画线"
          >
            <Undo2 size={16} />
          </button>
          <button
            type="button"
            className="rail-btn danger"
            onClick={handleClearDrawings}
            disabled={currentDrawings.length === 0}
            title="清空当前标的画线"
          >
            <Trash2 size={16} />
          </button>
        </aside>

        {/* Center Level 0 Chart Canvas */}
        <main className="chart-stage">
          <ChartWorkspace
            candles={candles}
            symbolItem={activeSymbol}
            theme={theme}
            indicators={indicators}
            activeTool={activeTool}
            drawings={currentDrawings}
            onAddDrawing={handleAddDrawing}
            onDeleteDrawing={handleDeleteDrawing}
            onToolComplete={() => setActiveTool('cursor')}
          />
        </main>

        {/* Right Watchlist Sidebar (Desktop) */}
        {watchlistOpen && <aside className="watchlist-sidebar desktop-only-flex">{watchlistContent}</aside>}
      </div>

      {/* Mobile Bottom Drawing Dock */}
      <nav className="mobile-drawing-dock mobile-only-flex" aria-label="移动端画线工具">
        {DRAWING_TOOLS.map((tool) => (
          <button
            key={tool.id}
            type="button"
            className={`dock-btn ${activeTool === tool.id ? 'active' : ''}`}
            onClick={() => setActiveTool(tool.id)}
          >
            {tool.icon}
            <span>{tool.label}</span>
          </button>
        ))}
        <button
          type="button"
          className="dock-btn"
          onClick={handleUndoDrawing}
          disabled={currentDrawings.length === 0}
        >
          <Undo2 size={16} />
          <span>撤销</span>
        </button>
        <button
          type="button"
          className="dock-btn danger"
          onClick={handleClearDrawings}
          disabled={currentDrawings.length === 0}
        >
          <Trash2 size={16} />
          <span>清空</span>
        </button>
      </nav>

      {/* Mobile Slide-Over Symbol Drawer */}
      {mobileDrawerOpen && (
        <div className="drawer-backdrop" onClick={() => setMobileDrawerOpen(false)}>
          <div className="drawer-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <span>选择市场与标的</span>
              <button type="button" className="icon-btn" onClick={() => setMobileDrawerOpen(false)}>
                <X size={18} />
              </button>
            </div>
            {watchlistContent}
          </div>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        apiKeys={apiKeys}
        onSave={handleSaveKeys}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
