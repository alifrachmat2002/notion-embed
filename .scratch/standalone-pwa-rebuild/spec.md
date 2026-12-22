# Standalone Fitness PWA Rebuild

**Status:** ready-for-agent

## Problem Statement

The current fitness log is split across four disconnected Notion-embed pages backed by live Notion API queries and manual cache revalidation. Using it day-to-day—especially on a phone—is slow and awkward:

- **Stale or sluggish data:** Two routes stay cached indefinitely until a webhook or manual refresh button fires, while the other two paginate sequentially through the entire Notion database on every page load or filter click.
- **Poor mobile experience:** Accessing stats through nested Notion mobile iframes causes scroll conflicts, cold reloads, and clipped hover-only tooltips on the muscle body map. There is no navigation connecting the four views and no home-screen installability.
- **High-friction logging:** Logging sets and runs inside Notion mobile is tedious and error-prone, producing data hygiene issues (timed holds stored in the reps column, runs mistagged as strength, missing muscle mappings) that the analytics layer has to work around with brittle heuristics.
- **Inconsistent visual design:** Typography falls back to system Arial instead of the loaded Geist font, fixed corner controls collide with content and mobile safe areas, and muscle intensity thresholds saturate on 30-day and 90-day windows.

## Solution

Rebuild the app in-place on a new branch as a **standalone, mobile-first Progressive Web App (PWA)** deployed on Vercel and backed by **Turso (libSQL / SQLite)** via Drizzle ORM—replacing Notion as both the database and the logging interface, while keeping two lightweight, public read-only embeds for Notion pages.

- **Instant reads and writes:** All reads hit Turso directly with no manual refresh button, no revalidation endpoints, and no Notion API pagination lag. Logging a set or run immediately updates every view.
- **Fast phone-first logging:** A dedicated Quick-Log tab lets the user log strength sets (weighted, bodyweight, or timed holds) and runs (with run type) in seconds—pre-filled from the last session, with one-tap set duplication and full edit/delete support for past entries and exercises.
- **Clean relational data & one-time migration:** An exercise catalog and structured workout-set table eliminate data-hygiene workarounds. A one-off CLI import script migrates the user's entire existing Notion history with a dry-run preview.
- **Cohesive crisp-utility UI:** A 4-tab mobile bottom bar (`Log`, `Overview`, `Strength`, `Cardio`) with responsive desktop navigation, Geist typography, tabular figures, elevated cards, touch-friendly muscle body map popovers, range-scaled muscle intensity, timed-hold duration charting, and OS-synced light/dark theming.
- **Minimal single-user auth:** All read views (main PWA and Notion embeds) remain public read-only; all write mutations are locked behind a single passphrase/PIN that issues a long-lived `httpOnly` cookie.

## User Stories

1. As the athlete, I want to install the app to my phone's home screen as a PWA, so that I can open my fitness log with one tap in full-screen mode without going through Notion.
2. As the athlete, I want a 4-tab bottom navigation bar on mobile (`Log`, `Overview`, `Strength`, `Cardio`) and clean top navigation on desktop, so that I can jump between logging and every analytics view effortlessly.
3. As the athlete, I want every view to load directly from a fast serverless SQLite database without a manual refresh button or webhook revalidation, so that my stats are always up to date the moment I open the app.
4. As the athlete, I want to log a strength workout quickly by picking a date (defaulting to today) and searching or selecting an exercise, so that I can record sets between rests without friction.
5. As the athlete, I want recently used exercises to appear at the top of the exercise picker, so that I rarely have to type to find my staple lifts.
6. As the athlete, I want the Quick-Log form to pre-fill my last session's weight and reps (or hold duration) for the selected exercise, so that I only adjust what changed.
7. As the athlete, I want a one-tap "+ Add set" button that duplicates the previous set row, so that logging 3–5 working sets takes seconds.
8. As the athlete, I want to log weighted sets (weight in kg + reps), bodyweight sets (reps only), and timed holds (duration in seconds) with inputs tailored to each exercise's tracking type, so that I never hack seconds into a reps field again.
9. As the athlete, I want to log a run with date, distance (km), duration (min), and run type (Easy Run, Tempo Run, Interval, Long Run), so that cardio entries are cleanly structured from the start.
10. As the athlete, I want to create a new exercise inline from the Quick-Log picker (with name, muscle group, and tracking type), so that trying a new movement at the gym never interrupts my workout.
11. As the athlete, I want to edit any previously logged set or run (date, weight, reps, duration, distance, run type, notes), so that I can fix typos directly on my phone without needing Notion.
12. As the athlete, I want to delete an accidentally logged set or run, so that my history and charts stay accurate.
13. As the athlete, I want to manage my exercise catalog (add, rename, update muscle group or tracking type), so that my muscle volume and analytics stay organized as my training evolves.
14. As the athlete, I want to unlock write access once per device with a passphrase or PIN stored in a long-lived `httpOnly` cookie, so that nobody else can modify my data while I never have to re-login at the gym.
15. As the athlete, I want all read views to load without requiring a login, so that checking my stats on any device or browser has zero friction.
16. As the athlete, I want an `Overview` tab showing my Consistency calendar, touch-friendly Muscle Body Map, and recent workouts feed together, so that I have one glanceable home screen for my overall training.
17. As the athlete, I want the Consistency calendar to default to the current year with the five most recent years selectable and properly normalized `YYYY-MM-DD` dates, so that no logged workouts are silently dropped due to timestamp formatting.
18. As the athlete, I want to tap any muscle group on the Muscle Body Map on my phone to see its exact set count in a viewport-safe popover, so that the body map works on touchscreens as well as desktop hover.
19. As the athlete, I want Muscle intensity shading across 7D, 30D, and 90D Muscle ranges to scale by weekly average volume rather than fixed cutoffs, so that 30D and 90D heatmaps show meaningful balance instead of saturating every muscle.
20. As the athlete, I want a `Strength` Dashboard with an exercise selector, period picker (28D / 90D / 180D / 365D / All), stat cards, Weight Progression, Reps / Weight Progression, Volume Progression, and Exercise Consistency, so that I can track progressive overload across every lift.
21. As the athlete, I want timed-hold exercises to render a duration progression chart on the `Strength` Dashboard instead of an unchartable empty state, so that I can track progress on isometric holds too.
22. As the athlete, I want a `Cardio` Dashboard with a period picker, distance-weighted average pace and best pace stat cards, Pace Progression colored by run type with mark size proportional to distance, Weekly Distance, and Running Consistency, so that I can evaluate my running volume and speed accurately.
23. As the athlete, I want stripped-down, public read-only `/embed/calendar` and `/embed/muscles` routes with no navigation bar or refresh button, so that I can still embed those two glanceable widgets inside Notion if I want.
24. As the athlete, I want the app to follow my OS light/dark theme via CSS variables with Geist typography, crisp utility cards, and tabular numbers, so that it looks sharp in bright gym lighting and at night with zero flash of wrong theme.
25. As the athlete, I want a one-off CLI script with a dry-run preview to import my entire existing Notion workout database into Turso idempotently, so that I preserve all historical workouts before removing Notion from the app.

## Implementation Decisions

### Database & Persistence
- **Engine & ORM:** Turso (libSQL / SQLite) with Drizzle ORM. Local development and automated tests use a local SQLite file or in-memory SQLite instance; production on Vercel connects via `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
- **Relational schema:**
  - **Exercises catalog:** Stores `id`, unique `name`, `muscle_group` (`chest`, `back`, `shoulders`, `arms`, `core`, `legs`, or null for cardio/unmapped), `tracking_type` (`weighted`, `bodyweight`, `timed`, `cardio`), and `created_at`.
  - **Workout sets:** Stores `id`, normalized ISO `date` (`YYYY-MM-DD`), foreign key `exercise_id`, optional `workout_type` (strength split or cardio Run type: `Easy Run`, `Tempo Run`, `Interval`, `Long Run`), nullable numeric measurements (`weight_kg`, `reps`, `duration_sec`, `distance_km`), optional `notes`, optional `external_id` (used for idempotent Notion import deduplication), and `created_at`.
- **No revalidation layer:** Remove the revalidation helper, webhook revalidation endpoint, manual-refresh endpoint, and manual-refresh button. Views read fresh data directly from Turso; client mutations update local state or trigger a lightweight re-fetch immediately.

### Authentication & Authorization
- **Single-user passphrase/PIN:** A hashed passphrase/PIN stored in an environment variable (`APP_PASSCODE_HASH`) plus a signing secret (`SESSION_SECRET`) for HMAC-signed, `httpOnly`, `SameSite=Lax`, `Secure` (in production) session cookies with a 1-year expiry.
- **Public reads, protected writes:** All read views (`Overview`, `Strength`, `Cardio`, `/embed/calendar`, `/embed/muscles`) and read APIs are public. Every write endpoint/action (create/update/delete workout sets, create/update exercises) verifies the session cookie on the server and returns `401` if unauthorized.

### Domain & Analytics Engine Reuse
- **Keep pure view builders:** Preserve and adapt the existing analytics, cardio, muscle heatmap, and consistency calendar modules so they consume records projected from the new relational schema without coupling them to Drizzle or Next.js.
- **Date normalization fix:** Normalize all date keys to `YYYY-MM-DD` inside the consistency calendar builder so timestamped dates are never silently dropped.
- **Range-scaled Muscle intensity:** Compute Muscle intensity buckets from weekly-average sets (`sets / (rangeDays / 7)`) so 7D, 30D, and 90D Muscle ranges share consistent, interpretable thresholds rather than saturating on longer ranges.
- **Timed-hold progression:** Extend the Strength Dashboard view model to recognize `timed` exercises and produce a duration-progression series (max hold duration and total hold time per session) rather than marking them unchartable.
- **ADR alignment:** Preserve ADR 0001 (Consistency calendar defaults to current Selected year with 5 selectable years) and ADR 0003 (OS light/dark theme via CSS variables, fixing the body `font-family` override so Geist renders properly). Update ADR 0002 once legacy embed controls are retired in favor of `/embed/muscles`.

### UI, Navigation & Embeds
- **PWA shell:** Add web app manifest, app icons, viewport safe-area padding (`env(safe-area-inset-bottom)`), and a 4-tab layout (`Log`, `Overview`, `Strength`, `Cardio`) rendered as a fixed bottom tab bar on mobile and a clean top bar on desktop.
- **Quick-Log UX:** Mode toggle (`Strength` / `Cardio`), date selector defaulting to today, searchable exercise picker sorting recent exercises first with inline exercise creation, automatic pre-fill from the most recent session for that exercise, `+ Add set` duplicating the previous row, and recent entries list with tap-to-edit and delete.
- **Touch-friendly Muscle Body Map:** Support tap/click selection in addition to hover, rendering a viewport-clamped or inline detail callout showing the selected muscle's set count and weekly average.
- **Notion embeds:** Dedicated `/embed/calendar` and `/embed/muscles` routes rendered without the PWA navigation shell or refresh button, preserving OS-synced theming and clean framing inside iframes.

### One-Time Notion Migration
- **CLI import script:** Reads from existing `NOTION_API_KEY` and `NOTION_DATA_SOURCE_ID` environment variables, supports a `--dry-run` mode printing counts of discovered exercises, weighted sets, bodyweight sets, timed holds, runs, and any anomalies, and performs an idempotent upsert keyed by Notion page ID (`external_id`).
- **Normalizations during import:** Detects timed holds (by title/seconds marker) and maps their seconds into `duration_sec` with `tracking_type = "timed"`; detects mistagged runs and maps them to `tracking_type = "cardio"` with `duration_sec = durationMin * 60`; maps `Biceps` and `Triceps` to `arms` while preserving exercise names.
- **Runtime removal:** Once migration is verified, remove `@notionhq/client` from application runtime code (keeping it only if needed as a dev dependency or removing it completely after cutover).

## Testing Decisions

- **Testing philosophy:** Test external behavior and contracts only—never assert on internal helper structure, SQL string formatting, or component implementation details.
- **Three testing seams:**
  1. **Analytics & View-Model Seam (existing):** Unit-test the pure view builders (Strength analytics including timed holds, Cardio analytics, range-scaled Muscle heatmap, Consistency calendar date normalization) with Vitest, matching existing prior art across the codebase's `*.test.ts` suites.
  2. **Database & Repository Seam (new):** Test exercise CRUD, workout-set CRUD, last-session lookup, and Notion-to-SQLite import normalization against a real in-memory libSQL/SQLite database initialized with the Drizzle schema—no mocked database client.
  3. **Auth & Write-Boundary Seam (new):** Test passphrase verification, signed cookie creation/validation, `401` enforcement on unauthenticated write requests, and unauthenticated `200` access on read endpoints and `/embed/*` routes.

## Out of Scope

- **Offline-first sync queue / IndexedDB persistence:** The app is an online-only PWA; offline mutation queueing and conflict resolution are explicitly excluded.
- **Multi-user accounts, OAuth, or social sharing:** Strictly single-user with passphrase/PIN write auth.
- **Live workout timer / routine templates / rest timers:** Logging uses the fast Quick-Log flow rather than a stateful live-session timer.
- **Two-way or ongoing Notion sync:** Migration from Notion is strictly one-time; Notion is not kept in sync after cutover.
- **Embeds for Strength or Cardio Dashboards:** Only `/embed/calendar` and `/embed/muscles` are kept as Notion embeds.

## Further Notes

- Rebuild happens in-place on a dedicated feature branch so Vercel deployment wiring, git history, and existing unit tests remain intact.
- Existing `lib/` analytics tests should remain green throughout the migration; any behavior change (such as range-scaled muscle thresholds and timed-hold charting) should update tests explicitly in the corresponding ticket.
