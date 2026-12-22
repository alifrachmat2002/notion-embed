import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import {
    getLastSessionsForExercises,
    getWorkoutMenuById,
} from "@/lib/db/repository";

export async function GET(
    _request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const { id } = await context.params;
    const menuId = Number(id);
    if (!Number.isInteger(menuId) || menuId <= 0) {
        return NextResponse.json({ error: "Invalid menu id" }, { status: 400 });
    }

    const db = await getDb();
    const menu = await getWorkoutMenuById(db, menuId);
    if (!menu) {
        return NextResponse.json({ error: "Menu not found" }, { status: 404 });
    }

    const sessions = await getLastSessionsForExercises(
        db,
        menu.items.map((item) => item.exerciseId),
    );

    return NextResponse.json({ sessions });
}
