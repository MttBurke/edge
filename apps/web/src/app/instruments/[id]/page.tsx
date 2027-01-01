import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getInstrumentById,
  getInstrumentPriceHistory,
} from "@/lib/db/queries";
import { toMinorUnits, formatMoney } from "@/lib/utils/format-money";

// Price history is read from the database at request time (Cache Components
// "blocking route": this page must reflect ingested data immediately).
export const instant = false;

export default async function InstrumentDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const instrument = getInstrumentById(id);
  if (!instrument) notFound();

  const history = getInstrumentPriceHistory(id, 250);
  const latest = history[history.length - 1];
  const first = history[0];

  // Period change computed from decimal strings; displayed via minor units.
  const changePct =
    latest && first && Number(first.close) !== 0
      ? ((Number(latest.close) - Number(first.close)) / Number(first.close)) * 100
      : null;

  const isSample = instrument.provider === "demo";

  // External TradingView chart link for visual inspection. EDGE does not build
  // custom charts; it links out to an established charting service.
  const tradingViewSymbol = instrument.exchange
    ? `${instrument.exchange}:${instrument.symbol}`
    : instrument.symbol;
  const tradingViewUrl = `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tradingViewSymbol)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
        <div>
          <Link href="/instruments" className="text-xs text-zinc-500 hover:text-zinc-300">
            ← Instruments
          </Link>
          <h1 className="text-2xl font-semibold mt-1">
            <span className="font-mono">{instrument.symbol}</span>{" "}
            <span className="text-zinc-400 text-lg font-normal">{instrument.name}</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            {instrument.assetType}
            {instrument.exchange ? ` · ${instrument.exchange}` : ""} ·{" "}
            {instrument.currency} · provider: {instrument.provider ?? "—"}
          </p>
        </div>
        <div className="flex items-end gap-2">
          {isSample && (
            <span className="inline-flex items-center rounded-full border border-zinc-600 bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-tighter">
              SAMPLE DATA
            </span>
          )}
          <a
            href={tradingViewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-zinc-700 transition-colors"
          >
            <span className="mr-1">📈</span> View on TradingView
          </a>
        </div>
      </div>

      {latest && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
              Latest close
            </p>
            <p className="text-xl font-semibold font-mono">
              {formatMoney(toMinorUnits(latest.close), instrument.currency)}
            </p>
            <p className="text-xs text-zinc-500">{latest.date}</p>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
              Period change
            </p>
            <p
              className={`text-xl font-semibold font-mono ${
                changePct === null
                  ? ""
                  : changePct >= 0
                    ? "text-green-500"
                    : "text-red-500"
              }`}
            >
              {changePct === null ? "—" : `${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}%`}
            </p>
            <p className="text-xs text-zinc-500">over {history.length} bars</p>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
              Adjustment
            </p>
            <p className="text-xl font-semibold capitalize">
              {latest.adjustment ?? "—"}
            </p>
            <p className="text-xs text-zinc-500">methodology</p>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
              Bars loaded
            </p>
            <p className="text-xl font-semibold">{history.length}</p>
            <p className="text-xs text-zinc-500">daily candles</p>
          </div>
        </div>
      )}

      {/* External chart notice */}
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
        <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
          Chart
        </h2>
        <p className="text-sm text-zinc-400">
          EDGE stores and analyses its own price data. For visual chart
          inspection, open the instrument in an external charting service:
        </p>
        <a
          href={tradingViewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block text-sm text-sky-400 hover:underline"
        >
          Open {instrument.symbol} on TradingView →
        </a>
        <p className="mt-2 text-xs text-zinc-500">
          TradingView is a third-party service; EDGE is not affiliated with it
          and makes no claims about its data.
        </p>
      </div>

      {/* Recent bars table */}
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
        <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4">
          Recent bars
        </h2>
        {history.length === 0 ? (
          <p className="text-sm text-zinc-500">No price history yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-zinc-300">
              <thead>
                <tr className="border-b border-zinc-800 text-zinc-500">
                  <th className="text-left px-3 py-2">Date</th>
                  <th className="text-right px-3 py-2">Open</th>
                  <th className="text-right px-3 py-2">High</th>
                  <th className="text-right px-3 py-2">Low</th>
                  <th className="text-right px-3 py-2">Close</th>
                  <th className="text-right px-3 py-2">Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {[...history].reverse().slice(0, 30).map((b) => (
                  <tr key={`${b.date}-${instrument.symbol}`}>
                    <td className="px-3 py-2 font-mono text-zinc-400">{b.date}</td>
                    <td className="px-3 py-2 text-right font-mono">
                      {formatMoney(toMinorUnits(b.open), instrument.currency)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {formatMoney(toMinorUnits(b.high), instrument.currency)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {formatMoney(toMinorUnits(b.low), instrument.currency)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {formatMoney(toMinorUnits(b.close), instrument.currency)}
                    </td>
                    <td className="px-3 py-2 text-right text-zinc-400">
                      {b.volume?.toLocaleString() ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
