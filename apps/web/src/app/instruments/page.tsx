import Link from "next/link";
import { connection } from "next/server";
import { getInstrumentCatalogue } from "@/lib/db/queries";
import { toMinorUnits, formatMoney } from "@/lib/utils/format-money";

// Catalogue data is read from the database at request time: `connection()`
// marks this route dynamic so it always reflects ingested data, not a
// build-time snapshot (Cache Components is enabled in this app).
export const instant = false;

export default async function Instruments() {
  await connection();
  const rows = getInstrumentCatalogue();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Instruments</h1>
        <p className="text-zinc-400 text-sm">
          Securities catalogue with latest close and price coverage. Click a row
          to open the instrument detail and chart.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-zinc-500">
          No instruments yet. Ingest market data to populate the catalogue.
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
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-zinc-800/40">
                  <td className="px-4 py-2 font-mono">
                    <Link href={`/instruments/${r.id}`} className="text-sky-400 hover:underline">
                      {r.symbol}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{r.name}</td>
                  <td className="px-4 py-2 text-zinc-400 capitalize">{r.assetType}</td>
                  <td className="px-4 py-2 text-right font-mono">
                    {r.latestClose
                      ? formatMoney(toMinorUnits(r.latestClose), r.currency)
                      : "—"}
                  </td>
                  <td className="px-4 py-2 text-zinc-400">{r.latestDate ?? "—"}</td>
                  <td className="px-4 py-2 text-right text-zinc-400">{r.priceCount}</td>
                  <td className="px-4 py-2 text-zinc-400">
                    {r.provider ?? "—"}
                    {r.adjustment && r.provider !== "demo" ? (
                      <span className="ml-2 text-[10px] uppercase tracking-tighter text-zinc-500">
                        {r.adjustment}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
