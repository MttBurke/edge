export default function Dashboard() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p className="text-zinc-400 text-sm">
        Portfolio value, daily/weekly change, watchlist highlights, recent
        research, open paper trades, and data freshness — sample data only.
      </p>
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/[.3] p-6">
        <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-4">
          Coming soon
        </h2>
        <p className="text-sm text-zinc-400">
          The dashboard is built in Milestone 1 Task 8 with labelled sample
          data.
        </p>
      </div>
    </div>
  );
}
