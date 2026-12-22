"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { workoutsToCalendarData } from "@/lib/transform";
import type { WorkoutSetWithExercise } from "@/lib/db/repository";
import type { CalendarActivity } from "@/types/calendar";
import ActivityCalendarWrapper from "@/app/components/activity-calendar-wrapper";
import { CalendarYearPicker } from "@/app/components/dashboard-chrome/calendar-year-picker";
import { useCalendarYear } from "@/app/components/dashboard-chrome/use-calendar-year";
import { EditWorkoutSheet } from "./edit-workout-sheet";
import { formatDateHeading, WorkoutSetList } from "./recent-workouts-feed";

type CalendarEntry = {
    date: string;
    completed: boolean;
};

export function OverviewCalendar({ workouts }: { workouts: CalendarEntry[] }) {
    const router = useRouter();
    const { years, year, setYear } = useCalendarYear();
    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const [daySets, setDaySets] = useState<WorkoutSetWithExercise[]>([]);
    const [loadingDay, setLoadingDay] = useState(false);
    const [fetchError, setFetchError] = useState<string | null>(null);
    const [editing, setEditing] = useState<WorkoutSetWithExercise | null>(null);
    const abortRef = useRef<AbortController | null>(null);

    useEffect(() => {
        return () => abortRef.current?.abort();
    }, []);

    const data = useMemo(
        () => workoutsToCalendarData(workouts, year),
        [workouts, year],
    );

    const activeDays = useMemo(
        () => data.filter((day) => day.count > 0).length,
        [data],
    );

    const clearSelection = useCallback(() => {
        abortRef.current?.abort();
        abortRef.current = null;
        setSelectedDate(null);
        setDaySets([]);
        setFetchError(null);
        setLoadingDay(false);
    }, []);

    const fetchDaySets = useCallback(async (date: string) => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setLoadingDay(true);
        setFetchError(null);

        try {
            const res = await fetch(
                `/api/workouts?date=${encodeURIComponent(date)}`,
                { signal: controller.signal },
            );
            if (!res.ok) {
                const body = (await res.json().catch(() => null)) as {
                    error?: string;
                } | null;
                throw new Error(
                    body?.error || "Could not load workouts for this date",
                );
            }
            const payload = (await res.json()) as {
                workouts: WorkoutSetWithExercise[];
            };
            if (!controller.signal.aborted) {
                setDaySets(payload.workouts);
                setLoadingDay(false);
            }
        } catch (err: unknown) {
            if (controller.signal.aborted) return;
            setFetchError(
                err instanceof Error
                    ? err.message
                    : "Could not load workouts for this date",
            );
            setDaySets([]);
            setLoadingDay(false);
        }
    }, []);

    const handleSelectYear = useCallback(
        (nextYear: number) => {
            setYear(nextYear);
            clearSelection();
        },
        [setYear, clearSelection],
    );

    const handleSelectDate = useCallback(
        (activity: CalendarActivity) => {
            if (activity.count <= 0) return;
            if (selectedDate === activity.date) {
                clearSelection();
                return;
            }
            setSelectedDate(activity.date);
            void fetchDaySets(activity.date);
        },
        [selectedDate, clearSelection, fetchDaySets],
    );

    return (
        <>
            <section className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 className="text-sm font-semibold tracking-tight text-strong">
                            Consistency
                        </h2>
                        <p className="mt-0.5 text-xs text-muted tabular-nums">
                            {activeDays} active{" "}
                            {activeDays === 1 ? "day" : "days"} in {year}
                        </p>
                    </div>
                    <CalendarYearPicker
                        years={years}
                        selected={year}
                        onSelect={handleSelectYear}
                    />
                </div>

                <div className="overflow-x-auto pb-1">
                    <ActivityCalendarWrapper
                        data={data}
                        loading={false}
                        selectedDate={selectedDate}
                        onSelectDate={handleSelectDate}
                    />
                </div>

                {selectedDate ? (
                    <div className="mt-4 border-t border-border pt-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-baseline gap-2">
                                <h3 className="text-xs font-medium tracking-wide text-muted uppercase">
                                    {formatDateHeading(selectedDate)}
                                </h3>
                                {!loadingDay && !fetchError ? (
                                    <span className="text-xs text-muted tabular-nums">
                                        {daySets.length}{" "}
                                        {daySets.length === 1 ? "set" : "sets"}
                                    </span>
                                ) : null}
                            </div>
                            <button
                                type="button"
                                onClick={clearSelection}
                                aria-label="Close selected date details"
                                className="rounded-md p-1 text-muted transition hover:bg-hover-wash hover:text-strong"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {loadingDay ? (
                            <p className="py-3 text-xs text-muted">
                                Loading workouts…
                            </p>
                        ) : fetchError ? (
                            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/40 px-3 py-2.5 text-xs">
                                <span className="text-danger">
                                    {fetchError}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => void fetchDaySets(selectedDate)}
                                    className="shrink-0 font-medium text-strong underline-offset-2 hover:underline"
                                >
                                    Retry
                                </button>
                            </div>
                        ) : daySets.length === 0 ? (
                            <p className="py-3 text-xs text-muted">
                                No workouts logged on this date.
                            </p>
                        ) : (
                            <WorkoutSetList
                                sets={daySets}
                                onSelectSet={(set) => setEditing(set)}
                            />
                        )}
                    </div>
                ) : null}
            </section>

            <EditWorkoutSheet
                set={editing}
                onClose={() => setEditing(null)}
                onSaved={(updated) => {
                    setDaySets((prev) =>
                        updated.date === selectedDate
                            ? prev.map((s) =>
                                  s.id === updated.id ? updated : s,
                              )
                            : prev.filter((s) => s.id !== updated.id),
                    );
                    router.refresh();
                }}
                onDeleted={(id) => {
                    setDaySets((prev) => prev.filter((s) => s.id !== id));
                    router.refresh();
                }}
            />
        </>
    );
}
