import { describe, expect, it } from "vitest";
import {
    applySetPatch,
    parseNewSet,
    parseNewSets,
    summarizeSet,
    type ExistingSet,
} from "./set-shape";

describe("parseNewSet", () => {
    it.each([
        {
            trackingType: "weighted" as const,
            raw: { weightKg: 60, reps: 8, notes: "  smooth  " },
            set: {
                weightKg: 60,
                reps: 8,
                durationSec: null,
                distanceKm: null,
                workoutType: null,
                notes: "smooth",
            },
        },
        {
            trackingType: "bodyweight" as const,
            raw: { weightKg: 20, reps: "12" },
            set: {
                weightKg: null,
                reps: 12,
                durationSec: null,
                distanceKm: null,
                workoutType: null,
                notes: null,
            },
        },
        {
            trackingType: "timed" as const,
            raw: { durationSec: 45.5, reps: 3 },
            set: {
                weightKg: null,
                reps: null,
                durationSec: 45.5,
                distanceKm: null,
                workoutType: null,
                notes: null,
            },
        },
        {
            trackingType: "cardio" as const,
            raw: {
                distanceKm: 5.2,
                durationSec: 1799.6,
                runType: "Tempo Run",
                notes: "windy",
            },
            set: {
                weightKg: null,
                reps: null,
                durationSec: 1800,
                distanceKm: 5.2,
                workoutType: "Tempo Run",
                notes: "windy",
            },
        },
        {
            trackingType: "cardio" as const,
            raw: { distanceKm: 4, durationMin: 22.5, runType: "Easy Run" },
            set: {
                weightKg: null,
                reps: null,
                durationSec: 1350,
                distanceKm: 4,
                workoutType: "Easy Run",
                notes: null,
            },
        },
        {
            trackingType: "weighted" as const,
            raw: { weightKg: 60, durationSec: "40" },
            set: {
                weightKg: 60,
                reps: null,
                durationSec: 40,
                distanceKm: null,
                workoutType: null,
                notes: null,
            },
        },
        {
            trackingType: "weighted" as const,
            raw: { weightKg: 60, reps: 8, durationSec: 42.5 },
            set: {
                weightKg: 60,
                reps: 8,
                durationSec: 42.5,
                distanceKm: null,
                workoutType: null,
                notes: null,
            },
        },
        {
            trackingType: "bodyweight" as const,
            raw: { durationSec: 30 },
            set: {
                weightKg: null,
                reps: null,
                durationSec: 30,
                distanceKm: null,
                workoutType: null,
                notes: null,
            },
        },
    ])("accepts a complete $trackingType set", ({ trackingType, raw, set }) => {
        expect(parseNewSet(trackingType, raw)).toEqual({ ok: true, set });
    });
});

describe("parseNewSet rejects an incomplete set", () => {
    it.each([
        ["weighted", { reps: 8 }, "Weight (kg) must be 0 or greater"],
        [
            "weighted",
            { weightKg: -5, reps: 8 },
            "Weight (kg) must be 0 or greater",
        ],
        ["weighted", { weightKg: 60 }, "Enter reps, time under tension (seconds), or both"],
        [
            "weighted",
            { weightKg: 60, reps: 7.5 },
            "Reps must be a positive whole number",
        ],
        ["bodyweight", { weightKg: 10 }, "Enter reps, time under tension (seconds), or both"],
        [
            "weighted",
            { weightKg: 60, durationSec: 0 },
            "Time under tension (seconds) must be greater than 0",
        ],
        [
            "bodyweight",
            { reps: 10, durationSec: -3 },
            "Time under tension (seconds) must be greater than 0",
        ],
        ["bodyweight", { reps: 0 }, "Reps must be a positive whole number"],
        [
            "timed",
            { reps: 30 },
            "Hold duration (seconds) must be greater than 0",
        ],
        [
            "timed",
            { durationSec: "abc" },
            "Hold duration (seconds) must be greater than 0",
        ],
        [
            "cardio",
            { durationSec: 1500, runType: "Easy Run" },
            "Distance (km) must be greater than 0",
        ],
        [
            "cardio",
            { distanceKm: 5, runType: "Easy Run" },
            "Duration must be greater than 0",
        ],
        [
            "cardio",
            { distanceKm: 5, durationMin: 0, runType: "Easy Run" },
            "Duration must be greater than 0",
        ],
        [
            "cardio",
            { distanceKm: 5, durationSec: 1500, runType: "Sprint" },
            "Select a valid run type",
        ],
        [
            "cardio",
            { distanceKm: 5, durationSec: 1500 },
            "Select a valid run type",
        ],
    ] as const)("%s %j → %s", (trackingType, raw, error) => {
        expect(parseNewSet(trackingType, raw)).toEqual({ ok: false, error });
    });
});

describe("parseNewSets", () => {
    it("parses every set of a strength log", () => {
        const result = parseNewSets("bodyweight", [{ reps: 10 }, { reps: 8 }]);
        expect(result.ok && result.sets.map((s) => s.reps)).toEqual([10, 8]);
    });

    it.each([
        ["weighted", [], "At least one set is required"],
        ["weighted", "nope", "At least one set is required"],
        ["weighted", [null], "Set 1 is invalid"],
        [
            "weighted",
            [{ weightKg: 60, reps: 5 }, { weightKg: 60 }],
            "Set 2: Enter reps, time under tension (seconds), or both",
        ],
        [
            "cardio",
            [{ distanceKm: 5, durationSec: 1500 }],
            "Selected exercise is cardio — switch to Cardio mode to log runs",
        ],
    ] as const)("%s %j → %s", (trackingType, rawSets, error) => {
        expect(parseNewSets(trackingType, rawSets)).toEqual({
            ok: false,
            error,
        });
    });
});

const EMPTY = {
    weightKg: null,
    reps: null,
    durationSec: null,
    distanceKm: null,
    workoutType: null,
    notes: null,
};

const weightedSet: ExistingSet = {
    ...EMPTY,
    trackingType: "weighted",
    weightKg: 60,
    reps: 8,
};
const bodyweightSet: ExistingSet = {
    ...EMPTY,
    trackingType: "bodyweight",
    reps: 12,
};
const timedSet: ExistingSet = {
    ...EMPTY,
    trackingType: "timed",
    durationSec: 60,
};
const run: ExistingSet = {
    ...EMPTY,
    trackingType: "cardio",
    distanceKm: 5,
    durationSec: 1500,
    workoutType: "Easy Run",
};

describe("applySetPatch accepts a patch that leaves a whole set", () => {
    it.each([
        ["weighted", weightedSet, { weightKg: "62.5" }, { weightKg: 62.5 }],
        [
            "weighted",
            weightedSet,
            { reps: 10, notes: "  " },
            { reps: 10, notes: null },
        ],
        ["bodyweight", bodyweightSet, { reps: 15 }, { reps: 15 }],
        ["bodyweight", bodyweightSet, { weightKg: null }, {}],
        [
            "weighted, reps swapped for time under tension",
            weightedSet,
            { reps: null, durationSec: 40 },
            { reps: null, durationSec: 40 },
        ],
        [
            "bodyweight, time under tension added",
            bodyweightSet,
            { durationSec: "35" },
            { durationSec: 35 },
        ],
        ["timed", timedSet, { durationSec: 75.5 }, { durationSec: 75.5 }],
        ["cardio", run, { durationSec: 1622.7 }, { durationSec: 1623 }],
        [
            "cardio",
            run,
            { distanceKm: 5.25, workoutType: "Long Run" },
            { distanceKm: 5.25, workoutType: "Long Run" },
        ],
        [
            "cardio (unspecified run)",
            run,
            { workoutType: "" },
            { workoutType: null },
        ],
        [
            "weighted (free-form tag)",
            weightedSet,
            { workoutType: " Upper Body " },
            { workoutType: "Upper Body" },
        ],
    ] as const)("%s %j", (_label, existing, rawPatch, patch) => {
        expect(applySetPatch(existing, rawPatch)).toEqual({ ok: true, patch });
    });

    it("leaves a measure the set never had alone instead of re-checking it", () => {
        const legacyHold: ExistingSet = { ...timedSet, weightKg: 10 };
        expect(applySetPatch(legacyHold, { durationSec: 90 })).toEqual({
            ok: true,
            patch: { durationSec: 90 },
        });
    });
});

describe("applySetPatch on a set that was already incomplete", () => {
    const runWithoutDuration: ExistingSet = { ...run, durationSec: null };
    const weightedWithoutReps: ExistingSet = { ...weightedSet, reps: null };

    it("saves an edit that leaves the missing measure untouched", () => {
        expect(
            applySetPatch(runWithoutDuration, { notes: "Felt good" }),
        ).toEqual({ ok: true, patch: { notes: "Felt good" } });
    });

    it("saves an edit that resends the missing measure still empty, as the edit sheet does", () => {
        expect(
            applySetPatch(weightedWithoutReps, {
                weightKg: 70,
                reps: null,
                notes: "",
            }),
        ).toEqual({
            ok: true,
            patch: { weightKg: 70, reps: null, notes: null },
        });
    });

    it("lets an old set with neither reps nor time under tension be edited", () => {
        expect(
            applySetPatch(weightedWithoutReps, { weightKg: 65 }),
        ).toEqual({ ok: true, patch: { weightKg: 65 } });
    });

    it("still checks a measure the edit fills in", () => {
        expect(applySetPatch(runWithoutDuration, { durationSec: -5 })).toEqual(
            {
                ok: false,
                error: "Duration must be greater than 0",
            },
        );
    });

    it("still refuses an edit that breaks a measure that was whole", () => {
        expect(
            applySetPatch(runWithoutDuration, { distanceKm: null }),
        ).toEqual({
            ok: false,
            error: "Distance (km) must be greater than 0",
        });
    });
});

describe("applySetPatch rejects a patch that breaks the set shape", () => {
    it.each([
        ["weighted", weightedSet, { reps: null }, "Enter reps, time under tension (seconds), or both"],
        [
            "weighted, by time under tension",
            { ...weightedSet, reps: null, durationSec: 40 },
            { durationSec: null },
            "Enter reps, time under tension (seconds), or both",
        ],
        [
            "bodyweight",
            bodyweightSet,
            { durationSec: 0 },
            "Time under tension (seconds) must be greater than 0",
        ],
        [
            "weighted",
            weightedSet,
            { weightKg: "" },
            "Weight (kg) must be 0 or greater",
        ],
        [
            "weighted",
            weightedSet,
            { reps: 2.5 },
            "Reps must be a positive whole number",
        ],
        [
            "bodyweight",
            bodyweightSet,
            { reps: "abc" },
            "Reps must be a positive whole number",
        ],
        [
            "timed",
            timedSet,
            { durationSec: 0 },
            "Hold duration (seconds) must be greater than 0",
        ],
        [
            "cardio",
            run,
            { durationSec: null },
            "Duration must be greater than 0",
        ],
        [
            "cardio",
            run,
            { distanceKm: -1 },
            "Distance (km) must be greater than 0",
        ],
        ["cardio", run, { workoutType: "Sprint" }, "Invalid run type"],
        [
            "cardio",
            run,
            { weightKg: 20 },
            "Weight does not apply to a cardio set",
        ],
        ["cardio", run, { reps: 5 }, "Reps do not apply to a cardio set"],
        [
            "timed",
            timedSet,
            { distanceKm: 1 },
            "Distance does not apply to a timed set",
        ],
        [
            "bodyweight",
            bodyweightSet,
            { distanceKm: 2 },
            "Distance does not apply to a bodyweight set",
        ],
        ["weighted", weightedSet, { workoutType: 3 }, "Invalid workoutType"],
    ] as const)("%s %j → %s", (_label, existing, rawPatch, error) => {
        expect(applySetPatch(existing, rawPatch)).toEqual({ ok: false, error });
    });
});

describe("summarizeSet", () => {
    it.each([
        ["weighted", weightedSet, "60 kg × 8"],
        [
            "weighted, fractional kg",
            { ...weightedSet, weightKg: 62.25 },
            "62.3 kg × 8",
        ],
        ["weighted, no weight", { ...weightedSet, weightKg: null }, "8 reps"],
        ["weighted, no reps", { ...weightedSet, reps: null }, "60 kg"],
        [
            "weighted, empty",
            { ...weightedSet, weightKg: null, reps: null },
            "Set",
        ],
        [
            "weighted, reps and time under tension",
            { ...weightedSet, durationSec: 40 },
            "60 kg × 8 · 40s TUT",
        ],
        [
            "weighted, time under tension only",
            { ...weightedSet, reps: null, durationSec: 75 },
            "60 kg · 1m 15s TUT",
        ],
        ["bodyweight", bodyweightSet, "12 reps"],
        [
            "bodyweight, reps and time under tension",
            { ...bodyweightSet, durationSec: 30 },
            "12 reps · 30s TUT",
        ],
        [
            "bodyweight, time under tension only",
            { ...bodyweightSet, reps: null, durationSec: 30 },
            "30s TUT",
        ],
        ["bodyweight, empty", { ...bodyweightSet, reps: null }, "Bodyweight"],
        ["timed, seconds", { ...timedSet, durationSec: 45 }, "45s hold"],
        ["timed, minutes", { ...timedSet, durationSec: 125 }, "2m 5s hold"],
        ["timed, empty", { ...timedSet, durationSec: null }, "Timed hold"],
        ["cardio", { ...run, distanceKm: 5.256 }, "5.26 km · 25m"],
        ["cardio, distance only", { ...run, durationSec: null }, "5 km"],
        [
            "cardio, empty",
            { ...run, distanceKm: null, durationSec: null },
            "Cardio",
        ],
    ] as const)("%s → %s", (_label, set, summary) => {
        expect(summarizeSet(set)).toBe(summary);
    });
});
