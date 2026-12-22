import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbCache } from "@/lib/db/client";
import {
    createSessionToken,
    hashPasscode,
    SESSION_COOKIE_NAME,
} from "@/lib/auth/session";
import { POST as postExercise } from "@/app/api/exercises/route";
import { PATCH as patchExercise } from "@/app/api/exercises/[id]/route";
import {
    GET as getWorkouts,
    POST as postWorkout,
} from "@/app/api/workouts/route";
import {
    DELETE as deleteWorkout,
    PATCH as patchWorkout,
} from "@/app/api/workouts/[id]/route";

const ORIGINAL_ENV = { ...process.env };

function authHeaders() {
    const token = createSessionToken();
    return {
        "Content-Type": "application/json",
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
    };
}

beforeEach(() => {
    process.env.APP_PASSCODE_HASH = hashPasscode("5678");
    process.env.SESSION_SECRET = "test-secret-for-edit-delete-api";
    process.env.TURSO_DATABASE_URL = ":memory:";
    delete process.env.TURSO_AUTH_TOKEN;
    resetDbCache();
});

afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    resetDbCache();
});

describe("Edit/delete logs and exercise management API", () => {
    it("updates and deletes workout sets, and preserves historical sets when renaming an exercise", async () => {
        const exRes = await postExercise(
            new Request("http://localhost/api/exercises", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    name: "DB Row",
                    muscleGroup: "back",
                    trackingType: "weighted",
                }),
            }),
        );
        const { exercise } = (await exRes.json()) as {
            exercise: { id: number };
        };

        const createRes = await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "strength",
                    date: "2026-03-10",
                    exerciseId: exercise.id,
                    sets: [{ weightKg: 24, reps: 10 }],
                }),
            }),
        );
        const { sets } = (await createRes.json()) as {
            sets: { id: number }[];
        };
        const setId = sets[0].id;

        // Rename exercise and change muscle group -> linked set reflects new metadata
        const renameRes = await patchExercise(
            new Request(`http://localhost/api/exercises/${exercise.id}`, {
                method: "PATCH",
                headers: authHeaders(),
                body: JSON.stringify({
                    name: "Single-Arm Dumbbell Row",
                    muscleGroup: "back",
                }),
            }),
            { params: Promise.resolve({ id: String(exercise.id) }) },
        );
        expect(renameRes.status).toBe(200);

        // Update set fields
        const editRes = await patchWorkout(
            new Request(`http://localhost/api/workouts/${setId}`, {
                method: "PATCH",
                headers: authHeaders(),
                body: JSON.stringify({
                    date: "2026-03-11",
                    weightKg: 26,
                    reps: 12,
                    notes: "Clean form",
                }),
            }),
            { params: Promise.resolve({ id: String(setId) }) },
        );
        expect(editRes.status).toBe(200);
        const edited = (await editRes.json()) as {
            set: {
                date: string;
                exerciseName: string;
                weightKg: number;
                reps: number;
                notes: string;
            };
        };
        expect(edited.set).toMatchObject({
            date: "2026-03-11",
            exerciseName: "Single-Arm Dumbbell Row",
            weightKg: 26,
            reps: 12,
            notes: "Clean form",
        });

        // Delete set
        const delRes = await deleteWorkout(
            new Request(`http://localhost/api/workouts/${setId}`, {
                method: "DELETE",
                headers: authHeaders(),
            }),
            { params: Promise.resolve({ id: String(setId) }) },
        );
        expect(delRes.status).toBe(200);

        const listRes = await getWorkouts(
            new Request("http://localhost/api/workouts"),
        );
        const list = (await listRes.json()) as { workouts: unknown[] };
        expect(list.workouts).toHaveLength(0);
    });

    it("rejects unauthenticated edits and deletes with 401", async () => {
        const unauthPatchSet = await patchWorkout(
            new Request("http://localhost/api/workouts/1", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reps: 10 }),
            }),
            { params: Promise.resolve({ id: "1" }) },
        );
        expect(unauthPatchSet.status).toBe(401);

        const unauthDeleteSet = await deleteWorkout(
            new Request("http://localhost/api/workouts/1", {
                method: "DELETE",
            }),
            { params: Promise.resolve({ id: "1" }) },
        );
        expect(unauthDeleteSet.status).toBe(401);

        const unauthPatchEx = await patchExercise(
            new Request("http://localhost/api/exercises/1", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: "Hacked" }),
            }),
            { params: Promise.resolve({ id: "1" }) },
        );
        expect(unauthPatchEx.status).toBe(401);
    });
});
