import { getDb } from "@/lib/db/client";
import {
    listExercises,
    listWorkoutMenus,
    listWorkoutSets,
} from "@/lib/db/repository";
import { AppShell } from "@/app/components/pwa/app-shell";
import {
    AuthProvider,
    AuthStatusButton,
} from "@/app/components/pwa/auth-provider";
import { WorkoutDataProvider } from "@/app/components/pwa/workout-data-provider";

export const dynamic = "force-dynamic";

export default async function PwaLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const db = await getDb();
    const [allSets, exercises, menus] = await Promise.all([
        listWorkoutSets(db),
        listExercises(db),
        listWorkoutMenus(db),
    ]);

    return (
        <AuthProvider>
            <WorkoutDataProvider
                initialSets={allSets}
                initialExercises={exercises}
                initialMenus={menus}
            >
                <AppShell headerRight={<AuthStatusButton />}>
                    {children}
                </AppShell>
            </WorkoutDataProvider>
        </AuthProvider>
    );
}
