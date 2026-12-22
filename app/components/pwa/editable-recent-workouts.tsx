"use client";

import { useState } from "react";
import type { WorkoutSetWithExercise } from "@/lib/db/repository";
import { EditWorkoutSheet } from "./edit-workout-sheet";
import { RecentWorkoutsFeed } from "./recent-workouts-feed";
import { useWorkoutData } from "./workout-data-provider";

export function EditableRecentWorkouts({
    initialSets,
    emptyMessage,
}: {
    initialSets: WorkoutSetWithExercise[];
    emptyMessage?: string;
}) {
    const { updateSet, removeSet } = useWorkoutData();
    const [editing, setEditing] = useState<WorkoutSetWithExercise | null>(null);

    return (
        <>
            <RecentWorkoutsFeed
                sets={initialSets}
                onSelectSet={(set) => setEditing(set)}
                emptyMessage={emptyMessage}
            />
            <EditWorkoutSheet
                set={editing}
                onClose={() => setEditing(null)}
                onSaved={(updated) => {
                    updateSet(updated);
                }}
                onDeleted={(id) => {
                    removeSet(id);
                }}
            />
        </>
    );
}
