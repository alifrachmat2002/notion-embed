import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { getDb } from "@/lib/db/client";
import { createWorkoutMenu, listWorkoutMenus } from "@/lib/db/repository";

export async function GET() {
    const db = await getDb();
    const menus = await listWorkoutMenus(db);
    return NextResponse.json({ menus });
}

export async function POST(request: Request) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    let body: { name?: unknown; exerciseIds?: unknown };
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
            { error: "Menu name is required" },
            { status: 400 },
        );
    }

    if (!Array.isArray(body.exerciseIds) || body.exerciseIds.length === 0) {
        return NextResponse.json(
            { error: "Select at least one exercise for the menu" },
            { status: 400 },
        );
    }

    const exerciseIds = body.exerciseIds.map((id) => Number(id));
    if (exerciseIds.some((id) => !Number.isInteger(id) || id <= 0)) {
        return NextResponse.json(
            { error: "Invalid exercise id in menu" },
            { status: 400 },
        );
    }

    try {
        const db = await getDb();
        const menu = await createWorkoutMenu(db, { name, exerciseIds });
        return NextResponse.json({ menu }, { status: 201 });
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
                { error: `A menu named "${name}" already exists` },
                { status: 409 },
            );
        }
        const message =
            error instanceof Error ? error.message : "Failed to create menu";
        return NextResponse.json({ error: message }, { status: 400 });
    }
}
