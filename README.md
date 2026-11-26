# PulseChart — 轻量化实时美股 & 加密 K 线图表

基于 React + TypeScript + TradingView Lightweight Charts 构建的轻量化交易图表网站。

## 核心特性

- **实时行情**：加密货币默认直连 Binance / OKX 公开 REST + WebSocket 实时 K 线；美股支持内置模拟实时流，并可在右上角「API 设置」中一键填入免费的 Alpaca / Twelve Data / Finnhub API Key 切换真实行情。
- **黑夜 / 白天双主题**：3 级视觉层级配色，兼顾长时间盯盘与日间阅读。
- **技术指标与实时标注**：主图支持 MA(7/25/99)、EMA(12/26)、BOLL(20,2)、VOL；副图支持独立同步的 MACD(12,26,9) 与 RSI(6,12,24) 及 70/30 超买超卖参考线。
- **基础画线工具**：趋势线、水平支撑/阻力线、射线、矩形区间、斐波那契回撤（支持撤销、选中删除及按标的本地持久化）。
- **自适应手机浏览器**：移动端自动切换紧凑顶栏、滑动抽屉自选列表与底部画线工具栏。

## 本地运行

```bash
npm install
npm run dev
```

## 构建

```bash
npm run build
```
