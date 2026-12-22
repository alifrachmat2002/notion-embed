import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const TRACKING_TYPES = ["weighted", "bodyweight", "timed", "cardio"] as const;
export type TrackingType = (typeof TRACKING_TYPES)[number];

export const MUSCLE_GROUPS = [
    "chest",
    "back",
    "shoulders",
    "arms",
    "core",
    "legs",
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const RUN_TYPES = [
    "Easy Run",
    "Tempo Run",
    "Interval",
    "Long Run",
] as const;
export type RunType = (typeof RUN_TYPES)[number];

export const exercises = sqliteTable("exercises", {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull().unique(),
    muscleGroup: text("muscle_group").$type<MuscleGroup | null>(),
    trackingType: text("tracking_type").$type<TrackingType>().notNull(),
    createdAt: text("created_at")
        .notNull()
        .default(sql`(datetime('now'))`),
});

export const workoutSets = sqliteTable(
    "workout_sets",
    {
        id: integer("id").primaryKey({ autoIncrement: true }),
        date: text("date").notNull(),
        exerciseId: integer("exercise_id")
            .notNull()
            .references(() => exercises.id, { onDelete: "restrict" }),
        workoutType: text("workout_type"),
        weightKg: real("weight_kg"),
        reps: integer("reps"),
        durationSec: real("duration_sec"),
        distanceKm: real("distance_km"),
        notes: text("notes"),
        externalId: text("external_id").unique(),
        createdAt: text("created_at")
            .notNull()
            .default(sql`(datetime('now'))`),
    },
    (table) => [
        index("idx_workout_sets_date").on(table.date),
        index("idx_workout_sets_exercise_id").on(table.exerciseId),
    ],
);

export type ExerciseRow = typeof exercises.$inferSelect;
export type NewExerciseRow = typeof exercises.$inferInsert;
export type WorkoutSetRow = typeof workoutSets.$inferSelect;
export type NewWorkoutSetRow = typeof workoutSets.$inferInsert;
