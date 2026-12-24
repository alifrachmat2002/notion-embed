import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { getDb } from "@/lib/db/client";
import {
    getExerciseById,
    getExerciseUsage,
    updateExercise,
} from "@/lib/db/repository";
import type { AppDb } from "@/lib/db/client";
import {
    isMuscleGroup,
    isTrackingType,
    type TrackingType,
} from "@/lib/workouts/domain";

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
        } else if (isMuscleGroup(body.muscleGroup)) {
            patch.muscleGroup = body.muscleGroup;
        } else {
            return NextResponse.json(
                { error: "Invalid muscleGroup" },
                { status: 400 },
            );
        }
    }

    if (body.trackingType !== undefined) {
        if (isTrackingType(body.trackingType)) {
            patch.trackingType = body.trackingType;
        } else {
            return NextResponse.json(
                { error: "Invalid trackingType" },
                { status: 400 },
            );
        }
    }

    try {
        const db = await getDb();

        if (patch.trackingType !== undefined) {
            const conflict = await trackingTypeConflict(
                db,
                exerciseId,
                patch.trackingType,
            );
            if (conflict) {
                return NextResponse.json(conflict.body, {
                    status: conflict.status,
                });
            }
        }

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

/**
 * Policy: a tracking type is fixed once anything depends on it. Logged sets
 * were recorded in the old set shape, and menus only hold strength exercises,
 * so the change is refused rather than migrating or orphaning that data.
 */
async function trackingTypeConflict(
    db: AppDb,
    exerciseId: number,
    next: TrackingType,
): Promise<{ status: number; body: { error: string } } | null> {
    const exercise = await getExerciseById(db, exerciseId);
    if (!exercise) {
        return { status: 404, body: { error: "Exercise not found" } };
    }
    if (exercise.trackingType === next) return null;

    const { setCount, menuNames } = await getExerciseUsage(db, exerciseId);
    if (setCount > 0) {
        return {
            status: 409,
            body: {
                error: `${exercise.name} already has logged sets (${setCount}) recorded as ${exercise.trackingType}, so its tracking type can't change. Create a new exercise instead.`,
            },
        };
    }
    if (next === "cardio" && menuNames.length > 0) {
        return {
            status: 409,
            body: {
                error: `${exercise.name} is in ${menuNames.length === 1 ? "menu" : "menus"} ${menuNames.join(", ")}, which only hold strength exercises. Remove it there before making it cardio.`,
            },
        };
    }
    return null;
}
