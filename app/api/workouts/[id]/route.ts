import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { normalizeDateKey } from "@/lib/date";
import { getDb } from "@/lib/db/client";
import {
    deleteWorkoutSet,
    getWorkoutSetById,
    updateWorkoutSet,
} from "@/lib/db/repository";
import { RUN_TYPES } from "@/lib/workouts/domain";

const RUN_TYPE_SET = new Set<string>(RUN_TYPES);

function toOptionalNumber(value: unknown): number | null | undefined {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : Number.NaN;
}

export async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    const { id } = await context.params;
    const setId = Number(id);
    if (!Number.isInteger(setId) || setId <= 0) {
        return NextResponse.json(
            { error: "Invalid workout set id" },
            { status: 400 },
        );
    }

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
    const existing = await getWorkoutSetById(db, setId);
    if (!existing) {
        return NextResponse.json(
            { error: "Workout set not found" },
            { status: 404 },
        );
    }

    const patch: Parameters<typeof updateWorkoutSet>[2] = {};

    if (body.date !== undefined) {
        const normalized =
            typeof body.date === "string" ? normalizeDateKey(body.date) : null;
        if (!normalized) {
            return NextResponse.json(
                { error: "Invalid date (expected YYYY-MM-DD)" },
                { status: 400 },
            );
        }
        patch.date = normalized;
    }

    const weightKg = toOptionalNumber(body.weightKg);
    if (weightKg !== undefined) {
        if (weightKg !== null && (Number.isNaN(weightKg) || weightKg < 0)) {
            return NextResponse.json(
                { error: "Weight must be 0 or greater" },
                { status: 400 },
            );
        }
        patch.weightKg = weightKg;
    }

    const reps = toOptionalNumber(body.reps);
    if (reps !== undefined) {
        if (
            reps !== null &&
            (Number.isNaN(reps) || !Number.isInteger(reps) || reps <= 0)
        ) {
            return NextResponse.json(
                { error: "Reps must be a positive whole number" },
                { status: 400 },
            );
        }
        patch.reps = reps;
    }

    const durationSec = toOptionalNumber(body.durationSec);
    if (durationSec !== undefined) {
        if (
            durationSec !== null &&
            (Number.isNaN(durationSec) || durationSec <= 0)
        ) {
            return NextResponse.json(
                { error: "Duration must be greater than 0" },
                { status: 400 },
            );
        }
        patch.durationSec = durationSec;
    }

    const distanceKm = toOptionalNumber(body.distanceKm);
    if (distanceKm !== undefined) {
        if (
            distanceKm !== null &&
            (Number.isNaN(distanceKm) || distanceKm <= 0)
        ) {
            return NextResponse.json(
                { error: "Distance must be greater than 0" },
                { status: 400 },
            );
        }
        patch.distanceKm = distanceKm;
    }

    if (body.workoutType !== undefined) {
        if (body.workoutType === null || body.workoutType === "") {
            patch.workoutType = null;
        } else if (typeof body.workoutType === "string") {
            if (
                existing.trackingType === "cardio" &&
                !RUN_TYPE_SET.has(body.workoutType)
            ) {
                return NextResponse.json(
                    { error: "Invalid run type" },
                    { status: 400 },
                );
            }
            patch.workoutType = body.workoutType.trim();
        } else {
            return NextResponse.json(
                { error: "Invalid workoutType" },
                { status: 400 },
            );
        }
    }

    if (body.notes !== undefined) {
        patch.notes =
            typeof body.notes === "string" && body.notes.trim()
                ? body.notes.trim()
                : null;
    }

    await updateWorkoutSet(db, setId, patch);
    const updated = await getWorkoutSetById(db, setId);

    return NextResponse.json({ set: updated });
}

export async function DELETE(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    const { id } = await context.params;
    const setId = Number(id);
    if (!Number.isInteger(setId) || setId <= 0) {
        return NextResponse.json(
            { error: "Invalid workout set id" },
            { status: 400 },
        );
    }

    const db = await getDb();
    const deleted = await deleteWorkoutSet(db, setId);
    if (!deleted) {
        return NextResponse.json(
            { error: "Workout set not found" },
            { status: 404 },
        );
    }

    return NextResponse.json({ deleted: true, id: setId });
}
