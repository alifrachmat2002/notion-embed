import { describe, expect, it } from "vitest";
import { createTestDb } from "@/lib/db/client";
import { listExercises, listWorkoutSets } from "@/lib/db/repository";
import {
    executeNotionImport,
    formatImportReport,
    type NotionWorkoutRecord,
} from "./notion-import";

function record(overrides: Partial<NotionWorkoutRecord> & { externalId: string }): NotionWorkoutRecord {
    return {
        date: "2026-03-01",
        completed: true,
        activityType: "Strength",
        muscle: "Chest",
        name: "Bench Press - Set 1",
        exercise: "Bench Press",
        weight: 60,
        reps: 10,
        distanceKm: null,
        durationMin: null,
        workoutType: "Upper Body",
        ...overrides,
    };
}

describe("Notion-to-SQLite import", () => {
    it("normalizes weighted sets, bodyweight sets, timed holds, mistagged runs, and muscles", async () => {
        const { db, client } = await createTestDb();
        try {
            const input: NotionWorkoutRecord[] = [
                // Weighted set with timestamped date
                record({
                    externalId: "page-1",
                    date: "2026-03-01T10:30:00.000Z",
                    exercise: "Bench Press",
                    muscle: "Chest",
                    weight: 60,
                    reps: 8,
                }),
                // Bodyweight set
                record({
                    externalId: "page-2",
                    date: "2026-03-02",
                    exercise: "Pull-Up",
                    muscle: "Back",
                    weight: 0,
                    reps: 12,
                }),
                // Timed hold (seconds stored in reps + Biceps -> arms)
                record({
                    externalId: "page-3",
                    date: "2026-03-03",
                    exercise: "Bicep Curl Hold",
                    name: "Bicep Curl Hold - Set 1 (40s hold)",
                    muscle: "Biceps",
                    weight: 10,
                    reps: 40,
                    durationMin: 0.67,
                }),
                // Cardio run
                record({
                    externalId: "page-4",
                    date: "2026-03-04",
                    activityType: "Cardio",
                    exercise: "Running",
                    muscle: null,
                    name: "Morning 5K",
                    weight: null,
                    reps: null,
                    distanceKm: 5,
                    durationMin: 27.5,
                    workoutType: "Easy Run",
                }),
                // Mistagged run (tagged Strength, same exercise as Cardio)
                record({
                    externalId: "page-5",
                    date: "2026-03-05",
                    activityType: "Strength",
                    exercise: "Running",
                    muscle: null,
                    name: "Tempo 3K",
                    weight: null,
                    reps: null,
                    distanceKm: 3,
                    durationMin: 15,
                    workoutType: "Tempo Run",
                }),
                // Unmapped muscle label
                record({
                    externalId: "page-6",
                    date: "2026-03-06",
                    exercise: "Neck Curl",
                    muscle: "Neck",
                    weight: 5,
                    reps: 15,
                }),
                // Incomplete set (should be skipped)
                record({
                    externalId: "page-7",
                    completed: false,
                }),
            ];

            // Dry run writes nothing
            const dryResult = await executeNotionImport(db, input, {
                dryRun: true,
            });
            expect(dryResult.dryRun).toBe(true);
            expect(dryResult.summary.weightedSets).toBe(2);
            expect(dryResult.summary.bodyweightSets).toBe(1);
            expect(dryResult.summary.timedHolds).toBe(1);
            expect(dryResult.summary.runs).toBe(2);
            expect(dryResult.summary.skippedIncomplete).toBe(1);
            expect(dryResult.summary.anomalies.mistaggedRuns).toBe(1);
            expect(dryResult.summary.anomalies.unmappedMuscles).toEqual({
                Neck: 1,
            });
            expect(await listExercises(db)).toHaveLength(0);
            expect(formatImportReport(dryResult)).toContain("Dry Run");

            // Actual import
            const run1 = await executeNotionImport(db, input, { dryRun: false });
            expect(run1.exercisesInserted).toBe(5);
            expect(run1.setsInserted).toBe(6);
            expect(run1.setsAlreadyImported).toBe(0);

            const exList = await listExercises(db);
            const byName = new Map(exList.map((e) => [e.name, e]));

            expect(byName.get("Bench Press")?.trackingType).toBe("weighted");
            expect(byName.get("Bench Press")?.muscleGroup).toBe("chest");
            expect(byName.get("Pull-Up")?.trackingType).toBe("bodyweight");
            expect(byName.get("Pull-Up")?.muscleGroup).toBe("back");
            expect(byName.get("Bicep Curl Hold")?.trackingType).toBe("timed");
            expect(byName.get("Bicep Curl Hold")?.muscleGroup).toBe("arms");
            expect(byName.get("Running")?.trackingType).toBe("cardio");
            expect(byName.get("Neck Curl")?.muscleGroup).toBeNull();

            const sets = await listWorkoutSets(db);
            const holdSet = sets.find((s) => s.externalId === "page-3")!;
            expect(holdSet.durationSec).toBe(40);
            expect(holdSet.reps).toBeNull();

            const benchSet = sets.find((s) => s.externalId === "page-1")!;
            expect(benchSet.date).toBe("2026-03-01");

            const mistaggedRun = sets.find((s) => s.externalId === "page-5")!;
            expect(mistaggedRun.trackingType).toBe("cardio");
            expect(mistaggedRun.distanceKm).toBe(3);
            expect(mistaggedRun.durationSec).toBe(900);
            expect(mistaggedRun.workoutType).toBe("Tempo Run");

            // Idempotent re-run creates zero duplicates
            const run2 = await executeNotionImport(db, input, { dryRun: false });
            expect(run2.exercisesInserted).toBe(0);
            expect(run2.setsInserted).toBe(0);
            expect(run2.setsAlreadyImported).toBe(6);
            expect(await listWorkoutSets(db)).toHaveLength(6);
        } finally {
            client.close();
        }
    });
});
