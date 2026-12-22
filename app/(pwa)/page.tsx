import { getDb } from "@/lib/db/client";
import { listWorkoutSets } from "@/lib/db/repository";
import { OverviewCalendar } from "@/app/components/pwa/overview-calendar";
import { EditableRecentWorkouts } from "@/app/components/pwa/editable-recent-workouts";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
    const db = await getDb();
    const allSets = await listWorkoutSets(db);
    const recentSets = allSets.slice(0, 30);

    const calendarEntries = allSets.map((set) => ({
        date: set.date,
        completed: true,
    }));

    return (
        <div className="space-y-6">
            <header className="flex items-end justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-strong">
                        Overview
                    </h1>
                    <p className="mt-1 text-sm text-muted">
                        Training consistency and recent sessions.
                    </p>
                </div>
            </header>

            <OverviewCalendar workouts={calendarEntries} />

            <EditableRecentWorkouts
                initialSets={recentSets}
                emptyMessage="No workouts logged yet. Use the Log tab or import from Notion to populate your history."
            />
        </div>
    );
}
