import { describe, expect, it } from "vitest";
import { createTestDb } from "./client";
import { exercises, workoutMenuItems, workoutMenus } from "./schema";
import { isUniqueViolation } from "./errors";

describe("isUniqueViolation", () => {
    it("recognizes a duplicate name from a single insert", async () => {
        const { db, client } = await createTestDb();
        try {
            await db
                .insert(exercises)
                .values({ name: "Bench Press", trackingType: "weighted" });
            const error = await db
                .insert(exercises)
                .values({ name: "Bench Press", trackingType: "weighted" })
                .then(() => null, (e: unknown) => e);
            expect(isUniqueViolation(error)).toBe(true);
        } finally {
            client.close();
        }
    });

    it("recognizes a duplicate inside a batch", async () => {
        const { db, client } = await createTestDb();
        try {
            await db.insert(workoutMenus).values({ name: "Push Day" });
            const error = await db
                .batch([db.insert(workoutMenus).values({ name: "Push Day" })])
                .then(() => null, (e: unknown) => e);
            expect(isUniqueViolation(error)).toBe(true);
        } finally {
            client.close();
        }
    });

    it("does not mistake other constraint failures or plain errors", async () => {
        const { db, client } = await createTestDb();
        try {
            const fk = await db
                .insert(workoutMenuItems)
                .values({ menuId: 99, exerciseId: 99, position: 0 })
                .then(() => null, (e: unknown) => e);
            expect(fk).not.toBeNull();
            expect(isUniqueViolation(fk)).toBe(false);
            expect(isUniqueViolation(new Error("unique-ish text"))).toBe(false);
            expect(isUniqueViolation(null)).toBe(false);
        } finally {
            client.close();
        }
    });
});
