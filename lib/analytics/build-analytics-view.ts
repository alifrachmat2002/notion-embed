import { filterByDateRange } from "@/lib/filter-by-date-range";
import { isCardioRecord } from "@/lib/is-cardio";
import { normalizeDate, orderByDate, round, sum } from "@/lib/series";
import { workoutsToCalendarData } from "@/lib/transform";
import { WorkoutEntry } from "@/types/workout";
import {
    AnalyticsOptions,
    AnalyticsSet,
    AnalyticsView,
    DurationPoint,
    Exclusions,
    ExerciseKind,
    ExerciseOption,
    RepPoint,
    UnchartableReason,
    VolumePoint,
    WeightPoint,
} from "./types";

type TimedSet = {
    date: string;
    durationSec: number;
};

/**
 * Everything the analytics dashboard renders, from one call.
 *
 * This is the module's only export by design: the hygiene rules, session
 * grouping and per-chart aggregation below are decisions about what the numbers
 * mean, and pinning them behind a single view model keeps them testable without
 * freezing how this file is organised.
 */
export function buildAnalyticsView(
    workouts: WorkoutEntry[],
    { exercise, range, year, now = new Date() }: AnalyticsOptions,
): AnalyticsView {
    const strength = workouts.filter(isStrengthRecord(isCardioRecord(workouts)));

    const exercises = listExercises(strength);
    const selected = resolveSelection(exercise, exercises);
    const calendarYear = year ?? now.getFullYear();

    if (!selected) {
        return emptyView(exercises, calendarYear);
    }

    const kind = exercises.find((option) => option.name === selected)!.kind;

    // Attendance: every set of this exercise in the period, however incomplete.
    const attended = filterByDateRange(strength, range, now).filter(
        (workout) => workout.exercise === selected,
    );
    const sessionDates = unique(attended.map((w) => normalizeDate(w.date)));
    const calendar = workoutsToCalendarData(
        strength.filter((workout) => workout.exercise === selected),
        calendarYear,
    );

    if (kind === "timed") {
        const timedSets = attended
            .map(toTimedSet)
            .filter((set): set is TimedSet => set !== null);
        const series = durationSeries(timedSets);

        return {
            exercises,
            selected,
            kind,
            stats: {
                sessions: sessionDates.length,
                sets: attended.length,
                volume: 0,
                maxWeight: 0,
                maxDurationSec:
                    max(timedSets.map((s) => s.durationSec)) ?? 0,
                totalDurationSec: sum(timedSets.map((s) => s.durationSec)),
            },
            exclusions: { holds: 0, missingReps: 0, tutOnly: 0 },
            weightSeries: [],
            repSeries: [],
            volumeSeries: [],
            durationSeries: series,
            tracksTut: false,
            calendar,
            calendarYear,
            unchartable: timedSets.length > 0 ? null : "none-in-period",
        };
    }

    const usable = attended.filter(isUsable).map(toAnalyticsSet);
    const exclusions = countExclusions(attended);
    const tutSets = attended
        .map(toTutSet)
        .filter((set): set is TimedSet => set !== null);
    const tracksTut = strength.some(
        (workout) =>
            workout.exercise === selected && toTutSet(workout) !== null,
    );

    return {
        exercises,
        selected,
        kind,
        stats: {
            sessions: sessionDates.length,
            sets: attended.length,
            volume: sum(usable.map((set) => setVolume(set, kind))),
            maxWeight: max(usable.map((set) => set.weight)) ?? 0,
            maxDurationSec: 0,
            totalDurationSec: 0,
        },
        exclusions,
        weightSeries: kind === "bodyweight" ? [] : weightSeries(usable),
        repSeries: repSeries(usable),
        volumeSeries: volumeSeries(usable, kind),
        durationSeries: durationSeries(tutSets),
        tracksTut,
        calendar,
        calendarYear,
        unchartable: diagnose(usable.length, attended.length, exclusions),
    };
}

function diagnose(
    usable: number,
    attended: number,
    exclusions: Exclusions,
): UnchartableReason | null {
    if (usable > 0) return null;
    if (attended === 0) return "none-in-period";

    const { holds, missingReps, tutOnly } = exclusions;
    if (tutOnly > 0 && tutOnly >= holds && tutOnly >= missingReps) {
        return "tut-only";
    }
    return holds >= missingReps ? "all-holds" : "no-reps";
}

function isStrengthRecord(isCardio: (workout: WorkoutEntry) => boolean) {
    return (workout: WorkoutEntry): boolean =>
        workout.completed &&
        Boolean(workout.date) &&
        workout.activityType === "Strength" &&
        !isCardio(workout);
}

const SECONDS_MARKER = /\(\s*\d+\s*s\b/i;

function isLegacyHold(workout: WorkoutEntry): boolean {
    if (workout.trackingType === "timed") return false;
    return (
        workout.name.toLowerCase().includes("hold") ||
        SECONDS_MARKER.test(workout.name)
    );
}

function hasReps(workout: WorkoutEntry): boolean {
    return workout.reps !== null && workout.reps > 0;
}

function extractDurationSec(workout: WorkoutEntry): number | null {
    if (
        workout.durationSec !== undefined &&
        workout.durationSec !== null &&
        workout.durationSec > 0
    ) {
        return Math.round(workout.durationSec);
    }
    if (workout.durationMin !== null && workout.durationMin > 0) {
        return Math.round(workout.durationMin * 60);
    }
    return null;
}

function toTimedSet(workout: WorkoutEntry): TimedSet | null {
    const durationSec = extractDurationSec(workout);
    if (durationSec === null) return null;
    return {
        date: normalizeDate(workout.date),
        durationSec,
    };
}

/**
 * A strength set's time under tension: the seconds a weighted or bodyweight
 * set carries, alongside its reps or in place of them. Never a timed hold's
 * duration, and never a legacy hold, whose seconds sit in reps.
 */
function toTutSet(workout: WorkoutEntry): TimedSet | null {
    if (workout.trackingType === "timed" || isLegacyHold(workout)) return null;
    const durationSec = workout.durationSec;
    if (durationSec === undefined || durationSec === null || durationSec <= 0) {
        return null;
    }
    return { date: normalizeDate(workout.date), durationSec };
}

function isUsable(workout: WorkoutEntry): boolean {
    return (
        Boolean(workout.exercise) &&
        !isLegacyHold(workout) &&
        hasReps(workout)
    );
}

function toAnalyticsSet(workout: WorkoutEntry): AnalyticsSet {
    return {
        date: normalizeDate(workout.date),
        exercise: workout.exercise!,
        weight: workout.weight ?? 0,
        reps: workout.reps!,
    };
}

function countExclusions(attended: WorkoutEntry[]): Exclusions {
    const holds = attended.filter(isLegacyHold);

    const withoutReps = attended.filter(
        (w) => !isLegacyHold(w) && !hasReps(w),
    );
    const tutOnly = withoutReps.filter((w) => toTutSet(w) !== null).length;

    return {
        holds: holds.length,
        missingReps: withoutReps.length - tutOnly,
        tutOnly,
    };
}

function listExercises(strength: WorkoutEntry[]): ExerciseOption[] {
    const byName = new Map<string, WorkoutEntry[]>();

    for (const workout of strength) {
        if (!workout.exercise) continue;

        const existing = byName.get(workout.exercise);

        if (existing) existing.push(workout);
        else byName.set(workout.exercise, [workout]);
    }

    return [...byName]
        .map(([name, sets]) => {
            const kind = classify(sets);
            const usableSets =
                kind === "timed"
                    ? sets.filter((s) => extractDurationSec(s) !== null).length
                    : sets.filter((s) => isUsable(s) || toTutSet(s) !== null)
                          .length;
            return {
                name,
                kind,
                setCount: sets.length,
                usableSets,
            };
        })
        .sort(
            (a, b) =>
                b.setCount - a.setCount || a.name.localeCompare(b.name),
        );
}

function classify(sets: WorkoutEntry[]): ExerciseKind {
    if (sets.some((set) => set.trackingType === "timed")) {
        return "timed";
    }
    if (sets.some((set) => set.trackingType === "bodyweight")) {
        return "bodyweight";
    }
    const loaded = sets.some((set) => set.weight !== null && set.weight > 0);
    return loaded ? "weighted" : "bodyweight";
}

function resolveSelection(
    requested: string | null,
    exercises: ExerciseOption[],
): string | null {
    if (requested && exercises.some((option) => option.name === requested)) {
        return requested;
    }

    const chartable = exercises.find((option) => option.usableSets > 0);

    return (chartable ?? exercises[0])?.name ?? null;
}

function bySession<T extends { date: string }>(sets: T[]): Map<string, T[]> {
    const sessions = new Map<string, T[]>();

    for (const set of sets) {
        const existing = sessions.get(set.date);

        if (existing) existing.push(set);
        else sessions.set(set.date, [set]);
    }

    return sessions;
}

function durationSeries(sets: TimedSet[]): DurationPoint[] {
    return orderByDate(
        [...bySession(sets)].map(([date, session]) => ({
            date,
            maxDurationSec: max(session.map((s) => s.durationSec)) ?? 0,
            totalDurationSec: sum(session.map((s) => s.durationSec)),
        })),
    );
}

function weightSeries(sets: AnalyticsSet[]): WeightPoint[] {
    return orderByDate(
        [...bySession(sets)].map(([date, session]) => ({
            date,
            maxWeight: max(session.map((set) => set.weight)) ?? 0,
            strengthIndex: round(max(session.map(strengthIndex)) ?? 0),
        })),
    );
}

function strengthIndex(set: AnalyticsSet): number {
    return set.weight * (1 + set.reps / 30);
}

function repSeries(sets: AnalyticsSet[]): RepPoint[] {
    const marks = new Map<string, RepPoint>();

    for (const set of sets) {
        const key = `${set.date}|${set.weight}|${set.reps}`;
        const existing = marks.get(key);

        if (existing) existing.setCount += 1;
        else
            marks.set(key, {
                date: set.date,
                weight: set.weight,
                reps: set.reps,
                setCount: 1,
            });
    }

    return orderByDate([...marks.values()]);
}

function volumeSeries(sets: AnalyticsSet[], kind: ExerciseKind): VolumePoint[] {
    return orderByDate(
        [...bySession(sets)].map(([date, session]) => ({
            date,
            volume: sum(session.map((set) => setVolume(set, kind))),
        })),
    );
}

function setVolume(set: AnalyticsSet, kind: ExerciseKind): number {
    return kind === "bodyweight" ? set.reps : set.weight * set.reps;
}

function emptyView(
    exercises: ExerciseOption[],
    calendarYear: number,
): AnalyticsView {
    return {
        exercises,
        selected: null,
        kind: "weighted",
        stats: {
            sessions: 0,
            sets: 0,
            volume: 0,
            maxWeight: 0,
            maxDurationSec: 0,
            totalDurationSec: 0,
        },
        exclusions: { missingReps: 0, holds: 0, tutOnly: 0 },
        weightSeries: [],
        repSeries: [],
        volumeSeries: [],
        durationSeries: [],
        tracksTut: false,
        calendar: workoutsToCalendarData([], calendarYear),
        calendarYear,
        unchartable: "none-in-period",
    };
}

function unique(values: string[]): string[] {
    return [...new Set(values)];
}

function max(values: number[]): number | null {
    return values.length ? Math.max(...values) : null;
}
