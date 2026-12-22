import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbCache } from "@/lib/db/client";
import {
    createSessionToken,
    hashPasscode,
    SESSION_COOKIE_NAME,
} from "@/lib/auth/session";
import { POST as postExercise } from "@/app/api/exercises/route";
import { GET as getMenus, POST as postMenu } from "@/app/api/menus/route";
import {
    DELETE as deleteMenu,
    GET as getMenu,
    PATCH as patchMenu,
} from "@/app/api/menus/[id]/route";
import { GET as getMenuLastSessions } from "@/app/api/menus/[id]/last-sessions/route";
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

async function createTestExercise(payload: {
    name: string;
    muscleGroup: string | null;
    trackingType: string;
}): Promise<{ id: number; name: string }> {
    const res = await postExercise(
        new Request("http://localhost/api/exercises", {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify(payload),
        }),
    );
    expect(res.status).toBe(201);
    const data = (await res.json()) as { exercise: { id: number; name: string } };
    return data.exercise;
}

beforeEach(() => {
    process.env.APP_PASSCODE_HASH = hashPasscode("1234");
    process.env.SESSION_SECRET = "test-secret-for-menus-api";
    process.env.TURSO_DATABASE_URL = ":memory:";
    delete process.env.TURSO_AUTH_TOKEN;
    resetDbCache();
});

afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    resetDbCache();
});

describe("Workout Menus API & batch logging", () => {
    it("creates, lists, reorders, and deletes menus while enforcing auth and strength-only validation", async () => {
        const ohp = await createTestExercise({
            name: "Overhead Press",
            muscleGroup: "shoulders",
            trackingType: "weighted",
        });
        const latRaise = await createTestExercise({
            name: "Lateral Raise",
            muscleGroup: "shoulders",
            trackingType: "weighted",
        });
        const plank = await createTestExercise({
            name: "Plank",
            muscleGroup: "core",
            trackingType: "timed",
        });
        const running = await createTestExercise({
            name: "Running",
            muscleGroup: null,
            trackingType: "cardio",
        });

        // Unauthenticated write is rejected
        const unauth = await postMenu(
            new Request("http://localhost/api/menus", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: "Shoulder Day",
                    exerciseIds: [ohp.id],
                }),
            }),
        );
        expect(unauth.status).toBe(401);

        // Cardio exercise in a menu is rejected
        const cardioReject = await postMenu(
            new Request("http://localhost/api/menus", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    name: "Mixed Day",
                    exerciseIds: [ohp.id, running.id],
                }),
            }),
        );
        expect(cardioReject.status).toBe(400);

        // Create ordered menu (duplicate ids deduplicated preserving order)
        const createRes = await postMenu(
            new Request("http://localhost/api/menus", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    name: "Shoulder Day",
                    exerciseIds: [ohp.id, latRaise.id, ohp.id, plank.id],
                }),
            }),
        );
        expect(createRes.status).toBe(201);
        const { menu } = (await createRes.json()) as {
            menu: {
                id: number;
                name: string;
                items: { exerciseId: number; position: number }[];
            };
        };
        expect(menu.name).toBe("Shoulder Day");
        expect(menu.items.map((i) => [i.exerciseId, i.position])).toEqual([
            [ohp.id, 0],
            [latRaise.id, 1],
            [plank.id, 2],
        ]);

        // Duplicate name returns 409
        const dupRes = await postMenu(
            new Request("http://localhost/api/menus", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    name: "Shoulder Day",
                    exerciseIds: [ohp.id],
                }),
            }),
        );
        expect(dupRes.status).toBe(409);

        // List returns created menu
        const listRes = await getMenus();
        expect(listRes.status).toBe(200);
        const { menus } = (await listRes.json()) as {
            menus: { id: number; name: string }[];
        };
        expect(menus).toHaveLength(1);
        expect(menus[0].name).toBe("Shoulder Day");

        // Rename & reorder
        const patchRes = await patchMenu(
            new Request(`http://localhost/api/menus/${menu.id}`, {
                method: "PATCH",
                headers: authHeaders(),
                body: JSON.stringify({
                    name: "Shoulders & Core",
                    exerciseIds: [plank.id, ohp.id],
                }),
            }),
            { params: Promise.resolve({ id: String(menu.id) }) },
        );
        expect(patchRes.status).toBe(200);
        const { menu: updated } = (await patchRes.json()) as {
            menu: {
                name: string;
                items: { exerciseId: number; position: number }[];
            };
        };
        expect(updated.name).toBe("Shoulders & Core");
        expect(updated.items.map((i) => [i.exerciseId, i.position])).toEqual([
            [plank.id, 0],
            [ohp.id, 1],
        ]);

        // Delete menu
        const delRes = await deleteMenu(
            new Request(`http://localhost/api/menus/${menu.id}`, {
                method: "DELETE",
                headers: authHeaders(),
            }),
            { params: Promise.resolve({ id: String(menu.id) }) },
        );
        expect(delRes.status).toBe(200);

        const missingRes = await getMenu(
            new Request(`http://localhost/api/menus/${menu.id}`),
            { params: Promise.resolve({ id: String(menu.id) }) },
        );
        expect(missingRes.status).toBe(404);
    });

    it("returns last sessions for all exercises in a menu and logs batch sets in one request", async () => {
        const pushUp = await createTestExercise({
            name: "Push-up",
            muscleGroup: "chest",
            trackingType: "bodyweight",
        });
        const bench = await createTestExercise({
            name: "Bench Press",
            muscleGroup: "chest",
            trackingType: "weighted",
        });
        const plank = await createTestExercise({
            name: "Plank",
            muscleGroup: "core",
            trackingType: "timed",
        });

        const createRes = await postMenu(
            new Request("http://localhost/api/menus", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    name: "Push Day",
                    exerciseIds: [bench.id, pushUp.id, plank.id],
                }),
            }),
        );
        expect(createRes.status).toBe(201);
        const { menu } = (await createRes.json()) as { menu: { id: number } };

        // Log a prior session for bench only
        const priorLog = await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "strength",
                    date: "2026-04-01",
                    exerciseId: bench.id,
                    sets: [
                        { weightKg: 60, reps: 10 },
                        { weightKg: 65, reps: 8 },
                    ],
                }),
            }),
        );
        expect(priorLog.status).toBe(201);

        // Menu last-sessions returns prior sets for bench, null for pushUp & plank
        const lastRes = await getMenuLastSessions(
            new Request(`http://localhost/api/menus/${menu.id}/last-sessions`),
            { params: Promise.resolve({ id: String(menu.id) }) },
        );
        expect(lastRes.status).toBe(200);
        const { sessions } = (await lastRes.json()) as {
            sessions: Record<
                number,
                { date: string; sets: { weightKg: number | null; reps: number | null }[] } | null
            >;
        };
        expect(sessions[bench.id]?.date).toBe("2026-04-01");
        expect(sessions[bench.id]?.sets).toHaveLength(2);
        expect(sessions[pushUp.id]).toBeNull();
        expect(sessions[plank.id]).toBeNull();

        // Batch log via mode: "menu" (skipping plank, logging bench + pushUp)
        const batchRes = await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "menu",
                    date: "2026-04-05",
                    items: [
                        {
                            exerciseId: bench.id,
                            sets: [
                                { weightKg: 65, reps: 10 },
                                { weightKg: 67.5, reps: 8 },
                            ],
                        },
                        {
                            exerciseId: pushUp.id,
                            sets: [{ reps: 25 }, { reps: 20 }],
                        },
                    ],
                }),
            }),
        );
        expect(batchRes.status).toBe(201);
        const { sets } = (await batchRes.json()) as {
            sets: { exerciseId: number; date: string; reps: number }[];
        };
        expect(sets).toHaveLength(4);
        expect(sets.every((s) => s.date === "2026-04-05")).toBe(true);

        // Verify workouts feed now has 6 total sets (2 prior + 4 batch)
        const feedRes = await getWorkouts(
            new Request("http://localhost/api/workouts?limit=30"),
        );
        const { workouts } = (await feedRes.json()) as { workouts: unknown[] };
        expect(workouts).toHaveLength(6);

        // Invalid set in batch returns 400 naming the exercise
        const badBatch = await postWorkout(
            new Request("http://localhost/api/workouts", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    mode: "menu",
                    date: "2026-04-06",
                    items: [
                        {
                            exerciseId: pushUp.id,
                            sets: [{ reps: 0 }],
                        },
                    ],
                }),
            }),
        );
        expect(badBatch.status).toBe(400);
        const badBody = (await badBatch.json()) as { error: string };
        expect(badBody.error).toContain("Push-up");
    });
});
