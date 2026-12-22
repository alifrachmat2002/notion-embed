"use client";

import { useMemo, useState } from "react";
import { buildCardioView } from "@/lib/cardio/build-cardio-view";
import { CardioUnchartableReason } from "@/lib/cardio/types";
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
import { CardioStatCards } from "./cardio-stat-cards";
import { PaceChart } from "./pace-chart";
import { WeeklyDistanceChart } from "./weekly-distance-chart";

/**
 * Holds the period and rebuilds the view model on every change.
 *
 * There is no exercise selector: every cardio record in the log is a run, so
 * there is nothing to choose between. The period is the only control.
 */
export default function CardioDashboard({
    workouts,
}: {
    workouts: WorkoutEntry[];
}) {
    const [range, setRange] = useState<DashboardPeriod>(90);

    const { years, year, setYear } = useCalendarYear();

    const view = useMemo(
        () => buildCardioView(workouts, { range, year }),
        [workouts, range, year],
    );

    const chartsEmpty = explain(view.unchartable);

    return (
        <div className="flex w-full flex-col gap-5">
            <header>
                <h1 className="text-2xl font-semibold tracking-tight text-strong">
                    Cardio
                </h1>
                <p className="mt-1 text-sm text-muted">
                    Pace progression, weekly distance, and running consistency.
                </p>
            </header>

            <div className="flex flex-wrap items-center gap-2">
                <PeriodPicker
                    periods={DASHBOARD_PERIODS}
                    labels={PERIOD_LABELS}
                    selected={range}
                    onChange={setRange}
                />
            </div>

            <CardioStatCards stats={view.stats} exclusions={view.exclusions} />

            <Panel
                title="Pace Progression"
                hint="Minutes per kilometre, plotted so higher is faster. Colour is what the run was for, and larger marks are longer runs — a long run is slower by nature, not a worse one."
                empty={chartsEmpty}
            >
                <PaceChart data={view.pacePoints} />
            </Panel>

            <Panel
                title="Weekly Distance"
                hint="Kilometres per week. Weeks you did not run stay in the series, so a break shows as a gap rather than closing up."
                empty={chartsEmpty}
            >
                <WeeklyDistanceChart data={view.weeklyPoints} />
            </Panel>

            <Panel
                title="Running Consistency"
                hint={`Days you ran in ${view.calendarYear}. Shows the full year regardless of the period above.`}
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
                        unit={{ one: "run", many: "runs" }}
                    />
                </div>
            </Panel>
        </div>
    );
}

function explain(reason: CardioUnchartableReason | null): string | null {
    switch (reason) {
        case "no-distance":
            return "No distance is recorded against these runs, so there is no pace to plot.";
        case "none-in-period":
            return "No runs in this period. Try a longer one.";
        default:
            return null;
    }
}
