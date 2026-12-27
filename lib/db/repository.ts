import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { AppDb } from "./client";
import {
    exercises,
    workoutMenuItems,
    workoutMenus,
    workoutSets,
    type ExerciseRow,
    type WorkoutMenuRow,
    type WorkoutSetRow,
} from "./schema";
import type { MuscleGroup, TrackingType } from "@/lib/workouts/domain";
import { normalizeDateKey } from "@/lib/date";
export { toWorkoutEntry } from "@/lib/workouts/to-workout-entry";

export type CreateExerciseInput = {
    name: string;
    muscleGroup?: MuscleGroup | null;
    trackingType: TrackingType;
};

export type UpdateExerciseInput = {
    name?: string;
    muscleGroup?: MuscleGroup | null;
    trackingType?: TrackingType;
};

export type CreateWorkoutSetInput = {
    date: string;
    exerciseId: number;
    workoutType?: string | null;
    weightKg?: number | null;
    reps?: number | null;
    durationSec?: number | null;
    distanceKm?: number | null;
    notes?: string | null;
    externalId?: string | null;
};

export type UpdateWorkoutSetInput = {
    date?: string;
    exerciseId?: number;
    workoutType?: string | null;
    weightKg?: number | null;
    reps?: number | null;
    durationSec?: number | null;
    distanceKm?: number | null;
    notes?: string | null;
};

export type WorkoutSetWithExercise = WorkoutSetRow & {
    exerciseName: string;
    muscleGroup: MuscleGroup | null;
    trackingType: TrackingType;
};

export type ExerciseWithRecency = ExerciseRow & {
    lastUsedDate: string | null;
    totalSets: number;
};

function requireNormalizedDate(raw: string): string {
    const normalized = normalizeDateKey(raw);
    if (!normalized) {
        throw new Error(`Invalid date "${raw}": expected YYYY-MM-DD`);
    }
    return normalized;
}

export async function createExercise(
    db: AppDb,
    input: CreateExerciseInput,
): Promise<ExerciseRow> {
    const name = input.name.trim();
    if (!name) {
        throw new Error("Exercise name is required");
    }

    const [created] = await db
        .insert(exercises)
        .values({
            name,
            muscleGroup: input.muscleGroup ?? null,
            trackingType: input.trackingType,
        })
        .returning();

    return created;
}

export async function getExerciseById(
    db: AppDb,
    id: number,
): Promise<ExerciseRow | null> {
    const [row] = await db
        .select()
        .from(exercises)
        .where(eq(exercises.id, id))
        .limit(1);

    return row ?? null;
}

/** The given exercises, in one query, keyed by id. Missing ids are absent. */
export async function getExercisesByIds(
    db: AppDb,
    ids: number[],
): Promise<Map<number, ExerciseRow>> {
    const unique = Array.from(new Set(ids));
    if (unique.length === 0) return new Map();
    const rows = await db
        .select()
        .from(exercises)
        .where(inArray(exercises.id, unique));
    return new Map(rows.map((row) => [row.id, row]));
}

export async function getExerciseByName(
    db: AppDb,
    name: string,
): Promise<ExerciseRow | null> {
    const [row] = await db
        .select()
        .from(exercises)
        .where(eq(exercises.name, name.trim()))
        .limit(1);

    return row ?? null;
}

/**
 * Lists all exercises ordered by most recently logged first, then alphabetically
 * by name so staple movements surface at the top of pickers.
 */
export async function listExercises(db: AppDb): Promise<ExerciseWithRecency[]> {
    const rows = await db
        .select({
            id: exercises.id,
            name: exercises.name,
            muscleGroup: exercises.muscleGroup,
            trackingType: exercises.trackingType,
            createdAt: exercises.createdAt,
            lastUsedDate: sql<string | null>`max(${workoutSets.date})`,
            totalSets: sql<number>`count(${workoutSets.id})`,
        })
        .from(exercises)
        .leftJoin(workoutSets, eq(workoutSets.exerciseId, exercises.id))
        .groupBy(exercises.id)
        .orderBy(
            sql`max(${workoutSets.date}) DESC NULLS LAST`,
            asc(exercises.name),
        );

    return rows.map((row) => ({
        ...row,
        totalSets: Number(row.totalSets ?? 0),
    }));
}

export async function updateExercise(
    db: AppDb,
    id: number,
    patch: UpdateExerciseInput,
): Promise<ExerciseRow | null> {
    const updates: Partial<typeof exercises.$inferInsert> = {};

    if (patch.name !== undefined) {
        const trimmed = patch.name.trim();
        if (!trimmed) {
            throw new Error("Exercise name cannot be empty");
        }
        updates.name = trimmed;
    }
    if (patch.muscleGroup !== undefined) {
        updates.muscleGroup = patch.muscleGroup;
    }
    if (patch.trackingType !== undefined) {
        updates.trackingType = patch.trackingType;
    }

    if (Object.keys(updates).length === 0) {
        return getExerciseById(db, id);
    }

    const [updated] = await db
        .update(exercises)
        .set(updates)
        .where(eq(exercises.id, id))
        .returning();

    return updated ?? null;
}

/**
 * What already refers to an exercise: how many sets are logged against it and
 * which menus list it. Used to guard changes that would orphan those records.
 */
export async function getExerciseUsage(
    db: AppDb,
    id: number,
): Promise<{ setCount: number; menuNames: string[] }> {
    const [{ setCount }] = await db
        .select({ setCount: sql<number>`count(*)` })
        .from(workoutSets)
        .where(eq(workoutSets.exerciseId, id));

    const menus = await db
        .select({ name: workoutMenus.name })
        .from(workoutMenuItems)
        .innerJoin(workoutMenus, eq(workoutMenuItems.menuId, workoutMenus.id))
        .where(eq(workoutMenuItems.exerciseId, id))
        .orderBy(asc(workoutMenus.name));

    return {
        setCount: Number(setCount ?? 0),
        menuNames: menus.map((menu) => menu.name),
    };
}

export async function createWorkoutSet(
    db: AppDb,
    input: CreateWorkoutSetInput,
): Promise<WorkoutSetRow> {
    const date = requireNormalizedDate(input.date);

    const [created] = await db
        .insert(workoutSets)
        .values({
            date,
            exerciseId: input.exerciseId,
            workoutType: input.workoutType ?? null,
            weightKg: input.weightKg ?? null,
            reps: input.reps ?? null,
            durationSec: input.durationSec ?? null,
            distanceKm: input.distanceKm ?? null,
            notes: input.notes?.trim() || null,
            externalId: input.externalId ?? null,
        })
        .returning();

    return created;
}

export async function createWorkoutSets(
    db: AppDb,
    inputs: CreateWorkoutSetInput[],
): Promise<WorkoutSetRow[]> {
    if (inputs.length === 0) return [];

    const values = inputs.map((input) => ({
        date: requireNormalizedDate(input.date),
        exerciseId: input.exerciseId,
        workoutType: input.workoutType ?? null,
        weightKg: input.weightKg ?? null,
        reps: input.reps ?? null,
        durationSec: input.durationSec ?? null,
        distanceKm: input.distanceKm ?? null,
        notes: input.notes?.trim() || null,
        externalId: input.externalId ?? null,
    }));

    return db.insert(workoutSets).values(values).returning();
}

export async function getWorkoutSetById(
    db: AppDb,
    id: number,
): Promise<WorkoutSetWithExercise | null> {
    const [row] = await db
        .select({
            id: workoutSets.id,
            date: workoutSets.date,
            exerciseId: workoutSets.exerciseId,
            workoutType: workoutSets.workoutType,
            weightKg: workoutSets.weightKg,
            reps: workoutSets.reps,
            durationSec: workoutSets.durationSec,
            distanceKm: workoutSets.distanceKm,
            notes: workoutSets.notes,
            externalId: workoutSets.externalId,
            createdAt: workoutSets.createdAt,
            exerciseName: exercises.name,
            muscleGroup: exercises.muscleGroup,
            trackingType: exercises.trackingType,
        })
        .from(workoutSets)
        .innerJoin(exercises, eq(workoutSets.exerciseId, exercises.id))
        .where(eq(workoutSets.id, id))
        .limit(1);

    return row ?? null;
}

export async function listWorkoutSets(
    db: AppDb,
    options?: { limit?: number; date?: string },
): Promise<WorkoutSetWithExercise[]> {
    const baseQuery = db
        .select({
            id: workoutSets.id,
            date: workoutSets.date,
            exerciseId: workoutSets.exerciseId,
            workoutType: workoutSets.workoutType,
            weightKg: workoutSets.weightKg,
            reps: workoutSets.reps,
            durationSec: workoutSets.durationSec,
            distanceKm: workoutSets.distanceKm,
            notes: workoutSets.notes,
            externalId: workoutSets.externalId,
            createdAt: workoutSets.createdAt,
            exerciseName: exercises.name,
            muscleGroup: exercises.muscleGroup,
            trackingType: exercises.trackingType,
        })
        .from(workoutSets)
        .innerJoin(exercises, eq(workoutSets.exerciseId, exercises.id));

    const filteredQuery =
        options?.date !== undefined
            ? baseQuery.where(
                  eq(workoutSets.date, requireNormalizedDate(options.date)),
              )
            : baseQuery;

    const orderedQuery = filteredQuery.orderBy(
        desc(workoutSets.date),
        desc(workoutSets.id),
    );

    if (options?.limit !== undefined) {
        return orderedQuery.limit(options.limit);
    }
    return orderedQuery;
}

/** The given sets joined to their exercises, in id order, in one query. */
export async function listWorkoutSetsByIds(
    db: AppDb,
    ids: number[],
): Promise<WorkoutSetWithExercise[]> {
    if (ids.length === 0) return [];
    return db
        .select({
            id: workoutSets.id,
            date: workoutSets.date,
            exerciseId: workoutSets.exerciseId,
            workoutType: workoutSets.workoutType,
            weightKg: workoutSets.weightKg,
            reps: workoutSets.reps,
            durationSec: workoutSets.durationSec,
            distanceKm: workoutSets.distanceKm,
            notes: workoutSets.notes,
            externalId: workoutSets.externalId,
            createdAt: workoutSets.createdAt,
            exerciseName: exercises.name,
            muscleGroup: exercises.muscleGroup,
            trackingType: exercises.trackingType,
        })
        .from(workoutSets)
        .innerJoin(exercises, eq(workoutSets.exerciseId, exercises.id))
        .where(inArray(workoutSets.id, ids))
        .orderBy(asc(workoutSets.id));
}

export async function getRecentWorkouts(
    db: AppDb,
    limit = 30,
): Promise<WorkoutSetWithExercise[]> {
    return listWorkoutSets(db, { limit });
}

/**
 * Returns every set logged on the most recent date for a given exercise,
 * ordered chronologically (by id ascending) for pre-filling Quick-Log rows.
 */
export async function getLastSessionForExercise(
    db: AppDb,
    exerciseId: number,
): Promise<{ date: string; sets: WorkoutSetRow[] } | null> {
    const [latest] = await db
        .select({ date: workoutSets.date })
        .from(workoutSets)
        .where(eq(workoutSets.exerciseId, exerciseId))
        .orderBy(desc(workoutSets.date), desc(workoutSets.id))
        .limit(1);

    if (!latest) return null;

    const sets = await db
        .select()
        .from(workoutSets)
        .where(
            sql`${workoutSets.exerciseId} = ${exerciseId} AND ${workoutSets.date} = ${latest.date}`,
        )
        .orderBy(asc(workoutSets.id));

    return { date: latest.date, sets };
}

export async function updateWorkoutSet(
    db: AppDb,
    id: number,
    patch: UpdateWorkoutSetInput,
): Promise<WorkoutSetRow | null> {
    const updates: Partial<typeof workoutSets.$inferInsert> = {};

    if (patch.date !== undefined) {
        updates.date = requireNormalizedDate(patch.date);
    }
    if (patch.exerciseId !== undefined) {
        updates.exerciseId = patch.exerciseId;
    }
    if (patch.workoutType !== undefined) {
        updates.workoutType = patch.workoutType;
    }
    if (patch.weightKg !== undefined) {
        updates.weightKg = patch.weightKg;
    }
    if (patch.reps !== undefined) {
        updates.reps = patch.reps;
    }
    if (patch.durationSec !== undefined) {
        updates.durationSec = patch.durationSec;
    }
    if (patch.distanceKm !== undefined) {
        updates.distanceKm = patch.distanceKm;
    }
    if (patch.notes !== undefined) {
        updates.notes = patch.notes?.trim() || null;
    }

    if (Object.keys(updates).length === 0) {
        const [existing] = await db
            .select()
            .from(workoutSets)
            .where(eq(workoutSets.id, id))
            .limit(1);
        return existing ?? null;
    }

    const [updated] = await db
        .update(workoutSets)
        .set(updates)
        .where(eq(workoutSets.id, id))
        .returning();

    return updated ?? null;
}

export async function deleteWorkoutSet(
    db: AppDb,
    id: number,
): Promise<boolean> {
    const deleted = await db
        .delete(workoutSets)
        .where(eq(workoutSets.id, id))
        .returning({ id: workoutSets.id });

    return deleted.length > 0;
}

export type WorkoutMenuItemWithExercise = {
    id: number;
    menuId: number;
    exerciseId: number;
    position: number;
    exerciseName: string;
    muscleGroup: MuscleGroup | null;
    trackingType: TrackingType;
};

export type WorkoutMenuWithItems = WorkoutMenuRow & {
    items: WorkoutMenuItemWithExercise[];
};

export async function listWorkoutMenus(
    db: AppDb,
): Promise<WorkoutMenuWithItems[]> {
    const menus = await db
        .select()
        .from(workoutMenus)
        .orderBy(asc(workoutMenus.name));

    if (menus.length === 0) return [];

    const itemRows = await db
        .select({
            id: workoutMenuItems.id,
            menuId: workoutMenuItems.menuId,
            exerciseId: workoutMenuItems.exerciseId,
            position: workoutMenuItems.position,
            exerciseName: exercises.name,
            muscleGroup: exercises.muscleGroup,
            trackingType: exercises.trackingType,
        })
        .from(workoutMenuItems)
        .innerJoin(exercises, eq(workoutMenuItems.exerciseId, exercises.id))
        .orderBy(asc(workoutMenuItems.position), asc(workoutMenuItems.id));

    const itemsByMenu = new Map<number, WorkoutMenuItemWithExercise[]>();
    for (const row of itemRows) {
        const list = itemsByMenu.get(row.menuId) ?? [];
        list.push(row);
        itemsByMenu.set(row.menuId, list);
    }

    return menus.map((menu) => ({
        ...menu,
        items: itemsByMenu.get(menu.id) ?? [],
    }));
}

export async function getWorkoutMenuById(
    db: AppDb,
    id: number,
): Promise<WorkoutMenuWithItems | null> {
    const [menu] = await db
        .select()
        .from(workoutMenus)
        .where(eq(workoutMenus.id, id))
        .limit(1);

    if (!menu) return null;

    const items = await db
        .select({
            id: workoutMenuItems.id,
            menuId: workoutMenuItems.menuId,
            exerciseId: workoutMenuItems.exerciseId,
            position: workoutMenuItems.position,
            exerciseName: exercises.name,
            muscleGroup: exercises.muscleGroup,
            trackingType: exercises.trackingType,
        })
        .from(workoutMenuItems)
        .innerJoin(exercises, eq(workoutMenuItems.exerciseId, exercises.id))
        .where(eq(workoutMenuItems.menuId, id))
        .orderBy(asc(workoutMenuItems.position), asc(workoutMenuItems.id));

    return { ...menu, items };
}

/**
 * Writes a new menu and its items in one batch, so a failure part-way leaves
 * no menu behind. Checks nothing: the menus module validates first. Returns
 * the new menu's id.
 */
export async function insertWorkoutMenu(
    db: AppDb,
    input: { name: string; exerciseIds: number[] },
): Promise<number> {
    const menuId = sql<number>`(select ${workoutMenus.id} from ${workoutMenus} where ${workoutMenus.name} = ${input.name})`;
    const [[created]] = await db.batch([
        db
            .insert(workoutMenus)
            .values({ name: input.name })
            .returning({ id: workoutMenus.id }),
        db.insert(workoutMenuItems).values(
            input.exerciseIds.map((exerciseId, position) => ({
                menuId,
                exerciseId,
                position,
            })),
        ),
    ]);
    return created.id;
}

/**
 * Renames a menu and/or replaces its items in one batch, so a failure
 * part-way keeps the old name and items. Checks nothing: the menus module
 * validates first.
 */
export async function replaceWorkoutMenu(
    db: AppDb,
    id: number,
    patch: { name?: string; exerciseIds?: number[] },
): Promise<void> {
    const statements = [];
    if (patch.name !== undefined) {
        statements.push(
            db
                .update(workoutMenus)
                .set({ name: patch.name })
                .where(eq(workoutMenus.id, id)),
        );
    }
    if (patch.exerciseIds !== undefined) {
        statements.push(
            db.delete(workoutMenuItems).where(eq(workoutMenuItems.menuId, id)),
        );
        if (patch.exerciseIds.length > 0) {
            statements.push(
                db.insert(workoutMenuItems).values(
                    patch.exerciseIds.map((exerciseId, position) => ({
                        menuId: id,
                        exerciseId,
                        position,
                    })),
                ),
            );
        }
    }
    const [first, ...rest] = statements;
    if (first) await db.batch([first, ...rest]);
}

export async function deleteWorkoutMenu(
    db: AppDb,
    id: number,
): Promise<boolean> {
    const deleted = await db
        .delete(workoutMenus)
        .where(eq(workoutMenus.id, id))
        .returning({ id: workoutMenus.id });

    return deleted.length > 0;
}

export async function getLastSessionsForExercises(
    db: AppDb,
    exerciseIds: number[],
): Promise<Record<number, { date: string; sets: WorkoutSetRow[] } | null>> {
    const uniqueIds = Array.from(new Set(exerciseIds));
    const entries = await Promise.all(
        uniqueIds.map(async (exerciseId) => {
            const session = await getLastSessionForExercise(db, exerciseId);
            return [exerciseId, session] as const;
        }),
    );

    const result: Record<
        number,
        { date: string; sets: WorkoutSetRow[] } | null
    > = {};
    for (const [exerciseId, session] of entries) {
        result[exerciseId] = session;
    }
    return result;
}
