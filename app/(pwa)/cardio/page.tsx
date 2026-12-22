import { getDb } from "@/lib/db/client";
import { listWorkoutSets, toWorkoutEntry } from "@/lib/db/repository";
import CardioDashboard from "@/app/components/cardio/cardio-dashboard";

export const dynamic = "force-dynamic";

export default async function CardioPage() {
    const db = await getDb();
    const sets = await listWorkoutSets(db);
    const workouts = sets.map(toWorkoutEntry);

    return <CardioDashboard workouts={workouts} />;
}
