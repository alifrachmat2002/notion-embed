"use client";

import { useCallback, useMemo, useState } from "react";
import { X } from "lucide-react";
import { workoutsToCalendarData } from "@/lib/transform";
import type { WorkoutSetWithExercise } from "@/lib/db/repository";
import type { CalendarActivity } from "@/types/calendar";
import ActivityCalendarWrapper from "@/app/components/activity-calendar-wrapper";
import { CalendarYearPicker } from "@/app/components/dashboard-chrome/calendar-year-picker";
import { useCalendarYear } from "@/app/components/dashboard-chrome/use-calendar-year";
import { EditWorkoutSheet } from "./edit-workout-sheet";
import { formatDateHeading, WorkoutSetList } from "./recent-workouts-feed";
import {
    useWorkoutData,
    type CalendarEntry,
} from "./workout-data-provider";

export function OverviewCalendar({ workouts }: { workouts: CalendarEntry[] }) {
    const { sets, updateSet, removeSet } = useWorkoutData();
    const { years, year, setYear } = useCalendarYear();
    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const [editing, setEditing] = useState<WorkoutSetWithExercise | null>(null);

    const data = useMemo(
        () => workoutsToCalendarData(workouts, year),
        [workouts, year],
    );

    const activeDays = useMemo(
        () => data.filter((day) => day.count > 0).length,
        [data],
    );

    const daySets = useMemo(
        () =>
            selectedDate
                ? sets.filter((set) => set.date === selectedDate)
                : [],
        [sets, selectedDate],
    );

    const clearSelection = useCallback(() => {
        setSelectedDate(null);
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
            setSelectedDate((prev) =>
                prev === activity.date ? null : activity.date,
            );
        },
        [],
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
                                <span className="text-xs text-muted tabular-nums">
                                    {daySets.length}{" "}
                                    {daySets.length === 1 ? "set" : "sets"}
                                </span>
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

                        {daySets.length === 0 ? (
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
                    updateSet(updated);
                }}
                onDeleted={(id) => {
                    removeSet(id);
                }}
            />
        </>
    );
}
