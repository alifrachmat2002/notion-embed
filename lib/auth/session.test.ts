import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadEnvConfig } from "@next/env";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
    createSessionToken,
    hashPasscode,
    SESSION_COOKIE_NAME,
    SESSION_MAX_AGE_SECONDS,
    verifyPasscode,
    verifySessionToken,
} from "./session";
import { requireWriteAuth } from "./guard";
import {
    DELETE as deleteSession,
    GET as getSession,
    POST as postSession,
} from "@/app/api/auth/session/route";
import {
    GET as getExercises,
    POST as postExercise,
} from "@/app/api/exercises/route";
import { resetDbCache } from "@/lib/db/client";

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
    process.env.APP_PASSCODE_HASH = hashPasscode("2468");
    process.env.SESSION_SECRET = "test-session-secret-key-0123456789";
    process.env.TURSO_DATABASE_URL = ":memory:";
    delete process.env.TURSO_AUTH_TOKEN;
    resetDbCache();
});

afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    resetDbCache();
});

describe("passphrase hashing and verification", () => {
    it("verifies scrypt salted hashes and rejects wrong passcodes", () => {
        const hash = hashPasscode("my-gym-pin-99");
        expect(hash.startsWith("scrypt:")).toBe(true);
        expect(hash).not.toContain("$");
        expect(verifyPasscode("my-gym-pin-99", hash)).toBe(true);
        expect(verifyPasscode("wrong-pin", hash)).toBe(false);
        expect(verifyPasscode("", hash)).toBe(false);
    });

    it("survives Next.js .env loading without $ variable expansion", () => {
        const dir = mkdtempSync(join(tmpdir(), "auth-env-test-"));
        try {
            const hash = hashPasscode("fitlog");
            writeFileSync(join(dir, ".env"), `APP_PASSCODE_HASH=${hash}\n`);
            delete process.env.APP_PASSCODE_HASH;
            const { combinedEnv } = loadEnvConfig(
                dir,
                true,
                { info() {}, error() {} },
                true,
            );
            expect(combinedEnv.APP_PASSCODE_HASH).toBe(hash);
            expect(
                verifyPasscode("fitlog", combinedEnv.APP_PASSCODE_HASH),
            ).toBe(true);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("remains backwards-compatible with $-delimited scrypt hashes", () => {
        const colonHash = hashPasscode("fitlog");
        const dollarHash = colonHash.replaceAll(":", "$");
        expect(verifyPasscode("fitlog", dollarHash)).toBe(true);
        expect(verifyPasscode("wrong", dollarHash)).toBe(false);
    });

    it("supports sha256 hex hashes with colon, dollar, or no prefix", () => {
        const digest = createHash("sha256").update("1357").digest("hex");
        expect(verifyPasscode("1357", digest)).toBe(true);
        expect(verifyPasscode("1357", `sha256:${digest}`)).toBe(true);
        expect(verifyPasscode("1357", `sha256$${digest}`)).toBe(true);
        expect(verifyPasscode("0000", digest)).toBe(false);
    });

    it("rejects malformed hashes without throwing", () => {
        expect(verifyPasscode("fitlog", "scrypt")).toBe(false);
        expect(verifyPasscode("fitlog", "scrypt:abc:xyz")).toBe(false);
        expect(verifyPasscode("fitlog", "scrypt:abcd:123")).toBe(false);
    });
});

describe("HMAC session tokens", () => {
    it("creates and verifies signed tokens, rejecting tampered or expired ones", () => {
        const secret = "super-secret";
        const now = 1_700_000_000;
        const token = createSessionToken(secret, now);

        expect(verifySessionToken(token, secret, now + 60)).toBe(true);
        expect(verifySessionToken(`${token}x`, secret, now + 60)).toBe(false);
        expect(verifySessionToken(token, "other-secret", now + 60)).toBe(false);
        expect(
            verifySessionToken(
                token,
                secret,
                now + SESSION_MAX_AGE_SECONDS + 1,
            ),
        ).toBe(false);
    });
});

describe("HTTP auth boundary", () => {
    it("rejects invalid PIN with 401 and issues an httpOnly cookie on valid unlock", async () => {
        const badRes = await postSession(
            new Request("http://localhost/api/auth/session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ passcode: "9999" }),
            }),
        );
        expect(badRes.status).toBe(401);

        const goodRes = await postSession(
            new Request("http://localhost/api/auth/session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ passcode: "2468" }),
            }),
        );
        expect(goodRes.status).toBe(200);
        const setCookie = goodRes.headers.get("set-cookie") ?? "";
        expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
        expect(setCookie.toLowerCase()).toContain("httponly");
        expect(setCookie.toLowerCase()).toContain("samesite=lax");
        expect(setCookie).toContain(`Max-Age=${SESSION_MAX_AGE_SECONDS}`);

        // Extract cookie pair and check GET /api/auth/session
        const cookiePair = setCookie.split(";")[0];
        const statusRes = await getSession(
            new Request("http://localhost/api/auth/session", {
                headers: { cookie: cookiePair },
            }),
        );
        expect(statusRes.status).toBe(200);
        expect(await statusRes.json()).toEqual({ authenticated: true });

        // Sign out clears the cookie
        const logoutRes = await deleteSession();
        expect(logoutRes.status).toBe(200);
        expect(logoutRes.headers.get("set-cookie")).toContain("Max-Age=0");
    });

    it("allows public reads (200) while rejecting unauthenticated writes with 401", async () => {
        const publicRead = await getExercises();
        expect(publicRead.status).toBe(200);

        const unauthWrite = await postExercise(
            new Request("http://localhost/api/exercises", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: "Overhead Press",
                    muscleGroup: "shoulders",
                    trackingType: "weighted",
                }),
            }),
        );
        expect(unauthWrite.status).toBe(401);

        // Guard helper also returns 401 directly
        const guardDenied = requireWriteAuth(
            new Request("http://localhost/api/workouts", { method: "POST" }),
        );
        expect(guardDenied?.status).toBe(401);

        // Authenticated write succeeds with 201
        const token = createSessionToken();
        const authWrite = await postExercise(
            new Request("http://localhost/api/exercises", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    cookie: `${SESSION_COOKIE_NAME}=${token}`,
                },
                body: JSON.stringify({
                    name: "Overhead Press",
                    muscleGroup: "shoulders",
                    trackingType: "weighted",
                }),
            }),
        );
        expect(authWrite.status).toBe(201);
        const created = (await authWrite.json()) as {
            exercise: { name: string };
        };
        expect(created.exercise.name).toBe("Overhead Press");
    });

    it("returns 500 when APP_PASSCODE_HASH is missing or malformed (e.g. $-expanded)", async () => {
        delete process.env.APP_PASSCODE_HASH;
        const missingRes = await postSession(
            new Request("http://localhost/api/auth/session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ passcode: "2468" }),
            }),
        );
        expect(missingRes.status).toBe(500);

        process.env.APP_PASSCODE_HASH = "scrypt";
        const malformedRes = await postSession(
            new Request("http://localhost/api/auth/session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ passcode: "2468" }),
            }),
        );
        expect(malformedRes.status).toBe(500);
    });
});
