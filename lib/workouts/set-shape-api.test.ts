import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbCache } from "@/lib/db/client";
import { updateWorkoutSet } from "@/lib/db/repository";
import {
    createSessionToken,
    hashPasscode,
    SESSION_COOKIE_NAME,
} from "@/lib/auth/session";
import { POST as postExercise } from "@/app/api/exercises/route";
import { PATCH as patchExercise } from "@/app/api/exercises/[id]/route";
import { POST as postMenu } from "@/app/api/menus/route";
import { POST as postWorkout } from "@/app/api/workouts/route";
import { PATCH as patchWorkout } from "@/app/api/workouts/[id]/route";
import type { TrackingType } from "@/lib/workouts/domain";

const ORIGINAL_ENV = { ...process.env };

function authHeaders() {
    return {
        "Content-Type": "application/json",
        cookie: `${SESSION_COOKIE_NAME}=${createSessionToken()}`,
    };
}

beforeEach(() => {
    process.env.APP_PASSCODE_HASH = hashPasscode("2468");
    process.env.SESSION_SECRET = "test-secret-for-set-shape-api";
    process.env.TURSO_DATABASE_URL = ":memory:";
    delete process.env.TURSO_AUTH_TOKEN;
    resetDbCache();
});

afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    resetDbCache();
});

async function createExercise(
    name: string,
    trackingType: TrackingType,
): Promise<number> {
    const res = await postExercise(
        new Request("http://localhost/api/exercises", {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ name, trackingType }),
        }),
    );
    expect(res.status).toBe(201);
    const { exercise } = (await res.json()) as { exercise: { id: number } };
    return exercise.id;
}

function postLog(body: Record<string, unknown>) {
    return postWorkout(
        new Request("http://localhost/api/workouts", {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify(body),
        }),
    );
}

async function logSet(body: Record<string, unknown>): Promise<number> {
    const res = await postLog({ date: "2026-04-01", ...body });
    expect(res.status).toBe(201);
    const { sets } = (await res.json()) as { sets: { id: number }[] };
    return sets[0].id;
}

function patchSet(id: number, body: Record<string, unknown>) {
    return patchWorkout(
        new Request(`http://localhost/api/workouts/${id}`, {
            method: "PATCH",
            headers: authHeaders(),
            body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ id: String(id) }) },
    );
}

async function logWeightedSet(): Promise<number> {
    const exerciseId = await createExercise("Bench Press", "weighted");
    return logSet({
        mode: "strength",
        exerciseId,
        sets: [{ weightKg: 60, reps: 8 }],
    });
}

async function logRun(): Promise<number> {
    return logSet({
        mode: "cardio",
        distanceKm: 5,
        durationSec: 1500,
        runType: "Easy Run",
    });
}

describe("PATCH /api/workouts/[id] keeps the set shape", () => {
    it("refuses to clear the reps of a weighted set", async () => {
        const id = await logWeightedSet();

        const res = await patchSet(id, { reps: null });

        expect(res.status).toBe(400);
    });

    it("refuses to clear the duration of a run", async () => {
        const id = await logRun();

        const res = await patchSet(id, { durationSec: null });

        expect(res.status).toBe(400);
    });

    it("refuses a weight on a run", async () => {
        const id = await logRun();

        const res = await patchSet(id, { weightKg: 20 });

        expect(res.status).toBe(400);
    });

    it("refuses a distance on a timed hold", async () => {
        const exerciseId = await createExercise("Plank", "timed");
        const id = await logSet({
            mode: "strength",
            exerciseId,
            sets: [{ durationSec: 60 }],
        });

        const res = await patchSet(id, { distanceKm: 1 });

        expect(res.status).toBe(400);
    });

    it("rounds an edited run duration to whole seconds, as logging does", async () => {
        const id = await logRun();

        const res = await patchSet(id, { durationSec: 1622.7 });

        expect(res.status).toBe(200);
        const { set } = (await res.json()) as { set: { durationSec: number } };
        expect(set.durationSec).toBe(1623);
    });

    it("saves a notes edit on an imported run that has no duration", async () => {
        const id = await logRun();
        // Simulate a Notion-imported run that arrived without a duration.
        await updateWorkoutSet(await getDb(), id, { durationSec: null });

        const res = await patchSet(id, { notes: "From Notion" });
        expect(res.status).toBe(200);
    });

    it("still applies a valid edit", async () => {
        const id = await logWeightedSet();

        const res = await patchSet(id, { weightKg: 62.5, notes: " PR " });

        expect(res.status).toBe(200);
        const { set } = (await res.json()) as {
            set: { weightKg: number; reps: number; notes: string };
        };
        expect(set).toMatchObject({ weightKg: 62.5, reps: 8, notes: "PR" });
    });
});

describe("POST /api/workouts cardio mode picks a cardio exercise", () => {
    const run = {
        mode: "cardio",
        date: "2026-04-02",
        distanceKm: 5,
        durationSec: 1500,
        runType: "Easy Run",
    };

    it("refuses to log a run onto a strength exercise", async () => {
        const exerciseId = await createExercise("Bench Press", "weighted");

        const res = await postLog({ ...run, exerciseId });

        expect(res.status).toBe(400);
    });

    it("answers 404 for an unknown exercise even when Running exists", async () => {
        await logRun();

        const res = await postLog({ ...run, exerciseId: 9999 });

        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: "Exercise not found" });
    });

    it("logs onto a named cardio exercise", async () => {
        const exerciseId = await createExercise("Trail Run", "cardio");

        const res = await postLog({ ...run, exerciseId });

        expect(res.status).toBe(201);
        const { sets } = (await res.json()) as {
            sets: { exerciseName: string }[];
        };
        expect(sets[0].exerciseName).toBe("Trail Run");
    });
});

describe("PATCH /api/exercises/[id] guards the tracking type", () => {
    function changeTrackingType(id: number, trackingType: TrackingType) {
        return patchExercise(
            new Request(`http://localhost/api/exercises/${id}`, {
                method: "PATCH",
                headers: authHeaders(),
                body: JSON.stringify({ trackingType }),
            }),
            { params: Promise.resolve({ id: String(id) }) },
        );
    }

    async function addToMenu(exerciseId: number) {
        const res = await postMenu(
            new Request("http://localhost/api/menus", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    name: "Push Day",
                    exerciseIds: [exerciseId],
                }),
            }),
        );
        expect(res.status).toBe(201);
    }

    it("refuses to change the tracking type of an exercise that has sets", async () => {
        const exerciseId = await createExercise("Push-up", "bodyweight");
        await logSet({ mode: "strength", exerciseId, sets: [{ reps: 20 }] });

        const res = await changeTrackingType(exerciseId, "weighted");

        expect(res.status).toBe(409);
        const { error } = (await res.json()) as { error: string };
        expect(error).toContain("already has logged sets");
    });

    it("refuses to make an exercise cardio while it sits in a menu", async () => {
        const exerciseId = await createExercise("Burpee", "bodyweight");
        await addToMenu(exerciseId);

        const res = await changeTrackingType(exerciseId, "cardio");

        expect(res.status).toBe(409);
        const { error } = (await res.json()) as { error: string };
        expect(error).toContain("Push Day");
    });

    it("allows a strength change for an exercise in a menu with no sets", async () => {
        const exerciseId = await createExercise("Dip", "bodyweight");
        await addToMenu(exerciseId);

        const res = await changeTrackingType(exerciseId, "weighted");

        expect(res.status).toBe(200);
    });

    it("allows resending the same tracking type for an exercise with sets", async () => {
        const exerciseId = await createExercise("Pull-up", "bodyweight");
        await logSet({ mode: "strength", exerciseId, sets: [{ reps: 8 }] });

        const res = await changeTrackingType(exerciseId, "bodyweight");

        expect(res.status).toBe(200);
    });
});
