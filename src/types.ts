export type MarketType = 'crypto' | 'us_stock';

export type ThemeMode = 'dark' | 'light';

export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

export interface Candle {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SymbolItem {
  symbol: string;       // e.g. 'BTCUSDT' or 'AAPL'
  display: string;      // e.g. 'BTC/USDT' or 'AAPL'
  name: string;         // e.g. 'Bitcoin' or 'Apple Inc.'
  market: MarketType;
  basePrice?: number;   // Reference price for demo fallback
  decimals: number;
}

export interface TickerStats {
  price: number;
  change: number;
  changePercent: number;
  high24h: number;
  low24h: number;
  volume24h: number;
}

export interface WatchlistQuote {
  price: number;
  changePercent: number;
}

export interface IndicatorSettings {
  ma: boolean;
  ema: boolean;
  boll: boolean;
  vol: boolean;
  macd: boolean;
  rsi: boolean;
}

export type DrawingTool = 'cursor' | 'trendline' | 'hline' | 'ray' | 'rect' | 'fib';

export type LineDashStyle = 'solid' | 'dashed' | 'dotted';

export interface DrawingStyle {
  color: string;
  lineWidth: number;
  lineStyle: LineDashStyle;
}

export interface DrawingPoint {
  time: number;
  price: number;
}

export interface DrawingItem {
  id: string;
  tool: Exclude<DrawingTool, 'cursor'>;
  points: DrawingPoint[];
  color: string;
  lineWidth?: number;
  lineStyle?: LineDashStyle;
}

export interface ApiKeys {
  alpacaKey: string;
  alpacaSecret: string;
}

export type FeedStatus = 'connecting' | 'live' | 'demo' | 'error';
