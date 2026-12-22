# 05: Edit/delete past logs & manage exercises

**What to build:** Add full CRUD for previously logged sets/runs and for the exercise catalog—letting the user tap any recent entry in `Log` or `Overview` to edit its date/measurements/notes or delete it, and manage exercises (add, rename, update muscle group or tracking type) from a clean mobile sheet/view.

**Blocked by:** 04: Quick-Log strength & cardio entry

**Status:** ready-for-agent

- [ ] Tapping any logged set or run in recent history opens an edit sheet where date, weight, reps, duration, distance, Run type, and notes can be updated or deleted with confirmation
- [ ] All update and delete mutations enforce the passphrase write guard and immediately reflect in UI views
- [ ] Users can open an Exercise catalog manager to add new exercises, rename existing exercises, or update their muscle group and tracking type
- [ ] Updating an exercise's name or muscle group preserves all historical sets linked to it
- [ ] Repository and boundary tests cover updating/deleting workout sets, updating exercises, and rejecting unauthenticated edits/deletes with `401`
