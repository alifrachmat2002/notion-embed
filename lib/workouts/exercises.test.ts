import { describe, expect, it } from "vitest";
import { createTestDb } from "@/lib/db/client";
import { listExercises } from "@/lib/db/repository";
import { addExercise, editExercise } from "./exercises";
import { createMenu } from "./menus";
import { logWorkout } from "./workout-log";

describe("addExercise", () => {
    it("adds an exercise with a trimmed name", async () => {
        const { db, client } = await createTestDb();
        try {
            const result = await addExercise(db, {
                name: " Bench Press ",
                muscleGroup: "chest",
                trackingType: "weighted",
            });
            expect(result).toMatchObject({
                ok: true,
                exercise: { name: "Bench Press", muscleGroup: "chest", trackingType: "weighted" },
            });
            expect(
                await addExercise(db, { name: "Plank", muscleGroup: "", trackingType: "timed" }),
            ).toMatchObject({ ok: true, exercise: { muscleGroup: null } });
        } finally {
            client.close();
        }
    });

    it.each([
        [{ name: "", trackingType: "weighted" }, "Exercise name is required"],
        [{ name: "Row" }, "Valid trackingType is required"],
        [{ name: "Row", trackingType: "weighted", muscleGroup: "toes" }, "Invalid muscleGroup"],
    ])("refuses %j", async (input, error) => {
        const { db, client } = await createTestDb();
        try {
            expect(await addExercise(db, input)).toEqual({ ok: false, reason: "invalid", error });
        } finally {
            client.close();
        }
    });

    it("answers a taken name as a conflict, in words", async () => {
        const { db, client } = await createTestDb();
        try {
            await addExercise(db, { name: "Bench Press", trackingType: "weighted" });
            expect(
                await addExercise(db, { name: "Bench Press", trackingType: "weighted" }),
            ).toEqual({
                ok: false,
                reason: "conflict",
                error: 'An exercise named "Bench Press" already exists',
            });
            expect(await listExercises(db)).toHaveLength(1);
        } finally {
            client.close();
        }
    });
});

describe("editExercise", () => {
    async function seed() {
        const { db, client } = await createTestDb();
        const add = async (name: string, trackingType: string) => {
            const result = await addExercise(db, { name, trackingType });
            if (!result.ok) throw new Error(result.error);
            return result.exercise.id;
        };
        return { db, client, add };
    }

    it("renames, regroups and retypes an unused exercise", async () => {
        const { db, client, add } = await seed();
        try {
            const id = await add("Row", "weighted");
            expect(
                await editExercise(db, id, { name: "Cable Row", muscleGroup: "back", trackingType: "bodyweight" }),
            ).toMatchObject({
                ok: true,
                exercise: { name: "Cable Row", muscleGroup: "back", trackingType: "bodyweight" },
            });
            expect(await editExercise(db, id, { muscleGroup: null })).toMatchObject({
                ok: true,
                exercise: { muscleGroup: null },
            });
        } finally {
            client.close();
        }
    });

    it("keeps the tracking type of an exercise with sets, or one in a Menu going cardio", async () => {
        const { db, client, add } = await seed();
        try {
            const bench = await add("Bench Press", "weighted");
            const dip = await add("Dip", "bodyweight");
            await logWorkout(db, {
                kind: "sets",
                date: "2026-04-05",
                entries: [{ exerciseId: bench, sets: [{ weightKg: 60, reps: 5 }] }],
            });
            await createMenu(db, { name: "Push Day", exerciseIds: [dip] });

            const withSets = await editExercise(db, bench, { trackingType: "bodyweight" });
            expect(withSets).toMatchObject({ ok: false, reason: "conflict" });
            expect(!withSets.ok && withSets.error).toContain("already has logged sets");

            const inMenu = await editExercise(db, dip, { trackingType: "cardio" });
            expect(inMenu).toMatchObject({ ok: false, reason: "conflict" });
            expect(!inMenu.ok && inMenu.error).toContain("Push Day");

            // Same type, and other fields, are fine.
            expect(await editExercise(db, bench, { trackingType: "weighted", name: "Bench" })).toMatchObject({
                ok: true,
                exercise: { name: "Bench" },
            });
        } finally {
            client.close();
        }
    });

    it("refuses bad fields, a taken name and a missing exercise", async () => {
        const { db, client, add } = await seed();
        try {
            const row = await add("Row", "weighted");
            await add("Squat", "weighted");
            expect(await editExercise(db, row, { name: " " })).toEqual({
                ok: false,
                reason: "invalid",
                error: "Exercise name cannot be empty",
            });
            expect(await editExercise(db, row, { trackingType: "swim" })).toEqual({
                ok: false,
                reason: "invalid",
                error: "Invalid trackingType",
            });
            expect(await editExercise(db, row, { muscleGroup: "toes" })).toEqual({
                ok: false,
                reason: "invalid",
                error: "Invalid muscleGroup",
            });
            expect(await editExercise(db, row, { name: "Squat" })).toEqual({
                ok: false,
                reason: "conflict",
                error: 'An exercise named "Squat" already exists',
            });
            expect(await editExercise(db, 999, { name: "X" })).toEqual({
                ok: false,
                reason: "not_found",
                error: "Exercise not found",
            });
        } finally {
            client.close();
        }
    });
});
