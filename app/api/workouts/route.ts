import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { normalizeDateKey } from "@/lib/date";
import { getDb } from "@/lib/db/client";
import { getRecentWorkouts, listWorkoutSets } from "@/lib/db/repository";
import { failureResponse, readJsonBody } from "@/lib/http/write-response";
import {
    logWorkout,
    parseLogWorkoutRequest,
} from "@/lib/workouts/workout-log";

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

    const read = await readJsonBody(request);
    if (!read.ok) return read.response;

    const parsed = parseLogWorkoutRequest(read.body);
    if (!parsed.ok) return failureResponse(parsed);

    const result = await logWorkout(await getDb(), parsed.command);
    if (!result.ok) return failureResponse(result);

    return NextResponse.json({ sets: result.sets }, { status: 201 });
}
