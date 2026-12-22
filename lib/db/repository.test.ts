import { describe, expect, it } from "vitest";
import { createTestDb } from "./client";
import {
    createExercise,
    createWorkoutSet,
    createWorkoutSets,
    deleteWorkoutSet,
    getLastSessionForExercise,
    getRecentWorkouts,
    listExercises,
    listWorkoutSets,
    toWorkoutEntry,
    updateExercise,
    updateWorkoutSet,
} from "./repository";

describe("relational repository against in-memory SQLite", () => {
    it("creates and lists exercises ordered by recency then name", async () => {
        const { db, client } = await createTestDb();
        try {
            const bench = await createExercise(db, {
                name: "Bench Press",
                muscleGroup: "chest",
                trackingType: "weighted",
            });
            const squat = await createExercise(db, {
                name: "Back Squat",
                muscleGroup: "legs",
                trackingType: "weighted",
            });
            const plank = await createExercise(db, {
                name: "Plank",
                muscleGroup: "core",
                trackingType: "timed",
            });

            await createWorkoutSet(db, {
                date: "2026-03-01",
                exerciseId: bench.id,
                weightKg: 60,
                reps: 8,
            });
            await createWorkoutSet(db, {
                date: "2026-03-05",
                exerciseId: plank.id,
                durationSec: 60,
            });

            const listed = await listExercises(db);
            expect(listed.map((e) => e.name)).toEqual([
                "Plank",
                "Bench Press",
                "Back Squat",
            ]);
            expect(listed[0].lastUsedDate).toBe("2026-03-05");
            expect(listed[1].totalSets).toBe(1);
            expect(listed[2].lastUsedDate).toBeNull();
            expect(squat.muscleGroup).toBe("legs");
        } finally {
            client.close();
        }
    });

    it("creates, lists, and queries recent workouts with normalized YYYY-MM-DD dates", async () => {
        const { db, client } = await createTestDb();
        try {
            const bench = await createExercise(db, {
                name: "Bench Press",
                muscleGroup: "chest",
                trackingType: "weighted",
            });
            const run = await createExercise(db, {
                name: "Outdoor Run",
                muscleGroup: null,
                trackingType: "cardio",
            });

            await createWorkoutSets(db, [
                {
                    date: "2026-03-01T08:15:00Z",
                    exerciseId: bench.id,
                    weightKg: 60,
                    reps: 10,
                    notes: "Warmup",
                },
                {
                    date: "2026-03-03",
                    exerciseId: run.id,
                    workoutType: "Easy Run",
                    distanceKm: 5.2,
                    durationSec: 1860,
                },
            ]);

            const all = await listWorkoutSets(db);
            expect(all).toHaveLength(2);
            expect(all[0].exerciseName).toBe("Outdoor Run");
            expect(all[0].date).toBe("2026-03-03");
            expect(all[1].exerciseName).toBe("Bench Press");
            expect(all[1].date).toBe("2026-03-01");

            const recent = await getRecentWorkouts(db, 1);
            expect(recent).toHaveLength(1);
            expect(recent[0].exerciseName).toBe("Outdoor Run");

            const cardioEntry = toWorkoutEntry(all[0]);
            expect(cardioEntry.activityType).toBe("Cardio");
            expect(cardioEntry.distanceKm).toBe(5.2);
            expect(cardioEntry.durationMin).toBeCloseTo(31);
            expect(cardioEntry.workoutType).toBe("Easy Run");
        } finally {
            client.close();
        }
    });

    it("returns all sets from the most recent session for an exercise", async () => {
        const { db, client } = await createTestDb();
        try {
            const bench = await createExercise(db, {
                name: "Bench Press",
                muscleGroup: "chest",
                trackingType: "weighted",
            });

            await createWorkoutSets(db, [
                { date: "2026-02-20", exerciseId: bench.id, weightKg: 55, reps: 10 },
                { date: "2026-03-01", exerciseId: bench.id, weightKg: 60, reps: 8 },
                { date: "2026-03-01", exerciseId: bench.id, weightKg: 62.5, reps: 6 },
            ]);

            const lastSession = await getLastSessionForExercise(db, bench.id);
            expect(lastSession).not.toBeNull();
            expect(lastSession!.date).toBe("2026-03-01");
            expect(lastSession!.sets.map((s) => [s.weightKg, s.reps])).toEqual([
                [60, 8],
                [62.5, 6],
            ]);
        } finally {
            client.close();
        }
    });

    it("updates exercises without breaking linked sets, and updates/deletes sets", async () => {
        const { db, client } = await createTestDb();
        try {
            const ex = await createExercise(db, {
                name: "Incline Press",
                muscleGroup: "chest",
                trackingType: "weighted",
            });
            const set = await createWorkoutSet(db, {
                date: "2026-03-02",
                exerciseId: ex.id,
                weightKg: 40,
                reps: 10,
            });

            const updatedEx = await updateExercise(db, ex.id, {
                name: "Incline Dumbbell Press",
                muscleGroup: "shoulders",
            });
            expect(updatedEx?.name).toBe("Incline Dumbbell Press");

            const updatedSet = await updateWorkoutSet(db, set.id, {
                weightKg: 45,
                reps: 12,
                notes: "Felt strong",
            });
            expect(updatedSet?.weightKg).toBe(45);
            expect(updatedSet?.notes).toBe("Felt strong");

            const listed = await listWorkoutSets(db);
            expect(listed[0].exerciseName).toBe("Incline Dumbbell Press");
            expect(listed[0].muscleGroup).toBe("shoulders");

            const deleted = await deleteWorkoutSet(db, set.id);
            expect(deleted).toBe(true);
            expect(await listWorkoutSets(db)).toHaveLength(0);
        } finally {
            client.close();
        }
    });
});
