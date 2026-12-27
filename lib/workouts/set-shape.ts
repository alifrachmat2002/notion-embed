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

type Rejected = { ok: false; error: string };

function toFiniteNumber(value: unknown): number | null {
    if (value === null || value === undefined || value === "") return null;
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : null;
}

function toNotes(value: unknown): string | null {
    return typeof value === "string" && value.trim() ? value.trim() : null;
}

export type Measure = "weightKg" | "reps" | "durationSec" | "distanceKm";

const REPS_ERROR = "Reps must be a positive whole number";
const TUT_ERROR = "Time under tension (seconds) must be greater than 0";
const isWholeReps = (n: number | null) =>
    n !== null && Number.isInteger(n) && n > 0;

const isPositive = (n: number | null) => n !== null && n > 0;

/** An optional measure: empty, or meeting the rule. */
const orEmpty =
    (valid: (n: number | null) => boolean) => (n: number | null) =>
        n === null || valid(n);

type Rule = {
    field: Measure;
    valid: (n: number | null) => boolean;
    error: string;
};

/**
 * The measures each tracking type records (every other measure stays null),
 * with the rule each value must meet and the message shown when it doesn't.
 * Order is display order, and sets which error wins.
 *
 * A strength set (weighted or bodyweight) may count its effort in reps, in
 * time under tension, or in both, so each of the two is optional on its own;
 * `EFFORT` asks for at least one of them.
 */
const RULES: Record<TrackingType, readonly Rule[]> = {
    weighted: [
        {
            field: "weightKg",
            valid: (n) => n !== null && n >= 0,
            error: "Weight (kg) must be 0 or greater",
        },
        { field: "reps", valid: orEmpty(isWholeReps), error: REPS_ERROR },
        { field: "durationSec", valid: orEmpty(isPositive), error: TUT_ERROR },
    ],
    bodyweight: [
        { field: "reps", valid: orEmpty(isWholeReps), error: REPS_ERROR },
        { field: "durationSec", valid: orEmpty(isPositive), error: TUT_ERROR },
    ],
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

/** Measures of which a set must carry at least one, per tracking type. */
const EFFORT: Partial<
    Record<TrackingType, { fields: readonly Measure[]; error: string }>
> = {
    weighted: {
        fields: ["reps", "durationSec"],
        error: "Enter reps, time under tension (seconds), or both",
    },
    bodyweight: {
        fields: ["reps", "durationSec"],
        error: "Enter reps, time under tension (seconds), or both",
    },
};

function hasEffort(
    trackingType: TrackingType,
    measures: Pick<SetValues, Measure>,
): boolean {
    const effort = EFFORT[trackingType];
    return !effort || effort.fields.some((field) => measures[field] !== null);
}

/** The measures a set of this tracking type records, in display order. */
export function measuresOf(trackingType: TrackingType): readonly Measure[] {
    return RULES[trackingType].map((rule) => rule.field);
}

/** Runs store whole seconds, whether logged or edited. */
function normalizeMeasure(
    trackingType: TrackingType,
    field: Measure,
    value: number | null,
): number | null {
    return trackingType === "cardio" &&
        field === "durationSec" &&
        value !== null
        ? Math.round(value)
        : value;
}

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
    for (const field of measuresOf(trackingType)) {
        let value = toFiniteNumber(input[field]);
        // New runs may give their duration in minutes instead.
        if (
            trackingType === "cardio" &&
            field === "durationSec" &&
            value === null
        ) {
            const minutes = toFiniteNumber(input.durationMin);
            value = minutes === null ? null : minutes * 60;
        }
        measures[field] = normalizeMeasure(trackingType, field, value);
    }
    return measures;
}

/** The first rule the measures break for this tracking type, if any. */
function shapeError(
    trackingType: TrackingType,
    measures: Pick<SetValues, Measure>,
): string | null {
    const broken = RULES[trackingType].find(
        (rule) => !rule.valid(measures[rule.field]),
    );
    if (broken) return broken.error;
    if (!hasEffort(trackingType, measures)) {
        return EFFORT[trackingType]!.error;
    }
    return null;
}

/**
 * One new set, from a request body: the measures its tracking type records
 * (any others are dropped) plus notes, and for a run its run type. A run may
 * give `durationMin` in place of `durationSec`, and its run type as `runType`.
 */
export function parseNewSet(
    trackingType: TrackingType,
    raw: unknown,
): { ok: true; set: SetValues } | Rejected {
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
): { ok: true; sets: SetValues[] } | Rejected {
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

/** A stored set, as far as its shape goes. */
export type ExistingSet = SetValues & { trackingType: TrackingType };

/** Why a patch may not set a measure its tracking type doesn't record. */
const NOT_RECORDED: Record<Measure, string> = {
    weightKg: "Weight does not apply",
    reps: "Reps do not apply",
    durationSec: "Duration does not apply",
    distanceKm: "Distance does not apply",
};

function toPatchNumber(value: unknown): number | null {
    if (value === null || value === "") return null;
    return toFiniteNumber(value) ?? Number.NaN;
}

/**
 * Checks an edit against the set it would produce, not field by field: the
 * patch is merged over the stored set and the result must still have the
 * shape its tracking type requires, except for a measure the stored set was
 * already missing and the edit leaves as it was. A patch may not introduce a measure the
 * tracking type doesn't record. Measures already stored outside the shape
 * (from the Notion import) are left as they are. A run may drop its run type
 * and become an unspecified run; a new run may not start as one.
 *
 * Returns only the fields the patch touched, normalized for storage.
 */
export function applySetPatch(
    existing: ExistingSet,
    rawPatch: Record<string, unknown>,
): { ok: true; patch: Partial<SetValues> } | Rejected {
    const { trackingType } = existing;
    const recorded = new Set<Measure>(measuresOf(trackingType));
    const patch: Partial<SetValues> = {};

    for (const field of Object.keys(NOT_RECORDED) as Measure[]) {
        if (rawPatch[field] === undefined) continue;
        const value = toPatchNumber(rawPatch[field]);
        if (!recorded.has(field)) {
            if (value === null) continue;
            return {
                ok: false,
                error: `${NOT_RECORDED[field]} to a ${trackingType} set`,
            };
        }
        patch[field] = normalizeMeasure(trackingType, field, value);
    }

    // A measure the stored set was already missing (or holding badly, from
    // the Notion import) is only checked once the edit changes it, so old
    // incomplete sets stay editable. Every measure that was whole must stay
    // whole, and every measure the edit changes must be valid.
    const merged = { ...existing, ...patch };
    const broken = RULES[trackingType].find(
        (rule) =>
            !rule.valid(merged[rule.field]) &&
            (rule.valid(existing[rule.field]) ||
                merged[rule.field] !== existing[rule.field]),
    );
    if (broken) return { ok: false, error: broken.error };

    // Same leniency for a strength set's effort: one with neither reps nor
    // time under tension stays editable until the edit fills one in, but a
    // set that had one may not lose both.
    if (!hasEffort(trackingType, merged) && hasEffort(trackingType, existing)) {
        return { ok: false, error: EFFORT[trackingType]!.error };
    }

    const workoutType = rawPatch.workoutType;
    if (workoutType !== undefined) {
        if (workoutType === null || workoutType === "") {
            patch.workoutType = null;
        } else if (typeof workoutType !== "string") {
            return { ok: false, error: "Invalid workoutType" };
        } else if (trackingType === "cardio" && !isRunType(workoutType)) {
            return { ok: false, error: "Invalid run type" };
        } else {
            patch.workoutType = workoutType.trim();
        }
    }

    if (rawPatch.notes !== undefined) {
        patch.notes = toNotes(rawPatch.notes);
    }

    return { ok: true, patch };
}

function formatDuration(seconds: number): string {
    const totalSec = Math.round(seconds);
    if (totalSec < 60) return `${totalSec}s`;
    const mins = Math.floor(totalSec / 60);
    const remSec = totalSec % 60;
    return remSec === 0 ? `${mins}m` : `${mins}m ${remSec}s`;
}

const formatKg = (kg: number) => `${Number(kg.toFixed(1))} kg`;

/**
 * One line for a logged set, reading only the measures its tracking type
 * records ("60 kg × 8", "60 kg × 8 · 40s TUT", "45s hold", "5.2 km · 25m"). Falls back to the
 * tracking type's name when the set is missing what it should carry.
 */
export function summarizeSet(
    set: Pick<ExistingSet, "trackingType" | Measure>,
): string {
    switch (set.trackingType) {
        case "cardio": {
            const parts: string[] = [];
            if (set.distanceKm !== null) {
                parts.push(`${Number(set.distanceKm.toFixed(2))} km`);
            }
            if (set.durationSec !== null) {
                parts.push(formatDuration(set.durationSec));
            }
            return parts.join(" · ") || "Cardio";
        }
        case "timed":
            return set.durationSec !== null
                ? `${formatDuration(set.durationSec)} hold`
                : "Timed hold";
        case "bodyweight":
            return withTut(
                set.reps !== null ? `${set.reps} reps` : null,
                set.durationSec,
            ) ?? "Bodyweight";
        case "weighted": {
            let base: string | null = null;
            if (set.weightKg !== null && set.reps !== null) {
                base = `${formatKg(set.weightKg)} × ${set.reps}`;
            } else if (set.reps !== null) base = `${set.reps} reps`;
            else if (set.weightKg !== null) base = formatKg(set.weightKg);
            return withTut(base, set.durationSec) ?? "Set";
        }
    }
}

/** A strength set's time under tension after its kg and reps, if it has one. */
function withTut(base: string | null, durationSec: number | null) {
    if (durationSec === null) return base;
    const tut = `${formatDuration(durationSec)} TUT`;
    return base ? `${base} · ${tut}` : tut;
}
