import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ColorType,
  CrosshairMode,
  IChartApi,
  ISeriesApi,
  LineStyle,
  Time,
  createChart,
} from 'lightweight-charts';
import {
  Candle,
  DrawingItem,
  DrawingPoint,
  DrawingStyle,
  DrawingTool,
  IndicatorSettings,
  LineDashStyle,
  SymbolItem,
  ThemeMode,
} from '../types';
import {
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateRSI,
  calculateSMA,
} from '../data/indicators';

interface ChartWorkspaceProps {
  candles: Candle[];
  symbolItem: SymbolItem;
  theme: ThemeMode;
  indicators: IndicatorSettings;
  activeTool: DrawingTool;
  drawingStyle: DrawingStyle;
  drawings: DrawingItem[];
  onAddDrawing: (drawing: DrawingItem) => void;
  onDeleteDrawing: (id: string) => void;
  onToolComplete: () => void;
}

interface HoverReadout {
  candle: Candle | null;
  ma7?: number;
  ma25?: number;
  ma99?: number;
  ema12?: number;
  ema26?: number;
  bollUpper?: number;
  bollMid?: number;
  bollLower?: number;
  dif?: number;
  dea?: number;
  macdHist?: number;
  rsi6?: number;
  rsi12?: number;
  rsi24?: number;
}

const FIB_LEVELS = [
  { ratio: 0, label: '0%', color: '#94A3B8' },
  { ratio: 0.236, label: '23.6%', color: '#EF4444' },
  { ratio: 0.382, label: '38.2%', color: '#F59E0B' },
  { ratio: 0.5, label: '50%', color: '#10B981' },
  { ratio: 0.618, label: '61.8%', color: '#3B82F6' },
  { ratio: 0.786, label: '78.6%', color: '#8B5CF6' },
  { ratio: 1, label: '100%', color: '#94A3B8' },
];

function getDashArray(style: LineDashStyle | undefined, width: number): string | undefined {
  if (style === 'dashed') return `${width * 4} ${width * 2.5}`;
  if (style === 'dotted') return `${width} ${width * 2}`;
  return undefined;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(59, 130, 246, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getChartTheme(theme: ThemeMode) {
  const isDark = theme === 'dark';
  return {
    bg: isDark ? '#090C12' : '#FFFFFF',
    text: isDark ? '#94A3B8' : '#475569',
    grid: isDark ? 'rgba(148, 163, 184, 0.07)' : 'rgba(15, 23, 42, 0.06)',
    border: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.12)',
    crosshair: isDark ? 'rgba(148, 163, 184, 0.45)' : 'rgba(71, 85, 105, 0.45)',
    labelBg: isDark ? '#1E293B' : '#0F172A',
    up: isDark ? '#10B981' : '#059669',
    down: isDark ? '#EF4444' : '#DC2626',
    upAlpha: isDark ? 'rgba(16, 185, 129, 0.28)' : 'rgba(5, 150, 105, 0.25)',
    downAlpha: isDark ? 'rgba(239, 68, 68, 0.28)' : 'rgba(220, 38, 38, 0.25)',
  };
}

export const ChartWorkspace: React.FC<ChartWorkspaceProps> = ({
  candles,
  symbolItem,
  theme,
  indicators,
  activeTool,
  drawingStyle,
  drawings,
  onAddDrawing,
  onDeleteDrawing,
  onToolComplete,
}) => {
  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const macdContainerRef = useRef<HTMLDivElement | null>(null);
  const rsiContainerRef = useRef<HTMLDivElement | null>(null);

  const mainChartRef = useRef<IChartApi | null>(null);
  const macdChartRef = useRef<IChartApi | null>(null);
  const rsiChartRef = useRef<IChartApi | null>(null);

  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const ma7SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ma25SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ma99SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ema12SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ema26SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bollUpperRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bollMidRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bollLowerRef = useRef<ISeriesApi<'Line'> | null>(null);

  const macdDifRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdDeaRef = useRef<ISeriesApi<'Line'> | null>(null);
  const macdHistRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  const rsi6Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const rsi12Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const rsi24Ref = useRef<ISeriesApi<'Line'> | null>(null);

  const syncingRangeRef = useRef(false);
  const fittedKeyRef = useRef('');

  const [draftPoints, setDraftPoints] = useState<DrawingPoint[]>([]);
  const [cursorPoint, setCursorPoint] = useState<DrawingPoint | null>(null);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [, setRenderTick] = useState(0);
  const [mainSize, setMainSize] = useState({ width: 0, height: 0 });
  const [hoverTime, setHoverTime] = useState<number | null>(null);

  const computed = useMemo(() => {
    const ma7 = calculateSMA(candles, 7);
    const ma25 = calculateSMA(candles, 25);
    const ma99 = calculateSMA(candles, 99);
    const ema12 = calculateEMA(candles, 12);
    const ema26 = calculateEMA(candles, 26);
    const boll = calculateBollingerBands(candles, 20, 2);
    const macd = calculateMACD(candles, 12, 26, 9);
    const rsi6 = calculateRSI(candles, 6);
    const rsi12 = calculateRSI(candles, 12);
    const rsi24 = calculateRSI(candles, 24);

    const candleMap = new Map<number, Candle>();
    candles.forEach((c) => candleMap.set(c.time, c));

    const toMap = <T extends { time: number }>(arr: T[]) => {
      const m = new Map<number, T>();
      arr.forEach((item) => m.set(item.time, item));
      return m;
    };

    return {
      ma7,
      ma25,
      ma99,
      ema12,
      ema26,
      boll,
      macd,
      rsi6,
      rsi12,
      rsi24,
      candleMap,
      ma7Map: toMap(ma7),
      ma25Map: toMap(ma25),
      ma99Map: toMap(ma99),
      ema12Map: toMap(ema12),
      ema26Map: toMap(ema26),
      bollMap: toMap(boll),
      macdMap: toMap(macd),
      rsi6Map: toMap(rsi6),
      rsi12Map: toMap(rsi12),
      rsi24Map: toMap(rsi24),
    };
  }, [candles]);

  const readout: HoverReadout = useMemo(() => {
    const targetTime = hoverTime ?? (candles.length > 0 ? candles[candles.length - 1].time : null);
    if (targetTime === null) return { candle: null };
    const bollPt = computed.bollMap.get(targetTime);
    const macdPt = computed.macdMap.get(targetTime);
    return {
      candle: computed.candleMap.get(targetTime) ?? null,
      ma7: computed.ma7Map.get(targetTime)?.value,
      ma25: computed.ma25Map.get(targetTime)?.value,
      ma99: computed.ma99Map.get(targetTime)?.value,
      ema12: computed.ema12Map.get(targetTime)?.value,
      ema26: computed.ema26Map.get(targetTime)?.value,
      bollUpper: bollPt?.upper,
      bollMid: bollPt?.middle,
      bollLower: bollPt?.lower,
      dif: macdPt?.dif,
      dea: macdPt?.dea,
      macdHist: macdPt?.hist,
      rsi6: computed.rsi6Map.get(targetTime)?.value,
      rsi12: computed.rsi12Map.get(targetTime)?.value,
      rsi24: computed.rsi24Map.get(targetTime)?.value,
    };
  }, [hoverTime, candles, computed]);

  useEffect(() => {
    setDraftPoints([]);
    setCursorPoint(null);
    if (activeTool !== 'cursor') {
      setSelectedDrawingId(null);
    }
  }, [activeTool, symbolItem.symbol]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDrawingId) {
        onDeleteDrawing(selectedDrawingId);
        setSelectedDrawingId(null);
      } else if (e.key === 'Escape') {
        setDraftPoints([]);
        setCursorPoint(null);
        setSelectedDrawingId(null);
        onToolComplete();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDrawingId, onDeleteDrawing, onToolComplete]);

  // Create Main Chart once
  useEffect(() => {
    const container = mainContainerRef.current;
    if (!container) return;
    const palette = getChartTheme(theme);

    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: palette.bg },
        textColor: palette.text,
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: palette.grid },
        horzLines: { color: palette.grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: palette.crosshair, labelBackgroundColor: palette.labelBg },
        horzLine: { color: palette.crosshair, labelBackgroundColor: palette.labelBg },
      },
      rightPriceScale: {
        borderColor: palette.border,
        scaleMargins: { top: 0.1, bottom: 0.14 },
      },
      timeScale: {
        borderColor: palette.border,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
      },
      handleScroll: { vertTouchDrag: false },
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: palette.up,
      downColor: palette.down,
      borderVisible: false,
      wickUpColor: palette.up,
      wickDownColor: palette.down,
    });

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    const lineOpts = { lineWidth: 2 as const, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
    ma7SeriesRef.current = chart.addLineSeries({ ...lineOpts, color: '#F59E0B' });
    ma25SeriesRef.current = chart.addLineSeries({ ...lineOpts, color: '#A855F7' });
    ma99SeriesRef.current = chart.addLineSeries({ ...lineOpts, color: '#06B6D4' });
    ema12SeriesRef.current = chart.addLineSeries({ ...lineOpts, color: '#38BDF8', lineStyle: LineStyle.Dotted });
    ema26SeriesRef.current = chart.addLineSeries({ ...lineOpts, color: '#FB7185', lineStyle: LineStyle.Dotted });
    bollUpperRef.current = chart.addLineSeries({ ...lineOpts, color: 'rgba(59, 130, 246, 0.75)', lineWidth: 1 });
    bollMidRef.current = chart.addLineSeries({ ...lineOpts, color: 'rgba(59, 130, 246, 0.5)', lineWidth: 1, lineStyle: LineStyle.Dashed });
    bollLowerRef.current = chart.addLineSeries({ ...lineOpts, color: 'rgba(59, 130, 246, 0.75)', lineWidth: 1 });

    mainChartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;

    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      setRenderTick((t) => t + 1);
      if (syncingRangeRef.current || !range) return;
      syncingRangeRef.current = true;
      macdChartRef.current?.timeScale().setVisibleLogicalRange(range);
      rsiChartRef.current?.timeScale().setVisibleLogicalRange(range);
      syncingRangeRef.current = false;
    });

    chart.subscribeCrosshairMove((param) => {
      if (param.time && typeof param.time === 'number') {
        setHoverTime(param.time);
      } else {
        setHoverTime(null);
      }
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
          setMainSize({ width, height });
          setRenderTick((t) => t + 1);
        }
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      chart.remove();
      mainChartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, []);

  // Create / Destroy MACD Sub-pane
  useEffect(() => {
    if (!indicators.macd) {
      macdChartRef.current?.remove();
      macdChartRef.current = null;
      macdDifRef.current = null;
      macdDeaRef.current = null;
      macdHistRef.current = null;
      return;
    }
    const container = macdContainerRef.current;
    if (!container) return;
    const palette = getChartTheme(theme);

    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: palette.bg },
        textColor: palette.text,
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: palette.grid },
        horzLines: { color: palette.grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: palette.crosshair, labelBackgroundColor: palette.labelBg },
        horzLine: { color: palette.crosshair, labelBackgroundColor: palette.labelBg },
      },
      rightPriceScale: {
        borderColor: palette.border,
        scaleMargins: { top: 0.22, bottom: 0.1 },
      },
      timeScale: {
        borderColor: palette.border,
        visible: !indicators.rsi,
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: { vertTouchDrag: false },
    });

    macdHistRef.current = chart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
    macdDifRef.current = chart.addLineSeries({ color: '#F59E0B', lineWidth: 2, priceLineVisible: false, lastValueVisible: false });
    macdDeaRef.current = chart.addLineSeries({ color: '#3B82F6', lineWidth: 2, priceLineVisible: false, lastValueVisible: false });

    macdChartRef.current = chart;

    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (syncingRangeRef.current || !range) return;
      syncingRangeRef.current = true;
      mainChartRef.current?.timeScale().setVisibleLogicalRange(range);
      rsiChartRef.current?.timeScale().setVisibleLogicalRange(range);
      syncingRangeRef.current = false;
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      chart.remove();
      macdChartRef.current = null;
      macdDifRef.current = null;
      macdDeaRef.current = null;
      macdHistRef.current = null;
    };
  }, [indicators.macd]);

  // Create / Destroy RSI Sub-pane
  useEffect(() => {
    if (!indicators.rsi) {
      rsiChartRef.current?.remove();
      rsiChartRef.current = null;
      rsi6Ref.current = null;
      rsi12Ref.current = null;
      rsi24Ref.current = null;
      return;
    }
    const container = rsiContainerRef.current;
    if (!container) return;
    const palette = getChartTheme(theme);

    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: palette.bg },
        textColor: palette.text,
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: palette.grid },
        horzLines: { color: palette.grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: palette.crosshair, labelBackgroundColor: palette.labelBg },
        horzLine: { color: palette.crosshair, labelBackgroundColor: palette.labelBg },
      },
      rightPriceScale: {
        borderColor: palette.border,
        scaleMargins: { top: 0.16, bottom: 0.12 },
      },
      timeScale: {
        borderColor: palette.border,
        visible: true,
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: { vertTouchDrag: false },
    });

    const r6 = chart.addLineSeries({ color: '#F59E0B', lineWidth: 2, priceLineVisible: false, lastValueVisible: false });
    const r12 = chart.addLineSeries({ color: '#A855F7', lineWidth: 2, priceLineVisible: false, lastValueVisible: false });
    const r24 = chart.addLineSeries({ color: '#06B6D4', lineWidth: 2, priceLineVisible: false, lastValueVisible: false });

    r6.createPriceLine({ price: 70, color: 'rgba(239, 68, 68, 0.45)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '超买 70' });
    r6.createPriceLine({ price: 30, color: 'rgba(16, 185, 129, 0.45)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '超卖 30' });

    rsi6Ref.current = r6;
    rsi12Ref.current = r12;
    rsi24Ref.current = r24;
    rsiChartRef.current = chart;

    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (syncingRangeRef.current || !range) return;
      syncingRangeRef.current = true;
      mainChartRef.current?.timeScale().setVisibleLogicalRange(range);
      macdChartRef.current?.timeScale().setVisibleLogicalRange(range);
      syncingRangeRef.current = false;
    });

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      chart.remove();
      rsiChartRef.current = null;
      rsi6Ref.current = null;
      rsi12Ref.current = null;
      rsi24Ref.current = null;
    };
  }, [indicators.rsi]);

  // Apply Theme updates to all active charts
  useEffect(() => {
    const palette = getChartTheme(theme);
    const apply = (chart: IChartApi | null, showTimeAxis: boolean) => {
      if (!chart) return;
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: palette.bg },
          textColor: palette.text,
        },
        grid: {
          vertLines: { color: palette.grid },
          horzLines: { color: palette.grid },
        },
        crosshair: {
          vertLine: { color: palette.crosshair, labelBackgroundColor: palette.labelBg },
          horzLine: { color: palette.crosshair, labelBackgroundColor: palette.labelBg },
        },
        rightPriceScale: { borderColor: palette.border },
        timeScale: { borderColor: palette.border, visible: showTimeAxis },
      });
    };
    const hasSub = indicators.macd || indicators.rsi;
    apply(mainChartRef.current, !hasSub);
    apply(macdChartRef.current, !indicators.rsi);
    apply(rsiChartRef.current, true);

    candleSeriesRef.current?.applyOptions({
      upColor: palette.up,
      downColor: palette.down,
      wickUpColor: palette.up,
      wickDownColor: palette.down,
    });
  }, [theme, indicators.macd, indicators.rsi]);

  // Update Data across all panes
  useEffect(() => {
    if (!candleSeriesRef.current) return;
    const palette = getChartTheme(theme);

    candleSeriesRef.current.applyOptions({
      priceFormat: {
        type: 'price',
        precision: symbolItem.decimals,
        minMove: Number((1 / Math.pow(10, symbolItem.decimals)).toFixed(symbolItem.decimals)),
      },
    });

    candleSeriesRef.current.setData(
      candles.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    volumeSeriesRef.current?.setData(
      indicators.vol
        ? candles.map((c) => ({
            time: c.time as Time,
            value: c.volume,
            color: c.close >= c.open ? palette.upAlpha : palette.downAlpha,
          }))
        : []
    );

    const toLine = (pts: { time: number; value: number }[]) =>
      pts.map((p) => ({ time: p.time as Time, value: p.value }));

    ma7SeriesRef.current?.setData(indicators.ma ? toLine(computed.ma7) : []);
    ma25SeriesRef.current?.setData(indicators.ma ? toLine(computed.ma25) : []);
    ma99SeriesRef.current?.setData(indicators.ma ? toLine(computed.ma99) : []);

    ema12SeriesRef.current?.setData(indicators.ema ? toLine(computed.ema12) : []);
    ema26SeriesRef.current?.setData(indicators.ema ? toLine(computed.ema26) : []);

    bollUpperRef.current?.setData(
      indicators.boll ? computed.boll.map((b) => ({ time: b.time as Time, value: b.upper })) : []
    );
    bollMidRef.current?.setData(
      indicators.boll ? computed.boll.map((b) => ({ time: b.time as Time, value: b.middle })) : []
    );
    bollLowerRef.current?.setData(
      indicators.boll ? computed.boll.map((b) => ({ time: b.time as Time, value: b.lower })) : []
    );

    if (indicators.macd && macdDifRef.current && macdDeaRef.current && macdHistRef.current) {
      macdDifRef.current.setData(computed.macd.map((m) => ({ time: m.time as Time, value: m.dif })));
      macdDeaRef.current.setData(computed.macd.map((m) => ({ time: m.time as Time, value: m.dea })));
      macdHistRef.current.setData(
        computed.macd.map((m) => ({
          time: m.time as Time,
          value: m.hist,
          color: m.hist >= 0 ? palette.upAlpha : palette.downAlpha,
        }))
      );
    }

    if (indicators.rsi && rsi6Ref.current && rsi12Ref.current && rsi24Ref.current) {
      rsi6Ref.current.setData(toLine(computed.rsi6));
      rsi12Ref.current.setData(toLine(computed.rsi12));
      rsi24Ref.current.setData(toLine(computed.rsi24));
    }

    const fitKey = `${symbolItem.symbol}-${candles.length > 0 ? candles[0].time : 0}`;
    if (candles.length > 0 && fittedKeyRef.current !== fitKey) {
      fittedKeyRef.current = fitKey;
      const from = Math.max(0, candles.length - 100);
      const to = candles.length + 5;
      mainChartRef.current?.timeScale().setVisibleLogicalRange({ from, to });
      macdChartRef.current?.timeScale().setVisibleLogicalRange({ from, to });
      rsiChartRef.current?.timeScale().setVisibleLogicalRange({ from, to });
    } else {
      const range = mainChartRef.current?.timeScale().getVisibleLogicalRange();
      if (range) {
        macdChartRef.current?.timeScale().setVisibleLogicalRange(range);
        rsiChartRef.current?.timeScale().setVisibleLogicalRange(range);
      }
    }

    setRenderTick((t) => t + 1);
  }, [candles, computed, indicators, theme, symbolItem.symbol, symbolItem.decimals]);

  // Coordinate conversions for Drawing Overlay
  const pointToXY = useCallback((pt: DrawingPoint): { x: number; y: number } | null => {
    const chart = mainChartRef.current;
    const series = candleSeriesRef.current;
    if (!chart || !series) return null;
    const x = chart.timeScale().timeToCoordinate(pt.time as Time);
    const y = series.priceToCoordinate(pt.price);
    if (x === null || y === null) return null;
    return { x, y };
  }, []);

  const xyToPoint = useCallback(
    (x: number, y: number): DrawingPoint | null => {
      const chart = mainChartRef.current;
      const series = candleSeriesRef.current;
      if (!chart || !series || candles.length === 0) return null;

      const price = series.coordinateToPrice(y);
      if (price === null) return null;

      const timeVal = chart.timeScale().coordinateToTime(x);
      if (typeof timeVal === 'number') {
        return { time: timeVal, price: Number(price.toFixed(symbolItem.decimals)) };
      }

      const logical = chart.timeScale().coordinateToLogical(x);
      if (logical !== null) {
        const idx = Math.max(0, Math.min(candles.length - 1, Math.round(logical)));
        return { time: candles[idx].time, price: Number(price.toFixed(symbolItem.decimals)) };
      }
      return null;
    },
    [candles, symbolItem.decimals]
  );

  const handleOverlayPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeTool === 'cursor') return;
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = xyToPoint(e.clientX - rect.left, e.clientY - rect.top);
    if (!pt) return;

    if (activeTool === 'hline') {
      onAddDrawing({
        id: `d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: 'hline',
        points: [pt],
        color: drawingStyle.color,
        lineWidth: drawingStyle.lineWidth,
        lineStyle: drawingStyle.lineStyle,
      });
      onToolComplete();
      return;
    }

    if (draftPoints.length === 0) {
      setDraftPoints([pt]);
      setCursorPoint(pt);
    } else {
      onAddDrawing({
        id: `d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: activeTool,
        points: [draftPoints[0], pt],
        color: drawingStyle.color,
        lineWidth: drawingStyle.lineWidth,
        lineStyle: drawingStyle.lineStyle,
      });
      setDraftPoints([]);
      setCursorPoint(null);
      onToolComplete();
    }
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeTool === 'cursor' || draftPoints.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = xyToPoint(e.clientX - rect.left, e.clientY - rect.top);
    if (pt) setCursorPoint(pt);
  };

  const renderDrawingSvg = (item: DrawingItem, isPreview = false) => {
    const isSelected = !isPreview && item.id === selectedDrawingId;
    const stroke = isSelected ? '#F59E0B' : item.color;
    const baseWidth = item.lineWidth ?? 2;
    const strokeWidth = isSelected ? baseWidth + 0.8 : baseWidth;
    const dashArray = getDashArray(item.lineStyle ?? 'solid', baseWidth);
    const strokeLinecap = item.lineStyle === 'dotted' ? ('round' as const) : ('butt' as const);

    const interactiveProps = isPreview
      ? {}
      : {
          style: {
            pointerEvents: activeTool === 'cursor' ? ('stroke' as const) : ('none' as const),
            cursor: 'pointer',
          },
          onClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            setSelectedDrawingId(item.id === selectedDrawingId ? null : item.id);
          },
        };

    if (item.tool === 'hline' && item.points.length >= 1) {
      const y = candleSeriesRef.current?.priceToCoordinate(item.points[0].price);
      if (y === null || y === undefined) return null;
      const w = Math.max(0, mainSize.width - 58);
      return (
        <g key={item.id}>
          <line x1={0} y1={y} x2={w} y2={y} stroke="transparent" strokeWidth={12} {...interactiveProps} />
          <line
            x1={0}
            y1={y}
            x2={w}
            y2={y}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dashArray}
            strokeLinecap={strokeLinecap}
            pointerEvents="none"
          />
          <rect x={Math.max(4, w - 74)} y={y - 10} width={70} height={19} rx={4} fill={stroke} pointerEvents="none" />
          <text
            x={Math.max(4, w - 39)}
            y={y + 3}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={10}
            fontWeight={600}
            pointerEvents="none"
          >
            {item.points[0].price.toFixed(symbolItem.decimals)}
          </text>
        </g>
      );
    }

    if (item.points.length < 2) return null;
    const p1 = pointToXY(item.points[0]);
    const p2 = pointToXY(item.points[1]);
    if (!p1 || !p2) return null;

    if (item.tool === 'trendline') {
      return (
        <g key={item.id}>
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="transparent" strokeWidth={14} {...interactiveProps} />
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dashArray}
            strokeLinecap={strokeLinecap}
            pointerEvents="none"
          />
          <circle cx={p1.x} cy={p1.y} r={Math.max(3, baseWidth + 1.2)} fill={stroke} pointerEvents="none" />
          <circle cx={p2.x} cy={p2.y} r={Math.max(3, baseWidth + 1.2)} fill={stroke} pointerEvents="none" />
        </g>
      );
    }

    if (item.tool === 'ray') {
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const extX = p1.x + (dx / len) * 2400;
      const extY = p1.y + (dy / len) * 2400;
      return (
        <g key={item.id}>
          <line x1={p1.x} y1={p1.y} x2={extX} y2={extY} stroke="transparent" strokeWidth={14} {...interactiveProps} />
          <line
            x1={p1.x}
            y1={p1.y}
            x2={extX}
            y2={extY}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dashArray}
            strokeLinecap={strokeLinecap}
            pointerEvents="none"
          />
          <circle cx={p1.x} cy={p1.y} r={Math.max(3, baseWidth + 1.2)} fill={stroke} pointerEvents="none" />
          <circle cx={p2.x} cy={p2.y} r={3} fill={stroke} opacity={0.7} pointerEvents="none" />
        </g>
      );
    }

    if (item.tool === 'rect') {
      const rx = Math.min(p1.x, p2.x);
      const ry = Math.min(p1.y, p2.y);
      const rw = Math.abs(p2.x - p1.x);
      const rh = Math.abs(p2.y - p1.y);
      return (
        <g key={item.id}>
          <rect
            x={rx}
            y={ry}
            width={rw}
            height={rh}
            fill={hexToRgba(stroke, isSelected ? 0.18 : 0.13)}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={dashArray}
            style={{ pointerEvents: activeTool === 'cursor' && !isPreview ? 'all' : 'none', cursor: 'pointer' }}
            onClick={(e) => {
              if (isPreview) return;
              e.stopPropagation();
              setSelectedDrawingId(item.id === selectedDrawingId ? null : item.id);
            }}
          />
        </g>
      );
    }

    if (item.tool === 'fib') {
      const xStart = Math.min(p1.x, p2.x);
      const xEnd = Math.max(p1.x, p2.x, xStart + 120);
      const highPrice = item.points[0].price;
      const lowPrice = item.points[1].price;
      return (
        <g key={item.id}>
          <line
            x1={p1.x}
            y1={p1.y}
            x2={p2.x}
            y2={p2.y}
            stroke={stroke}
            strokeWidth={1}
            strokeDasharray="3 3"
            opacity={0.7}
            {...interactiveProps}
          />
          {FIB_LEVELS.map((lv) => {
            const levelPrice = highPrice - (highPrice - lowPrice) * lv.ratio;
            const ly = candleSeriesRef.current?.priceToCoordinate(levelPrice);
            if (ly === null || ly === undefined) return null;
            return (
              <g key={lv.label}>
                <line
                  x1={xStart}
                  y1={ly}
                  x2={xEnd}
                  y2={ly}
                  stroke={isSelected ? '#F59E0B' : lv.color}
                  strokeWidth={Math.max(1, baseWidth * 0.7)}
                  strokeDasharray={dashArray}
                  opacity={0.88}
                  {...interactiveProps}
                />
                <text
                  x={xStart + 4}
                  y={ly - 3}
                  fill={isSelected ? '#F59E0B' : lv.color}
                  fontSize={10}
                  fontWeight={600}
                  pointerEvents="none"
                >
                  {lv.label} ({levelPrice.toFixed(symbolItem.decimals)})
                </text>
              </g>
            );
          })}
        </g>
      );
    }

    return null;
  };

  const fmt = (val?: number, digits = symbolItem.decimals) =>
    val === undefined || Number.isNaN(val) ? '--' : val.toFixed(digits);

  const isBull = readout.candle ? readout.candle.close >= readout.candle.open : true;
  const hasOverlayIndicator = indicators.ma || indicators.ema || indicators.boll;

  return (
    <div className="chart-stack">
      {/* Main Candlestick Pane */}
      <div className="pane-main">
        <div ref={mainContainerRef} className="chart-canvas" />

        {/* Live OHLCV + Overlay Indicator Legend */}
        <div className="pane-legend">
          {readout.candle && (
            <div className="legend-row ohlc-row">
              <span className="legend-symbol">{symbolItem.display}</span>
              <span>开 <b className={isBull ? 'up' : 'down'}>{fmt(readout.candle.open)}</b></span>
              <span>高 <b className={isBull ? 'up' : 'down'}>{fmt(readout.candle.high)}</b></span>
              <span>低 <b className={isBull ? 'up' : 'down'}>{fmt(readout.candle.low)}</b></span>
              <span>收 <b className={isBull ? 'up' : 'down'}>{fmt(readout.candle.close)}</b></span>
            </div>
          )}
          {hasOverlayIndicator && (
            <div className="legend-row ind-row">
              {indicators.ma && (
                <>
                  <span style={{ color: '#F59E0B' }}>MA7 {fmt(readout.ma7)}</span>
                  <span style={{ color: '#A855F7' }}>MA25 {fmt(readout.ma25)}</span>
                  <span style={{ color: '#06B6D4' }}>MA99 {fmt(readout.ma99)}</span>
                </>
              )}
              {indicators.ema && (
                <>
                  <span style={{ color: '#38BDF8' }}>EMA12 {fmt(readout.ema12)}</span>
                  <span style={{ color: '#FB7185' }}>EMA26 {fmt(readout.ema26)}</span>
                </>
              )}
              {indicators.boll && (
                <span style={{ color: '#3B82F6' }}>
                  BOLL(20,2) U:{fmt(readout.bollUpper)} M:{fmt(readout.bollMid)} L:{fmt(readout.bollLower)}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Drawing Mode Hint / Selected Drawing Action Pill */}
        {activeTool !== 'cursor' && (
          <div className="drawing-hint">
            {activeTool === 'hline'
              ? '点击图表放置水平支撑/阻力线 (ESC 取消)'
              : draftPoints.length === 0
              ? '点击图表确定起点 (ESC 取消)'
              : '移动并点击确定终点'}
          </div>
        )}
        {selectedDrawingId && activeTool === 'cursor' && (
          <div className="drawing-selected-bar">
            <span>已选中标注</span>
            <button
              type="button"
              className="btn-danger-xs"
              onClick={() => {
                onDeleteDrawing(selectedDrawingId);
                setSelectedDrawingId(null);
              }}
            >
              删除
            </button>
          </div>
        )}

        {/* Synchronized Drawing SVG Overlay */}
        <svg
          className={`drawing-svg ${activeTool !== 'cursor' ? 'drawing-active' : ''}`}
          width={mainSize.width}
          height={mainSize.height}
          onPointerDown={handleOverlayPointerDown}
          onPointerMove={handleOverlayPointerMove}
          onClick={() => {
            if (activeTool === 'cursor' && selectedDrawingId) {
              setSelectedDrawingId(null);
            }
          }}
        >
          {drawings.map((d) => renderDrawingSvg(d, false))}
          {activeTool !== 'cursor' &&
            draftPoints.length === 1 &&
            cursorPoint &&
            renderDrawingSvg(
              {
                id: 'preview',
                tool: activeTool,
                points: [draftPoints[0], cursorPoint],
                color: drawingStyle.color,
                lineWidth: drawingStyle.lineWidth,
                lineStyle: drawingStyle.lineStyle,
              },
              true
            )}
        </svg>
      </div>

      {/* MACD Sub-Pane */}
      {indicators.macd && (
        <div className="pane-sub">
          <div ref={macdContainerRef} className="chart-canvas" />
          <div className="pane-legend sub-legend">
            <span className="sub-tag">MACD(12,26,9)</span>
            <span style={{ color: '#F59E0B' }}>DIF {fmt(readout.dif, 3)}</span>
            <span style={{ color: '#3B82F6' }}>DEA {fmt(readout.dea, 3)}</span>
            <span className={(readout.macdHist ?? 0) >= 0 ? 'up' : 'down'}>
              MACD {fmt(readout.macdHist, 3)}
            </span>
          </div>
        </div>
      )}

      {/* RSI Sub-Pane */}
      {indicators.rsi && (
        <div className="pane-sub">
          <div ref={rsiContainerRef} className="chart-canvas" />
          <div className="pane-legend sub-legend">
            <span className="sub-tag">RSI(6,12,24)</span>
            <span style={{ color: '#F59E0B' }}>RSI6 {fmt(readout.rsi6, 2)}</span>
            <span style={{ color: '#A855F7' }}>RSI12 {fmt(readout.rsi12, 2)}</span>
            <span style={{ color: '#06B6D4' }}>RSI24 {fmt(readout.rsi24, 2)}</span>
          </div>
        </div>
      )}
    </div>
  );
};
