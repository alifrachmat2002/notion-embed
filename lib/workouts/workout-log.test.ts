import { describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/lib/db/client";
import {
    createExercise,
    listWorkoutSets,
    updateWorkoutSet,
} from "@/lib/db/repository";
import type { TrackingType } from "@/lib/workouts/domain";
import {
    deleteSet,
    editSet,
    logWorkout,
    parseLogWorkoutRequest,
    type LogWorkoutCommand,
} from "./workout-log";

async function setup() {
    const { db, client } = await createTestDb();
    const make = async (name: string, trackingType: TrackingType) =>
        (await createExercise(db, { name, trackingType })).id;
    return { db, client, make };
}

function parsed(body: Record<string, unknown>): LogWorkoutCommand {
    const result = parseLogWorkoutRequest(body);
    if (!result.ok) throw new Error(result.error);
    return result.command;
}

describe("parseLogWorkoutRequest", () => {
    it("turns a strength log into one entry and a menu log into one per item", () => {
        expect(
            parsed({
                mode: "strength",
                date: "2026-04-05",
                exerciseId: 3,
                sets: [{ reps: 5 }],
            }),
        ).toEqual({
            kind: "sets",
            date: "2026-04-05",
            entries: [{ exerciseId: 3, sets: [{ reps: 5 }] }],
        });

        expect(
            parsed({
                mode: "menu",
                date: "2026-04-05",
                items: [
                    { exerciseId: 1, sets: [{ reps: 5 }] },
                    { exerciseId: "2", sets: [] },
                ],
            }),
        ).toEqual({
            kind: "sets",
            date: "2026-04-05",
            entries: [
                { exerciseId: 1, sets: [{ reps: 5 }] },
                { exerciseId: 2, sets: [] },
            ],
        });
    });

    it("turns a cardio log into a run, with or without an exercise", () => {
        const body = {
            mode: "cardio",
            date: "2026-04-05",
            distanceKm: 5,
            durationSec: 1500,
            runType: "Easy Run",
        };
        expect(parsed(body)).toEqual({
            kind: "run",
            date: "2026-04-05",
            exerciseId: null,
            run: body,
        });
        expect(parsed({ ...body, exerciseId: 7 })).toMatchObject({
            kind: "run",
            exerciseId: 7,
        });
    });

    it.each([
        [{ mode: "yoga", date: "2026-04-05" }, 'Mode must be "menu", "strength", or "cardio"'],
        [{ mode: "strength", date: "April 5", exerciseId: 1 }, "A valid date (YYYY-MM-DD) is required"],
        [{ mode: "cardio" }, "A valid date (YYYY-MM-DD) is required"],
        [{ mode: "strength", date: "2026-04-05", exerciseId: 0 }, "Select an exercise"],
        [{ mode: "menu", date: "2026-04-05", items: [] }, "Include at least one exercise to log"],
        [{ mode: "menu", date: "2026-04-05", items: [null] }, "Exercise entry 1 is invalid"],
        [{ mode: "menu", date: "2026-04-05", items: [{ exerciseId: 1, sets: [] }, { exerciseId: -2 }] }, "Exercise entry 2 has an invalid exercise"],
    ])("refuses %j", (body, error) => {
        expect(parseLogWorkoutRequest(body)).toEqual({
            ok: false,
            reason: "invalid",
            error,
        });
    });

    it("accepts the command itself, as the Quick-Log screen sends it", () => {
        const sets: LogWorkoutCommand = {
            kind: "sets",
            date: "2026-04-05",
            entries: [
                { exerciseId: 1, sets: [{ reps: 5 }] },
                { exerciseId: 2, sets: [{ reps: 8 }] },
            ],
        };
        expect(parsed(sets)).toEqual(sets);

        const run: LogWorkoutCommand = {
            kind: "run",
            date: "2026-04-05",
            exerciseId: null,
            run: { distanceKm: 5, durationSec: 1500, runType: "Easy Run" },
        };
        expect(parsed(run)).toEqual(run);
        expect(parsed({ ...run, exerciseId: 7 })).toMatchObject({
            exerciseId: 7,
        });
        expect(parsed({ ...run, exerciseId: undefined })).toMatchObject({
            exerciseId: null,
        });
    });

    it.each([
        [{ kind: "sets", date: "April 5", entries: [] }, "A valid date (YYYY-MM-DD) is required"],
        [{ kind: "sets", date: "2026-04-05", entries: [] }, "Include at least one exercise to log"],
        [{ kind: "sets", date: "2026-04-05" }, "Include at least one exercise to log"],
        [{ kind: "sets", date: "2026-04-05", entries: ["x"] }, "Exercise entry 1 is invalid"],
        [{ kind: "sets", date: "2026-04-05", entries: [{ exerciseId: 0, sets: [] }] }, "Exercise entry 1 has an invalid exercise"],
        [{ kind: "run", date: "2026-04-05", exerciseId: null }, "Include the run to log"],
        [{ kind: "run", date: "2026-04-05", exerciseId: null, run: [] }, "Include the run to log"],
        [{ kind: "lift", date: "2026-04-05" }, 'Mode must be "menu", "strength", or "cardio"'],
    ])("refuses the command %j", (body, error) => {
        expect(parseLogWorkoutRequest(body)).toEqual({
            ok: false,
            reason: "invalid",
            error,
        });
    });
});

describe("logWorkout", () => {
    it("logs every entry of a menu in one go and returns the joined rows in order", async () => {
        const { db, client, make } = await setup();
        try {
            const bench = await make("Bench Press", "weighted");
            const pushUp = await make("Push-up", "bodyweight");
            const plank = await make("Plank", "timed");

            const result = await logWorkout(db, {
                kind: "sets",
                date: "2026-04-05",
                entries: [
                    { exerciseId: bench, sets: [{ weightKg: 60, reps: 10 }, { weightKg: 65, reps: 8 }] },
                    { exerciseId: pushUp, sets: [{ reps: 20, weightKg: 99 }] },
                    { exerciseId: plank, sets: [{ durationSec: 45, notes: " felt ok " }] },
                ],
            });

            expect(result.ok).toBe(true);
            if (!result.ok) return;
            expect(
                result.sets.map((s) => [s.exerciseName, s.trackingType, s.weightKg, s.reps, s.durationSec, s.notes]),
            ).toEqual([
                ["Bench Press", "weighted", 60, 10, null, null],
                ["Bench Press", "weighted", 65, 8, null, null],
                ["Push-up", "bodyweight", null, 20, null, null],
                ["Plank", "timed", null, null, 45, "felt ok"],
            ]);
            expect(result.sets.every((s) => s.date === "2026-04-05")).toBe(true);
        } finally {
            client.close();
        }
    });

    it("uses a fixed number of queries however many exercises the menu has", async () => {
        const { db, client, make } = await setup();
        try {
            const ids = await Promise.all(
                ["A", "B", "C", "D", "E"].map((name) => make(name, "bodyweight")),
            );
            const execute = vi.spyOn(client, "execute");
            const result = await logWorkout(db, {
                kind: "sets",
                date: "2026-04-05",
                entries: ids.map((exerciseId) => ({ exerciseId, sets: [{ reps: 10 }] })),
            });
            expect(result.ok).toBe(true);
            // look up the exercises, insert the sets, read them back
            expect(execute.mock.calls.length).toBeLessThanOrEqual(3);
        } finally {
            client.close();
        }
    });

    it("logs strength sets by reps, by time under tension, or by both", async () => {
        const { db, client, make } = await setup();
        try {
            const squat = await make("Squat", "weighted");
            const plankPushUp = await make("Push-up", "bodyweight");
            const result = await logWorkout(db, {
                kind: "sets",
                date: "2026-04-05",
                entries: [
                    {
                        exerciseId: squat,
                        sets: [
                            { weightKg: 80, reps: 5, durationSec: null },
                            { weightKg: 80, reps: null, durationSec: 40 },
                            { weightKg: 80, reps: 6, durationSec: 45 },
                        ],
                    },
                    { exerciseId: plankPushUp, sets: [{ durationSec: 30 }] },
                ],
            });
            if (!result.ok) throw new Error(result.error);
            expect(
                result.sets.map(({ reps, durationSec }) => ({ reps, durationSec })),
            ).toEqual([
                { reps: 5, durationSec: null },
                { reps: null, durationSec: 40 },
                { reps: 6, durationSec: 45 },
                { reps: null, durationSec: 30 },
            ]);
        } finally {
            client.close();
        }
    });

    it("writes nothing when any entry is wrong, and names the exercise", async () => {
        const { db, client, make } = await setup();
        try {
            const bench = await make("Bench Press", "weighted");
            const pushUp = await make("Push-up", "bodyweight");
            const run = await make("Running", "cardio");

            expect(
                await logWorkout(db, {
                    kind: "sets",
                    date: "2026-04-05",
                    entries: [
                        { exerciseId: bench, sets: [{ weightKg: 60, reps: 10 }] },
                        { exerciseId: pushUp, sets: [{ reps: 0 }] },
                    ],
                }),
            ).toEqual({
                ok: false,
                reason: "invalid",
                error: "Push-up — Set 1: Reps must be a positive whole number",
            });

            expect(
                await logWorkout(db, {
                    kind: "sets",
                    date: "2026-04-05",
                    entries: [{ exerciseId: run, sets: [{ reps: 3 }] }],
                }),
            ).toEqual({
                ok: false,
                reason: "invalid",
                error: "Running is cardio — switch to Cardio mode to log runs",
            });

            expect(
                await logWorkout(db, {
                    kind: "sets",
                    date: "2026-04-05",
                    entries: [
                        { exerciseId: bench, sets: [{ weightKg: 60, reps: 10 }] },
                        { exerciseId: 999, sets: [{ reps: 1 }] },
                    ],
                }),
            ).toEqual({ ok: false, reason: "not_found", error: "Exercise not found" });

            expect(
                await logWorkout(db, {
                    kind: "sets",
                    date: "2026-04-05",
                    entries: [{ exerciseId: bench, sets: [] }],
                }),
            ).toMatchObject({ ok: false, reason: "invalid" });

            expect(await listWorkoutSets(db)).toHaveLength(0);
        } finally {
            client.close();
        }
    });

    it("logs a run onto Running by default, creating it once", async () => {
        const { db, client } = await setup();
        try {
            const run = { distanceKm: 5, durationSec: 1500.4, runType: "Easy Run" };
            const first = await logWorkout(db, { kind: "run", date: "2026-04-05", exerciseId: null, run });
            const second = await logWorkout(db, { kind: "run", date: "2026-04-06", exerciseId: null, run });
            expect(first.ok && second.ok).toBe(true);
            if (!first.ok || !second.ok) return;
            expect(first.sets[0]).toMatchObject({
                exerciseName: "Running",
                trackingType: "cardio",
                distanceKm: 5,
                durationSec: 1500,
                workoutType: "Easy Run",
            });
            expect(second.sets[0].exerciseId).toBe(first.sets[0].exerciseId);
        } finally {
            client.close();
        }
    });

    it("refuses a run on a missing or non-cardio exercise, or a bad run", async () => {
        const { db, client, make } = await setup();
        try {
            const bench = await make("Bench Press", "weighted");
            const run = { distanceKm: 5, durationSec: 1500, runType: "Easy Run" };
            expect(
                await logWorkout(db, { kind: "run", date: "2026-04-05", exerciseId: 999, run }),
            ).toEqual({ ok: false, reason: "not_found", error: "Exercise not found" });
            expect(
                await logWorkout(db, { kind: "run", date: "2026-04-05", exerciseId: bench, run }),
            ).toEqual({
                ok: false,
                reason: "invalid",
                error: "Bench Press is not a cardio exercise — switch to Strength mode to log it",
            });
            expect(
                await logWorkout(db, {
                    kind: "run",
                    date: "2026-04-05",
                    exerciseId: null,
                    run: { ...run, runType: "Jog" },
                }),
            ).toEqual({ ok: false, reason: "invalid", error: "Select a valid run type" });
            expect(await listWorkoutSets(db)).toHaveLength(0);
        } finally {
            client.close();
        }
    });
});

describe("editSet and deleteSet", () => {
    it("edits a set by checking the whole result, and returns it joined", async () => {
        const { db, client, make } = await setup();
        try {
            const bench = await make("Bench Press", "weighted");
            const logged = await logWorkout(db, {
                kind: "sets",
                date: "2026-04-05",
                entries: [{ exerciseId: bench, sets: [{ weightKg: 60, reps: 10 }] }],
            });
            if (!logged.ok) throw new Error(logged.error);
            const id = logged.sets[0].id;

            const edited = await editSet(db, id, { weightKg: 62.5, date: "2026-04-06", notes: "PR" });
            expect(edited).toMatchObject({
                ok: true,
                set: { id, weightKg: 62.5, reps: 10, date: "2026-04-06", notes: "PR", exerciseName: "Bench Press" },
            });

            expect(await editSet(db, id, { reps: null })).toEqual({
                ok: false,
                reason: "invalid",
                error: "Enter reps, time under tension (seconds), or both",
            });
            expect(await editSet(db, id, { date: "nope" })).toEqual({
                ok: false,
                reason: "invalid",
                error: "Invalid date (expected YYYY-MM-DD)",
            });
            expect(await editSet(db, 999, { reps: 3 })).toEqual({
                ok: false,
                reason: "not_found",
                error: "Workout set not found",
            });
        } finally {
            client.close();
        }
    });

    it("keeps an already-incomplete imported set editable", async () => {
        const { db, client, make } = await setup();
        try {
            const plank = await make("Plank", "timed");
            const logged = await logWorkout(db, {
                kind: "sets",
                date: "2026-04-05",
                entries: [{ exerciseId: plank, sets: [{ durationSec: 30 }] }],
            });
            if (!logged.ok) throw new Error(logged.error);
            const id = logged.sets[0].id;
            await updateWorkoutSet(db, id, { durationSec: null });

            expect(await editSet(db, id, { notes: "imported" })).toMatchObject({
                ok: true,
                set: { notes: "imported", durationSec: null },
            });
        } finally {
            client.close();
        }
    });

    it("deletes a set once", async () => {
        const { db, client, make } = await setup();
        try {
            const pushUp = await make("Push-up", "bodyweight");
            const logged = await logWorkout(db, {
                kind: "sets",
                date: "2026-04-05",
                entries: [{ exerciseId: pushUp, sets: [{ reps: 10 }] }],
            });
            if (!logged.ok) throw new Error(logged.error);
            const id = logged.sets[0].id;

            expect(await deleteSet(db, id)).toEqual({ ok: true, id });
            expect(await deleteSet(db, id)).toEqual({
                ok: false,
                reason: "not_found",
                error: "Workout set not found",
            });
        } finally {
            client.close();
        }
    });
});
