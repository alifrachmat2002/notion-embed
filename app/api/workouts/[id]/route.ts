import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { getDb } from "@/lib/db/client";
import {
    failureResponse,
    parseRouteId,
    readJsonBody,
} from "@/lib/http/write-response";
import { deleteSet, editSet } from "@/lib/workouts/workout-log";

function invalidId() {
    return NextResponse.json(
        { error: "Invalid workout set id" },
        { status: 400 },
    );
}

export async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    const setId = parseRouteId((await context.params).id);
    if (!setId) return invalidId();

    const read = await readJsonBody(request);
    if (!read.ok) return read.response;

    const result = await editSet(await getDb(), setId, read.body);
    if (!result.ok) return failureResponse(result);

    return NextResponse.json({ set: result.set });
}

export async function DELETE(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    const setId = parseRouteId((await context.params).id);
    if (!setId) return invalidId();

    const result = await deleteSet(await getDb(), setId);
    if (!result.ok) return failureResponse(result);

    return NextResponse.json({ deleted: true, id: result.id });
}
