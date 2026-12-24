"use client";

import type { WorkoutSetWithExercise } from "@/lib/db/repository";
import { summarizeSet } from "@/lib/workouts/set-shape";

export function formatDateHeading(dateStr: string): string {
    const [year, month, day] = dateStr.split("-").map(Number);
    if (!year || !month || !day) return dateStr;
    const d = new Date(year, month - 1, day);
    return d.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

export function WorkoutSetList({
    sets,
    onSelectSet,
}: {
    sets: WorkoutSetWithExercise[];
    onSelectSet?: (set: WorkoutSetWithExercise) => void;
}) {
    const interactive = Boolean(onSelectSet);

    return (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background/40">
            {sets.map((set) => {
                const content = (
                    <div className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left">
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-medium text-strong">
                                    {set.exerciseName}
                                </span>
                                {set.muscleGroup ? (
                                    <span className="rounded-full bg-soft-wash px-2 py-0.5 text-[11px] font-medium capitalize text-muted">
                                        {set.muscleGroup}
                                    </span>
                                ) : null}
                                {set.workoutType ? (
                                    <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                                        {set.workoutType}
                                    </span>
                                ) : null}
                            </div>
                            {set.notes ? (
                                <p className="mt-0.5 truncate text-xs text-muted">
                                    {set.notes}
                                </p>
                            ) : null}
                        </div>

                        <div className="shrink-0 text-right text-sm font-medium text-strong tabular-nums">
                            {summarizeSet(set)}
                        </div>
                    </div>
                );

                return (
                    <li key={set.id}>
                        {interactive ? (
                            <button
                                type="button"
                                onClick={() => onSelectSet?.(set)}
                                className="block w-full transition hover:bg-hover-wash focus:bg-hover-wash focus:outline-none"
                            >
                                {content}
                            </button>
                        ) : (
                            content
                        )}
                    </li>
                );
            })}
        </ul>
    );
}

export function RecentWorkoutsFeed({
    sets,
    onSelectSet,
    emptyMessage = "No workouts logged yet.",
}: {
    sets: WorkoutSetWithExercise[];
    onSelectSet?: (set: WorkoutSetWithExercise) => void;
    emptyMessage?: string;
}) {
    if (sets.length === 0) {
        return (
            <section className="rounded-xl border border-border bg-card p-6 text-center">
                <p className="text-sm text-muted">{emptyMessage}</p>
            </section>
        );
    }

    const grouped = new Map<string, WorkoutSetWithExercise[]>();
    for (const set of sets) {
        const list = grouped.get(set.date) ?? [];
        list.push(set);
        grouped.set(set.date, list);
    }

    return (
        <section className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold tracking-tight text-strong">
                    Recent Workouts
                </h2>
                <span className="text-xs text-muted tabular-nums">
                    {sets.length} {sets.length === 1 ? "entry" : "entries"}
                </span>
            </div>

            <div className="space-y-5">
                {Array.from(grouped.entries()).map(([date, daySets]) => (
                    <div key={date} className="space-y-2">
                        <h3 className="text-xs font-medium tracking-wide text-muted uppercase">
                            {formatDateHeading(date)}
                        </h3>
                        <WorkoutSetList
                            sets={daySets}
                            onSelectSet={onSelectSet}
                        />
                    </div>
                ))}
            </div>
        </section>
    );
}
