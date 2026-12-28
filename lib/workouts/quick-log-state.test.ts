import { describe, expect, it } from "vitest";
import {
    applyToAllButton,
    buildLogWorkoutCommand,
    draftSetError,
    effectiveMenuId,
    filterStrengthExercises,
    initialQuickLogState,
    livePace,
    loggedMessage,
    menuSignature,
    quickLogReducer,
    submitButton,
    type QuickLogAction,
    type QuickLogMenu,
    type QuickLogState,
} from "./quick-log-state";

function run(state: QuickLogState, ...actions: QuickLogAction[]) {
    return actions.reduce(quickLogReducer, state);
}

const start = (overrides: { hasMenus?: boolean; exerciseId?: number | null } = {}) =>
    initialQuickLogState({
        date: "2026-12-27",
        hasMenus: overrides.hasMenus ?? false,
        exerciseId: overrides.exerciseId === undefined ? 1 : overrides.exerciseId,
    });

const values = (state: QuickLogState) =>
    state.strength.sets.map(({ weightKg, reps, durationSec }) => ({
        weightKg,
        reps,
        durationSec,
    }));

const pushDay: QuickLogMenu = {
    id: 4,
    name: "Push Day",
    items: [
        { exerciseId: 1, exerciseName: "Bench Press", muscleGroup: "chest", trackingType: "weighted" },
        { exerciseId: 2, exerciseName: "Push-up", muscleGroup: "chest", trackingType: "bodyweight" },
        { exerciseId: 3, exerciseName: "Treadmill", muscleGroup: null, trackingType: "cardio" },
    ],
};

function loadedMenu(state: QuickLogState, menu = pushDay) {
    return run(state, {
        type: "menuPrefillLoaded",
        menu,
        sessions: {
            1: { date: "2026-12-20", sets: [{ weightKg: 60, reps: 5, durationSec: null }, { weightKg: 62.5, reps: 5, durationSec: null }] },
            2: null,
        },
    });
}

describe("initialQuickLogState", () => {
    it("opens on Menu when there are menus, otherwise on one exercise", () => {
        expect(start({ hasMenus: true }).mode).toBe("menu");
        const state = start();
        expect(state.mode).toBe("strength");
        expect(state.date).toBe("2026-12-27");
        expect(state.strength.exerciseId).toBe(1);
        expect(values(state)).toEqual([{ weightKg: "", reps: "", durationSec: "" }]);
        expect(state.cardio.runType).toBe("Easy Run");
    });
});

describe("strength sets", () => {
    it("adds a copy of the last set, and never removes the only set", () => {
        let state = run(
            start(),
            { type: "updateSet", key: start().strength.sets[0].key, field: "weightKg", value: "60" },
        );
        const firstKey = state.strength.sets[0].key;
        state = run(state, { type: "updateSet", key: firstKey, field: "reps", value: "5" }, { type: "addSet" });
        expect(values(state)).toEqual([
            { weightKg: "60", reps: "5", durationSec: "" },
            { weightKg: "60", reps: "5", durationSec: "" },
        ]);
        expect(new Set(state.strength.sets.map((s) => s.key)).size).toBe(2);

        state = run(state, { type: "removeSet", key: firstKey });
        expect(state.strength.sets).toHaveLength(1);
        const onlyKey = state.strength.sets[0].key;
        expect(run(state, { type: "removeSet", key: onlyKey }).strength.sets).toHaveLength(1);
    });

    it("pre-fills from the last session once it arrives, and starts empty without one", () => {
        let state = run(start(), { type: "strengthPrefillStarted" });
        expect(state.strength.loadingPrefill).toBe(true);
        expect(state.strength.prefillDate).toBeNull();

        state = run(state, {
            type: "strengthPrefillLoaded",
            exerciseId: 1,
            session: { date: "2026-12-20", sets: [{ weightKg: 40, reps: 8, durationSec: null }] },
        });
        expect(state.strength.loadingPrefill).toBe(false);
        expect(state.strength.prefillDate).toBe("2026-12-20");
        expect(values(state)).toEqual([{ weightKg: "40", reps: "8", durationSec: "" }]);

        state = run(state, { type: "strengthPrefillLoaded", exerciseId: 1, session: null });
        expect(state.strength.prefillDate).toBeNull();
        expect(values(state)).toEqual([{ weightKg: "", reps: "", durationSec: "" }]);
    });

    it("carries time under tension through pre-fill, Add set and the command", () => {
        const state = run(
            start(),
            { type: "strengthPrefillStarted" },
            {
                type: "strengthPrefillLoaded",
                exerciseId: 1,
                session: {
                    date: "2026-12-20",
                    sets: [{ weightKg: 60, reps: null, durationSec: 40 }],
                },
            },
            { type: "addSet" },
            { type: "updateSet", key: "set-3", field: "reps", value: "8" },
        );
        expect(values(state)).toEqual([
            { weightKg: "60", reps: "", durationSec: "40" },
            { weightKg: "60", reps: "8", durationSec: "40" },
        ]);
        const built = buildLogWorkoutCommand(state);
        expect(built.ok && built.command.kind === "sets" && built.command.entries[0].sets).toEqual([
            { weightKg: 60, reps: null, durationSec: 40, notes: "" },
            { weightKg: 60, reps: 8, durationSec: 40, notes: null },
        ]);
    });

    it("ignores a last session that arrives for an exercise no longer selected", () => {
        const state = run(
            start(),
            { type: "selectExercise", exerciseId: 2 },
            { type: "strengthPrefillStarted" },
            {
                type: "strengthPrefillLoaded",
                exerciseId: 1,
                session: { date: "2026-12-20", sets: [{ weightKg: 40, reps: 8, durationSec: null }] },
            },
        );
        expect(state.strength.loadingPrefill).toBe(true);
        expect(values(state)).toEqual([{ weightKg: "", reps: "", durationSec: "" }]);
    });

    it("with no exercise selected, clears the pre-fill date only", () => {
        const state = run(
            start({ exerciseId: null }),
            { type: "strengthPrefillStarted" },
        );
        expect(state.strength.loadingPrefill).toBe(false);
        expect(state.strength.prefillDate).toBeNull();
    });
});

describe("menu drafts", () => {
    it("pre-fills each strength exercise of the menu and leaves out cardio", () => {
        const state = loadedMenu(start({ hasMenus: true }));
        expect(state.menu.loadedSignature).toBe(menuSignature(pushDay));
        expect(state.menu.drafts.map((d) => [d.exerciseName, d.included, d.prefillDate])).toEqual([
            ["Bench Press", true, "2026-12-20"],
            ["Push-up", true, null],
        ]);
        expect(state.menu.drafts[0].sets.map((s) => [s.weightKg, s.reps])).toEqual([
            ["60", "5"],
            ["62.5", "5"],
        ]);
        expect(state.menu.drafts[1].sets.map((s) => s.reps)).toEqual([""]);
    });

    it("skips and re-includes an exercise, and edits its sets", () => {
        let state = loadedMenu(start({ hasMenus: true }));
        state = run(state, { type: "toggleMenuExercise", exerciseId: 2 });
        expect(state.menu.drafts.map((d) => d.included)).toEqual([true, false]);
        state = run(state, { type: "toggleMenuExercise", exerciseId: 2 });
        expect(state.menu.drafts[1].included).toBe(true);

        const benchKey = state.menu.drafts[0].sets[1].key;
        state = run(
            state,
            { type: "updateMenuSet", exerciseId: 1, key: benchKey, field: "weightKg", value: "65" },
            { type: "addMenuSet", exerciseId: 1 },
        );
        expect(state.menu.drafts[0].sets.map((s) => s.weightKg)).toEqual(["60", "65", "65"]);

        state = run(state, { type: "removeMenuSet", exerciseId: 1, key: benchKey });
        expect(state.menu.drafts[0].sets.map((s) => s.weightKg)).toEqual(["60", "65"]);

        const pushUpKey = state.menu.drafts[1].sets[0].key;
        state = run(state, { type: "removeMenuSet", exerciseId: 2, key: pushUpKey });
        expect(state.menu.drafts[1].sets).toHaveLength(1);
    });

    it("changes its signature when the menu's exercises change", () => {
        expect(menuSignature(null)).toBe("");
        expect(menuSignature(pushDay)).not.toBe(
            menuSignature({ ...pushDay, items: pushDay.items.slice(1) }),
        );
    });
});

describe("apply set 1 to all sets", () => {
    it("copies set 1 exactly into every other strength set, keeping keys", () => {
        let state = run(
            start(),
            { type: "strengthPrefillStarted" },
            {
                type: "strengthPrefillLoaded",
                exerciseId: 1,
                session: {
                    date: "2026-12-20",
                    sets: [
                        { weightKg: 60, reps: 8, durationSec: null },
                        { weightKg: 55, reps: 10, durationSec: 30 },
                        { weightKg: 50, reps: 12, durationSec: null },
                    ],
                },
            },
        );
        const keys = state.strength.sets.map((s) => s.key);
        expect(applyToAllButton(state.strength.sets)).toBe("enabled");

        state = run(state, { type: "applySetToAll" });
        expect(values(state)).toEqual([
            { weightKg: "60", reps: "8", durationSec: "" },
            { weightKg: "60", reps: "8", durationSec: "" },
            { weightKg: "60", reps: "8", durationSec: "" },
        ]);
        expect(state.strength.sets.map((s) => s.key)).toEqual(keys);
        expect(applyToAllButton(state.strength.sets)).toBe("disabled");
        expect(run(state, { type: "applySetToAll" })).toBe(state);
    });

    it("hides the button with one set and leaves a lone set alone", () => {
        const state = start();
        expect(applyToAllButton(state.strength.sets)).toBe("hidden");
        expect(run(state, { type: "applySetToAll" })).toBe(state);
    });

    it("copies within one Menu exercise only", () => {
        let state = loadedMenu(start({ hasMenus: true }));
        const pushUpKey = state.menu.drafts[1].sets[0].key;
        state = run(
            state,
            { type: "updateMenuSet", exerciseId: 2, key: pushUpKey, field: "reps", value: "15" },
            { type: "addMenuSet", exerciseId: 2 },
            { type: "updateMenuSet", exerciseId: 2, key: pushUpKey, field: "reps", value: "20" },
        );
        const bench = state.menu.drafts[0].sets[0].key;
        state = run(state, { type: "updateMenuSet", exerciseId: 1, key: bench, field: "weightKg", value: "65" });
        expect(applyToAllButton(state.menu.drafts[0].sets)).toBe("enabled");

        state = run(state, { type: "applyMenuSetToAll", exerciseId: 1 });
        expect(state.menu.drafts[0].sets.map((s) => [s.weightKg, s.reps])).toEqual([
            ["65", "5"],
            ["65", "5"],
        ]);
        expect(state.menu.drafts[1].sets.map((s) => s.reps)).toEqual(["20", "15"]);
        expect(applyToAllButton(state.menu.drafts[0].sets)).toBe("disabled");
        expect(run(state, { type: "applyMenuSetToAll", exerciseId: 1 })).toBe(state);
        expect(run(state, { type: "applyMenuSetToAll", exerciseId: 99 })).toBe(state);
    });
});

describe("cardio", () => {
    it("shows a live pace once distance and duration are both valid", () => {
        let state = run(start(), { type: "setMode", mode: "cardio" });
        expect(livePace(state)).toBeNull();
        state = run(
            state,
            { type: "setDistance", distanceKm: "5" },
            { type: "setDuration", duration: { hours: "", minutes: "25", seconds: "0" } },
        );
        expect(livePace(state)).toBe("5:00");
        state = run(state, { type: "setDuration", duration: { hours: "", minutes: "75", seconds: "" } });
        expect(livePace(state)).toBeNull();
    });
});

describe("buildLogWorkoutCommand", () => {
    it("builds one entry for an exercise, with notes on the first set only", () => {
        let state = start();
        const key = state.strength.sets[0].key;
        state = run(
            state,
            { type: "updateSet", key, field: "weightKg", value: "60" },
            { type: "updateSet", key, field: "reps", value: "5" },
            { type: "addSet" },
            { type: "setStrengthNotes", notes: "felt good" },
        );
        expect(buildLogWorkoutCommand(state)).toEqual({
            ok: true,
            command: {
                kind: "sets",
                date: "2026-12-27",
                entries: [
                    {
                        exerciseId: 1,
                        sets: [
                            { weightKg: 60, reps: 5, durationSec: null, notes: "felt good" },
                            { weightKg: 60, reps: 5, durationSec: null, notes: null },
                        ],
                    },
                ],
            },
        });
    });

    it("sends what was typed, leaving the Set shape check to the server", () => {
        const key = start().strength.sets[0].key;
        const state = run(start(), { type: "updateSet", key, field: "reps", value: "abc" });
        const built = buildLogWorkoutCommand(state);
        expect(built.ok && built.command.kind === "sets" && built.command.entries[0].sets).toEqual([
            { weightKg: null, reps: Number.NaN, durationSec: null, notes: "" },
        ]);
    });

    it("builds one entry per included menu exercise, without notes", () => {
        const state = run(
            loadedMenu(start({ hasMenus: true })),
            { type: "toggleMenuExercise", exerciseId: 2 },
            { type: "setDate", date: "2026-12-28" },
        );
        expect(buildLogWorkoutCommand(state)).toEqual({
            ok: true,
            command: {
                kind: "sets",
                date: "2026-12-28",
                entries: [
                    {
                        exerciseId: 1,
                        sets: [
                            { weightKg: 60, reps: 5, durationSec: null, notes: null },
                            { weightKg: 62.5, reps: 5, durationSec: null, notes: null },
                        ],
                    },
                ],
            },
        });
    });

    it("builds a run onto the default exercise", () => {
        const state = run(
            start(),
            { type: "setMode", mode: "cardio" },
            { type: "setRunType", runType: "Tempo Run" },
            { type: "setDistance", distanceKm: "5" },
            { type: "setDuration", duration: { hours: "", minutes: "25", seconds: "30" } },
            { type: "setCardioNotes", notes: "windy" },
        );
        expect(buildLogWorkoutCommand(state)).toEqual({
            ok: true,
            command: {
                kind: "run",
                date: "2026-12-27",
                exerciseId: null,
                run: { distanceKm: 5, durationSec: 1530, runType: "Tempo Run", notes: "windy" },
            },
        });
    });

    it.each<[string, QuickLogAction[], string]>([
        [
            "a run with a bad duration",
            [{ type: "setMode", mode: "cardio" }, { type: "setDuration", duration: { hours: "", minutes: "61", seconds: "" } }],
            "Enter a valid duration (minutes and seconds between 0 and 59).",
        ],
        ["no exercise", [{ type: "selectExercise", exerciseId: null }], "Select an exercise"],
        ["a menu with every exercise skipped", [{ type: "setMode", mode: "menu" }], "Include at least one exercise to log"],
    ])("refuses %s", (_label, actions, error) => {
        expect(buildLogWorkoutCommand(run(start(), ...actions))).toEqual({ ok: false, error });
    });
});

describe("submitButton", () => {
    const bench = { name: "Bench Press" };

    it("counts sets and exercises for a menu", () => {
        const state = loadedMenu(start({ hasMenus: true }));
        expect(submitButton(state, { menu: pushDay, exercise: bench, submitting: false })).toEqual({
            label: "Save 3 Sets (2 Exercises)",
            disabled: false,
        });
        const one = run(state, { type: "toggleMenuExercise", exerciseId: 1 });
        expect(submitButton(one, { menu: pushDay, exercise: bench, submitting: false }).label).toBe(
            "Save 1 Set (1 Exercise)",
        );
        const none = run(one, { type: "toggleMenuExercise", exerciseId: 2 });
        expect(submitButton(none, { menu: pushDay, exercise: bench, submitting: false })).toEqual({
            label: "Include at least 1 exercise",
            disabled: true,
        });
    });

    it("waits for a menu and its pre-fill", () => {
        const state = start({ hasMenus: true });
        expect(submitButton(state, { menu: null, exercise: bench, submitting: false })).toEqual({
            label: "Select a Menu",
            disabled: true,
        });
        expect(submitButton(state, { menu: pushDay, exercise: bench, submitting: false }).disabled).toBe(true);
    });

    it("labels strength and cardio, and shows saving", () => {
        const state = run(start(), { type: "addSet" });
        expect(submitButton(state, { menu: null, exercise: bench, submitting: false })).toEqual({
            label: "Save 2 Sets",
            disabled: false,
        });
        expect(submitButton(state, { menu: null, exercise: null, submitting: false }).disabled).toBe(true);
        expect(submitButton(state, { menu: null, exercise: bench, submitting: true })).toEqual({
            label: "Saving…",
            disabled: true,
        });
        const cardio = run(state, { type: "setMode", mode: "cardio" });
        expect(submitButton(cardio, { menu: null, exercise: null, submitting: false })).toEqual({
            label: "Save Run",
            disabled: false,
        });
    });
});

describe("after a workout is logged", () => {
    it("words the confirmation for each mode", () => {
        const menu = loadedMenu(start({ hasMenus: true }));
        expect(loggedMessage(menu, 3, { menu: pushDay, exercise: null })).toBe(
            "Logged 3 sets across 2 exercises (Push Day).",
        );
        expect(loggedMessage(start(), 1, { menu: null, exercise: { name: "Bench Press" } })).toBe(
            "Logged 1 set of Bench Press.",
        );
        expect(loggedMessage(start(), 2, { menu: null, exercise: null })).toBe("Logged 2 sets of exercise.");
        const cardio = run(start(), { type: "setMode", mode: "cardio" }, { type: "setDistance", distanceKm: "5.2" });
        expect(loggedMessage(cardio, 1, { menu: null, exercise: null })).toBe("Logged Easy Run (5.2 km).");
    });

    it("clears notes after a strength log, keeping the sets", () => {
        const state = run(start(), { type: "addSet" }, { type: "setStrengthNotes", notes: "x" }, { type: "logged", mode: "strength" });
        expect(state.strength.notes).toBe("");
        expect(state.strength.sets).toHaveLength(2);
    });

    it("clears the run after a cardio log, keeping its run type", () => {
        const state = run(
            start(),
            { type: "setMode", mode: "cardio" },
            { type: "setRunType", runType: "Long Run" },
            { type: "setDistance", distanceKm: "12" },
            { type: "setDuration", duration: { hours: "1", minutes: "", seconds: "" } },
            { type: "setCardioNotes", notes: "x" },
            { type: "logged", mode: "cardio" },
        );
        expect(state.cardio).toEqual({
            runType: "Long Run",
            distanceKm: "",
            duration: { hours: "", minutes: "", seconds: "" },
            notes: "",
        });
    });

    it("keeps the menu drafts after a menu log", () => {
        const state = loadedMenu(start({ hasMenus: true }));
        expect(run(state, { type: "logged", mode: "menu" }).menu).toEqual(state.menu);
    });
});

describe("effectiveMenuId and filterStrengthExercises", () => {
    const menus = [{ id: 1 }, { id: 2 }];

    it("uses the chosen menu, then the preferred one, then the first", () => {
        expect(effectiveMenuId(menus, 2, 1)).toBe(2);
        expect(effectiveMenuId(menus, 9, 1)).toBe(1);
        expect(effectiveMenuId(menus, null, 9)).toBe(1);
        expect(effectiveMenuId([], null, null)).toBeNull();
    });

    it("lists strength exercises matching name or muscle group", () => {
        const exercises = [
            { id: 1, name: "Bench Press", muscleGroup: "chest" as const, trackingType: "weighted" as const },
            { id: 2, name: "Squat", muscleGroup: "legs" as const, trackingType: "weighted" as const },
            { id: 3, name: "Running", muscleGroup: null, trackingType: "cardio" as const },
        ];
        expect(filterStrengthExercises(exercises, "").map((e) => e.id)).toEqual([1, 2]);
        expect(filterStrengthExercises(exercises, " CHEST ").map((e) => e.id)).toEqual([1]);
        expect(filterStrengthExercises(exercises, "run").map((e) => e.id)).toEqual([]);
    });
});

describe("draftSetError", () => {
    const squat = { name: "Squat", trackingType: "weighted" as const };

    it("accepts a set with only time under tension", () => {
        const state = run(
            start(),
            { type: "updateSet", key: "set-1", field: "weightKg", value: "60" },
            { type: "updateSet", key: "set-1", field: "durationSec", value: "40" },
        );
        expect(draftSetError(state, squat)).toBeNull();
    });

    it("names the exercise and set that has neither reps nor seconds", () => {
        const state = run(
            start(),
            { type: "updateSet", key: "set-1", field: "weightKg", value: "60" },
            { type: "updateSet", key: "set-1", field: "reps", value: "8" },
            { type: "addSet" },
            { type: "updateSet", key: "set-2", field: "reps", value: "" },
        );
        expect(draftSetError(state, squat)).toBe(
            "Squat — Set 2: Enter reps, time under tension (seconds), or both",
        );
    });

    it("checks only the menu exercises that are included", () => {
        const loaded = run(start({ hasMenus: true }), {
            type: "menuPrefillLoaded",
            menu: pushDay,
            sessions: {},
        });
        expect(draftSetError(loaded, null)).toBe(
            "Bench Press — Set 1: Weight (kg) must be 0 or greater",
        );
        const filled = run(
            loaded,
            { type: "toggleMenuExercise", exerciseId: 1 },
            {
                type: "updateMenuSet",
                exerciseId: 2,
                key: loaded.menu.drafts[1].sets[0].key,
                field: "durationSec",
                value: "30",
            },
        );
        expect(draftSetError(filled, null)).toBeNull();
    });
});
