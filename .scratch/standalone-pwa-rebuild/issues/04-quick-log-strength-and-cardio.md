# 04: Quick-Log strength & cardio entry

**What to build:** Deliver the full `Log` tab for recording Strength sets and Cardio runs quickly on a phone—date selector (defaulting to today), searchable exercise picker with recent exercises at the top and inline "+ New exercise" creation, automatic pre-fill from the last session for the chosen exercise, "+ Add set" row duplication, typed inputs per tracking type (weighted, bodyweight, timed hold, cardio run with Run type), and immediate database persistence.

**Blocked by:** 01: Database foundation & read-only Overview shell, 03: Passphrase auth & write guard

**Status:** ready-for-agent

- [ ] User can toggle between `Strength` and `Cardio` logging modes and pick any date (defaulting to today)
- [ ] Strength exercise picker supports search, lists recently logged exercises first, and lets the user create a new exercise inline (name, muscle group, tracking type)
- [ ] Selecting an exercise automatically pre-fills inputs from the user's most recent logged session for that exercise, and "+ Add set" duplicates the previous set row
- [ ] Inputs adapt to the exercise's tracking type: weight + reps for weighted, reps only for bodyweight, duration (seconds) for timed holds; Cardio mode captures distance (km), duration (min), and Run type
- [ ] Saving writes directly to Turso (gated by passphrase auth), shows clear confirmation, and immediately reflects the new entries in recent workouts and analytics without manual refresh
- [ ] Automated tests verify creating sets/runs, inline exercise creation, last-session pre-fill queries, and validation of invalid inputs
