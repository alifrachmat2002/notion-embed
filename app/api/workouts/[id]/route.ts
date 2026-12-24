import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { normalizeDateKey } from "@/lib/date";
import { getDb } from "@/lib/db/client";
import {
    deleteWorkoutSet,
    getWorkoutSetById,
    updateWorkoutSet,
} from "@/lib/db/repository";
import { applySetPatch } from "@/lib/workouts/set-shape";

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

    let date: string | undefined;
    if (body.date !== undefined) {
        const normalized =
            typeof body.date === "string" ? normalizeDateKey(body.date) : null;
        if (!normalized) {
            return NextResponse.json(
                { error: "Invalid date (expected YYYY-MM-DD)" },
                { status: 400 },
            );
        }
        date = normalized;
    }

    const shaped = applySetPatch(existing, body);
    if (!shaped.ok) {
        return NextResponse.json({ error: shaped.error }, { status: 400 });
    }

    await updateWorkoutSet(db, setId, { date, ...shaped.patch });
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
