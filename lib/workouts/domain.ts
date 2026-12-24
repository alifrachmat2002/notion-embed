/**
 * The workout log's closed vocabularies, as plain values with no database or
 * runtime imports, so server routes, the schema and client components all read
 * the same lists. See CONTEXT.md for what each term means.
 */

/** How an exercise records effort. See "Tracking type" and "Set shape". */
export const TRACKING_TYPES = [
    "weighted",
    "bodyweight",
    "timed",
    "cardio",
] as const;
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

/**
 * The run types the log can tag, in the order a reader compares them: easy,
 * then the two hard sessions, then the long one. Deliberately not alphabetical
 * and not ordered by what the period contains — see `toPaceSeries`.
 *
 * These are the four cardio values of Notion's `Workout Type` select. The other
 * three ("Upper Body", "Lower Body", "Full Body") tag strength work; a run
 * carrying one is a mis-entry, which `runTypeLabel` handles.
 */
export const RUN_TYPES = [
    "Easy Run",
    "Tempo Run",
    "Interval",
    "Long Run",
] as const;
export type RunType = (typeof RUN_TYPES)[number];

const TRACKING_TYPE_SET = new Set<string>(TRACKING_TYPES);
const MUSCLE_GROUP_SET = new Set<string>(MUSCLE_GROUPS);
const RUN_TYPE_SET = new Set<string>(RUN_TYPES);

export function isTrackingType(value: unknown): value is TrackingType {
    return typeof value === "string" && TRACKING_TYPE_SET.has(value);
}

export function isMuscleGroup(value: unknown): value is MuscleGroup {
    return typeof value === "string" && MUSCLE_GROUP_SET.has(value);
}

export function isRunType(value: unknown): value is RunType {
    return typeof value === "string" && RUN_TYPE_SET.has(value);
}
