# 02: One-time Notion import CLI

**What to build:** Build a one-off CLI command (`npm run import:notion`) that reads the user's existing Notion workout database, supports a `--dry-run` preview summarizing discovered exercises, weighted sets, bodyweight sets, timed holds, runs, and any anomalies, and performs an idempotent import into the new relational SQLite/Turso database.

**Blocked by:** 01: Database foundation & read-only Overview shell

**Status:** ready-for-agent

- [ ] Running with `--dry-run` connects to Notion using existing env vars and prints a clear summary without writing to the database
- [ ] Import normalizes dates to `YYYY-MM-DD`, converts timed holds into `tracking_type = "timed"` with `duration_sec`, converts runs (including mistagged runs) into `tracking_type = "cardio"` with `distance_km`, `duration_sec`, and Run type, and maps Notion muscle labels cleanly into the six heatmap muscle groups
- [ ] Running the import multiple times is idempotent (deduplicated by Notion page ID) and never creates duplicate exercises or sets
- [ ] Automated tests against in-memory SQLite verify normalization of weighted sets, bodyweight sets, timed holds, mistagged runs, unmapped muscles, and idempotent re-runs
