"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavItem = { href: string; label: string };

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/instruments", label: "Instruments" },
  { href: "/market-data", label: "Market data" },
  { href: "/radar", label: "EDGE Radar" },
  { href: "/research", label: "Research" },
  { href: "/watchlists", label: "Watchlists" },
  { href: "/paper-trading", label: "Paper trading" },
  { href: "/portfolio-import", label: "Portfolio import" },
];

export function Navigation() {
  const pathname = usePathname();
  return (
    <nav className="h-full w-64 shrink-0 border-r border-zinc-800 bg-zinc-900/[.4]">
      <div className="flex h-16 items-center gap-2 px-4 border-b border-zinc-800">
        <span className="font-semibold text-zinc-200 tracking-tight">EDGE</span>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-zinc-800 text-white"
                  : "text-zinc-400 hover:bg-zinc-800 hover:text-white"
              }`}
              aria-current={active ? "page" : undefined}
            >
              {item.label}
              {active && (
                <span className="sr-only">Current page</span>
              )}
            </Link>
          );
        })}
      </div>
      <div className="px-4 py-3 border-t border-zinc-800 text-xs text-zinc-500">
        Personal workstation · sample data
      </div>
    </nav>
  );
}
