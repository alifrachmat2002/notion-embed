import { describe, expect, it } from "vitest";
import { WorkoutEntry } from "@/types/workout";
import { buildMuscleHeatmap } from "./build-muscle-heatmap";

const NOW = new Date("2026-09-04T00:00:00Z");

function workout(overrides: Partial<WorkoutEntry> = {}): WorkoutEntry {
    return {
        date: "2026-09-01",
        completed: true,
        activityType: "Strength",
        muscle: "Chest",
        name: "Set 1",
        exercise: "Bench Press",
        weight: 20,
        reps: 10,
        distanceKm: null,
        durationMin: null,
        workoutType: "Upper Body",
        ...overrides,
    };
}

function sets(count: number, overrides: Partial<WorkoutEntry> = {}) {
    return Array.from({ length: count }, () => workout(overrides));
}

function heatmap(workouts: WorkoutEntry[], range: 7 | 30 | 90 = 7) {
    return buildMuscleHeatmap(workouts, range, NOW);
}

describe("what counts toward a muscle", () => {
    it("counts one logged set as one unit of volume", () => {
        const result = heatmap(sets(3, { muscle: "Chest" }));

        expect(result.volume.chest).toBe(3);
    });

    it("maps both Notion labels and lowercase relational muscle groups", () => {
        const result = heatmap([
            workout({ muscle: "Chest" }),
            workout({ muscle: "back" }),
            workout({ muscle: "Shoulders" }),
            workout({ muscle: "Biceps" }),
            workout({ muscle: "Triceps" }),
            workout({ muscle: "arms" }),
            workout({ muscle: "core" }),
            workout({ muscle: "Legs" }),
        ]);

        expect(result.volume).toEqual({
            chest: 1,
            back: 1,
            shoulders: 1,
            arms: 3,
            core: 1,
            legs: 1,
        });
        expect(result.unmapped).toEqual({});
    });

    it("ignores a set that was planned and never ticked", () => {
        const result = heatmap([
            ...sets(2, { muscle: "Chest" }),
            ...sets(4, { muscle: "Chest", completed: false }),
        ]);

        expect(result.volume.chest).toBe(2);
    });

    it("ignores a record with no muscle on it, as cardio usually has", () => {
        const result = heatmap([
            workout({ muscle: "Chest" }),
            workout({ muscle: null, activityType: "Cardio" }),
        ]);

        expect(result.volume.chest).toBe(1);
        expect(result.unmapped).toEqual({});
    });

    it("reports unrecognised muscle names in unmapped", () => {
        const result = heatmap([
            workout({ muscle: "Chest" }),
            ...sets(3, { muscle: "Forearms" }),
            ...sets(2, { muscle: "Glutes" }),
        ]);

        expect(result.volume.chest).toBe(1);
        expect(result.unmapped).toEqual({ Forearms: 3, Glutes: 2 });
    });
});

describe("range-scaled weekly-average intensity levels", () => {
    it("buckets 7D sets directly by weekly volume thresholds (0, 1-4, 5-9, 10-14, 15+)", () => {
        expect(heatmap(sets(0), 7).intensity.chest).toBe(0);
        expect(heatmap(sets(1), 7).intensity.chest).toBe(1);
        expect(heatmap(sets(4), 7).intensity.chest).toBe(1);
        expect(heatmap(sets(5), 7).intensity.chest).toBe(2);
        expect(heatmap(sets(9), 7).intensity.chest).toBe(2);
        expect(heatmap(sets(10), 7).intensity.chest).toBe(3);
        expect(heatmap(sets(14), 7).intensity.chest).toBe(3);
        expect(heatmap(sets(15), 7).intensity.chest).toBe(4);
    });

    it("scales 30D thresholds by weekly average (~4.29 weeks) so 15 sets does not saturate", () => {
        // 15 sets / (30/7) = 3.5 sets/wk -> level 1 (not level 4!)
        const fifteen = heatmap(sets(15), 30);
        expect(fifteen.weeklyAverage.chest).toBe(3.5);
        expect(fifteen.intensity.chest).toBe(1);

        // 22 sets / 4.286 = 5.13 sets/wk -> level 2
        expect(heatmap(sets(22), 30).intensity.chest).toBe(2);

        // 43 sets / 4.286 = 10.03 sets/wk -> level 3
        expect(heatmap(sets(43), 30).intensity.chest).toBe(3);

        // 65 sets / 4.286 = 15.17 sets/wk -> level 4
        expect(heatmap(sets(65), 30).intensity.chest).toBe(4);
    });

    it("scales 90D thresholds by weekly average (~12.86 weeks)", () => {
        // 30 sets / (90/7) = 2.33 sets/wk -> level 1
        const thirty = heatmap(sets(30), 90);
        expect(thirty.weeklyAverage.chest).toBe(2.3);
        expect(thirty.intensity.chest).toBe(1);

        // 65 sets / 12.857 = 5.06 sets/wk -> level 2
        expect(heatmap(sets(65), 90).intensity.chest).toBe(2);

        // 130 sets / 12.857 = 10.11 sets/wk -> level 3
        expect(heatmap(sets(130), 90).intensity.chest).toBe(3);

        // 195 sets / 12.857 = 15.17 sets/wk -> level 4
        expect(heatmap(sets(195), 90).intensity.chest).toBe(4);
    });
});

describe("the selected range", () => {
    it("counts only the sets inside the range asked for", () => {
        const workouts = [
            ...sets(2, { muscle: "Chest", date: "2026-09-01" }),
            ...sets(3, { muscle: "Chest", date: "2026-08-20" }),
        ];

        expect(buildMuscleHeatmap(workouts, 7, NOW).volume.chest).toBe(2);
        expect(buildMuscleHeatmap(workouts, 30, NOW).volume.chest).toBe(5);
    });

    it("reaches back ninety days for the widest range", () => {
        const workouts = sets(3, { muscle: "Legs", date: "2026-07-01" });

        expect(buildMuscleHeatmap(workouts, 30, NOW).volume.legs).toBe(0);
        expect(buildMuscleHeatmap(workouts, 90, NOW).volume.legs).toBe(3);
    });
});

describe("every group the body map draws", () => {
    it("reports every group for an empty log", () => {
        const result = heatmap([]);

        expect(Object.keys(result.volume).sort()).toEqual([
            "arms",
            "back",
            "chest",
            "core",
            "legs",
            "shoulders",
        ]);
        expect(Object.keys(result.intensity).sort()).toEqual([
            "arms",
            "back",
            "chest",
            "core",
            "legs",
            "shoulders",
        ]);
    });
});
