import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { normalizeDateKey } from "@/lib/date";
import { getDb } from "@/lib/db/client";
import {
    createExercise,
    createWorkoutSet,
    createWorkoutSets,
    getExerciseById,
    getExerciseByName,
    getRecentWorkouts,
    getWorkoutSetById,
    listWorkoutSets,
    type CreateWorkoutSetInput,
} from "@/lib/db/repository";
import { parseNewSet, parseNewSets } from "@/lib/workouts/set-shape";

export async function GET(request: Request) {
    const url = new URL(request.url);
    const rawDate = url.searchParams.get("date");

    if (rawDate !== null) {
        const normalized = normalizeDateKey(rawDate);
        if (!normalized) {
            return NextResponse.json(
                { error: "Invalid date parameter (expected YYYY-MM-DD)" },
                { status: 400 },
            );
        }

        const db = await getDb();
        const workouts = await listWorkoutSets(db, { date: normalized });
        return NextResponse.json({ workouts });
    }

    if (url.searchParams.get("all") === "1") {
        const db = await getDb();
        const workouts = await listWorkoutSets(db);
        return NextResponse.json({ workouts });
    }

    const rawLimit = Number(url.searchParams.get("limit") ?? 30);
    const limit =
        Number.isInteger(rawLimit) && rawLimit > 0 && rawLimit <= 200
            ? rawLimit
            : 30;

    const db = await getDb();
    const workouts = await getRecentWorkouts(db, limit);
    return NextResponse.json({ workouts });
}

export async function POST(request: Request) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    let body: Record<string, unknown>;
    try {
        body = (await request.json()) as Record<string, unknown>;
    } catch {
        return NextResponse.json(
            { error: "Invalid JSON body" },
            { status: 400 },
        );
    }

    const db = await getDb();
    const mode = body.mode;

    if (mode === "cardio") {
        const date =
            typeof body.date === "string" ? normalizeDateKey(body.date) : null;
        if (!date) {
            return NextResponse.json(
                { error: "A valid date (YYYY-MM-DD) is required" },
                { status: 400 },
            );
        }

        const result = parseNewSet("cardio", body);
        if (!result.ok) {
            return NextResponse.json({ error: result.error }, { status: 400 });
        }

        // An explicit exercise must exist; without one, runs go to "Running",
        // which is created on first use.
        const explicitId =
            typeof body.exerciseId === "number" &&
            Number.isInteger(body.exerciseId)
                ? body.exerciseId
                : null;
        const exercise =
            explicitId !== null
                ? await getExerciseById(db, explicitId)
                : ((await getExerciseByName(db, "Running")) ??
                  (await createExercise(db, {
                      name: "Running",
                      muscleGroup: null,
                      trackingType: "cardio",
                  })));

        if (!exercise) {
            return NextResponse.json(
                { error: "Exercise not found" },
                { status: 404 },
            );
        }
        if (exercise.trackingType !== "cardio") {
            return NextResponse.json(
                {
                    error: `${exercise.name} is not a cardio exercise — switch to Strength mode to log it`,
                },
                { status: 400 },
            );
        }

        const created = await createWorkoutSet(db, {
            date,
            exerciseId: exercise.id,
            ...result.set,
        });

        const joined = await getWorkoutSetById(db, created.id);
        return NextResponse.json(
            { sets: joined ? [joined] : [] },
            { status: 201 },
        );
    }

    if (mode === "strength") {
        const date =
            typeof body.date === "string" ? normalizeDateKey(body.date) : null;
        if (!date) {
            return NextResponse.json(
                { error: "A valid date (YYYY-MM-DD) is required" },
                { status: 400 },
            );
        }

        const exerciseId = Number(body.exerciseId);
        if (!Number.isInteger(exerciseId) || exerciseId <= 0) {
            return NextResponse.json(
                { error: "Select an exercise" },
                { status: 400 },
            );
        }

        const exercise = await getExerciseById(db, exerciseId);
        if (!exercise) {
            return NextResponse.json(
                { error: "Exercise not found" },
                { status: 404 },
            );
        }

        const validated = parseNewSets(exercise.trackingType, body.sets);
        if (!validated.ok) {
            return NextResponse.json(
                { error: validated.error },
                { status: 400 },
            );
        }

        const created = await createWorkoutSets(
            db,
            validated.sets.map((set) => ({
                date,
                exerciseId: exercise.id,
                ...set,
            })),
        );

        const joined = await Promise.all(
            created.map((row) => getWorkoutSetById(db, row.id)),
        );

        return NextResponse.json(
            { sets: joined.filter((s) => s !== null) },
            { status: 201 },
        );
    }

    if (mode === "menu") {
        const date =
            typeof body.date === "string" ? normalizeDateKey(body.date) : null;
        if (!date) {
            return NextResponse.json(
                { error: "A valid date (YYYY-MM-DD) is required" },
                { status: 400 },
            );
        }

        if (!Array.isArray(body.items) || body.items.length === 0) {
            return NextResponse.json(
                { error: "Include at least one exercise to log" },
                { status: 400 },
            );
        }

        const setsToInsert: CreateWorkoutSetInput[] = [];

        for (let i = 0; i < body.items.length; i += 1) {
            const rawItem = body.items[i] as Record<string, unknown> | null;
            if (!rawItem || typeof rawItem !== "object") {
                return NextResponse.json(
                    { error: `Exercise entry ${i + 1} is invalid` },
                    { status: 400 },
                );
            }

            const exerciseId = Number(rawItem.exerciseId);
            if (!Number.isInteger(exerciseId) || exerciseId <= 0) {
                return NextResponse.json(
                    { error: `Exercise entry ${i + 1} has an invalid exercise` },
                    { status: 400 },
                );
            }

            const exercise = await getExerciseById(db, exerciseId);
            if (!exercise) {
                return NextResponse.json(
                    { error: "Exercise not found" },
                    { status: 404 },
                );
            }

            const validated = parseNewSets(
                exercise.trackingType,
                rawItem.sets,
            );
            if (!validated.ok) {
                return NextResponse.json(
                    { error: `${exercise.name} — ${validated.error}` },
                    { status: 400 },
                );
            }

            for (const set of validated.sets) {
                setsToInsert.push({ date, exerciseId: exercise.id, ...set });
            }
        }

        const created = await createWorkoutSets(db, setsToInsert);
        const joined = await Promise.all(
            created.map((row) => getWorkoutSetById(db, row.id)),
        );

        return NextResponse.json(
            { sets: joined.filter((s) => s !== null) },
            { status: 201 },
        );
    }

    return NextResponse.json(
        { error: 'Mode must be "menu", "strength", or "cardio"' },
        { status: 400 },
    );
}
