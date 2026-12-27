import type { MuscleGroup, TrackingType } from "@/lib/workouts/domain";
import type { WorkoutEntry } from "@/types/workout";

export type WorkoutSetProjectionInput = {
    date: string;
    exerciseName: string;
    muscleGroup: MuscleGroup | null;
    trackingType: TrackingType;
    weightKg: number | null;
    reps: number | null;
    durationSec: number | null;
    distanceKm: number | null;
    workoutType: string | null;
};

/**
 * Projects a joined relational workout set into the pure `WorkoutEntry` shape
 * consumed by the consistency calendar, muscle heatmap, strength analytics,
 * and cardio analytics view builders.
 *
 * Kept in its own module with zero database runtime imports so both Server
 * Components and client providers can use it safely.
 */
export function toWorkoutEntry(row: WorkoutSetProjectionInput): WorkoutEntry {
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
