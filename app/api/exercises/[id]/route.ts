import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { getDb } from "@/lib/db/client";
import {
    failureResponse,
    parseRouteId,
    readJsonBody,
} from "@/lib/http/write-response";
import { editExercise } from "@/lib/workouts/exercises";

export async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    const exerciseId = parseRouteId((await context.params).id);
    if (!exerciseId) {
        return NextResponse.json(
            { error: "Invalid exercise id" },
            { status: 400 },
        );
    }

    const read = await readJsonBody(request);
    if (!read.ok) return read.response;

    const result = await editExercise(await getDb(), exerciseId, read.body);
    if (!result.ok) return failureResponse(result);

    return NextResponse.json({ exercise: result.exercise });
}
