import { desc, eq, asc, sql } from "drizzle-orm";
import type { AppDb } from "./client";
import {
    exercises,
    workoutSets,
    type ExerciseRow,
    type MuscleGroup,
    type TrackingType,
    type WorkoutSetRow,
} from "./schema";
import { normalizeDateKey } from "@/lib/date";
import type { WorkoutEntry } from "@/types/workout";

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
    options?: { limit?: number },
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
        .innerJoin(exercises, eq(workoutSets.exerciseId, exercises.id))
        .orderBy(desc(workoutSets.date), desc(workoutSets.id));

    if (options?.limit !== undefined) {
        return baseQuery.limit(options.limit);
    }
    return baseQuery;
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

/**
 * Projects a joined relational workout set into the pure `WorkoutEntry` shape
 * consumed by the consistency calendar, muscle heatmap, strength analytics,
 * and cardio analytics view builders.
 */
export function toWorkoutEntry(row: WorkoutSetWithExercise): WorkoutEntry {
    const isCardio = row.trackingType === "cardio";

    return {
        date: row.date,
        completed: true,
        activityType: isCardio ? "Cardio" : "Strength",
        muscle: row.muscleGroup,
        name: row.exerciseName,
        exercise: row.exerciseName,
        weight: row.weightKg,
        reps: row.reps,
        distanceKm: row.distanceKm,
        durationMin:
            row.durationSec !== null ? row.durationSec / 60 : null,
        workoutType: row.workoutType,
        trackingType: row.trackingType,
        durationSec: row.durationSec,
    };
}
