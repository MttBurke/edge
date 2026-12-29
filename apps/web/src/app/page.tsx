import Link from "next/link";

export default function Home() {
  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <h1 className="text-2xl font-semibold">EDGE</h1>
      <p className="text-zinc-400">
        Personal investment research and portfolio workstation. Select a module
        from the sidebar to begin.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          href="/dashboard"
          className="p-4 rounded-lg border border-zinc-800 bg-zinc-900/[.3] hover:bg-zinc-900/[.5] text-left"
        >
          <span className="font-medium">Dashboard</span>
          <p className="text-xs text-zinc-500 mt-1">
            Portfolio value, change, watchlist highlights, freshness.
          </p>
        </Link>
        <Link
          href="/instruments"
          className="p-4 rounded-lg border border-zinc-800 bg-zinc-900/[.3] hover:bg-zinc-900/[.5] text-left"
        >
          <span className="font-medium">Instruments</span>
          <p className="text-xs text-zinc-500 mt-1">
            Searchable securities catalogue (stub).
          </p>
        </Link>
      </div>
    </div>
  );
}
