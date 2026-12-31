"use client";

import { useEffect, useRef } from "react";
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  type IChartApi,
} from "lightweight-charts";

export interface ChartBar {
  date: string; // YYYY-MM-DD
  open: string;
  high: string;
  low: string;
  close: string;
  volume: number | null;
}

/**
 * Candlestick + volume chart for daily prices.
 *
 * Prices arrive as decimal strings from the server and are converted to
 * numbers only for chart rendering (a visual concern). The authoritative
 * values remain decimal strings in the database and in the text table.
 * The chart is dark-themed to match the app shell.
 */
export function PriceChart({ bars }: { bars: ChartBar[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { color: "transparent" },
        textColor: "#a1a1aa", // zinc-400
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(63,63,70,0.3)" }, // zinc-700 @ low alpha
        horzLines: { color: "rgba(63,63,70,0.3)" },
      },
      rightPriceScale: { borderColor: "rgba(63,63,70,0.6)" },
      timeScale: { borderColor: "rgba(63,63,70,0.6)", timeVisible: false },
    });
    chartRef.current = chart;

    const candle = chart.addSeries(CandlestickSeries, {
      upColor: "#22c55e",
      downColor: "#ef4444",
      borderUpColor: "#22c55e",
      borderDownColor: "#ef4444",
      wickUpColor: "#22c55e",
      wickDownColor: "#ef4444",
    });

    candle.setData(
      bars.map((b) => ({
        time: b.date,
        open: Number(b.open),
        high: Number(b.high),
        low: Number(b.low),
        close: Number(b.close),
      }))
    );

    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });
    chart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });
    volume.setData(
      bars
        .filter((b) => b.volume !== null)
        .map((b) => ({
          time: b.date,
          value: b.volume as number,
          color:
            Number(b.close) >= Number(b.open)
              ? "rgba(34,197,94,0.4)"
              : "rgba(239,68,68,0.4)",
        }))
    );

    chart.timeScale().fitContent();

    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [bars]);

  if (bars.length === 0) {
    return (
      <p className="text-sm text-zinc-500">
        No price history available for this instrument yet.
      </p>
    );
  }

  return <div ref={containerRef} className="h-[420px] w-full" />;
}
