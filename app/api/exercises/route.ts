import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { getDb } from "@/lib/db/client";
import { createExercise, listExercises } from "@/lib/db/repository";
import {
    MUSCLE_GROUPS,
    TRACKING_TYPES,
    type MuscleGroup,
    type TrackingType,
} from "@/lib/db/schema";

const MUSCLE_SET = new Set<string>(MUSCLE_GROUPS);
const TRACKING_SET = new Set<string>(TRACKING_TYPES);

export async function GET() {
    const db = await getDb();
    const items = await listExercises(db);
    return NextResponse.json({ exercises: items });
}

export async function POST(request: Request) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    let body: {
        name?: unknown;
        muscleGroup?: unknown;
        trackingType?: unknown;
    };
    try {
        body = (await request.json()) as typeof body;
    } catch {
        return NextResponse.json(
            { error: "Invalid JSON body" },
            { status: 400 },
        );
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
        return NextResponse.json(
            { error: "Exercise name is required" },
            { status: 400 },
        );
    }

    const trackingType =
        typeof body.trackingType === "string" &&
        TRACKING_SET.has(body.trackingType)
            ? (body.trackingType as TrackingType)
            : null;
    if (!trackingType) {
        return NextResponse.json(
            { error: "Valid trackingType is required" },
            { status: 400 },
        );
    }

    let muscleGroup: MuscleGroup | null = null;
    if (body.muscleGroup !== undefined && body.muscleGroup !== null && body.muscleGroup !== "") {
        if (
            typeof body.muscleGroup !== "string" ||
            !MUSCLE_SET.has(body.muscleGroup)
        ) {
            return NextResponse.json(
                { error: "Invalid muscleGroup" },
                { status: 400 },
            );
        }
        muscleGroup = body.muscleGroup as MuscleGroup;
    }

    try {
        const db = await getDb();
        const created = await createExercise(db, {
            name,
            muscleGroup,
            trackingType,
        });
        return NextResponse.json({ exercise: created }, { status: 201 });
    } catch (error) {
        const message =
            error instanceof Error ? error.message : "Failed to create exercise";
        const status = message.toLowerCase().includes("unique") ? 409 : 400;
        return NextResponse.json({ error: message }, { status });
    }
}
