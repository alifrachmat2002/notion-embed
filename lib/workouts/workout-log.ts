import type { AppDb } from "@/lib/db/client";
import { normalizeDateKey } from "@/lib/date";
import {
    createExercise,
    createWorkoutSets,
    deleteWorkoutSet,
    getExerciseById,
    getExerciseByName,
    getExercisesByIds,
    getWorkoutSetById,
    listWorkoutSetsByIds,
    updateWorkoutSet,
    type CreateWorkoutSetInput,
    type WorkoutSetWithExercise,
} from "@/lib/db/repository";
import { isUniqueViolation } from "@/lib/db/errors";
import type { ExerciseRow } from "@/lib/db/schema";
import { applySetPatch, parseNewSet, parseNewSets } from "./set-shape";
import {
    invalid,
    notFound,
    type WriteFailure,
    type WriteResult,
} from "./write-result";

/**
 * The workout log: logging, editing and deleting sets. Routes hand it a
 * parsed command and turn its result into a status; everything between
 * (dates, exercise lookups, Set shape checks, the write, the read back)
 * happens here, against whatever `db` it is given.
 */

/** Sets for one exercise. Strength mode logs one entry, a Menu one per item. */
export type SetsEntry = { exerciseId: number; sets: unknown };

/**
 * What the server accepts as "log a workout". `sets` logs strength sets for
 * one or more exercises at once; `run` logs a single run, onto the given
 * cardio exercise or, with no exercise, onto "Running".
 */
export type LogWorkoutCommand =
    | { kind: "sets"; date: string; entries: SetsEntry[] }
    | {
          kind: "run";
          date: string;
          exerciseId: number | null;
          run: Record<string, unknown>;
      };

const DEFAULT_RUN_EXERCISE = "Running";

function readDate(raw: unknown): string | null {
    return typeof raw === "string" ? normalizeDateKey(raw) : null;
}

/** A run's exercise, or null for the default "Running". */
function readRunExerciseId(raw: unknown): number | null {
    return typeof raw === "number" && Number.isInteger(raw) ? raw : null;
}

function readId(raw: unknown): number | null {
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Reads the POST /api/workouts body into a command: either the command itself
 * (`kind` "sets" or "run") or one of the older modes ("strength", "menu",
 * "cardio"). Only checks what needs no database; sets are checked by
 * `logWorkout`, once each exercise's tracking type is known.
 */
export function parseLogWorkoutRequest(
    body: Record<string, unknown>,
): { ok: true; command: LogWorkoutCommand } | WriteFailure {
    if (body.kind === "sets" || body.kind === "run") {
        return parseCommandBody(body);
    }

    const { mode } = body;
    if (mode !== "strength" && mode !== "menu" && mode !== "cardio") {
        return invalid('Mode must be "menu", "strength", or "cardio"');
    }

    const date = readDate(body.date);
    if (!date) return invalid("A valid date (YYYY-MM-DD) is required");

    if (mode === "cardio") {
        const exerciseId = readRunExerciseId(body.exerciseId);
        return {
            ok: true,
            command: { kind: "run", date, exerciseId, run: body },
        };
    }

    if (mode === "strength") {
        const exerciseId = readId(body.exerciseId);
        if (!exerciseId) return invalid("Select an exercise");
        return {
            ok: true,
            command: {
                kind: "sets",
                date,
                entries: [{ exerciseId, sets: body.sets }],
            },
        };
    }

    return setsCommand(date, body.items);
}

/**
 * The command sent as is (what the Quick-Log screen builds). Mode bodies stay
 * accepted alongside it, since an installed PWA may still run older code.
 */
function parseCommandBody(
    body: Record<string, unknown>,
): { ok: true; command: LogWorkoutCommand } | WriteFailure {
    const date = readDate(body.date);
    if (!date) return invalid("A valid date (YYYY-MM-DD) is required");

    if (body.kind === "run") {
        const { run } = body;
        if (!run || typeof run !== "object" || Array.isArray(run)) {
            return invalid("Include the run to log");
        }
        const exerciseId = readRunExerciseId(body.exerciseId);
        return {
            ok: true,
            command: {
                kind: "run",
                date,
                exerciseId,
                run: run as Record<string, unknown>,
            },
        };
    }

    return setsCommand(date, body.entries);
}

function setsCommand(
    date: string,
    rawEntries: unknown,
): { ok: true; command: LogWorkoutCommand } | WriteFailure {
    const entries = readEntries(rawEntries);
    if (!Array.isArray(entries)) return entries;
    return { ok: true, command: { kind: "sets", date, entries } };
}

function readEntries(raw: unknown): SetsEntry[] | WriteFailure {
    if (!Array.isArray(raw) || raw.length === 0) {
        return invalid("Include at least one exercise to log");
    }
    const entries: SetsEntry[] = [];
    for (let i = 0; i < raw.length; i += 1) {
        const item: unknown = raw[i];
        if (!item || typeof item !== "object") {
            return invalid(`Exercise entry ${i + 1} is invalid`);
        }
        const { exerciseId: rawId, sets } = item as Record<string, unknown>;
        const exerciseId = readId(rawId);
        if (!exerciseId) {
            return invalid(`Exercise entry ${i + 1} has an invalid exercise`);
        }
        entries.push({ exerciseId, sets });
    }
    return entries;
}

/**
 * Logs a workout: every set it holds is written in one statement, so a
 * command is logged whole or not at all, and the stored rows come back
 * joined to their exercises in the order they were given.
 */
export async function logWorkout(
    db: AppDb,
    command: LogWorkoutCommand,
): Promise<WriteResult<{ sets: WorkoutSetWithExercise[] }>> {
    const date = normalizeDateKey(command.date);
    if (!date) return invalid("A valid date (YYYY-MM-DD) is required");

    const rows =
        command.kind === "run"
            ? await prepareRun(db, date, command)
            : await prepareSets(db, date, command.entries);
    if (!Array.isArray(rows)) return rows;

    const created = await createWorkoutSets(db, rows);
    const sets = await listWorkoutSetsByIds(
        db,
        created.map((row) => row.id),
    );
    return { ok: true, sets };
}

async function prepareSets(
    db: AppDb,
    date: string,
    entries: SetsEntry[],
): Promise<CreateWorkoutSetInput[] | WriteFailure> {
    if (entries.length === 0) {
        return invalid("Include at least one exercise to log");
    }
    const found = await getExercisesByIds(
        db,
        entries.map((entry) => entry.exerciseId),
    );

    const rows: CreateWorkoutSetInput[] = [];
    for (const entry of entries) {
        const exercise = found.get(entry.exerciseId);
        if (!exercise) return notFound("Exercise not found");
        if (exercise.trackingType === "cardio") {
            return invalid(
                `${exercise.name} is cardio — switch to Cardio mode to log runs`,
            );
        }
        const parsed = parseNewSets(exercise.trackingType, entry.sets);
        if (!parsed.ok) return invalid(`${exercise.name} — ${parsed.error}`);
        for (const set of parsed.sets) {
            rows.push({ date, exerciseId: exercise.id, ...set });
        }
    }
    return rows;
}

async function prepareRun(
    db: AppDb,
    date: string,
    command: Extract<LogWorkoutCommand, { kind: "run" }>,
): Promise<CreateWorkoutSetInput[] | WriteFailure> {
    const parsed = parseNewSet("cardio", command.run);
    if (!parsed.ok) return invalid(parsed.error);

    const exercise =
        command.exerciseId !== null
            ? await getExerciseById(db, command.exerciseId)
            : await defaultRunExercise(db);
    if (!exercise) return notFound("Exercise not found");
    if (exercise.trackingType !== "cardio") {
        return invalid(
            `${exercise.name} is not a cardio exercise — switch to Strength mode to log it`,
        );
    }
    return [{ date, exerciseId: exercise.id, ...parsed.set }];
}

/** "Running", created on first use (or by a request racing this one). */
async function defaultRunExercise(db: AppDb): Promise<ExerciseRow | null> {
    const existing = await getExerciseByName(db, DEFAULT_RUN_EXERCISE);
    if (existing) return existing;
    try {
        return await createExercise(db, {
            name: DEFAULT_RUN_EXERCISE,
            muscleGroup: null,
            trackingType: "cardio",
        });
    } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        return getExerciseByName(db, DEFAULT_RUN_EXERCISE);
    }
}

/**
 * Edits one logged set. The edit is checked against the whole set it would
 * produce (see Set shape in CONTEXT.md); a date, when given, must be valid.
 */
export async function editSet(
    db: AppDb,
    id: number,
    body: Record<string, unknown>,
): Promise<WriteResult<{ set: WorkoutSetWithExercise }>> {
    const existing = await getWorkoutSetById(db, id);
    if (!existing) return notFound("Workout set not found");

    let date: string | undefined;
    if (body.date !== undefined) {
        const normalized = readDate(body.date);
        if (!normalized) return invalid("Invalid date (expected YYYY-MM-DD)");
        date = normalized;
    }

    const shaped = applySetPatch(existing, body);
    if (!shaped.ok) return invalid(shaped.error);

    await updateWorkoutSet(db, id, { date, ...shaped.patch });
    const set = await getWorkoutSetById(db, id);
    if (!set) return notFound("Workout set not found");
    return { ok: true, set };
}

export async function deleteSet(
    db: AppDb,
    id: number,
): Promise<WriteResult<{ id: number }>> {
    const deleted = await deleteWorkoutSet(db, id);
    return deleted ? { ok: true, id } : notFound("Workout set not found");
}
