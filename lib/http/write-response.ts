import { NextResponse } from "next/server";
import type { WriteFailure } from "@/lib/workouts/write-result";

const STATUS: Record<WriteFailure["reason"], number> = {
    invalid: 400,
    not_found: 404,
    conflict: 409,
};

/** The HTTP answer for a failed write: 400, 404 or 409 with its message. */
export function failureResponse(failure: WriteFailure): NextResponse {
    return NextResponse.json(
        { error: failure.error },
        { status: STATUS[failure.reason] },
    );
}

/** Reads a JSON object body, or the 400 answer when it isn't one. */
export async function readJsonBody(
    request: Request,
): Promise<
    | { ok: true; body: Record<string, unknown> }
    | { ok: false; response: NextResponse }
> {
    try {
        const body: unknown = await request.json();
        if (body && typeof body === "object" && !Array.isArray(body)) {
            return { ok: true, body: body as Record<string, unknown> };
        }
    } catch {
        // fall through
    }
    return {
        ok: false,
        response: NextResponse.json(
            { error: "Invalid JSON body" },
            { status: 400 },
        ),
    };
}

/** A positive whole-number id from a route segment, or null. */
export function parseRouteId(raw: string): number | null {
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
}
