import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { getDb } from "@/lib/db/client";
import { getWorkoutMenuById } from "@/lib/db/repository";
import {
    failureResponse,
    parseRouteId,
    readJsonBody,
} from "@/lib/http/write-response";
import { deleteMenu, updateMenu } from "@/lib/workouts/menus";

function invalidId() {
    return NextResponse.json({ error: "Invalid menu id" }, { status: 400 });
}

export async function GET(
    _request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const menuId = parseRouteId((await context.params).id);
    if (!menuId) return invalidId();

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

    const menuId = parseRouteId((await context.params).id);
    if (!menuId) return invalidId();

    const read = await readJsonBody(request);
    if (!read.ok) return read.response;

    const result = await updateMenu(await getDb(), menuId, read.body);
    if (!result.ok) return failureResponse(result);

    return NextResponse.json({ menu: result.menu });
}

export async function DELETE(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    const menuId = parseRouteId((await context.params).id);
    if (!menuId) return invalidId();

    const result = await deleteMenu(await getDb(), menuId);
    if (!result.ok) return failureResponse(result);

    return NextResponse.json({ ok: true });
}
