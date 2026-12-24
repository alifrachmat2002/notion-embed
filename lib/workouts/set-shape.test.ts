import { describe, expect, it } from "vitest";
import { parseNewSet, parseNewSets } from "./set-shape";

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
    ])("accepts a complete $trackingType set", ({ trackingType, raw, set }) => {
        expect(parseNewSet(trackingType, raw)).toEqual({ ok: true, set });
    });
});

describe("parseNewSet rejects an incomplete set", () => {
    it.each([
        ["weighted", { reps: 8 }, "Weight (kg) must be 0 or greater"],
        ["weighted", { weightKg: -5, reps: 8 }, "Weight (kg) must be 0 or greater"],
        ["weighted", { weightKg: 60 }, "Reps must be a positive whole number"],
        ["weighted", { weightKg: 60, reps: 7.5 }, "Reps must be a positive whole number"],
        ["bodyweight", { weightKg: 10 }, "Reps must be a positive whole number"],
        ["bodyweight", { reps: 0 }, "Reps must be a positive whole number"],
        ["timed", { reps: 30 }, "Hold duration (seconds) must be greater than 0"],
        ["timed", { durationSec: "abc" }, "Hold duration (seconds) must be greater than 0"],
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
            "Set 2: Reps must be a positive whole number",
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
