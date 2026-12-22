import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbCache } from "@/lib/db/client";
import EmbedCalendarPage from "@/app/embed/calendar/page";
import EmbedMusclesPage from "@/app/embed/muscles/page";

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
    delete process.env.APP_PASSCODE_HASH;
    delete process.env.SESSION_SECRET;
    process.env.TURSO_DATABASE_URL = ":memory:";
    delete process.env.TURSO_AUTH_TOKEN;
    resetDbCache();
});

afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    resetDbCache();
});

describe("public Notion embed routes", () => {
    it("renders /embed/calendar without authentication", async () => {
        const element = await EmbedCalendarPage({
            searchParams: Promise.resolve({ year: "2026" }),
        });
        expect(element).toBeTruthy();
        expect(element.type).toBe("main");
    });

    it("renders /embed/muscles without authentication", async () => {
        const element = await EmbedMusclesPage({
            searchParams: Promise.resolve({ range: "30" }),
        });
        expect(element).toBeTruthy();
        expect(element.type).toBe("main");
    });
});
