import { getDb } from "@/lib/db/client";
import { listWorkoutSets } from "@/lib/db/repository";
import { workoutsToCalendarData } from "@/lib/transform";
import { listCalendarYears, parseCalendarYear } from "@/types/calendar";
import ActivityCalendarWrapper from "@/app/components/activity-calendar-wrapper";
import { YearSelector } from "@/app/components/year-selector";

export const dynamic = "force-dynamic";

type Props = {
    searchParams: Promise<{
        year?: string | string[];
    }>;
};

/**
 * Stripped-down, public read-only Consistency calendar embed for Notion iframes.
 * No navigation shell, no refresh button, OS-synced theme via CSS variables.
 */
export default async function EmbedCalendarPage({ searchParams }: Props) {
    const params = await searchParams;
    const now = new Date();
    const year = parseCalendarYear(params.year, now);

    const db = await getDb();
    const sets = await listWorkoutSets(db);
    const calendar = workoutsToCalendarData(
        sets.map((s) => ({ date: s.date, completed: true })),
        year,
    );

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-col gap-3 p-3">
            <YearSelector years={listCalendarYears(now)} selected={year} />
            <div className="overflow-x-auto pb-1">
                <ActivityCalendarWrapper data={calendar} loading={false} />
            </div>
        </main>
    );
}
