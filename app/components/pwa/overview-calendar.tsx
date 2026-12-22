"use client";

import { useMemo } from "react";
import { workoutsToCalendarData } from "@/lib/transform";
import ActivityCalendarWrapper from "@/app/components/activity-calendar-wrapper";
import { CalendarYearPicker } from "@/app/components/dashboard-chrome/calendar-year-picker";
import { useCalendarYear } from "@/app/components/dashboard-chrome/use-calendar-year";

type CalendarEntry = {
    date: string;
    completed: boolean;
};

export function OverviewCalendar({ workouts }: { workouts: CalendarEntry[] }) {
    const { years, year, setYear } = useCalendarYear();

    const data = useMemo(
        () => workoutsToCalendarData(workouts, year),
        [workouts, year],
    );

    const activeDays = useMemo(
        () => data.filter((day) => day.count > 0).length,
        [data],
    );

    return (
        <section className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 className="text-sm font-semibold tracking-tight text-strong">
                        Consistency
                    </h2>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">
                        {activeDays} active {activeDays === 1 ? "day" : "days"}{" "}
                        in {year}
                    </p>
                </div>
                <CalendarYearPicker
                    years={years}
                    selected={year}
                    onSelect={setYear}
                />
            </div>

            <div className="overflow-x-auto pb-1">
                <ActivityCalendarWrapper data={data} loading={false} />
            </div>
        </section>
    );
}
