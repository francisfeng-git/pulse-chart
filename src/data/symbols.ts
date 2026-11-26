import { SymbolItem, Timeframe } from '../types';

export const CRYPTO_SYMBOLS: SymbolItem[] = [
  { symbol: 'BTCUSDT', display: 'BTC/USDT', name: 'Bitcoin', market: 'crypto', decimals: 2 },
  { symbol: 'ETHUSDT', display: 'ETH/USDT', name: 'Ethereum', market: 'crypto', decimals: 2 },
  { symbol: 'SOLUSDT', display: 'SOL/USDT', name: 'Solana', market: 'crypto', decimals: 2 },
  { symbol: 'BNBUSDT', display: 'BNB/USDT', name: 'BNB', market: 'crypto', decimals: 2 },
  { symbol: 'XRPUSDT', display: 'XRP/USDT', name: 'Ripple', market: 'crypto', decimals: 4 },
  { symbol: 'DOGEUSDT', display: 'DOGE/USDT', name: 'Dogecoin', market: 'crypto', decimals: 5 },
  { symbol: 'SUIUSDT', display: 'SUI/USDT', name: 'Sui', market: 'crypto', decimals: 4 },
  { symbol: 'AVAXUSDT', display: 'AVAX/USDT', name: 'Avalanche', market: 'crypto', decimals: 2 },
  { symbol: 'LINKUSDT', display: 'LINK/USDT', name: 'Chainlink', market: 'crypto', decimals: 3 },
  { symbol: 'ADAUSDT', display: 'ADA/USDT', name: 'Cardano', market: 'crypto', decimals: 4 },
];

export const US_STOCK_SYMBOLS: SymbolItem[] = [
  { symbol: 'NVDA', display: 'NVDA', name: 'NVIDIA Corp.', market: 'us_stock', basePrice: 142.5, decimals: 2 },
  { symbol: 'AAPL', display: 'AAPL', name: 'Apple Inc.', market: 'us_stock', basePrice: 234.8, decimals: 2 },
  { symbol: 'TSLA', display: 'TSLA', name: 'Tesla Inc.', market: 'us_stock', basePrice: 345.2, decimals: 2 },
  { symbol: 'MSFT', display: 'MSFT', name: 'Microsoft', market: 'us_stock', basePrice: 428.6, decimals: 2 },
  { symbol: 'AMZN', display: 'AMZN', name: 'Amazon.com', market: 'us_stock', basePrice: 211.4, decimals: 2 },
  { symbol: 'GOOGL', display: 'GOOGL', name: 'Alphabet Inc.', market: 'us_stock', basePrice: 178.9, decimals: 2 },
  { symbol: 'META', display: 'META', name: 'Meta Platforms', market: 'us_stock', basePrice: 592.3, decimals: 2 },
  { symbol: 'AMD', display: 'AMD', name: 'AMD Inc.', market: 'us_stock', basePrice: 141.7, decimals: 2 },
  { symbol: 'SPY', display: 'SPY', name: 'SPDR S&P 500 ETF', market: 'us_stock', basePrice: 598.4, decimals: 2 },
  { symbol: 'QQQ', display: 'QQQ', name: 'Invesco QQQ Trust', market: 'us_stock', basePrice: 512.1, decimals: 2 },
];

export const ALL_SYMBOLS: SymbolItem[] = [...CRYPTO_SYMBOLS, ...US_STOCK_SYMBOLS];

export const TIMEFRAMES: { value: Timeframe; label: string; seconds: number }[] = [
  { value: '1m', label: '1分', seconds: 60 },
  { value: '5m', label: '5分', seconds: 300 },
  { value: '15m', label: '15分', seconds: 900 },
  { value: '1h', label: '1时', seconds: 3600 },
  { value: '4h', label: '4时', seconds: 14400 },
  { value: '1d', label: '日线', seconds: 86400 },
];

export function getTimeframeSeconds(tf: Timeframe): number {
  return TIMEFRAMES.find((t) => t.value === tf)?.seconds ?? 60;
}
