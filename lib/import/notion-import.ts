import { eq } from "drizzle-orm";
import type { AppDb } from "@/lib/db/client";
import {
    exercises,
    RUN_TYPES,
    workoutSets,
    type MuscleGroup,
    type RunType,
    type TrackingType,
} from "@/lib/db/schema";
import { normalizeDateKey } from "@/lib/date";
import { isCardioRecord } from "@/lib/is-cardio";
import type { WorkoutEntry } from "@/types/workout";

export type NotionWorkoutRecord = WorkoutEntry & {
    externalId: string;
};

export type NormalizedExercisePlan = {
    name: string;
    muscleGroup: MuscleGroup | null;
    trackingType: TrackingType;
};

export type NormalizedSetPlan = {
    externalId: string;
    date: string;
    exerciseName: string;
    workoutType: string | null;
    weightKg: number | null;
    reps: number | null;
    durationSec: number | null;
    distanceKm: number | null;
    notes: string | null;
};

export type ImportSummary = {
    totalRecords: number;
    skippedIncomplete: number;
    skippedInvalidDate: number;
    exercisesDiscovered: number;
    weightedSets: number;
    bodyweightSets: number;
    timedHolds: number;
    runs: number;
    anomalies: {
        mistaggedRuns: number;
        unmappedMuscles: Record<string, number>;
        missingExerciseNames: number;
    };
};

export type ImportPlan = {
    exercises: NormalizedExercisePlan[];
    sets: NormalizedSetPlan[];
    summary: ImportSummary;
};

export type ImportExecutionResult = {
    dryRun: boolean;
    summary: ImportSummary;
    exercisesInserted: number;
    setsInserted: number;
    setsAlreadyImported: number;
};

const SECONDS_MARKER = /\(\s*(\d+)\s*s\b/i;

const NOTION_MUSCLE_MAP: Record<string, MuscleGroup> = {
    chest: "chest",
    back: "back",
    shoulders: "shoulders",
    shoulder: "shoulders",
    biceps: "arms",
    triceps: "arms",
    arms: "arms",
    arm: "arms",
    core: "core",
    abs: "core",
    legs: "legs",
    leg: "legs",
};

const RUN_TYPE_SET = new Set<string>(RUN_TYPES);

export function mapNotionMuscle(raw: string | null): MuscleGroup | null {
    if (!raw) return null;
    const key = raw.trim().toLowerCase();
    return NOTION_MUSCLE_MAP[key] ?? null;
}

export function isTimedHoldRecord(record: WorkoutEntry): boolean {
    return (
        record.name.toLowerCase().includes("hold") ||
        SECONDS_MARKER.test(record.name)
    );
}

function extractHoldDurationSec(record: WorkoutEntry): number | null {
    if (record.reps !== null && record.reps > 0) {
        return record.reps;
    }
    if (record.durationMin !== null && record.durationMin > 0) {
        return Math.round(record.durationMin * 60);
    }
    const match = SECONDS_MARKER.exec(record.name);
    if (match) {
        return Number(match[1]);
    }
    return null;
}

function normalizeRunType(raw: string | null): RunType | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    return RUN_TYPE_SET.has(trimmed) ? (trimmed as RunType) : null;
}

/**
 * Pure normalization of Notion workout records into relational exercises and
 * workout sets, plus a structured summary for `--dry-run` reporting.
 */
export function planNotionImport(records: NotionWorkoutRecord[]): ImportPlan {
    const completedRecords: NotionWorkoutRecord[] = [];
    let skippedIncomplete = 0;
    let skippedInvalidDate = 0;

    for (const record of records) {
        if (!record.completed) {
            skippedIncomplete += 1;
            continue;
        }
        if (!normalizeDateKey(record.date)) {
            skippedInvalidDate += 1;
            continue;
        }
        completedRecords.push(record);
    }

    const isCardioByHistory = isCardioRecord(completedRecords);
    const isCardio = (r: NotionWorkoutRecord): boolean =>
        isCardioByHistory(r) || (r.distanceKm !== null && r.distanceKm > 0);

    // Track which strength exercise names have both hold and non-hold sets so
    // we don't mix incompatible tracking types under one exercise row.
    const exerciseHasHold = new Set<string>();
    const exerciseHasNonHold = new Set<string>();
    const exerciseHasWeight = new Set<string>();

    for (const r of completedRecords) {
        if (isCardio(r)) continue;
        const baseName = (r.exercise?.trim() || r.name.trim() || "Unnamed Exercise");
        if (isTimedHoldRecord(r)) {
            exerciseHasHold.add(baseName);
        } else {
            exerciseHasNonHold.add(baseName);
            if (r.weight !== null && r.weight > 0) {
                exerciseHasWeight.add(baseName);
            }
        }
    }

    const exerciseMap = new Map<string, NormalizedExercisePlan>();
    const sets: NormalizedSetPlan[] = [];

    const unmappedMuscles: Record<string, number> = {};
    let mistaggedRuns = 0;
    let missingExerciseNames = 0;
    let weightedSets = 0;
    let bodyweightSets = 0;
    let timedHolds = 0;
    let runs = 0;

    for (const r of completedRecords) {
        const date = normalizeDateKey(r.date)!;
        const cardio = isCardio(r);

        if (!r.exercise?.trim()) {
            missingExerciseNames += 1;
        }

        if (cardio) {
            if (r.activityType !== "Cardio") {
                mistaggedRuns += 1;
            }
            const exerciseName = r.exercise?.trim() || "Running";
            if (!exerciseMap.has(exerciseName)) {
                exerciseMap.set(exerciseName, {
                    name: exerciseName,
                    muscleGroup: null,
                    trackingType: "cardio",
                });
            }

            const durationSec =
                r.durationMin !== null && r.durationMin > 0
                    ? Math.round(r.durationMin * 60)
                    : null;

            sets.push({
                externalId: r.externalId,
                date,
                exerciseName,
                workoutType: normalizeRunType(r.workoutType),
                weightKg: null,
                reps: null,
                durationSec,
                distanceKm: r.distanceKm,
                notes: null,
            });
            runs += 1;
            continue;
        }

        const baseName = r.exercise?.trim() || r.name.trim() || "Unnamed Exercise";
        const hold = isTimedHoldRecord(r);
        const mixedHoldAndStandard =
            hold && exerciseHasNonHold.has(baseName);
        const exerciseName = mixedHoldAndStandard
            ? `${baseName} (Hold)`
            : baseName;

        const mappedMuscle = mapNotionMuscle(r.muscle);
        if (r.muscle && !mappedMuscle) {
            unmappedMuscles[r.muscle] = (unmappedMuscles[r.muscle] ?? 0) + 1;
        }

        const trackingType: TrackingType = hold
            ? "timed"
            : exerciseHasWeight.has(baseName)
              ? "weighted"
              : "bodyweight";

        const existingExercise = exerciseMap.get(exerciseName);
        if (!existingExercise) {
            exerciseMap.set(exerciseName, {
                name: exerciseName,
                muscleGroup: mappedMuscle,
                trackingType,
            });
        } else if (!existingExercise.muscleGroup && mappedMuscle) {
            existingExercise.muscleGroup = mappedMuscle;
        }

        if (hold) {
            sets.push({
                externalId: r.externalId,
                date,
                exerciseName,
                workoutType: r.workoutType,
                weightKg: r.weight !== null && r.weight > 0 ? r.weight : null,
                reps: null,
                durationSec: extractHoldDurationSec(r),
                distanceKm: null,
                notes: null,
            });
            timedHolds += 1;
        } else {
            sets.push({
                externalId: r.externalId,
                date,
                exerciseName,
                workoutType: r.workoutType,
                weightKg: trackingType === "weighted" ? r.weight : null,
                reps: r.reps,
                durationSec: null,
                distanceKm: null,
                notes: null,
            });
            if (trackingType === "weighted") {
                weightedSets += 1;
            } else {
                bodyweightSets += 1;
            }
        }
    }

    const exerciseList = [...exerciseMap.values()].sort((a, b) =>
        a.name.localeCompare(b.name),
    );

    return {
        exercises: exerciseList,
        sets,
        summary: {
            totalRecords: records.length,
            skippedIncomplete,
            skippedInvalidDate,
            exercisesDiscovered: exerciseList.length,
            weightedSets,
            bodyweightSets,
            timedHolds,
            runs,
            anomalies: {
                mistaggedRuns,
                unmappedMuscles,
                missingExerciseNames,
            },
        },
    };
}

/**
 * Executes a planned Notion import against SQLite/Turso idempotently.
 * When `dryRun` is true, no writes are performed.
 */
export async function executeNotionImport(
    db: AppDb,
    records: NotionWorkoutRecord[],
    options: { dryRun?: boolean } = {},
): Promise<ImportExecutionResult> {
    const dryRun = Boolean(options.dryRun);
    const plan = planNotionImport(records);

    if (dryRun) {
        return {
            dryRun: true,
            summary: plan.summary,
            exercisesInserted: 0,
            setsInserted: 0,
            setsAlreadyImported: 0,
        };
    }

    let exercisesInserted = 0;
    const exerciseIdByName = new Map<string, number>();

    for (const ex of plan.exercises) {
        const [existing] = await db
            .select()
            .from(exercises)
            .where(eq(exercises.name, ex.name))
            .limit(1);

        if (existing) {
            exerciseIdByName.set(ex.name, existing.id);
            continue;
        }

        const [inserted] = await db
            .insert(exercises)
            .values({
                name: ex.name,
                muscleGroup: ex.muscleGroup,
                trackingType: ex.trackingType,
            })
            .onConflictDoNothing({ target: exercises.name })
            .returning();

        if (inserted) {
            exerciseIdByName.set(ex.name, inserted.id);
            exercisesInserted += 1;
        } else {
            const [refetched] = await db
                .select()
                .from(exercises)
                .where(eq(exercises.name, ex.name))
                .limit(1);
            if (refetched) {
                exerciseIdByName.set(ex.name, refetched.id);
            }
        }
    }

    let setsInserted = 0;
    let setsAlreadyImported = 0;

    for (const set of plan.sets) {
        const exerciseId = exerciseIdByName.get(set.exerciseName);
        if (!exerciseId) continue;

        const inserted = await db
            .insert(workoutSets)
            .values({
                date: set.date,
                exerciseId,
                workoutType: set.workoutType,
                weightKg: set.weightKg,
                reps: set.reps,
                durationSec: set.durationSec,
                distanceKm: set.distanceKm,
                notes: set.notes,
                externalId: set.externalId,
            })
            .onConflictDoNothing({ target: workoutSets.externalId })
            .returning({ id: workoutSets.id });

        if (inserted.length > 0) {
            setsInserted += 1;
        } else {
            setsAlreadyImported += 1;
        }
    }

    return {
        dryRun: false,
        summary: plan.summary,
        exercisesInserted,
        setsInserted,
        setsAlreadyImported,
    };
}

export function formatImportReport(result: ImportExecutionResult): string {
    const { summary } = result;
    const lines = [
        result.dryRun
            ? "=== Notion Import Dry Run (no database writes) ==="
            : "=== Notion Import Complete ===",
        `Records scanned:        ${summary.totalRecords}`,
        `Skipped (incomplete):   ${summary.skippedIncomplete}`,
        `Skipped (invalid date): ${summary.skippedInvalidDate}`,
        `Exercises discovered:   ${summary.exercisesDiscovered}`,
        `  - Weighted sets:      ${summary.weightedSets}`,
        `  - Bodyweight sets:    ${summary.bodyweightSets}`,
        `  - Timed holds:        ${summary.timedHolds}`,
        `  - Cardio runs:        ${summary.runs}`,
    ];

    if (!result.dryRun) {
        lines.push(
            `DB exercises inserted:  ${result.exercisesInserted}`,
            `DB sets inserted:       ${result.setsInserted}`,
            `DB sets already synced: ${result.setsAlreadyImported}`,
        );
    }

    const unmappedEntries = Object.entries(summary.anomalies.unmappedMuscles);
    if (
        summary.anomalies.mistaggedRuns > 0 ||
        summary.anomalies.missingExerciseNames > 0 ||
        unmappedEntries.length > 0
    ) {
        lines.push("Anomalies:");
        if (summary.anomalies.mistaggedRuns > 0) {
            lines.push(
                `  - Mistagged runs normalized to cardio: ${summary.anomalies.mistaggedRuns}`,
            );
        }
        if (summary.anomalies.missingExerciseNames > 0) {
            lines.push(
                `  - Records missing Exercise select:     ${summary.anomalies.missingExerciseNames}`,
            );
        }
        if (unmappedEntries.length > 0) {
            lines.push(
                `  - Unmapped muscle labels:              ${unmappedEntries.map(([m, c]) => `${m} (${c})`).join(", ")}`,
            );
        }
    }

    return lines.join("\n");
}
