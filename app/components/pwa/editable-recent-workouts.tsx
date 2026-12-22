"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { WorkoutSetWithExercise } from "@/lib/db/repository";
import { EditWorkoutSheet } from "./edit-workout-sheet";
import { RecentWorkoutsFeed } from "./recent-workouts-feed";

export function EditableRecentWorkouts({
    initialSets,
    emptyMessage,
}: {
    initialSets: WorkoutSetWithExercise[];
    emptyMessage?: string;
}) {
    const router = useRouter();
    const [sets, setSets] = useState(initialSets);
    const [editing, setEditing] = useState<WorkoutSetWithExercise | null>(null);

    useEffect(() => {
        setSets(initialSets);
    }, [initialSets]);

    return (
        <>
            <RecentWorkoutsFeed
                sets={sets}
                onSelectSet={(set) => setEditing(set)}
                emptyMessage={emptyMessage}
            />
            <EditWorkoutSheet
                set={editing}
                onClose={() => setEditing(null)}
                onSaved={(updated) => {
                    setSets((prev) =>
                        prev.map((s) => (s.id === updated.id ? updated : s)),
                    );
                    router.refresh();
                }}
                onDeleted={(id) => {
                    setSets((prev) => prev.filter((s) => s.id !== id));
                    router.refresh();
                }}
            />
        </>
    );
}
