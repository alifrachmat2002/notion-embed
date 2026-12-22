"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import type {
    ExerciseWithRecency,
    WorkoutSetWithExercise,
} from "@/lib/db/repository";
import { EditWorkoutSheet } from "./edit-workout-sheet";
import { ExerciseManagerSheet } from "./exercise-manager-sheet";
import { QuickLogClient } from "./quick-log-client";

export function LogWorkspace({
    initialExercises,
    initialRecentSets,
}: {
    initialExercises: ExerciseWithRecency[];
    initialRecentSets: WorkoutSetWithExercise[];
}) {
    const router = useRouter();
    const [exercises, setExercises] = useState(initialExercises);
    const [recentSets, setRecentSets] = useState(initialRecentSets);
    const [editingSet, setEditingSet] =
        useState<WorkoutSetWithExercise | null>(null);
    const [managerOpen, setManagerOpen] = useState(false);

    useEffect(() => {
        setExercises(initialExercises);
    }, [initialExercises]);

    useEffect(() => {
        setRecentSets(initialRecentSets);
    }, [initialRecentSets]);

    async function refreshExercises() {
        try {
            const res = await fetch("/api/exercises", { cache: "no-store" });
            if (res.ok) {
                const data = (await res.json()) as {
                    exercises: ExerciseWithRecency[];
                };
                setExercises(data.exercises);
            }
        } finally {
            router.refresh();
        }
    }

    return (
        <>
            <QuickLogClient
                initialExercises={exercises}
                initialRecentSets={recentSets}
                onSelectSet={(set) => setEditingSet(set)}
                headerActions={
                    <button
                        type="button"
                        onClick={() => setManagerOpen(true)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-control px-3 text-xs font-medium text-strong transition hover:bg-hover-wash"
                    >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Exercises
                    </button>
                }
            />

            <EditWorkoutSheet
                set={editingSet}
                onClose={() => setEditingSet(null)}
                onSaved={(updated) => {
                    setRecentSets((prev) =>
                        prev.map((s) => (s.id === updated.id ? updated : s)),
                    );
                    router.refresh();
                }}
                onDeleted={(id) => {
                    setRecentSets((prev) => prev.filter((s) => s.id !== id));
                    router.refresh();
                }}
            />

            <ExerciseManagerSheet
                open={managerOpen}
                exercises={exercises}
                onClose={() => setManagerOpen(false)}
                onChanged={() => void refreshExercises()}
            />
        </>
    );
}
