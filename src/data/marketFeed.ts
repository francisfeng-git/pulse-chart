import { ApiKeys, Candle, FeedStatus, SymbolItem, TickerStats, Timeframe } from '../types';
import { getTimeframeSeconds } from './symbols';

const OKX_BAR_MAP: Record<Timeframe, string> = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '1h': '1H',
  '4h': '4H',
  '1d': '1D',
};

const TWELVEDATA_INTERVAL_MAP: Record<Timeframe, string> = {
  '1m': '1min',
  '5m': '5min',
  '15m': '15min',
  '1h': '1h',
  '4h': '4h',
  '1d': '1day',
};

const ALPACA_TF_MAP: Record<Timeframe, string> = {
  '1m': '1Min',
  '5m': '5Min',
  '15m': '15Min',
  '1h': '1Hour',
  '4h': '4Hour',
  '1d': '1Day',
};

function toOkxInstId(symbol: string): string {
  if (symbol.endsWith('USDT')) {
    return `${symbol.slice(0, -4)}-USDT`;
  }
  return symbol;
}

export function computeTickerFromCandles(candles: Candle[]): TickerStats {
  if (candles.length === 0) {
    return { price: 0, change: 0, changePercent: 0, high24h: 0, low24h: 0, volume24h: 0 };
  }
  const latest = candles[candles.length - 1];
  const refIdx = Math.max(0, candles.length - 25);
  const ref = candles[refIdx];
  let high = -Infinity;
  let low = Infinity;
  let vol = 0;
  for (let i = refIdx; i < candles.length; i++) {
    if (candles[i].high > high) high = candles[i].high;
    if (candles[i].low < low) low = candles[i].low;
    vol += candles[i].volume;
  }
  const change = latest.close - ref.open;
  const changePercent = ref.open ? (change / ref.open) * 100 : 0;
  return {
    price: latest.close,
    change,
    changePercent,
    high24h: high,
    low24h: low,
    volume24h: vol,
  };
}

// Deterministic seeded pseudo-random for realistic US stock demo history
function createSeededRandom(seedStr: string) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDemoCandles(symbol: SymbolItem, timeframe: Timeframe, count = 240): Candle[] {
  const step = getTimeframeSeconds(timeframe);
  const nowSec = Math.floor(Date.now() / 1000);
  const latestSlot = Math.floor(nowSec / step) * step;
  const base = symbol.basePrice ?? 150;
  const rand = createSeededRandom(`${symbol.symbol}-${timeframe}`);

  const volatility = timeframe === '1d' ? 0.018 : timeframe === '4h' ? 0.011 : timeframe === '1h' ? 0.0065 : 0.0032;
  const candles: Candle[] = [];
  let price = base * (0.94 + rand() * 0.12);

  for (let i = count - 1; i >= 0; i--) {
    const time = latestSlot - i * step;
    const drift = (base - price) * 0.008;
    const shock = (rand() - 0.495) * 2 * volatility * price;
    const open = price;
    const close = Math.max(1, open + drift + shock);
    const wickUp = rand() * volatility * price * 0.85;
    const wickDown = rand() * volatility * price * 0.85;
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(0.5, Math.min(open, close) - wickDown);
    const volume = Math.round((80000 + rand() * 450000) * (1 + Math.abs(close - open) / (price * volatility + 0.001)));

    candles.push({
      time,
      open: Number(open.toFixed(symbol.decimals)),
      high: Number(high.toFixed(symbol.decimals)),
      low: Number(low.toFixed(symbol.decimals)),
      close: Number(close.toFixed(symbol.decimals)),
      volume,
    });
    price = close;
  }
  return candles;
}

async function fetchBinanceHistory(symbol: string, timeframe: Timeframe, limit = 300): Promise<Candle[]> {
  const endpoints = [
    `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${timeframe}&limit=${limit}`,
    `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${timeframe}&limit=${limit}`,
  ];
  for (const url of endpoints) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const raw: unknown[][] = await res.json();
      if (!Array.isArray(raw) || raw.length === 0) continue;
      return raw.map((d) => ({
        time: Math.floor(Number(d[0]) / 1000),
        open: Number(d[1]),
        high: Number(d[2]),
        low: Number(d[3]),
        close: Number(d[4]),
        volume: Number(d[5]),
      }));
    } catch {
      // try next endpoint
    }
  }
  throw new Error('Binance REST unavailable');
}

async function fetchOkxHistory(symbol: string, timeframe: Timeframe, limit = 300): Promise<Candle[]> {
  const instId = toOkxInstId(symbol);
  const bar = OKX_BAR_MAP[timeframe];
  const url = `https://www.okx.com/api/v5/market/candles?instId=${instId}&bar=${bar}&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('OKX REST unavailable');
  const json = await res.json();
  if (!json?.data || !Array.isArray(json.data) || json.data.length === 0) {
    throw new Error('OKX empty data');
  }
  return json.data
    .map((d: string[]) => ({
      time: Math.floor(Number(d[0]) / 1000),
      open: Number(d[1]),
      high: Number(d[2]),
      low: Number(d[3]),
      close: Number(d[4]),
      volume: Number(d[5]),
    }))
    .reverse();
}

async function fetchCrypto24hTicker(symbol: string): Promise<TickerStats | null> {
  try {
    const res = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${symbol}`);
    if (!res.ok) return null;
    const d = await res.json();
    return {
      price: Number(d.lastPrice),
      change: Number(d.priceChange),
      changePercent: Number(d.priceChangePercent),
      high24h: Number(d.highPrice),
      low24h: Number(d.lowPrice),
      volume24h: Number(d.volume),
    };
  } catch {
    return null;
  }
}

async function fetchTwelveDataHistory(symbol: string, timeframe: Timeframe, apiKey: string): Promise<Candle[]> {
  const interval = TWELVEDATA_INTERVAL_MAP[timeframe];
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=${interval}&outputsize=250&apikey=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('TwelveData REST failed');
  const json = await res.json();
  if (json.status === 'error' || !Array.isArray(json.values)) {
    throw new Error(json.message || 'TwelveData error');
  }
  return json.values
    .map((v: { datetime: string; open: string; high: string; low: string; close: string; volume?: string }) => ({
      time: Math.floor(new Date(v.datetime.replace(' ', 'T') + 'Z').getTime() / 1000),
      open: Number(v.open),
      high: Number(v.high),
      low: Number(v.low),
      close: Number(v.close),
      volume: Number(v.volume ?? 0),
    }))
    .reverse();
}

async function fetchAlpacaHistory(
  symbol: string,
  timeframe: Timeframe,
  apiKey: string,
  apiSecret: string
): Promise<Candle[]> {
  const tf = ALPACA_TF_MAP[timeframe];
  const start = new Date(Date.now() - 1000 * 60 * 60 * 24 * (timeframe === '1d' ? 365 : 14)).toISOString();
  const url = `https://data.alpaca.markets/v2/stocks/${encodeURIComponent(symbol)}/bars?timeframe=${tf}&start=${encodeURIComponent(start)}&limit=300&feed=iex`;
  const res = await fetch(url, {
    headers: {
      'APCA-API-KEY-ID': apiKey,
      'APCA-API-SECRET-KEY': apiSecret,
    },
  });
  if (!res.ok) throw new Error('Alpaca REST failed');
  const json = await res.json();
  if (!Array.isArray(json.bars) || json.bars.length === 0) {
    throw new Error('Alpaca empty bars');
  }
  return json.bars.map((b: { t: string; o: number; h: number; l: number; c: number; v: number }) => ({
    time: Math.floor(new Date(b.t).getTime() / 1000),
    open: b.o,
    high: b.h,
    low: b.l,
    close: b.c,
    volume: b.v,
  }));
}

export interface SubscriptionCallbacks {
  onHistory: (candles: Candle[], ticker: TickerStats, sourceLabel: string, status: FeedStatus) => void;
  onUpdate: (candle: Candle) => void;
  onStatus?: (status: FeedStatus, sourceLabel?: string) => void;
}

export function subscribeMarketFeed(
  symbolItem: SymbolItem,
  timeframe: Timeframe,
  apiKeys: ApiKeys,
  callbacks: SubscriptionCallbacks
): () => void {
  let cancelled = false;
  let ws: WebSocket | null = null;
  let timer: number | null = null;

  const cleanup = () => {
    cancelled = true;
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
      ws = null;
    }
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  };

  const startDemoStream = (initialCandles: Candle[], label: string) => {
    if (cancelled) return;
    const step = getTimeframeSeconds(timeframe);
    let last = { ...initialCandles[initialCandles.length - 1] };

    timer = window.setInterval(() => {
      if (cancelled) return;
      const nowSec = Math.floor(Date.now() / 1000);
      const slot = Math.floor(nowSec / step) * step;
      const movePct = (Math.random() - 0.495) * 0.0022;
      const nextClose = Number(Math.max(0.01, last.close * (1 + movePct)).toFixed(symbolItem.decimals));

      if (slot > last.time) {
        last = {
          time: slot,
          open: last.close,
          high: Math.max(last.close, nextClose),
          low: Math.min(last.close, nextClose),
          close: nextClose,
          volume: Math.round(1500 + Math.random() * 12000),
        };
      } else {
        last = {
          ...last,
          high: Math.max(last.high, nextClose),
          low: Math.min(last.low, nextClose),
          close: nextClose,
          volume: last.volume + Math.round(400 + Math.random() * 3200),
        };
      }
      callbacks.onUpdate(last);
    }, 1200);

    callbacks.onStatus?.('demo', label);
  };

  const connectBinanceWs = (fallbackCandles: Candle[]) => {
    const stream = `${symbolItem.symbol.toLowerCase()}@kline_${timeframe}`;
    const wsUrl = `wss://data-stream.binance.vision/ws/${stream}`;
    let opened = false;
    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        opened = true;
        if (!cancelled) callbacks.onStatus?.('live', 'Binance 实时');
      };
      ws.onmessage = (event) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(event.data);
          const k = msg.k;
          if (!k) return;
          callbacks.onUpdate({
            time: Math.floor(Number(k.t) / 1000),
            open: Number(k.o),
            high: Number(k.h),
            low: Number(k.l),
            close: Number(k.c),
            volume: Number(k.v),
          });
        } catch {
          // ignore malformed frames
        }
      };
      ws.onerror = () => {
        if (!opened && !cancelled) {
          connectOkxWs(fallbackCandles);
        }
      };
    } catch {
      connectOkxWs(fallbackCandles);
    }
  };

  const connectOkxWs = (fallbackCandles: Candle[]) => {
    if (cancelled) return;
    const instId = toOkxInstId(symbolItem.symbol);
    const channel = `candle${OKX_BAR_MAP[timeframe]}`;
    let opened = false;
    try {
      ws = new WebSocket('wss://ws.okx.com:8443/ws/v5/public');
      ws.onopen = () => {
        opened = true;
        ws?.send(JSON.stringify({ op: 'subscribe', args: [{ channel, instId }] }));
        if (!cancelled) callbacks.onStatus?.('live', 'OKX 实时');
      };
      ws.onmessage = (event) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(event.data);
          if (!Array.isArray(msg.data) || msg.data.length === 0) return;
          const d = msg.data[0];
          callbacks.onUpdate({
            time: Math.floor(Number(d[0]) / 1000),
            open: Number(d[1]),
            high: Number(d[2]),
            low: Number(d[3]),
            close: Number(d[4]),
            volume: Number(d[5]),
          });
        } catch {
          // ignore
        }
      };
      ws.onerror = () => {
        if (!opened && !cancelled) {
          startDemoStream(fallbackCandles, '离线模拟');
        }
      };
    } catch {
      startDemoStream(fallbackCandles, '离线模拟');
    }
  };

  const connectFinnhubWs = (lastCandle: Candle) => {
    if (!apiKeys.finnhubKey || cancelled) return;
    const step = getTimeframeSeconds(timeframe);
    let current = { ...lastCandle };
    try {
      ws = new WebSocket(`wss://ws.finnhub.io?token=${encodeURIComponent(apiKeys.finnhubKey)}`);
      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: 'subscribe', symbol: symbolItem.symbol }));
        if (!cancelled) callbacks.onStatus?.('live', 'Finnhub 实时');
      };
      ws.onmessage = (event) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(event.data);
          if (msg.type !== 'trade' || !Array.isArray(msg.data) || msg.data.length === 0) return;
          const trade = msg.data[msg.data.length - 1];
          const price = Number(trade.p);
          const vol = Number(trade.v ?? 0);
          const slot = Math.floor(Math.floor(Number(trade.t) / 1000) / step) * step;
          if (slot > current.time) {
            current = { time: slot, open: current.close, high: price, low: price, close: price, volume: vol };
          } else {
            current = {
              ...current,
              high: Math.max(current.high, price),
              low: Math.min(current.low, price),
              close: price,
              volume: current.volume + vol,
            };
          }
          callbacks.onUpdate(current);
        } catch {
          // ignore
        }
      };
    } catch {
      // fallback silently
    }
  };

  const init = async () => {
    callbacks.onStatus?.('connecting', '连接中...');

    if (symbolItem.market === 'crypto') {
      try {
        const [candles, ticker24] = await Promise.all([
          fetchBinanceHistory(symbolItem.symbol, timeframe),
          fetchCrypto24hTicker(symbolItem.symbol),
        ]);
        if (cancelled) return;
        callbacks.onHistory(candles, ticker24 ?? computeTickerFromCandles(candles), 'Binance 实时', 'live');
        connectBinanceWs(candles);
        return;
      } catch {
        try {
          const candles = await fetchOkxHistory(symbolItem.symbol, timeframe);
          if (cancelled) return;
          callbacks.onHistory(candles, computeTickerFromCandles(candles), 'OKX 实时', 'live');
          connectOkxWs(candles);
          return;
        } catch {
          const demo = generateDemoCandles(symbolItem, timeframe);
          if (cancelled) return;
          callbacks.onHistory(demo, computeTickerFromCandles(demo), '网络受限 · 模拟模式', 'demo');
          startDemoStream(demo, '网络受限 · 模拟模式');
          return;
        }
      }
    }

    // US Stocks
    if (apiKeys.alpacaKey && apiKeys.alpacaSecret) {
      try {
        const candles = await fetchAlpacaHistory(
          symbolItem.symbol,
          timeframe,
          apiKeys.alpacaKey,
          apiKeys.alpacaSecret
        );
        if (cancelled) return;
        callbacks.onHistory(candles, computeTickerFromCandles(candles), 'Alpaca 实时', 'live');
        if (apiKeys.finnhubKey) {
          connectFinnhubWs(candles[candles.length - 1]);
        } else {
          timer = window.setInterval(async () => {
            if (cancelled) return;
            try {
              const fresh = await fetchAlpacaHistory(
                symbolItem.symbol,
                timeframe,
                apiKeys.alpacaKey,
                apiKeys.alpacaSecret
              );
              if (!cancelled && fresh.length > 0) {
                callbacks.onUpdate(fresh[fresh.length - 1]);
              }
            } catch {
              // ignore transient poll error
            }
          }, 15000);
        }
        return;
      } catch {
        // fall through
      }
    }

    if (apiKeys.twelveDataKey) {
      try {
        const candles = await fetchTwelveDataHistory(symbolItem.symbol, timeframe, apiKeys.twelveDataKey);
        if (cancelled) return;
        callbacks.onHistory(candles, computeTickerFromCandles(candles), 'Twelve Data', 'live');
        if (apiKeys.finnhubKey) {
          connectFinnhubWs(candles[candles.length - 1]);
        }
        return;
      } catch {
        // fall through
      }
    }

    // Out-of-the-box demo stream for US stocks (with optional Finnhub WS overlay)
    const demo = generateDemoCandles(symbolItem, timeframe);
    if (cancelled) return;
    if (apiKeys.finnhubKey) {
      callbacks.onHistory(demo, computeTickerFromCandles(demo), 'Finnhub 实时', 'live');
      connectFinnhubWs(demo[demo.length - 1]);
    } else {
      callbacks.onHistory(demo, computeTickerFromCandles(demo), '模拟实时 (可配免费API)', 'demo');
      startDemoStream(demo, '模拟实时 (可配免费API)');
    }
  };

  init();
  return cleanup;
}
