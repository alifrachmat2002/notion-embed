"use client";

import { useMemo, useState } from "react";
import { buildMuscleHeatmap } from "@/lib/muscles/build-muscle-heatmap";
import { MUSCLE_RANGES, type MuscleRange } from "@/types/date-range";
import type { WorkoutEntry } from "@/types/workout";
import { MuscleHeatmap } from "@/app/components/muscles/MuscleHeatmap";

export function OverviewMuscleMap({ workouts }: { workouts: WorkoutEntry[] }) {
    const [range, setRange] = useState<MuscleRange>(7);

    const heatmap = useMemo(
        () => buildMuscleHeatmap(workouts, range),
        [workouts, range],
    );

    return (
        <section className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 className="text-sm font-semibold tracking-tight text-strong">
                        Muscle Balance
                    </h2>
                    <p className="mt-0.5 text-xs text-muted">
                        Shaded by weekly average sets over the last {range} days
                    </p>
                </div>

                <div
                    role="group"
                    aria-label="Muscle range"
                    className="flex gap-1"
                >
                    {MUSCLE_RANGES.map((days) => {
                        const active = range === days;
                        return (
                            <button
                                key={days}
                                type="button"
                                onClick={() => setRange(days)}
                                aria-pressed={active}
                                className={[
                                    "h-7 rounded-md border border-border px-2.5 text-xs font-medium tabular-nums transition",
                                    active
                                        ? "bg-active-wash text-strong"
                                        : "text-dim hover:bg-soft-wash hover:text-strong",
                                ].join(" ")}
                            >
                                {days}D
                            </button>
                        );
                    })}
                </div>
            </div>

            <MuscleHeatmap heatmap={heatmap} />
        </section>
    );
}
