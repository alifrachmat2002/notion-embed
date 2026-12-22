# 07: Strength dashboard with timed-hold duration chart

**What to build:** Build the `Strength` Dashboard backed by the new Turso database in the crisp utility mobile-first design—reusing the existing strength analytics engine for Weight Progression, Reps / Weight Progression, Volume Progression, stat cards, and Exercise Consistency, and extending it so timed-hold exercises render a duration progression chart instead of an unchartable empty state.

**Blocked by:** 01: Database foundation & read-only Overview shell

**Status:** ready-for-agent

- [ ] `Strength` Dashboard reads live strength records from Turso and renders exercise selector, period picker (28D / 90D / 180D / 365D / All), stat cards, Weight Progression, Reps / Weight Progression, Volume Progression, and Exercise Consistency (with 5-year Selected year picker)
- [ ] Timed-hold exercises (`tracking_type = "timed"`) compute and render a duration progression chart (max hold duration and total hold time per session) and hold-appropriate stat cards rather than showing an unchartable state
- [ ] Bodyweight exercises continue to omit the load chart and plot rep/volume progression cleanly
- [ ] Unit tests on the analytics view builder verify timed-hold duration series and stats alongside existing weighted and bodyweight behavior
- [ ] Mobile layout (exercise picker, period pills, stat cards, charts, tooltips) fits comfortably on phone viewports with tabular figures and OS light/dark theme tokens
