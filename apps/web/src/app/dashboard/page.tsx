import { formatMoney, multiplyDecimals } from "@/lib/utils/format-money";
import {
  getCashByCurrency,
  getDataFreshness,
  getHoldings,
  getLatestPrices,
  getWatchlistItems,
} from "@/lib/db/queries";

/** Round a decimal-string dollar value to integer minor units (cents). */
function toMinorUnits(value: string): number {
  const [int, frac = ""] = value.split(".");
  const cents =
    BigInt(int || "0") * BigInt(100) + BigInt((frac + "00").slice(0, 2));
  return Number(cents);
}

export default function Dashboard() {
  const cashByCurrency = getCashByCurrency();
  const holdings = getHoldings();
  const latestPrices = getLatestPrices();
  const watchlistItems = getWatchlistItems("wl_main");
  const freshness = getDataFreshness();

  // Position value per instrument (quantity × latest price), in the
  // instrument's currency. No FX conversion — cross-currency totals are not
  // aggregated, per the portfolio currency separation rule.
  const positions = holdings.map((h) => {
    const price = latestPrices.get(h.instrumentId);
    const close = price?.close ?? "0";
    const valueDollars = multiplyDecimals(h.quantity, close); // decimal-string
    const valueMinor = toMinorUnits(valueDollars);
    return {
      ...h,
      close,
      valueMinor,
      valueCurrency: h.currency,
    };
  });

  // Subtotal position value + cash per currency.
  const totalsByCurrency = new Map<string, { cash: number; invested: number }>();
  for (const c of cashByCurrency) {
    totalsByCurrency.set(c.currency, { cash: c.minor, invested: 0 });
  }
  for (const p of positions) {
    const cur = totalsByCurrency.get(p.valueCurrency) ?? {
      cash: 0,
      invested: 0,
    };
    cur.invested += p.valueMinor;
    totalsByCurrency.set(p.valueCurrency, cur);
  }

  const sampleBadge = (
    <span
      className="inline-flex items-center rounded-full border border-zinc-600 bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-tighter"
    >
      SAMPLE DATA
    </span>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-zinc-400 text-sm">
            Portfolio value, cash, watchlist highlights and data freshness —
            all figures below are labelled sample data.
          </p>
        </div>
        {sampleBadge}
      </div>

      {/* Portfolio value & cash cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from(totalsByCurrency.entries()).map(([currency, t]) => (
          <div key={currency} className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
              Portfolio value — {currency}
            </p>
            <p className="text-2xl font-semibold">
              {formatMoney(t.cash + t.invested, currency)}
            </p>
            <p className="text-xs text-zinc-500">
              Cash {formatMoney(t.cash, currency)} &bull; invested{' '}
              {formatMoney(t.invested, currency)}
            </p>
          </div>
        ))}
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
          <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
            Holdings
          </p>
          <p className="text-2xl font-semibold">{positions.length}</p>
          <p className="text-xs text-zinc-500">Open positions (sample)</p>
        </div>
      </div>

      {/* Positions table */}
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
        <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4">
          Positions
        </h2>
        {positions.length === 0 ? (
          <p className="text-sm text-zinc-500">No open positions.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-zinc-300">
              <thead>
                <tr className="border-b border-zinc-800 text-zinc-500">
                  <th className="text-left pb-2 pr-4">Symbol</th>
                  <th className="text-left pb-2 pr-4">Name</th>
                  <th className="text-right pb-2 pr-4">Quantity</th>
                  <th className="text-right pb-2 pr-4">Price</th>
                  <th className="text-right pb-2 pr-4">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {positions.map((p) => (
                  <tr key={p.instrumentId} className="text-zinc-300">
                    <td className="py-2 pr-4 font-mono">{p.symbol}</td>
                    <td className="py-2 pr-4">{p.name}</td>
                    <td className="text-right py-2 pr-4">{p.quantity}</td>
                    <td className="text-right py-2 pr-4">
                      {formatMoney(toMinorUnits(p.close), p.valueCurrency)}
                    </td>
                    <td className="text-right py-2 pr-4 font-mono">
                      {formatMoney(p.valueMinor, p.valueCurrency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Watchlist highlights */}
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
        <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4">
          Watchlist highlights
        </h2>
        {watchlistItems.length === 0 ? (
          <p className="text-sm text-zinc-500">No watchlist items.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {watchlistItems.map((item) => (
              <li key={item.id} className="flex justify-between items-center">
                <span className="text-zinc-300">{item.symbol}</span>
                <span className="text-zinc-500">{item.note}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Data freshness */}
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.4] p-4">
        <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4">
          Data freshness &amp; ingestion status
        </h2>
        <div className="text-sm space-y-2 text-zinc-400">
          <p>
            Latest prices:{ " "}
            {freshness.latestPrice.length > 0
              ? freshness.latestPrice
                  .map((p) => `${p.provider}: ${new Date(p.retrieved_at * 1000).toISOString()}`)
                  .join(", ")
              : "none"}
          </p>
          <p>
            Last ingestion run:{ " "}
            {freshness.lastRun
              ? `${freshness.lastRun.provider} — ${freshness.lastRun.status}`
              : "none"}
          </p>
          <p className="text-zinc-500">
            All figures above are sample/demo data, not live market data.
          </p>
        </div>
      </div>
    </div>
  );
}
