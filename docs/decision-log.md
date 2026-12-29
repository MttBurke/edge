# Architecture Decision Log

## 2026-12-29 — Project established

**Context:** Greenfield repository containing only `EDGE_PROJECT_STARTER_PROMPT.md` (the product brief). No existing code, no git history.

**Decision:** Initialize git repo on `main`. Create `.env.example` (placeholders only), `.gitignore`, `README.md` skeleton, and this decision log.

**Tooling found:** Node v24.24.0, npm 11.21.3, rtk present. Python not installed (store shortcut) — a later-milestone concern for the Python analysis layer, not a blocker for Milestone 0–1.

**Conflicts with brief:** None. The brief is the source of truth; nothing pre-existing to preserve.

**Open decision:** Cloudflare deployment route for Next.js App Router. Verified via Cloudflare Pages docs that full-stack Next.js (SSR, RSC, Server Actions, route handlers, middleware) is pointed at "vinext on Workers"; static exports use the static-site guide. `@cloudflare/next-on-pages` and OpenNext are not mentioned on the current Pages Next.js page. Reconfirm at `npm install` time in Milestone 1.
