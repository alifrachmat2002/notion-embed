import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { getDb } from "@/lib/db/client";
import { listExercises } from "@/lib/db/repository";
import { failureResponse, readJsonBody } from "@/lib/http/write-response";
import { addExercise } from "@/lib/workouts/exercises";

export async function GET() {
    const db = await getDb();
    const items = await listExercises(db);
    return NextResponse.json({ exercises: items });
}

export async function POST(request: Request) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    const read = await readJsonBody(request);
    if (!read.ok) return read.response;

    const result = await addExercise(await getDb(), read.body);
    if (!result.ok) return failureResponse(result);

    return NextResponse.json({ exercise: result.exercise }, { status: 201 });
}
