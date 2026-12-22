import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { getDb } from "@/lib/db/client";
import {
    deleteWorkoutMenu,
    getWorkoutMenuById,
    updateWorkoutMenu,
} from "@/lib/db/repository";

function parseId(raw: string): number | null {
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(
    _request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const { id } = await context.params;
    const menuId = parseId(id);
    if (!menuId) {
        return NextResponse.json({ error: "Invalid menu id" }, { status: 400 });
    }

    const db = await getDb();
    const menu = await getWorkoutMenuById(db, menuId);
    if (!menu) {
        return NextResponse.json({ error: "Menu not found" }, { status: 404 });
    }

    return NextResponse.json({ menu });
}

export async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    const { id } = await context.params;
    const menuId = parseId(id);
    if (!menuId) {
        return NextResponse.json({ error: "Invalid menu id" }, { status: 400 });
    }

    let body: { name?: unknown; exerciseIds?: unknown };
    try {
        body = (await request.json()) as typeof body;
    } catch {
        return NextResponse.json(
            { error: "Invalid JSON body" },
            { status: 400 },
        );
    }

    const patch: { name?: string; exerciseIds?: number[] } = {};

    if (body.name !== undefined) {
        if (typeof body.name !== "string" || !body.name.trim()) {
            return NextResponse.json(
                { error: "Menu name cannot be empty" },
                { status: 400 },
            );
        }
        patch.name = body.name.trim();
    }

    if (body.exerciseIds !== undefined) {
        if (!Array.isArray(body.exerciseIds) || body.exerciseIds.length === 0) {
            return NextResponse.json(
                { error: "Select at least one exercise for the menu" },
                { status: 400 },
            );
        }
        const exerciseIds = body.exerciseIds.map((exId) => Number(exId));
        if (exerciseIds.some((exId) => !Number.isInteger(exId) || exId <= 0)) {
            return NextResponse.json(
                { error: "Invalid exercise id in menu" },
                { status: 400 },
            );
        }
        patch.exerciseIds = exerciseIds;
    }

    try {
        const db = await getDb();
        const updated = await updateWorkoutMenu(db, menuId, patch);
        if (!updated) {
            return NextResponse.json(
                { error: "Menu not found" },
                { status: 404 },
            );
        }
        return NextResponse.json({ menu: updated });
    } catch (error) {
        const raw = [
            error instanceof Error ? error.message : "",
            error instanceof Error && error.cause instanceof Error
                ? error.cause.message
                : "",
        ]
            .join(" ")
            .toLowerCase();
        if (raw.includes("unique")) {
            return NextResponse.json(
                { error: `A menu named "${patch.name}" already exists` },
                { status: 409 },
            );
        }
        const message =
            error instanceof Error ? error.message : "Failed to update menu";
        return NextResponse.json({ error: message }, { status: 400 });
    }
}

export async function DELETE(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    const { id } = await context.params;
    const menuId = parseId(id);
    if (!menuId) {
        return NextResponse.json({ error: "Invalid menu id" }, { status: 400 });
    }

    const db = await getDb();
    const deleted = await deleteWorkoutMenu(db, menuId);
    if (!deleted) {
        return NextResponse.json({ error: "Menu not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
}
