import { filterByDateRange } from "@/lib/filter-by-date-range";
import { MuscleRange } from "@/types/date-range";
import {
    HeatmapMuscle,
    MuscleHeatmapData,
    MuscleIntensity,
    MuscleLevel,
    MuscleVolume,
} from "@/types/muscle";
import { WorkoutEntry } from "@/types/workout";

/**
 * Everything the muscle heatmap renders, from one call.
 *
 * Intensity buckets are computed from weekly-average sets (`sets / (range / 7)`)
 * so 7D, 30D, and 90D Muscle ranges stay comparable without saturating on longer
 * windows.
 */
export function buildMuscleHeatmap(
    workouts: WorkoutEntry[],
    range: MuscleRange,
    now: Date = new Date(),
): MuscleHeatmapData {
    const volume = emptyVolume();
    const unmapped: Record<string, number> = {};

    for (const workout of filterByDateRange(workouts, range, now)) {
        if (!workout.completed) continue;
        if (!workout.muscle) continue;

        const group = MUSCLE_TO_HEATMAP[workout.muscle.trim().toLowerCase()];

        if (!group) {
            unmapped[workout.muscle] = (unmapped[workout.muscle] ?? 0) + 1;
            continue;
        }

        volume[group] += 1;
    }

    const weeks = range / 7;
    const weeklyAverage = emptyVolume();
    const intensity = {} as MuscleIntensity;

    for (const [muscle, sets] of Object.entries(volume) as [
        HeatmapMuscle,
        number,
    ][]) {
        const perWeek = sets / weeks;
        weeklyAverage[muscle] = Math.round(perWeek * 10) / 10;
        intensity[muscle] = levelFromWeeklyAverage(sets, perWeek);
    }

    return { volume, weeklyAverage, intensity, rangeDays: range, unmapped };
}

/**
 * Case-insensitive mapping from stored muscle labels (both relational DB
 * `MuscleGroup` values and legacy Notion labels) into the six body-map groups.
 */
const MUSCLE_TO_HEATMAP: Partial<Record<string, HeatmapMuscle>> = {
    chest: "chest",
    back: "back",
    shoulders: "shoulders",
    biceps: "arms",
    triceps: "arms",
    arms: "arms",
    core: "core",
    legs: "legs",
};

function emptyVolume(): MuscleVolume {
    return { chest: 0, back: 0, shoulders: 0, arms: 0, core: 0, legs: 0 };
}

function levelFromWeeklyAverage(
    totalSets: number,
    setsPerWeek: number,
): MuscleLevel {
    if (totalSets <= 0) return 0;
    if (setsPerWeek >= 15) return 4;
    if (setsPerWeek >= 10) return 3;
    if (setsPerWeek >= 5) return 2;
    return 1;
}
