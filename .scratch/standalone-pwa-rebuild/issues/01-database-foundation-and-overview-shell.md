# 01: Database foundation & read-only Overview shell

**What to build:** Stand up the Turso (libSQL / SQLite) + Drizzle relational data layer (`exercises` and `workout_sets` with local SQLite for dev/tests), wire the mobile-first PWA shell (web manifest, Geist typography with OS light/dark CSS variables, 4-tab bottom nav on mobile / top nav on desktop), and deliver a working read-only `Overview` tab rendering the Consistency calendar (with normalized `YYYY-MM-DD` dates and 5-year Selected year picker) and a recent workouts feed directly from the database.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Relational schema (`exercises` and `workout_sets`) runs cleanly against local SQLite / in-memory SQLite and Turso via environment variables
- [ ] Repository tests against an in-memory SQLite database verify creating/listing exercises, creating/listing workout sets, and querying recent workouts
- [ ] Consistency calendar normalizes timestamped dates to `YYYY-MM-DD` so no completed workout is silently dropped, verified by unit tests
- [ ] App renders as an installable PWA with Geist font active (removing the system Arial body override) and crisp utility styling in both OS light and dark modes
- [ ] 4-tab navigation (`Log`, `Overview`, `Strength`, `Cardio`) works cleanly on mobile (bottom bar with safe-area padding) and desktop (top bar), with placeholder states for tabs built in later tickets
- [ ] `Overview` tab loads live Consistency calendar and recent workouts directly from the database with no manual refresh button or revalidation step
