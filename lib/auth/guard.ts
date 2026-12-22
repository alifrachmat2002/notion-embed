import { NextResponse } from "next/server";
import {
    parseCookieHeader,
    SESSION_COOKIE_NAME,
    verifySessionToken,
} from "./session";

export function isRequestAuthenticated(
    request: Request,
    secret: string | undefined = process.env.SESSION_SECRET,
): boolean {
    const token = parseCookieHeader(
        request.headers.get("cookie"),
        SESSION_COOKIE_NAME,
    );
    return verifySessionToken(token, secret);
}

/**
 * Reusable server-side write guard for Route Handlers.
 * Returns `null` when the request carries a valid signed session cookie,
 * or a `401 Unauthorized` `NextResponse` otherwise.
 */
export function requireWriteAuth(
    request: Request,
    secret: string | undefined = process.env.SESSION_SECRET,
): NextResponse | null {
    if (isRequestAuthenticated(request, secret)) {
        return null;
    }
    return NextResponse.json(
        { error: "Authentication required to modify data." },
        { status: 401 },
    );
}
