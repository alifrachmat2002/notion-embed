# 09: Public Notion embeds & legacy cleanup

**What to build:** Deliver the two stripped-down, public read-only Notion embed routes (`/embed/calendar` and `/embed/muscles`) reading live from Turso with OS-synced theming and no navigation bar or refresh button, remove the legacy Notion revalidation/manual-refresh endpoints and runtime Notion client dependencies, and update domain documentation (`CONTEXT.md` and ADRs) to reflect the new architecture.

**Blocked by:** 02: One-time Notion import CLI, 06: Touch-friendly Muscle Body Map with range-scaled intensity, 07: Strength dashboard with timed-hold duration chart, 08: Cardio dashboard

**Status:** ready-for-agent

- [ ] `/embed/calendar` renders only the Consistency calendar and Selected year selector (no app nav bar, no refresh button), publicly readable and OS-themed for Notion iframes
- [ ] `/embed/muscles` renders only the Muscle Body Map and 7D / 30D / 90D Muscle range selector (no app nav bar, no refresh button), publicly readable and OS-themed for Notion iframes
- [ ] Legacy `/api/revalidate`, `/api/manual-refresh`, manual refresh button, and unused Notion runtime code are removed
- [ ] Auth/boundary tests verify `/embed/calendar` and `/embed/muscles` return `200` without authentication
- [ ] `CONTEXT.md` and ADRs are updated to reflect the standalone PWA architecture, Turso persistence, and `/embed/*` routes
- [ ] Full test suite (`npm test`), typecheck (`npm run typecheck`), and production build (`npm run build`) pass cleanly
