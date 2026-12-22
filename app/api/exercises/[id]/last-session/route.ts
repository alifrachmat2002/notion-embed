import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { getLastSessionForExercise } from "@/lib/db/repository";

export async function GET(
    _request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const { id } = await context.params;
    const exerciseId = Number(id);
    if (!Number.isInteger(exerciseId) || exerciseId <= 0) {
        return NextResponse.json(
            { error: "Invalid exercise id" },
            { status: 400 },
        );
    }

    const db = await getDb();
    const session = await getLastSessionForExercise(db, exerciseId);
    return NextResponse.json({ session });
}
