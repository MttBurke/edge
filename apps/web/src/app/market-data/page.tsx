import Link from "next/link";
import { connection } from "next/server";
import {
  getInstrumentCatalogue,
  getDataFreshness,
  getFundamentals,
} from "@/lib/db/queries";
import { toMinorUnits, formatMoney } from "@/lib/utils/format-money";

// Market data is read from the database at request time: `connection()`
// marks this route dynamic so it always reflects ingested data, not a
// build-time snapshot (Cache Components is enabled in this app).
export const instant = false;

function formatUnixSeconds(ts: number | null): string {
  if (!ts) return "—";
  return new Date(ts * 1000).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default async function MarketData() {
  await connection();
  const catalogue = getInstrumentCatalogue();
  const freshness = getDataFreshness();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Market data</h1>
        <p className="text-zinc-400 text-sm">
          Daily historical OHLCV data and SEC EDGAR fundamentals. Data is
          ingested via the Python CLI (Alpha Vantage for prices, SEC EDGAR for
          fundamentals) and never fabricated.
        </p>
      </div>

      {/* Data freshness / ingestion status */}
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
        <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
          Data freshness
        </h2>
        {freshness.latestPrice.length === 0 ? (
          <p className="text-sm text-zinc-500">
            No price data ingested yet. Run the Python CLI to populate the
            catalogue.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-zinc-300">
              <thead>
                <tr className="border-b border-zinc-800 text-zinc-500">
                  <th className="text-left px-3 py-2">Provider</th>
                  <th className="text-left px-3 py-2">Last retrieved</th>
                  <th className="text-right px-3 py-2">Last run status</th>
                  <th className="text-right px-3 py-2">Last run finished</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {freshness.latestPrice.map((p) => {
                  const run = freshness.lastRun;
                  const runMatches = run?.provider === p.provider;
                  return (
                    <tr key={p.provider} className="hover:bg-zinc-800/30">
                      <td className="px-3 py-2 font-mono text-zinc-400">
                        {p.provider}
                      </td>
                      <td className="px-3 py-2 text-zinc-400">
                        {formatUnixSeconds(p.retrieved_at)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            runMatches && run.status === "completed"
                              ? "border-green-600 bg-green-600/[.1] text-green-400"
                              : "border-zinc-700 text-zinc-500"
                          }`}
                        >
                          {runMatches ? run.status : "—"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right text-zinc-400">
                        {runMatches ? formatUnixSeconds(run.finished_at) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Instrument catalogue */}
      <div>
        <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
          Instruments
        </h2>
        {catalogue.length === 0 ? (
          <p className="text-sm text-zinc-500">
            No instruments yet. Ingest market data to populate the catalogue:
            <br />
            <code className="font-mono text-xs text-zinc-400 ml-1">
              python -m edge.data.cli VOD AAPL MSFT
            </code>
            <br />
            <code className="font-mono text-xs text-zinc-400 ml-1 mt-1 block">
              python -m edge.data.cli --fundamentals AAPL MSFT
            </code>
          </p>
        ) : (
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] overflow-x-auto">
            <table className="w-full text-sm text-zinc-300">
              <thead>
                <tr className="border-b border-zinc-800 text-zinc-500">
                  <th className="text-left px-4 py-2">Symbol</th>
                  <th className="text-left px-4 py-2">Name</th>
                  <th className="text-left px-4 py-2">Type</th>
                  <th className="text-right px-4 py-2">Latest close</th>
                  <th className="text-left px-4 py-2">As of</th>
                  <th className="text-right px-4 py-2">Bars</th>
                  <th className="text-left px-4 py-2">Provider</th>
                  <th className="text-left px-4 py-2">Fundamentals</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {catalogue.map((r) => {
                  const fundamentals = getFundamentals(r.id);
                  const latest = fundamentals[0];
                  return (
                    <tr key={r.id} className="hover:bg-zinc-800/40">
                      <td className="px-4 py-2 font-mono">
                        <Link
                          href={`/instruments/${r.id}`}
                          className="text-sky-400 hover:underline"
                        >
                          {r.symbol}
                        </Link>
                      </td>
                      <td className="px-4 py-2">{r.name}</td>
                      <td className="px-4 py-2 text-zinc-400 capitalize">
                        {r.assetType}
                      </td>
                      <td className="px-4 py-2 text-right font-mono">
                        {r.latestClose
                          ? formatMoney(toMinorUnits(r.latestClose), r.currency)
                          : "—"}
                      </td>
                      <td className="px-4 py-2 text-zinc-400">
                        {r.latestDate ?? "—"}
                      </td>
                      <td className="px-4 py-2 text-right text-zinc-400">
                        {r.priceCount}
                      </td>
                      <td className="px-4 py-2 text-zinc-400">
                        {r.provider ?? "—"}
                      </td>
                      <td className="px-4 py-2 text-zinc-400">
                        {latest ? (
                          <span className="flex items-center gap-2">
                            <span
                              className="inline-flex items-center rounded-full border border-green-600 bg-green-600/[.1] px-2 py-0.5 text-[10px] font-semibold text-green-400"
                            >
                              {latest.periodType}
                            </span>
                            <span className="text-[10px]">{latest.reportDate}</span>
                          </span>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
