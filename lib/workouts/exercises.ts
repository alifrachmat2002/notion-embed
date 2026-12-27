import type { AppDb } from "@/lib/db/client";
import { isUniqueViolation } from "@/lib/db/errors";
import {
    createExercise,
    getExerciseById,
    getExerciseUsage,
    updateExercise,
    type UpdateExerciseInput,
} from "@/lib/db/repository";
import type { ExerciseRow } from "@/lib/db/schema";
import {
    isMuscleGroup,
    isTrackingType,
    type MuscleGroup,
    type TrackingType,
} from "./domain";
import {
    conflict,
    invalid,
    notFound,
    type WriteFailure,
    type WriteResult,
} from "./write-result";

/** Saving exercises in the catalog, from request-body input. */

export type ExerciseInput = {
    name?: unknown;
    muscleGroup?: unknown;
    trackingType?: unknown;
};

const nameTaken = (name: string) =>
    conflict(`An exercise named "${name}" already exists`);

function readMuscleGroup(raw: unknown): MuscleGroup | null | WriteFailure {
    if (raw === undefined || raw === null || raw === "") return null;
    return isMuscleGroup(raw) ? raw : invalid("Invalid muscleGroup");
}

const isFailure = (value: unknown): value is WriteFailure =>
    typeof value === "object" && value !== null && "ok" in value;

export async function addExercise(
    db: AppDb,
    input: ExerciseInput,
): Promise<WriteResult<{ exercise: ExerciseRow }>> {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name) return invalid("Exercise name is required");
    if (!isTrackingType(input.trackingType)) {
        return invalid("Valid trackingType is required");
    }
    const muscleGroup = readMuscleGroup(input.muscleGroup);
    if (isFailure(muscleGroup)) return muscleGroup;

    try {
        const exercise = await createExercise(db, {
            name,
            muscleGroup,
            trackingType: input.trackingType,
        });
        return { ok: true, exercise };
    } catch (error) {
        if (isUniqueViolation(error)) return nameTaken(name);
        throw error;
    }
}

/** Edits an exercise; absent fields stay as they are. */
export async function editExercise(
    db: AppDb,
    id: number,
    input: ExerciseInput,
): Promise<WriteResult<{ exercise: ExerciseRow }>> {
    const patch: UpdateExerciseInput = {};

    if (input.name !== undefined) {
        const name = typeof input.name === "string" ? input.name.trim() : "";
        if (!name) return invalid("Exercise name cannot be empty");
        patch.name = name;
    }
    if (input.muscleGroup !== undefined) {
        const muscleGroup = readMuscleGroup(input.muscleGroup);
        if (isFailure(muscleGroup)) return muscleGroup;
        patch.muscleGroup = muscleGroup;
    }
    if (input.trackingType !== undefined) {
        if (!isTrackingType(input.trackingType)) {
            return invalid("Invalid trackingType");
        }
        patch.trackingType = input.trackingType;
    }

    const existing = await getExerciseById(db, id);
    if (!existing) return notFound("Exercise not found");

    if (patch.trackingType !== undefined) {
        const refused = await trackingTypeConflict(
            db,
            existing,
            patch.trackingType,
        );
        if (refused) return refused;
    }

    try {
        const exercise = await updateExercise(db, id, patch);
        return exercise
            ? { ok: true, exercise }
            : notFound("Exercise not found");
    } catch (error) {
        if (isUniqueViolation(error) && patch.name) return nameTaken(patch.name);
        throw error;
    }
}

/**
 * Policy: a tracking type is fixed once anything depends on it. Logged sets
 * were recorded in the old set shape, and menus only hold strength exercises,
 * so the change is refused rather than migrating or orphaning that data.
 */
async function trackingTypeConflict(
    db: AppDb,
    exercise: ExerciseRow,
    next: TrackingType,
): Promise<WriteFailure | null> {
    if (exercise.trackingType === next) return null;

    const { setCount, menuNames } = await getExerciseUsage(db, exercise.id);
    if (setCount > 0) {
        return conflict(
            `${exercise.name} already has logged sets (${setCount}) recorded as ${exercise.trackingType}, so its tracking type can't change. Create a new exercise instead.`,
        );
    }
    if (next === "cardio" && menuNames.length > 0) {
        return conflict(
            `${exercise.name} is in ${menuNames.length === 1 ? "menu" : "menus"} ${menuNames.join(", ")}, which only hold strength exercises. Remove it there before making it cardio.`,
        );
    }
    return null;
}
