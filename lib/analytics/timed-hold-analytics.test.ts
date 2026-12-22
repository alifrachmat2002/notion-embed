import { describe, expect, it } from "vitest";
import type { WorkoutEntry } from "@/types/workout";
import { buildAnalyticsView } from "./build-analytics-view";

const NOW = new Date("2026-09-10T00:00:00Z");

function timedSet(overrides: Partial<WorkoutEntry> = {}): WorkoutEntry {
    return {
        date: "2026-09-01",
        completed: true,
        activityType: "Strength",
        muscle: "core",
        name: "Plank",
        exercise: "Plank",
        weight: null,
        reps: null,
        distanceKm: null,
        durationMin: 1,
        durationSec: 60,
        workoutType: null,
        trackingType: "timed",
        ...overrides,
    };
}

describe("timed-hold analytics view builder", () => {
    it("computes durationSeries (max and total hold per session) and hold stats", () => {
        const workouts = [
            timedSet({ date: "2026-09-01", durationSec: 45 }),
            timedSet({ date: "2026-09-01", durationSec: 60 }),
            timedSet({ date: "2026-09-05", durationSec: 75 }),
            timedSet({ date: "2026-09-05", durationSec: 70 }),
        ];

        const view = buildAnalyticsView(workouts, {
            exercise: "Plank",
            range: 90,
            year: 2026,
            now: NOW,
        });

        expect(view.kind).toBe("timed");
        expect(view.unchartable).toBeNull();
        expect(view.stats).toMatchObject({
            sessions: 2,
            sets: 4,
            maxDurationSec: 75,
            totalDurationSec: 250,
        });
        expect(view.durationSeries).toEqual([
            { date: "2026-09-01", maxDurationSec: 60, totalDurationSec: 105 },
            { date: "2026-09-05", maxDurationSec: 75, totalDurationSec: 145 },
        ]);
        expect(view.weightSeries).toEqual([]);
        expect(view.repSeries).toEqual([]);
        expect(view.volumeSeries).toEqual([]);
    });

    it("reports none-in-period when timed holds fall outside the selected range", () => {
        const workouts = [timedSet({ date: "2026-01-10", durationSec: 90 })];

        const view = buildAnalyticsView(workouts, {
            exercise: "Plank",
            range: 28,
            year: 2026,
            now: NOW,
        });

        expect(view.kind).toBe("timed");
        expect(view.unchartable).toBe("none-in-period");
        expect(view.durationSeries).toEqual([]);
    });
});
