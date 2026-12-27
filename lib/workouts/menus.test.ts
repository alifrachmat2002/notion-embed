import { describe, expect, it } from "vitest";
import { createTestDb } from "@/lib/db/client";
import {
    createExercise,
    getWorkoutMenuById,
    insertWorkoutMenu,
    listWorkoutMenus,
    replaceWorkoutMenu,
} from "@/lib/db/repository";
import type { TrackingType } from "@/lib/workouts/domain";
import { createMenu, deleteMenu, updateMenu } from "./menus";

async function setup() {
    const { db, client } = await createTestDb();
    const make = async (name: string, trackingType: TrackingType = "weighted") =>
        (await createExercise(db, { name, trackingType })).id;
    return { db, client, make };
}

const itemNames = (menu: { items: { exerciseName: string }[] }) =>
    menu.items.map((item) => item.exerciseName);

describe("createMenu", () => {
    it("saves a menu with its exercises in order, without duplicates", async () => {
        const { db, client, make } = await setup();
        try {
            const bench = await make("Bench Press");
            const dip = await make("Dip", "bodyweight");
            const result = await createMenu(db, {
                name: "  Push Day ",
                exerciseIds: [dip, String(bench), dip],
            });
            expect(result.ok).toBe(true);
            if (!result.ok) return;
            expect(result.menu.name).toBe("Push Day");
            expect(itemNames(result.menu)).toEqual(["Dip", "Bench Press"]);
        } finally {
            client.close();
        }
    });

    it.each([
        [{ name: " ", exerciseIds: [1] }, "Menu name is required"],
        [{ name: "Push Day" }, "Select at least one exercise for the menu"],
        [{ name: "Push Day", exerciseIds: [] }, "Select at least one exercise for the menu"],
        [{ name: "Push Day", exerciseIds: [1, "x"] }, "Invalid exercise id in menu"],
        [{ name: "Push Day", exerciseIds: [1, 999] }, "One or more selected exercises were not found"],
        [{ name: "Push Day", exerciseIds: [1, 2] }, 'Menus only support strength exercises ("Running" is cardio)'],
    ])("refuses %j and saves nothing", async (input, error) => {
        const { db, client, make } = await setup();
        try {
            await make("Bench Press");
            await make("Running", "cardio");
            expect(await createMenu(db, input)).toEqual({
                ok: false,
                reason: "invalid",
                error,
            });
            expect(await listWorkoutMenus(db)).toEqual([]);
        } finally {
            client.close();
        }
    });

    it("answers a taken name as a conflict", async () => {
        const { db, client, make } = await setup();
        try {
            const bench = await make("Bench Press");
            await createMenu(db, { name: "Push Day", exerciseIds: [bench] });
            expect(
                await createMenu(db, { name: "Push Day", exerciseIds: [bench] }),
            ).toEqual({
                ok: false,
                reason: "conflict",
                error: 'A menu named "Push Day" already exists',
            });
            expect(await listWorkoutMenus(db)).toHaveLength(1);
        } finally {
            client.close();
        }
    });
});

describe("updateMenu and deleteMenu", () => {
    it("renames and reorders a menu", async () => {
        const { db, client, make } = await setup();
        try {
            const bench = await make("Bench Press");
            const dip = await make("Dip", "bodyweight");
            const created = await createMenu(db, { name: "Push", exerciseIds: [bench, dip] });
            if (!created.ok) throw new Error(created.error);
            const id = created.menu.id;

            const renamed = await updateMenu(db, id, { name: "Push Day" });
            expect(renamed).toMatchObject({ ok: true, menu: { name: "Push Day" } });

            const reordered = await updateMenu(db, id, { exerciseIds: [dip, bench] });
            expect(reordered.ok && itemNames(reordered.menu)).toEqual(["Dip", "Bench Press"]);
        } finally {
            client.close();
        }
    });

    it("leaves the menu as it was when an update is refused", async () => {
        const { db, client, make } = await setup();
        try {
            const bench = await make("Bench Press");
            const run = await make("Running", "cardio");
            const legs = await createMenu(db, { name: "Leg Day", exerciseIds: [bench] });
            const push = await createMenu(db, { name: "Push", exerciseIds: [bench] });
            if (!legs.ok || !push.ok) throw new Error("setup");
            const id = push.menu.id;

            expect(await updateMenu(db, id, { name: "Leg Day", exerciseIds: [bench] })).toEqual({
                ok: false,
                reason: "conflict",
                error: 'A menu named "Leg Day" already exists',
            });
            expect(await updateMenu(db, id, { name: "New", exerciseIds: [run] })).toMatchObject({
                ok: false,
                reason: "invalid",
            });
            expect(await updateMenu(db, id, { name: "" })).toEqual({
                ok: false,
                reason: "invalid",
                error: "Menu name cannot be empty",
            });

            const after = await getWorkoutMenuById(db, id);
            expect(after?.name).toBe("Push");
            expect(after && itemNames(after)).toEqual(["Bench Press"]);
        } finally {
            client.close();
        }
    });

    it("answers a missing menu as not found", async () => {
        const { db, client } = await setup();
        try {
            expect(await updateMenu(db, 42, { name: "X" })).toEqual({
                ok: false,
                reason: "not_found",
                error: "Menu not found",
            });
            expect(await deleteMenu(db, 42)).toEqual({
                ok: false,
                reason: "not_found",
                error: "Menu not found",
            });
        } finally {
            client.close();
        }
    });

    it("deletes a menu", async () => {
        const { db, client, make } = await setup();
        try {
            const bench = await make("Bench Press");
            const created = await createMenu(db, { name: "Push", exerciseIds: [bench] });
            if (!created.ok) throw new Error(created.error);
            expect(await deleteMenu(db, created.menu.id)).toEqual({ ok: true });
            expect(await listWorkoutMenus(db)).toEqual([]);
        } finally {
            client.close();
        }
    });
});

describe("menu writes are all or nothing", () => {
    it("a new menu whose items can't be written is not saved at all", async () => {
        const { db, client, make } = await setup();
        try {
            const bench = await make("Bench Press");
            // 999 has no exercise row, so the items insert fails its foreign key.
            await expect(
                insertWorkoutMenu(db, { name: "Push", exerciseIds: [bench, 999] }),
            ).rejects.toThrow();
            expect(await listWorkoutMenus(db)).toEqual([]);
        } finally {
            client.close();
        }
    });

    it("an update whose items can't be written keeps the old name and items", async () => {
        const { db, client, make } = await setup();
        try {
            const bench = await make("Bench Press");
            const id = await insertWorkoutMenu(db, { name: "Push", exerciseIds: [bench] });
            await expect(
                replaceWorkoutMenu(db, id, { name: "Push Day", exerciseIds: [999] }),
            ).rejects.toThrow();
            const after = await getWorkoutMenuById(db, id);
            expect(after?.name).toBe("Push");
            expect(after && itemNames(after)).toEqual(["Bench Press"]);
        } finally {
            client.close();
        }
    });
});
