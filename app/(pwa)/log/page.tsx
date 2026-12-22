import { getDb } from "@/lib/db/client";
import {
    getRecentWorkouts,
    listExercises,
    listWorkoutMenus,
} from "@/lib/db/repository";
import { LogWorkspace } from "@/app/components/pwa/log-workspace";

export const dynamic = "force-dynamic";

export default async function LogPage() {
    const db = await getDb();
    const [exercises, recentSets, menus] = await Promise.all([
        listExercises(db),
        getRecentWorkouts(db, 30),
        listWorkoutMenus(db),
    ]);

    return (
        <LogWorkspace
            initialExercises={exercises}
            initialRecentSets={recentSets}
            initialMenus={menus}
        />
    );
}
