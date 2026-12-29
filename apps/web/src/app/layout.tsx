import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Navigation } from "@/components/nav/navigation";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "EDGE — Personal Investment Intelligence",
  description: "Private investment research and portfolio workstation.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <Navigation />
        <main className="flex-1 p-6 md:p-8">{children}</main>
        <footer className="h-12 border-t border-zinc-800 flex items-center justify-between px-6 text-xs text-zinc-500">
          <span>EDGE — decision support, not automated trading</span>
          <span>Data freshness: ingestion status pending</span>
        </footer>
      </body>
    </html>
  );
}
