# Fitness Log

A standalone, mobile-first fitness PWA backed by Turso (libSQL / SQLite) via Drizzle ORM, surfaced through four PWA tabs (`/log`, `/`, `/strength`, `/cardio`) and two public read-only Notion embeds (`/embed/calendar`, `/embed/muscles`).

## Architecture

- **Persistence**: Relational SQLite schema (`exercises`, `workout_sets`, `workout_menus`, and `workout_menu_items`) in `lib/db/schema.ts`, read directly by server components and API routes with no manual refresh or cache-revalidation layer.
- **Auth**: Public read-only access across all views and `/embed/*` routes; write mutations (`POST`/`PATCH`/`DELETE` on `/api/workouts*`, `/api/exercises*`, and `/api/menus*`) require a single-user passphrase/PIN verified against `APP_PASSCODE_HASH` and stored in an HMAC-signed `httpOnly` cookie (`SESSION_SECRET`).
- **One-time migration**: `npm run import:notion` imports historical Notion records idempotently (deduplicated by `external_id`) with `--dry-run` preview. Notion is not queried at application runtime.

## Language

**Menu**:
A named, ordered list of strength exercises (e.g. *Push Day*, *Shoulder Day*, *Leg Day*) saved in `workout_menus` / `workout_menu_items` to speed up logging on `/log`. Selecting a menu pre-fills each exercise from its last logged session, lets the user adjust sets/reps/weight or skip individual exercises, and saves normal `workout_sets` rows in one batch. Saving a Menu itself (its name and exercises) is also all or nothing.

**Workout log / log a workout**:
Writing what was trained on one date: strength sets for one or more exercises (Strength mode logs one, a Menu logs each exercise it includes), or a single run. The server accepts it as one command, `LogWorkoutCommand`, and logs it whole or not at all: if any set is wrong, or any exercise is missing, nothing is written. A run with no exercise goes to *Running*, which is created on first use. The workout log, Menus and the exercise catalog are saved through `lib/workouts/workout-log.ts`, `menus.ts` and `exercises.ts`; the API routes only check access, read the request and turn the result into a status.
_Avoid_: "session" for one log (a last session is every set of one exercise on its most recent date).

**Quick-Log draft**:
What is being written on `/log` before it is saved: the chosen mode (Menu, Strength, shown as the *Exercise* tab, or Cardio), the date, and that mode's sets or run as typed. Adding a set copies the last one, and an exercise always keeps one set. With two or more sets, *Apply to all sets* under set 1 copies set 1 exactly, blanks included, into every other set of that exercise. Picking an exercise pre-fills its sets from its last session; picking a Menu does the same for each exercise in it. Saving turns the draft into a `LogWorkoutCommand` and posts it; after a save, a Strength log clears its notes and a run clears its distance, duration and notes. The draft and its rules live in `lib/workouts/quick-log-state.ts`; the screen only fetches and renders.
_Avoid_: "form state" for the draft; "session" for one save.

**Dashboard**:
A full-page analytics view built from one shell: a title, a row of page-level controls, a row of stat cards, and titled panels below. `/strength` and `/cardio` are the two dashboards — `/` (`Overview`), `/log`, and `/embed/*` are not dashboards.
_Avoid_: "dashboard" for `/` or `/embed/*`; "the analytics page" when both dashboards are meant.

**Dashboard chrome**:
The furniture the dashboards share, as opposed to the figures they show: the panel frame, the stat-card grid, the period control, the chart palette. Chrome belongs to no one dashboard — anything only one of them uses is that dashboard's own, however similar it looks to the other's.

**Tracking type / `TrackingType`**:
How an exercise in the `exercises` catalog records effort: `weighted` (kg + reps and/or time under tension), `bodyweight` (reps and/or time under tension), `timed` (hold duration in seconds), or `cardio` (distance km + duration sec + Run type).

**Set shape**:
Which measures a logged set must carry, and which it may not, given its exercise's tracking type: a `weighted` set has kg (0 or more) and its effort as reps (a positive whole number), time under tension (seconds, more than 0), or both; a `bodyweight` set has reps, time under tension, or both; a `timed` set has a hold duration in seconds (more than 0); a `cardio` set has distance km and a duration in whole seconds (both more than 0) and a run type. Any other measure is empty. An edit is checked against the whole set it produces, not field by field, and may not add a measure the tracking type doesn't record. A set that was already incomplete (as some Notion imports are) stays editable: its missing measure is only checked once an edit changes it. A new run must name its run type; an edited run may drop it and become an unspecified run. Because logged sets keep the shape they were recorded in, an exercise's tracking type is fixed once it has sets. The rule lives in `lib/workouts/set-shape.ts`.
_Avoid_: "set type" for the tracking type; "valid set" without saying for which tracking type.

**Time under tension / TUT**:
How long a `weighted` or `bodyweight` set lasted, in seconds, stored in the set's `duration_sec`. A strength set may be counted in reps, in time under tension, or in both (8 reps in 40s); it needs at least one. The weight × reps figures on `/strength` (weight, reps and volume progression) read only sets with reps; time under tension has its own panel there, shown once an exercise has a set logged in seconds.
_Avoid_: "hold" for it (a hold is a `timed` exercise's set); "duration" alone, which is a run's.

**Run type**:
What a run was *for*, as tagged on the record: `Easy Run`, `Tempo Run`, `Interval`, or `Long Run`. The pace chart draws one series per run type, because pace alone cannot separate a good easy run from a poor tempo one at the same minutes per kilometre.
_Avoid_: "workout type" for the cardio subset; "run kind"; "session type".

**Unspecified run**:
A run with no recognized run type tag. Collected into a single grey series rather than given one of its own.

**Consistency calendar**:
The GitHub-style day-grid showing training frequency across one calendar year, as the user sees it — shown on `/` (`Overview`), `/strength`, `/cardio`, and `/embed/calendar`. Always a whole named year, January to December; never a rolling window. All workout dates are normalized to `YYYY-MM-DD`.
_Avoid_: "activity calendar" outside the rendering layer, "contributions", "the last year" for its window.

**Selected year**:
Which calendar year a consistency calendar is showing. Every view defaults to the current one and offers the five most recent to choose from (see `docs/adr/0001`).

**Muscle range / `MuscleRange`**:
Which of the three periods the Muscle Body Map offers — 7, 30, or 90 days back from today — shown on `/` (`Overview`) and `/embed/muscles` (via `?range=`, defaulting to 7).
_Avoid_: "period control" for its selector (that phrase belongs to dashboard chrome — see `docs/adr/0002`); "date range", which is `DateRangeValue`.

**Muscle volume**:
How much work a muscle group has taken over a muscle range, counted in sets — one logged set is one unit, whatever weight, reps, or duration are on it.
_Avoid_: bare "volume" where the strength analytics figure (weight × reps) is also in view.

**Muscle intensity / `MuscleLevel`, `MuscleIntensity`**:
Which of five shading buckets a group's weekly-average muscle volume (`sets / (rangeDays / 7)`) falls into on the heatmap, `0` (untrained) through `4` (heaviest). Scaling by weekly average keeps 7D, 30D, and 90D heatmaps balanced without saturating on longer ranges.
_Avoid_: reading a level as an amount — it is a bucket, and the set count behind it is the amount.

**Activity calendar**:
The rendering-layer name for the consistency grid — `ActivityCalendarWrapper` and `react-activity-calendar`. Fine at that layer; not the term to reach for anywhere else.

**Calendar day / `CalendarActivity`**:
One day's entry on a consistency calendar: a normalized `YYYY-MM-DD` date, a set count, and a shading level `0`–`4`.
