"use client";

import { useMemo, useState } from "react";
import { buildAnalyticsView } from "@/lib/analytics/build-analytics-view";
import { UnchartableReason } from "@/lib/analytics/types";
import { WorkoutEntry } from "@/types/workout";
import ActivityCalendarWrapper from "../activity-calendar-wrapper";
import { CalendarYearPicker } from "../dashboard-chrome/calendar-year-picker";
import { Panel } from "../dashboard-chrome/panel";
import {
    DASHBOARD_PERIODS,
    DashboardPeriod,
    PERIOD_LABELS,
    PeriodPicker,
} from "../dashboard-chrome/period-picker";
import { useCalendarYear } from "../dashboard-chrome/use-calendar-year";
import { DurationChart } from "./duration-chart";
import { RepChart } from "./rep-chart";
import { StatCards } from "./stat-cards";
import { VolumeChart } from "./volume-chart";
import { WeightChart } from "./weight-chart";

/**
 * Holds the selection and rebuilds the view model on every change.
 *
 * All the filtering and aggregation is a pure function over records already in
 * memory, so switching exercise or period costs no network round trip.
 */
export default function AnalyticsDashboard({
    workouts,
}: {
    workouts: WorkoutEntry[];
}) {
    const [exercise, setExercise] = useState<string | null>(null);
    const [range, setRange] = useState<DashboardPeriod>(90);

    const { years, year, setYear } = useCalendarYear();

    const view = useMemo(
        () => buildAnalyticsView(workouts, { exercise, range, year }),
        [workouts, exercise, range, year],
    );

    const chartsEmpty = explain(view.unchartable, view.kind === "bodyweight");

    return (
        <div className="flex w-full flex-col gap-5">
            <header>
                <h1 className="text-2xl font-semibold tracking-tight text-strong">
                    Strength
                </h1>
                <p className="mt-1 text-sm text-muted">
                    Progressive overload, volume, time under tension, and timed-hold duration.
                </p>
            </header>

            <div className="flex flex-wrap items-center gap-2">
                <select
                    value={view.selected ?? ""}
                    onChange={(event) => setExercise(event.target.value)}
                    disabled={view.exercises.length === 0}
                    className="h-9 min-w-[12rem] flex-1 rounded-lg border border-border bg-control px-3 text-sm text-strong sm:flex-initial"
                    aria-label="Exercise"
                >
                    {view.exercises.length === 0 ? (
                        <option value="">No strength exercises logged</option>
                    ) : (
                        view.exercises.map((option) => (
                            <option key={option.name} value={option.name}>
                                {option.name}
                                {option.usableSets === 0 ? " (no data)" : ""}
                            </option>
                        ))
                    )}
                </select>

                <PeriodPicker
                    periods={DASHBOARD_PERIODS}
                    labels={PERIOD_LABELS}
                    selected={range}
                    onChange={setRange}
                />
            </div>

            <StatCards
                stats={view.stats}
                kind={view.kind}
                exclusions={view.exclusions}
            />

            {view.kind === "timed" ? (
                <Panel
                    title="Hold Duration Progression"
                    hint="Longest single hold (solid) and total hold time (dashed) per session."
                    empty={chartsEmpty}
                >
                    <DurationChart data={view.durationSeries} />
                </Panel>
            ) : (
                <>
                    {view.kind === "weighted" ? (
                        <Panel
                            title="Weight Progression"
                            hint="Heaviest set each session. The dashed line combines weight and reps — compare it against itself, not as a true 1RM."
                            empty={chartsEmpty}
                        >
                            <WeightChart data={view.weightSeries} />
                        </Panel>
                    ) : null}

                    <Panel
                        title="Reps / Weight Progression"
                        hint="One series per weight. Rising within a series means more reps at that weight; a step up to a heavier series is progress even when reps drop."
                        empty={chartsEmpty}
                    >
                        <RepChart data={view.repSeries} kind={view.kind} />
                    </Panel>

                    <Panel
                        title="Volume Progression"
                        hint={
                            view.kind === "bodyweight"
                                ? "Total reps per session — bodyweight sets record no load, so reps are the workload."
                                : "Weight × reps, summed across every set in the session."
                        }
                        empty={chartsEmpty}
                    >
                        <VolumeChart data={view.volumeSeries} kind={view.kind} />
                    </Panel>

                    {view.tracksTut ? (
                        <Panel
                            title="Time Under Tension"
                            hint="Longest set (solid) and total time under tension (dashed) per session, from sets logged in seconds."
                            empty={
                                view.durationSeries.length === 0
                                    ? "No sets with time under tension in this period."
                                    : null
                            }
                        >
                            <DurationChart
                                data={view.durationSeries}
                                measure="tut"
                            />
                        </Panel>
                    ) : null}
                </>
            )}

            <Panel
                title="Exercise Consistency"
                hint={`Days you performed this exercise in ${view.calendarYear}. Shows the full year regardless of the period above.`}
                action={
                    <CalendarYearPicker
                        years={years}
                        selected={year}
                        onSelect={setYear}
                    />
                }
            >
                <div className="overflow-x-auto pb-1">
                    <ActivityCalendarWrapper
                        data={view.calendar}
                        loading={false}
                    />
                </div>
            </Panel>
        </div>
    );
}

function explain(
    reason: UnchartableReason | null,
    bodyweight: boolean,
): string | null {
    switch (reason) {
        case "all-holds":
            return "Every set of this exercise is logged as a timed hold, where the reps field records seconds. There is nothing to plot as weight × reps.";
        case "no-reps":
            return "No rep counts are recorded for these sets.";
        case "tut-only":
            return "These sets are logged by time under tension, not reps, so there is no weight × reps to plot. See Time Under Tension below.";
        case "none-in-period":
            return bodyweight
                ? "No sets in this period."
                : "No sets in this period. Try a longer one.";
        default:
            return null;
    }
}
