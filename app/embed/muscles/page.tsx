import { getDb } from "@/lib/db/client";
import { listWorkoutSets, toWorkoutEntry } from "@/lib/db/repository";
import { buildMuscleHeatmap } from "@/lib/muscles/build-muscle-heatmap";
import { parseDateRange } from "@/types/date-range";
import { MuscleHeatmap } from "@/app/components/muscles/MuscleHeatmap";
import { RangeSelector } from "@/app/components/range-selector";

export const dynamic = "force-dynamic";

type Props = {
    searchParams: Promise<{
        range?: string | string[];
    }>;
};

/**
 * Stripped-down, public read-only Muscle Body Map embed for Notion iframes.
 * No navigation shell, no refresh button, OS-synced theme via CSS variables.
 */
export default async function EmbedMusclesPage({ searchParams }: Props) {
    const params = await searchParams;
    const range = parseDateRange(params.range);

    const db = await getDb();
    const sets = await listWorkoutSets(db);
    const heatmap = buildMuscleHeatmap(sets.map(toWorkoutEntry), range);

    return (
        <main className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 p-3">
            <RangeSelector selected={range} />
            <MuscleHeatmap heatmap={heatmap} />
        </main>
    );
}
