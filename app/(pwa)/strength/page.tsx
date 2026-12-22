import { getDb } from "@/lib/db/client";
import { listWorkoutSets, toWorkoutEntry } from "@/lib/db/repository";
import AnalyticsDashboard from "@/app/components/analytics/analytics-dashboard";

export const dynamic = "force-dynamic";

export default async function StrengthPage() {
    const db = await getDb();
    const sets = await listWorkoutSets(db);
    const workouts = sets.map(toWorkoutEntry);

    return <AnalyticsDashboard workouts={workouts} />;
}
