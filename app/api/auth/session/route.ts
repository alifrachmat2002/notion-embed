import { NextResponse } from "next/server";
import { isRequestAuthenticated } from "@/lib/auth/guard";
import {
    createSessionToken,
    getSessionCookieOptions,
    isPasscodeHashConfigured,
    SESSION_COOKIE_NAME,
    verifyPasscode,
} from "@/lib/auth/session";

export async function GET(request: Request) {
    return NextResponse.json({
        authenticated: isRequestAuthenticated(request),
    });
}

export async function POST(request: Request) {
    let body: { passcode?: unknown };
    try {
        body = (await request.json()) as { passcode?: unknown };
    } catch {
        return NextResponse.json(
            { error: "Invalid request body" },
            { status: 400 },
        );
    }

    if (!isPasscodeHashConfigured()) {
        const error = process.env.APP_PASSCODE_HASH?.trim()
            ? "Server authentication is misconfigured (invalid APP_PASSCODE_HASH format; use scrypt:<salt>:<hash> without $ characters)"
            : "Server authentication is not configured (APP_PASSCODE_HASH is missing)";
        return NextResponse.json({ error }, { status: 500 });
    }

    const passcode = typeof body.passcode === "string" ? body.passcode : "";
    if (!verifyPasscode(passcode)) {
        return NextResponse.json(
            { error: "Invalid passphrase or PIN" },
            { status: 401 },
        );
    }

    let token: string;
    try {
        token = createSessionToken();
    } catch {
        return NextResponse.json(
            { error: "Server authentication is not configured" },
            { status: 500 },
        );
    }

    const response = NextResponse.json({ authenticated: true });
    const opts = getSessionCookieOptions();
    response.cookies.set(opts.name, token, {
        httpOnly: opts.httpOnly,
        sameSite: opts.sameSite,
        secure: opts.secure,
        path: opts.path,
        maxAge: opts.maxAge,
    });

    return response;
}

export async function DELETE() {
    const response = NextResponse.json({ authenticated: false });
    response.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
    });
    return response;
}
