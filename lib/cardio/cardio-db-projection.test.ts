import { describe, expect, it } from "vitest";
import { createTestDb } from "@/lib/db/client";
import {
    createExercise,
    createWorkoutSets,
    listWorkoutSets,
    toWorkoutEntry,
} from "@/lib/db/repository";
import { buildCardioView } from "./build-cardio-view";

describe("cardio dashboard projection from relational SQLite schema", () => {
    it("projects runs into buildCardioView with distance-weighted pace, best pace, and run types", async () => {
        const { db, client } = await createTestDb();
        try {
            const runEx = await createExercise(db, {
                name: "Running",
                muscleGroup: null,
                trackingType: "cardio",
            });
            const benchEx = await createExercise(db, {
                name: "Bench Press",
                muscleGroup: "chest",
                trackingType: "weighted",
            });

            await createWorkoutSets(db, [
                {
                    date: "2026-09-01",
                    exerciseId: runEx.id,
                    workoutType: "Easy Run",
                    distanceKm: 5,
                    durationSec: 1800, // 30 min -> 6:00 /km
                },
                {
                    date: "2026-09-05",
                    exerciseId: runEx.id,
                    workoutType: "Tempo Run",
                    distanceKm: 10,
                    durationSec: 3000, // 50 min -> 5:00 /km
                },
                {
                    date: "2026-09-06",
                    exerciseId: benchEx.id,
                    weightKg: 60,
                    reps: 10,
                },
            ]);

            const entries = (await listWorkoutSets(db)).map(toWorkoutEntry);
            const view = buildCardioView(entries, {
                range: 90,
                year: 2026,
                now: new Date("2026-09-10T00:00:00Z"),
            });

            expect(view.unchartable).toBeNull();
            expect(view.stats.runs).toBe(2);
            expect(view.stats.totalKm).toBe(15);
            // Distance-weighted avg: (30 + 50) / 15 = 5.333... min/km
            expect(view.stats.avgPaceMinPerKm).toBeCloseTo(80 / 15, 2);
            expect(view.stats.bestPaceMinPerKm).toBeCloseTo(5, 2);
            expect(view.pacePoints).toHaveLength(2);
            expect(view.pacePoints.map((p) => p.workoutType)).toEqual([
                "Easy Run",
                "Tempo Run",
            ]);
            expect(
                view.calendar.filter((day) => day.count > 0),
            ).toHaveLength(2);
        } finally {
            client.close();
        }
    });
});
