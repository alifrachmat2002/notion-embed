import { normalizeDateKey } from "@/lib/date";
import { RUN_TYPES, type RunType, type TrackingType } from "@/lib/workouts/domain";

const RUN_TYPE_SET = new Set<string>(RUN_TYPES);

export type ValidatedStrengthSet = {
    weightKg: number | null;
    reps: number | null;
    durationSec: number | null;
    notes: string | null;
};

export type ValidatedCardioRun = {
    date: string;
    distanceKm: number;
    durationSec: number;
    workoutType: RunType;
    notes: string | null;
};

function toFiniteNumber(value: unknown): number | null {
    if (value === null || value === undefined || value === "") return null;
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : null;
}

export function validateStrengthSets(
    trackingType: TrackingType,
    rawSets: unknown,
): { ok: true; sets: ValidatedStrengthSet[] } | { ok: false; error: string } {
    if (!Array.isArray(rawSets) || rawSets.length === 0) {
        return { ok: false, error: "At least one set is required" };
    }

    const validated: ValidatedStrengthSet[] = [];

    for (let i = 0; i < rawSets.length; i += 1) {
        const raw = rawSets[i] as Record<string, unknown> | null;
        if (!raw || typeof raw !== "object") {
            return { ok: false, error: `Set ${i + 1} is invalid` };
        }

        const notes =
            typeof raw.notes === "string" && raw.notes.trim()
                ? raw.notes.trim()
                : null;

        if (trackingType === "weighted") {
            const weightKg = toFiniteNumber(raw.weightKg);
            const reps = toFiniteNumber(raw.reps);
            if (weightKg === null || weightKg < 0) {
                return {
                    ok: false,
                    error: `Set ${i + 1}: weight (kg) must be 0 or greater`,
                };
            }
            if (reps === null || !Number.isInteger(reps) || reps <= 0) {
                return {
                    ok: false,
                    error: `Set ${i + 1}: reps must be a positive whole number`,
                };
            }
            validated.push({
                weightKg,
                reps,
                durationSec: null,
                notes,
            });
        } else if (trackingType === "bodyweight") {
            const reps = toFiniteNumber(raw.reps);
            if (reps === null || !Number.isInteger(reps) || reps <= 0) {
                return {
                    ok: false,
                    error: `Set ${i + 1}: reps must be a positive whole number`,
                };
            }
            validated.push({
                weightKg: null,
                reps,
                durationSec: null,
                notes,
            });
        } else if (trackingType === "timed") {
            const durationSec = toFiniteNumber(raw.durationSec);
            if (durationSec === null || durationSec <= 0) {
                return {
                    ok: false,
                    error: `Set ${i + 1}: hold duration (seconds) must be greater than 0`,
                };
            }
            validated.push({
                weightKg: null,
                reps: null,
                durationSec,
                notes,
            });
        } else {
            return {
                ok: false,
                error: "Selected exercise is cardio — switch to Cardio mode to log runs",
            };
        }
    }

    return { ok: true, sets: validated };
}

export function validateCardioRun(input: {
    date?: unknown;
    distanceKm?: unknown;
    durationSec?: unknown;
    durationMin?: unknown;
    runType?: unknown;
    notes?: unknown;
}): { ok: true; run: ValidatedCardioRun } | { ok: false; error: string } {
    const date =
        typeof input.date === "string" ? normalizeDateKey(input.date) : null;
    if (!date) {
        return { ok: false, error: "A valid date (YYYY-MM-DD) is required" };
    }

    const distanceKm = toFiniteNumber(input.distanceKm);
    if (distanceKm === null || distanceKm <= 0) {
        return { ok: false, error: "Distance (km) must be greater than 0" };
    }

    let durationSec: number | null = null;
    if (
        input.durationSec !== undefined &&
        input.durationSec !== null &&
        input.durationSec !== ""
    ) {
        const parsedSec = toFiniteNumber(input.durationSec);
        if (parsedSec === null || parsedSec <= 0) {
            return { ok: false, error: "Duration must be greater than 0" };
        }
        durationSec = Math.round(parsedSec);
    } else {
        const durationMin = toFiniteNumber(input.durationMin);
        if (durationMin === null || durationMin <= 0) {
            return { ok: false, error: "Duration must be greater than 0" };
        }
        durationSec = Math.round(durationMin * 60);
    }

    const runType =
        typeof input.runType === "string" && RUN_TYPE_SET.has(input.runType)
            ? (input.runType as RunType)
            : null;
    if (!runType) {
        return { ok: false, error: "Select a valid run type" };
    }

    const notes =
        typeof input.notes === "string" && input.notes.trim()
            ? input.notes.trim()
            : null;

    return {
        ok: true,
        run: {
            date,
            distanceKm,
            durationSec,
            workoutType: runType,
            notes,
        },
    };
}
