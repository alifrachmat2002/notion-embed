# 06: Touch-friendly Muscle Body Map with range-scaled intensity

**What to build:** Upgrade the Muscle Body Map so Muscle intensity thresholds scale by weekly-average Muscle volume across 7D, 30D, and 90D Muscle ranges (eliminating 90D saturation), add tap-to-inspect interaction with viewport-safe popovers/callouts for phones alongside desktop hover, and integrate it into the `Overview` tab.

**Blocked by:** 01: Database foundation & read-only Overview shell

**Status:** ready-for-agent

- [ ] Muscle intensity calculation normalizes set counts by range length (weekly average) so 7D, 30D, and 90D Muscle ranges produce balanced 0–4 shading without saturating on longer ranges
- [ ] Unit tests verify weekly-average Muscle intensity bucketing across 7D, 30D, and 90D ranges
- [ ] Tapping a muscle group on touch devices selects/highlights it and shows its set count (and weekly average) in a viewport-safe callout that never clips off-screen; tapping again or outside dismisses it
- [ ] Desktop hover interaction continues to work smoothly
- [ ] Muscle Body Map renders inside the `Overview` tab with a 7D / 30D / 90D selector driving live client-side updates without full page reloads
