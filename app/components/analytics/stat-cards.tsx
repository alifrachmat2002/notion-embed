import { ExerciseKind, ExerciseStats, Exclusions } from "@/lib/analytics/types";
import { formatStatValue } from "@/lib/format-stat-value";
import { StatCardGrid } from "../dashboard-chrome/stat-card-grid";

type Props = {
    stats: ExerciseStats;
    kind: ExerciseKind;
    exclusions: Exclusions;
};

export function StatCards({ stats, kind, exclusions }: Props) {
    if (kind === "timed") {
        const cards = [
            { label: "Sessions", value: String(stats.sessions) },
            { label: "Sets", value: String(stats.sets) },
            {
                label: "Best Hold",
                value: formatStatValue(stats.maxDurationSec),
                unit: "s",
            },
            {
                label: "Total Hold",
                value: formatStatValue(stats.totalDurationSec),
                unit: "s",
            },
        ];

        return <StatCardGrid cards={cards} />;
    }

    const excluded =
        exclusions.holds + exclusions.missingReps + exclusions.tutOnly;

    const cards = [
        { label: "Sessions", value: String(stats.sessions) },
        { label: "Sets", value: String(stats.sets) },
        {
            label: "Volume",
            value: formatStatValue(stats.volume),
            unit: kind === "bodyweight" ? "reps" : "kg",
        },
        {
            label: "Max Weight",
            value: formatStatValue(stats.maxWeight),
            unit: "kg",
        },
    ];

    return (
        <StatCardGrid
            cards={cards}
            footnote={
                excluded > 0
                    ? `${excluded} of ${stats.sets} sets excluded from these figures${describe(exclusions)}.`
                    : null
            }
        />
    );
}

function describe({ holds, missingReps, tutOnly }: Exclusions): string {
    const reasons = [
        holds > 0 && `${holds} timed ${holds === 1 ? "hold" : "holds"}`,
        missingReps > 0 && `${missingReps} with no reps recorded`,
        tutOnly > 0 && `${tutOnly} logged by time under tension`,
    ].filter(Boolean);

    return reasons.length ? ` (${reasons.join(", ")})` : "";
}
