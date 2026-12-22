import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { getDb } from "@/lib/db/client";
import { updateExercise } from "@/lib/db/repository";
import {
    MUSCLE_GROUPS,
    TRACKING_TYPES,
    type MuscleGroup,
    type TrackingType,
} from "@/lib/db/schema";

const MUSCLE_SET = new Set<string>(MUSCLE_GROUPS);
const TRACKING_SET = new Set<string>(TRACKING_TYPES);

export async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    const { id } = await context.params;
    const exerciseId = Number(id);
    if (!Number.isInteger(exerciseId) || exerciseId <= 0) {
        return NextResponse.json(
            { error: "Invalid exercise id" },
            { status: 400 },
        );
    }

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

    const patch: Parameters<typeof updateExercise>[2] = {};

    if (body.name !== undefined) {
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (!name) {
            return NextResponse.json(
                { error: "Exercise name cannot be empty" },
                { status: 400 },
            );
        }
        patch.name = name;
    }

    if (body.muscleGroup !== undefined) {
        if (body.muscleGroup === null || body.muscleGroup === "") {
            patch.muscleGroup = null;
        } else if (
            typeof body.muscleGroup === "string" &&
            MUSCLE_SET.has(body.muscleGroup)
        ) {
            patch.muscleGroup = body.muscleGroup as MuscleGroup;
        } else {
            return NextResponse.json(
                { error: "Invalid muscleGroup" },
                { status: 400 },
            );
        }
    }

    if (body.trackingType !== undefined) {
        if (
            typeof body.trackingType === "string" &&
            TRACKING_SET.has(body.trackingType)
        ) {
            patch.trackingType = body.trackingType as TrackingType;
        } else {
            return NextResponse.json(
                { error: "Invalid trackingType" },
                { status: 400 },
            );
        }
    }

    try {
        const db = await getDb();
        const updated = await updateExercise(db, exerciseId, patch);
        if (!updated) {
            return NextResponse.json(
                { error: "Exercise not found" },
                { status: 404 },
            );
        }
        return NextResponse.json({ exercise: updated });
    } catch (error) {
        const message =
            error instanceof Error ? error.message : "Failed to update exercise";
        const status = message.toLowerCase().includes("unique") ? 409 : 400;
        return NextResponse.json({ error: message }, { status });
    }
}
