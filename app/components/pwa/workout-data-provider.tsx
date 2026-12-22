"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import type {
    ExerciseWithRecency,
    WorkoutMenuWithItems,
    WorkoutSetWithExercise,
} from "@/lib/db/repository";
import { toWorkoutEntry } from "@/lib/workouts/to-workout-entry";
import type { WorkoutEntry } from "@/types/workout";

export type CalendarEntry = {
    date: string;
    completed: boolean;
};

type WorkoutDataContextValue = {
    sets: WorkoutSetWithExercise[];
    recentSets: WorkoutSetWithExercise[];
    workoutEntries: WorkoutEntry[];
    calendarEntries: CalendarEntry[];
    exercises: ExerciseWithRecency[];
    menus: WorkoutMenuWithItems[];
    addSets: (created: WorkoutSetWithExercise[]) => void;
    updateSet: (updated: WorkoutSetWithExercise) => void;
    removeSet: (id: number) => void;
    addExercise: (created: ExerciseWithRecency) => void;
    refreshExercises: () => Promise<void>;
    refreshMenus: () => Promise<void>;
    syncAll: () => Promise<void>;
};

const WorkoutDataContext = createContext<WorkoutDataContextValue | null>(null);

const RESYNC_STALE_MS = 30_000;

function compareSetsDesc(
    a: WorkoutSetWithExercise,
    b: WorkoutSetWithExercise,
): number {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return b.id - a.id;
}

function compareExercisesByRecency(
    a: ExerciseWithRecency,
    b: ExerciseWithRecency,
): number {
    if (a.lastUsedDate !== b.lastUsedDate) {
        if (a.lastUsedDate === null) return 1;
        if (b.lastUsedDate === null) return -1;
        return a.lastUsedDate < b.lastUsedDate ? 1 : -1;
    }
    return a.name.localeCompare(b.name);
}

export function WorkoutDataProvider({
    initialSets,
    initialExercises,
    initialMenus,
    children,
}: {
    initialSets: WorkoutSetWithExercise[];
    initialExercises: ExerciseWithRecency[];
    initialMenus: WorkoutMenuWithItems[];
    children: React.ReactNode;
}) {
    const [sets, setSets] = useState<WorkoutSetWithExercise[]>(initialSets);
    const [exercises, setExercises] =
        useState<ExerciseWithRecency[]>(initialExercises);
    const [menus, setMenus] = useState<WorkoutMenuWithItems[]>(initialMenus);

    const [prevInitialSets, setPrevInitialSets] = useState(initialSets);
    const [prevInitialExercises, setPrevInitialExercises] =
        useState(initialExercises);
    const [prevInitialMenus, setPrevInitialMenus] = useState(initialMenus);

    if (prevInitialSets !== initialSets) {
        setPrevInitialSets(initialSets);
        setSets(initialSets);
    }
    if (prevInitialExercises !== initialExercises) {
        setPrevInitialExercises(initialExercises);
        setExercises(initialExercises);
    }
    if (prevInitialMenus !== initialMenus) {
        setPrevInitialMenus(initialMenus);
        setMenus(initialMenus);
    }

    const hiddenAtRef = useRef<number | null>(null);
    const syncingRef = useRef(false);

    const syncAll = useCallback(async () => {
        if (syncingRef.current) return;
        syncingRef.current = true;
        try {
            const [workoutsRes, exercisesRes, menusRes] = await Promise.all([
                fetch("/api/workouts?all=1", { cache: "no-store" }),
                fetch("/api/exercises", { cache: "no-store" }),
                fetch("/api/menus", { cache: "no-store" }),
            ]);

            if (workoutsRes.ok) {
                const data = (await workoutsRes.json()) as {
                    workouts: WorkoutSetWithExercise[];
                };
                setSets(data.workouts);
            }
            if (exercisesRes.ok) {
                const data = (await exercisesRes.json()) as {
                    exercises: ExerciseWithRecency[];
                };
                setExercises(data.exercises);
            }
            if (menusRes.ok) {
                const data = (await menusRes.json()) as {
                    menus: WorkoutMenuWithItems[];
                };
                setMenus(data.menus);
            }
        } catch {
            // Keep existing in-memory state if background sync fails.
        } finally {
            syncingRef.current = false;
        }
    }, []);

    // Quietly refresh if the user returns to the PWA after >= 30s away
    // (e.g. after logging on another device).
    useEffect(() => {
        function handleVisibilityChange() {
            if (document.visibilityState === "hidden") {
                hiddenAtRef.current = Date.now();
                return;
            }
            if (
                document.visibilityState === "visible" &&
                hiddenAtRef.current !== null &&
                Date.now() - hiddenAtRef.current >= RESYNC_STALE_MS
            ) {
                hiddenAtRef.current = null;
                void syncAll();
            }
        }

        document.addEventListener("visibilitychange", handleVisibilityChange);
        return () => {
            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange,
            );
        };
    }, [syncAll]);

    const refreshExercises = useCallback(async () => {
        // Exercise edits (rename, muscle group, tracking type) also affect
        // joined fields on cached workout sets and menu items.
        await syncAll();
    }, [syncAll]);

    const refreshMenus = useCallback(async () => {
        try {
            const res = await fetch("/api/menus", { cache: "no-store" });
            if (res.ok) {
                const data = (await res.json()) as {
                    menus: WorkoutMenuWithItems[];
                };
                setMenus(data.menus);
            }
        } catch {
            // Keep existing in-memory state on transient failure.
        }
    }, []);

    const addSets = useCallback(
        (created: WorkoutSetWithExercise[]) => {
            if (created.length === 0) return;

            setSets((prev) => {
                const byId = new Map<number, WorkoutSetWithExercise>();
                for (const row of prev) byId.set(row.id, row);
                for (const row of created) byId.set(row.id, row);
                return Array.from(byId.values()).sort(compareSetsDesc);
            });

            let hasUnknownExercise = false;
            setExercises((prev) => {
                const counts = new Map<
                    number,
                    { count: number; latestDate: string }
                >();
                for (const row of created) {
                    const existing = counts.get(row.exerciseId);
                    if (!existing) {
                        counts.set(row.exerciseId, {
                            count: 1,
                            latestDate: row.date,
                        });
                    } else {
                        existing.count += 1;
                        if (row.date > existing.latestDate) {
                            existing.latestDate = row.date;
                        }
                    }
                }

                const knownIds = new Set(prev.map((e) => e.id));
                for (const id of counts.keys()) {
                    if (!knownIds.has(id)) {
                        hasUnknownExercise = true;
                    }
                }

                return prev
                    .map((ex) => {
                        const delta = counts.get(ex.id);
                        if (!delta) return ex;
                        const nextLastUsed =
                            ex.lastUsedDate === null ||
                            delta.latestDate > ex.lastUsedDate
                                ? delta.latestDate
                                : ex.lastUsedDate;
                        return {
                            ...ex,
                            lastUsedDate: nextLastUsed,
                            totalSets: ex.totalSets + delta.count,
                        };
                    })
                    .sort(compareExercisesByRecency);
            });

            if (hasUnknownExercise) {
                void syncAll();
            }
        },
        [syncAll],
    );

    const updateSet = useCallback((updated: WorkoutSetWithExercise) => {
        setSets((prev) =>
            prev
                .map((s) => (s.id === updated.id ? updated : s))
                .sort(compareSetsDesc),
        );
    }, []);

    const removeSet = useCallback((id: number) => {
        setSets((prev) => prev.filter((s) => s.id !== id));
    }, []);

    const addExercise = useCallback((created: ExerciseWithRecency) => {
        setExercises((prev) => {
            if (prev.some((e) => e.id === created.id)) return prev;
            return [created, ...prev];
        });
    }, []);

    const recentSets = useMemo(() => sets.slice(0, 30), [sets]);
    const workoutEntries = useMemo(() => sets.map(toWorkoutEntry), [sets]);
    const calendarEntries = useMemo(
        () => sets.map((set) => ({ date: set.date, completed: true })),
        [sets],
    );

    const value = useMemo<WorkoutDataContextValue>(
        () => ({
            sets,
            recentSets,
            workoutEntries,
            calendarEntries,
            exercises,
            menus,
            addSets,
            updateSet,
            removeSet,
            addExercise,
            refreshExercises,
            refreshMenus,
            syncAll,
        }),
        [
            sets,
            recentSets,
            workoutEntries,
            calendarEntries,
            exercises,
            menus,
            addSets,
            updateSet,
            removeSet,
            addExercise,
            refreshExercises,
            refreshMenus,
            syncAll,
        ],
    );

    return (
        <WorkoutDataContext.Provider value={value}>
            {children}
        </WorkoutDataContext.Provider>
    );
}

export function useWorkoutData(): WorkoutDataContextValue {
    const ctx = useContext(WorkoutDataContext);
    if (!ctx) {
        throw new Error(
            "useWorkoutData must be used within a WorkoutDataProvider",
        );
    }
    return ctx;
}
