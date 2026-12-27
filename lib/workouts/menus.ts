import type { AppDb } from "@/lib/db/client";
import { isUniqueViolation } from "@/lib/db/errors";
import {
    deleteWorkoutMenu,
    getExercisesByIds,
    getWorkoutMenuById,
    insertWorkoutMenu,
    replaceWorkoutMenu,
    type WorkoutMenuWithItems,
} from "@/lib/db/repository";
import {
    conflict,
    invalid,
    notFound,
    type WriteFailure,
    type WriteResult,
} from "./write-result";

/**
 * Saving Menus. Input comes straight from a request body; every check runs
 * before anything is written, and each save is one batch, so a Menu is
 * saved whole or left as it was.
 */

export type MenuInput = { name?: unknown; exerciseIds?: unknown };

function readExerciseIds(raw: unknown): number[] | WriteFailure {
    if (!Array.isArray(raw) || raw.length === 0) {
        return invalid("Select at least one exercise for the menu");
    }
    const ids: number[] = [];
    for (const value of raw) {
        const id = Number(value);
        if (!Number.isInteger(id) || id <= 0) {
            return invalid("Invalid exercise id in menu");
        }
        if (!ids.includes(id)) ids.push(id);
    }
    return ids;
}

/** A Menu holds existing strength exercises only. */
async function checkMenuExercises(
    db: AppDb,
    ids: number[],
): Promise<WriteFailure | null> {
    const found = await getExercisesByIds(db, ids);
    if (found.size !== ids.length) {
        return invalid("One or more selected exercises were not found");
    }
    const cardio = ids
        .map((id) => found.get(id))
        .find((exercise) => exercise?.trackingType === "cardio");
    if (cardio) {
        return invalid(
            `Menus only support strength exercises ("${cardio.name}" is cardio)`,
        );
    }
    return null;
}

const nameTaken = (name: string) =>
    conflict(`A menu named "${name}" already exists`);

async function loadMenu(
    db: AppDb,
    id: number,
): Promise<WriteResult<{ menu: WorkoutMenuWithItems }>> {
    const menu = await getWorkoutMenuById(db, id);
    return menu ? { ok: true, menu } : notFound("Menu not found");
}

export async function createMenu(
    db: AppDb,
    input: MenuInput,
): Promise<WriteResult<{ menu: WorkoutMenuWithItems }>> {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name) return invalid("Menu name is required");

    const exerciseIds = readExerciseIds(input.exerciseIds);
    if (!Array.isArray(exerciseIds)) return exerciseIds;
    const refused = await checkMenuExercises(db, exerciseIds);
    if (refused) return refused;

    try {
        const id = await insertWorkoutMenu(db, { name, exerciseIds });
        return loadMenu(db, id);
    } catch (error) {
        if (isUniqueViolation(error)) return nameTaken(name);
        throw error;
    }
}

/** Renames a Menu and/or replaces its exercises; absent fields stay. */
export async function updateMenu(
    db: AppDb,
    id: number,
    input: MenuInput,
): Promise<WriteResult<{ menu: WorkoutMenuWithItems }>> {
    const patch: { name?: string; exerciseIds?: number[] } = {};

    if (input.name !== undefined) {
        const name = typeof input.name === "string" ? input.name.trim() : "";
        if (!name) return invalid("Menu name cannot be empty");
        patch.name = name;
    }
    if (input.exerciseIds !== undefined) {
        const exerciseIds = readExerciseIds(input.exerciseIds);
        if (!Array.isArray(exerciseIds)) return exerciseIds;
        patch.exerciseIds = exerciseIds;
    }

    const existing = await getWorkoutMenuById(db, id);
    if (!existing) return notFound("Menu not found");

    if (patch.exerciseIds) {
        const refused = await checkMenuExercises(db, patch.exerciseIds);
        if (refused) return refused;
    }

    try {
        await replaceWorkoutMenu(db, id, patch);
    } catch (error) {
        if (isUniqueViolation(error) && patch.name) return nameTaken(patch.name);
        throw error;
    }
    return loadMenu(db, id);
}

export async function deleteMenu(
    db: AppDb,
    id: number,
): Promise<WriteResult<object>> {
    const deleted = await deleteWorkoutMenu(db, id);
    return deleted ? { ok: true } : notFound("Menu not found");
}
