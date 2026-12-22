# 08: Cardio dashboard

**What to build:** Build the `Cardio` Dashboard backed by the new Turso database in the crisp utility mobile-first design—reusing the existing cardio analytics engine for period selection, headline stat cards (runs, total distance, distance-weighted average pace, best pace), Pace Progression colored by Run type with mark size scaled by distance, Weekly Distance, and Running Consistency.

**Blocked by:** 01: Database foundation & read-only Overview shell

**Status:** ready-for-agent

- [ ] `Cardio` Dashboard reads live cardio records from Turso and renders period picker (28D / 90D / 180D / 365D / All), stat cards, Pace Progression scatter chart (colored by Run type + Unspecified run fallback, inverted pace axis, mark size scaled by distance), Weekly Distance bar chart, and Running Consistency calendar (with 5-year Selected year picker)
- [ ] Existing cardio view-builder unit tests pass against records projected from the new database schema
- [ ] Mobile layout, chart axes, legends, and tooltips read cleanly on phone viewports in both OS light and dark themes
