"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ListChecks, SlidersHorizontal } from "lucide-react";
import type {
    ExerciseWithRecency,
    WorkoutMenuWithItems,
    WorkoutSetWithExercise,
} from "@/lib/db/repository";
import { EditWorkoutSheet } from "./edit-workout-sheet";
import { ExerciseManagerSheet } from "./exercise-manager-sheet";
import { MenuManagerSheet } from "./menu-manager-sheet";
import { QuickLogClient } from "./quick-log-client";

export function LogWorkspace({
    initialExercises,
    initialRecentSets,
    initialMenus,
}: {
    initialExercises: ExerciseWithRecency[];
    initialRecentSets: WorkoutSetWithExercise[];
    initialMenus: WorkoutMenuWithItems[];
}) {
    const router = useRouter();
    const [exercises, setExercises] = useState(initialExercises);
    const [recentSets, setRecentSets] = useState(initialRecentSets);
    const [menus, setMenus] = useState(initialMenus);
    const [editingSet, setEditingSet] =
        useState<WorkoutSetWithExercise | null>(null);
    const [managerOpen, setManagerOpen] = useState(false);
    const [menuManagerOpen, setMenuManagerOpen] = useState(false);
    const [menuManagerCreating, setMenuManagerCreating] = useState(false);
    const [preferredMenuId, setPreferredMenuId] = useState<number | null>(null);

    useEffect(() => {
        setExercises(initialExercises);
    }, [initialExercises]);

    useEffect(() => {
        setRecentSets(initialRecentSets);
    }, [initialRecentSets]);

    useEffect(() => {
        setMenus(initialMenus);
    }, [initialMenus]);

    async function refreshExercises() {
        try {
            const [exRes, menuRes] = await Promise.all([
                fetch("/api/exercises", { cache: "no-store" }),
                fetch("/api/menus", { cache: "no-store" }),
            ]);
            if (exRes.ok) {
                const data = (await exRes.json()) as {
                    exercises: ExerciseWithRecency[];
                };
                setExercises(data.exercises);
            }
            if (menuRes.ok) {
                const data = (await menuRes.json()) as {
                    menus: WorkoutMenuWithItems[];
                };
                setMenus(data.menus);
            }
        } finally {
            router.refresh();
        }
    }

    async function refreshMenus(selectedMenuId?: number) {
        try {
            const res = await fetch("/api/menus", { cache: "no-store" });
            if (res.ok) {
                const data = (await res.json()) as {
                    menus: WorkoutMenuWithItems[];
                };
                setMenus(data.menus);
                if (selectedMenuId !== undefined) {
                    setPreferredMenuId(selectedMenuId);
                }
            }
        } finally {
            router.refresh();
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

            {menuManagerOpen ? (
                <MenuManagerSheet
                    menus={menus}
                    exercises={exercises}
                    startCreating={menuManagerCreating}
                    onClose={() => {
                        setMenuManagerOpen(false);
                        setMenuManagerCreating(false);
                    }}
                    onChanged={(menuId) => void refreshMenus(menuId)}
                />
            ) : null}
        </>
    );
}
