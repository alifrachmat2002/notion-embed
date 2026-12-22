"use client";

import { useState } from "react";
import { ListChecks, SlidersHorizontal } from "lucide-react";
import type { WorkoutSetWithExercise } from "@/lib/db/repository";
import { EditWorkoutSheet } from "./edit-workout-sheet";
import { ExerciseManagerSheet } from "./exercise-manager-sheet";
import { MenuManagerSheet } from "./menu-manager-sheet";
import { QuickLogClient } from "./quick-log-client";
import { useWorkoutData } from "./workout-data-provider";

export function LogWorkspace() {
    const {
        exercises,
        recentSets,
        menus,
        addSets,
        updateSet,
        removeSet,
        addExercise,
        refreshExercises,
        refreshMenus,
    } = useWorkoutData();

    const [editingSet, setEditingSet] =
        useState<WorkoutSetWithExercise | null>(null);
    const [managerOpen, setManagerOpen] = useState(false);
    const [menuManagerOpen, setMenuManagerOpen] = useState(false);
    const [menuManagerCreating, setMenuManagerCreating] = useState(false);
    const [preferredMenuId, setPreferredMenuId] = useState<number | null>(null);

    async function handleMenusChanged(selectedMenuId?: number) {
        await refreshMenus();
        if (selectedMenuId !== undefined) {
            setPreferredMenuId(selectedMenuId);
        }
    }

    function openMenuManager(startCreating = false) {
        setMenuManagerCreating(startCreating);
        setMenuManagerOpen(true);
    }

    return (
        <>
            <QuickLogClient
                initialExercises={exercises}
                initialRecentSets={recentSets}
                initialMenus={menus}
                preferredMenuId={preferredMenuId}
                onOpenMenuManager={openMenuManager}
                onSelectSet={(set) => setEditingSet(set)}
                onWorkoutsLogged={addSets}
                onExerciseCreated={addExercise}
                headerActions={
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => openMenuManager(false)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-control px-3 text-xs font-medium text-strong transition hover:bg-hover-wash"
                        >
                            <ListChecks className="h-3.5 w-3.5" />
                            Menus
                        </button>
                        <button
                            type="button"
                            onClick={() => setManagerOpen(true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-control px-3 text-xs font-medium text-strong transition hover:bg-hover-wash"
                        >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Exercises
                        </button>
                    </div>
                }
            />

            <EditWorkoutSheet
                set={editingSet}
                onClose={() => setEditingSet(null)}
                onSaved={(updated) => {
                    updateSet(updated);
                }}
                onDeleted={(id) => {
                    removeSet(id);
                }}
            />

            <ExerciseManagerSheet
                open={managerOpen}
                exercises={exercises}
                onClose={() => setManagerOpen(false)}
                onChanged={() => void refreshExercises()}
            />

            {menuManagerOpen ? (
                <MenuManagerSheet
                    menus={menus}
                    exercises={exercises}
                    startCreating={menuManagerCreating}
                    onClose={() => {
                        setMenuManagerOpen(false);
                        setMenuManagerCreating(false);
                    }}
                    onChanged={(menuId) => void handleMenusChanged(menuId)}
                />
            ) : null}
        </>
    );
}
