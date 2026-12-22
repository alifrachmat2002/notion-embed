import { getDb } from "@/lib/db/client";
import { getRecentWorkouts, listExercises } from "@/lib/db/repository";
import { LogWorkspace } from "@/app/components/pwa/log-workspace";

export const dynamic = "force-dynamic";

export default async function LogPage() {
    const db = await getDb();
    const [exercises, recentSets] = await Promise.all([
        listExercises(db),
        getRecentWorkouts(db, 30),
    ]);

    return (
        <LogWorkspace
            initialExercises={exercises}
            initialRecentSets={recentSets}
        />
    );
}
