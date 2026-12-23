import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbCache } from "@/lib/db/client";
import {
    createSessionToken,
    hashPasscode,
    SESSION_COOKIE_NAME,
} from "@/lib/auth/session";
import { POST as postExercise } from "@/app/api/exercises/route";
import { GET as getLastSession } from "@/app/api/exercises/[id]/last-session/route";
import {
    GET as getWorkouts,
    POST as postWorkout,
} from "@/app/api/workouts/route";

const ORIGINAL_ENV = { ...process.env };

function authHeaders() {
    const token = createSessionToken();
    return {
        "Content-Type": "application/json",
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
    };
}

beforeEach(() => {
    process.env.APP_PASSCODE_HASH = hashPasscode("1234");
    process.env.SESSION_SECRET = "test-secret-for-workouts-api";
    process.env.TURSO_DATABASE_URL = ":memory:";
    delete process.env.TURSO_AUTH_TOKEN;
    resetDbCache();
});

afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    resetDbCache();
});

describe("Quick-Log API & validation", () => {
    it("creates exercises inline, logs strength sets across tracking types, and returns last-session pre-fill", async () => {
        // Create weighted exercise
        const benchRes = await postExercise(
            new Request("http://localhost/api/exercises", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    name: "Bench Press",
                    muscleGroup: "chest",
                    trackingType: "weighted",
                }),
            }),
        );
        expect(benchRes.status).toBe(201);
        const { exercise: bench } = (await benchRes.json()) as {
            exercise: { id: number };
        };

        // Log two sets on 2026-03-01 and two heavier sets on 2026-03-05
        const log1 = await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "strength",
                    date: "2026-03-01",
                    exerciseId: bench.id,
                    sets: [
                        { weightKg: 60, reps: 10 },
                        { weightKg: 60, reps: 8 },
                    ],
                }),
            }),
        );
        expect(log1.status).toBe(201);

        const log2 = await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "strength",
                    date: "2026-03-05",
                    exerciseId: bench.id,
                    sets: [
                        { weightKg: 65, reps: 8 },
                        { weightKg: 67.5, reps: 6 },
                    ],
                }),
            }),
        );
        expect(log2.status).toBe(201);

        // Last-session pre-fill returns only the 2026-03-05 sets
        const lastRes = await getLastSession(
            new Request(
                `http://localhost/api/exercises/${bench.id}/last-session`,
            ),
            { params: Promise.resolve({ id: String(bench.id) }) },
        );
        expect(lastRes.status).toBe(200);
        const { session } = (await lastRes.json()) as {
            session: {
                date: string;
                sets: { weightKg: number; reps: number }[];
            };
        };
        expect(session.date).toBe("2026-03-05");
        expect(session.sets.map((s) => [s.weightKg, s.reps])).toEqual([
            [65, 8],
            [67.5, 6],
        ]);
    });

    it("logs timed holds and cardio runs cleanly", async () => {
        const plankRes = await postExercise(
            new Request("http://localhost/api/exercises", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    name: "Plank",
                    muscleGroup: "core",
                    trackingType: "timed",
                }),
            }),
        );
        const { exercise: plank } = (await plankRes.json()) as {
            exercise: { id: number };
        };

        const holdRes = await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "strength",
                    date: "2026-03-06",
                    exerciseId: plank.id,
                    sets: [{ durationSec: 90 }],
                }),
            }),
        );
        expect(holdRes.status).toBe(201);

        const runRes = await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "cardio",
                    date: "2026-03-07",
                    distanceKm: 5.5,
                    durationMin: 30,
                    runType: "Easy Run",
                    notes: "Morning loop",
                }),
            }),
        );
        expect(runRes.status).toBe(201);

        const hmsRunRes = await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "cardio",
                    date: "2026-03-08",
                    distanceKm: 12.2,
                    durationSec: 4530,
                    runType: "Long Run",
                }),
            }),
        );
        expect(hmsRunRes.status).toBe(201);

        const listRes = await getWorkouts(
            new Request("http://localhost/api/workouts?limit=10"),
        );
        expect(listRes.status).toBe(200);
        const { workouts } = (await listRes.json()) as {
            workouts: {
                exerciseName: string;
                durationSec: number | null;
                distanceKm: number | null;
                workoutType: string | null;
            }[];
        };
        expect(workouts).toHaveLength(3);
        expect(workouts[0]).toMatchObject({
            exerciseName: "Running",
            distanceKm: 12.2,
            durationSec: 4530,
            workoutType: "Long Run",
        });
        expect(workouts[1]).toMatchObject({
            exerciseName: "Running",
            distanceKm: 5.5,
            durationSec: 1800,
            workoutType: "Easy Run",
        });
        expect(workouts[2]).toMatchObject({
            exerciseName: "Plank",
            durationSec: 90,
        });
    });

    it("rejects invalid inputs with 400 and unauthenticated writes with 401", async () => {
        const unauth = await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    mode: "cardio",
                    date: "2026-03-07",
                    distanceKm: 5,
                    durationMin: 25,
                    runType: "Easy Run",
                }),
            }),
        );
        expect(unauth.status).toBe(401);

        const badRun = await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "cardio",
                    date: "not-a-date",
                    distanceKm: -3,
                    durationMin: 0,
                    runType: "Sprint",
                }),
            }),
        );
        expect(badRun.status).toBe(400);
    });

    it("filters GET /api/workouts by date and rejects invalid date params", async () => {
        const squatRes = await postExercise(
            new Request("http://localhost/api/exercises", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    name: "Squat",
                    muscleGroup: "legs",
                    trackingType: "weighted",
                }),
            }),
        );
        expect(squatRes.status).toBe(201);
        const { exercise: squat } = (await squatRes.json()) as {
            exercise: { id: number };
        };

        await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "strength",
                    date: "2026-03-10",
                    exerciseId: squat.id,
                    sets: [
                        { weightKg: 100, reps: 5 },
                        { weightKg: 105, reps: 5 },
                    ],
                }),
            }),
        );

        await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "cardio",
                    date: "2026-03-11",
                    distanceKm: 4,
                    durationMin: 22,
                    runType: "Easy Run",
                }),
            }),
        );

        const matchRes = await getWorkouts(
            new Request("http://localhost/api/workouts?date=2026-03-10"),
        );
        expect(matchRes.status).toBe(200);
        const { workouts: matchWorkouts } = (await matchRes.json()) as {
            workouts: { date: string; exerciseName: string; weightKg: number | null }[];
        };
        expect(matchWorkouts).toHaveLength(2);
        expect(matchWorkouts.every((w) => w.date === "2026-03-10")).toBe(true);
        expect(matchWorkouts.map((w) => w.weightKg)).toEqual([105, 100]);

        const emptyRes = await getWorkouts(
            new Request("http://localhost/api/workouts?date=2026-03-12"),
        );
        expect(emptyRes.status).toBe(200);
        const { workouts: emptyWorkouts } = (await emptyRes.json()) as {
            workouts: unknown[];
        };
        expect(emptyWorkouts).toEqual([]);

        const invalidRes = await getWorkouts(
            new Request("http://localhost/api/workouts?date=not-a-date"),
        );
        expect(invalidRes.status).toBe(400);
    });
});
