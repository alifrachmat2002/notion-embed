import { NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth/guard";
import { getDb } from "@/lib/db/client";
import { listWorkoutMenus } from "@/lib/db/repository";
import { failureResponse, readJsonBody } from "@/lib/http/write-response";
import { createMenu } from "@/lib/workouts/menus";

export async function GET() {
    const db = await getDb();
    const menus = await listWorkoutMenus(db);
    return NextResponse.json({ menus });
}

export async function POST(request: Request) {
    const denied = requireWriteAuth(request);
    if (denied) return denied;

    const read = await readJsonBody(request);
    if (!read.ok) return read.response;

    const result = await createMenu(await getDb(), read.body);
    if (!result.ok) return failureResponse(result);

    return NextResponse.json({ menu: result.menu }, { status: 201 });
}
