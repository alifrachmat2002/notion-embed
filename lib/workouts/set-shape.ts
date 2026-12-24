import { isRunType, type TrackingType } from "@/lib/workouts/domain";

/**
 * Set shape: which fields a set must and must not carry, given its
 * exercise's tracking type (see CONTEXT.md). Pure, with no database imports,
 * so routes and client components share one copy of the rule.
 */

export type SetValues = {
    weightKg: number | null;
    reps: number | null;
    durationSec: number | null;
    distanceKm: number | null;
    workoutType: string | null;
    notes: string | null;
};

export type NewSetResult =
    | { ok: true; set: SetValues }
    | { ok: false; error: string };

function toFiniteNumber(value: unknown): number | null {
    if (value === null || value === undefined || value === "") return null;
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : null;
}

function toNotes(value: unknown): string | null {
    return typeof value === "string" && value.trim() ? value.trim() : null;
}

type Measure = "weightKg" | "reps" | "durationSec" | "distanceKm";

const REPS_ERROR = "Reps must be a positive whole number";
const isWholeReps = (n: number | null) =>
    n !== null && Number.isInteger(n) && n > 0;

/** The measures each tracking type records; every other measure is null. */
const MEASURES: Record<TrackingType, readonly Measure[]> = {
    weighted: ["weightKg", "reps"],
    bodyweight: ["reps"],
    timed: ["durationSec"],
    cardio: ["distanceKm", "durationSec"],
};

function readMeasures(
    trackingType: TrackingType,
    input: Record<string, unknown>,
): Pick<SetValues, Measure> {
    const measures: Pick<SetValues, Measure> = {
        weightKg: null,
        reps: null,
        durationSec: null,
        distanceKm: null,
    };
    for (const field of MEASURES[trackingType]) {
        measures[field] = toFiniteNumber(input[field]);
    }
    if (trackingType === "cardio") {
        if (measures.durationSec === null) {
            const minutes = toFiniteNumber(input.durationMin);
            measures.durationSec = minutes === null ? null : minutes * 60;
        }
        if (measures.durationSec !== null) {
            measures.durationSec = Math.round(measures.durationSec);
        }
    }
    return measures;
}

const isPositive = (n: number | null) => n !== null && n > 0;

/**
 * Each measure a tracking type records, with the rule its value must meet
 * and the message shown when it doesn't. Order sets which error wins.
 */
const RULES: Record<
    TrackingType,
    readonly { field: Measure; valid: (n: number | null) => boolean; error: string }[]
> = {
    weighted: [
        {
            field: "weightKg",
            valid: (n) => n !== null && n >= 0,
            error: "Weight (kg) must be 0 or greater",
        },
        { field: "reps", valid: isWholeReps, error: REPS_ERROR },
    ],
    bodyweight: [{ field: "reps", valid: isWholeReps, error: REPS_ERROR }],
    timed: [
        {
            field: "durationSec",
            valid: isPositive,
            error: "Hold duration (seconds) must be greater than 0",
        },
    ],
    cardio: [
        {
            field: "distanceKm",
            valid: isPositive,
            error: "Distance (km) must be greater than 0",
        },
        {
            field: "durationSec",
            valid: isPositive,
            error: "Duration must be greater than 0",
        },
    ],
};

/** The first rule the measures break for this tracking type, if any. */
function shapeError(
    trackingType: TrackingType,
    measures: Pick<SetValues, Measure>,
): string | null {
    const broken = RULES[trackingType].find(
        (rule) => !rule.valid(measures[rule.field]),
    );
    return broken ? broken.error : null;
}

export function parseNewSet(
    trackingType: TrackingType,
    raw: unknown,
): NewSetResult {
    const input = (raw ?? {}) as Record<string, unknown>;
    const measures = readMeasures(trackingType, input);
    const error = shapeError(trackingType, measures);
    if (error) return { ok: false, error };

    let workoutType: string | null = null;
    if (trackingType === "cardio") {
        if (!isRunType(input.runType)) {
            return { ok: false, error: "Select a valid run type" };
        }
        workoutType = input.runType;
    }

    return {
        ok: true,
        set: { ...measures, workoutType, notes: toNotes(input.notes) },
    };
}

/**
 * The sets of one strength or menu log for a single exercise. Runs are
 * logged one at a time through `parseNewSet`, so a cardio exercise here is
 * the wrong mode rather than a bad set.
 */
export function parseNewSets(
    trackingType: TrackingType,
    rawSets: unknown,
): { ok: true; sets: SetValues[] } | { ok: false; error: string } {
    if (trackingType === "cardio") {
        return {
            ok: false,
            error: "Selected exercise is cardio — switch to Cardio mode to log runs",
        };
    }
    if (!Array.isArray(rawSets) || rawSets.length === 0) {
        return { ok: false, error: "At least one set is required" };
    }

    const sets: SetValues[] = [];
    for (let i = 0; i < rawSets.length; i += 1) {
        const raw: unknown = rawSets[i];
        if (!raw || typeof raw !== "object") {
            return { ok: false, error: `Set ${i + 1} is invalid` };
        }
        const result = parseNewSet(trackingType, raw);
        if (!result.ok) {
            return { ok: false, error: `Set ${i + 1}: ${result.error}` };
        }
        sets.push(result.set);
    }
    return { ok: true, sets };
}
