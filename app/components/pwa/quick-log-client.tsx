"use client";

import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import {
    Activity,
    CheckCircle2,
    Dumbbell,
    ListChecks,
    Plus,
    Search,
    Trash2,
    X,
} from "lucide-react";
import { formatLocalDateKey } from "@/lib/date";
import type {
    ExerciseWithRecency,
    WorkoutMenuWithItems,
    WorkoutSetWithExercise,
} from "@/lib/db/repository";
import {
    MUSCLE_GROUPS,
    RUN_TYPES,
    type MuscleGroup,
    type TrackingType,
} from "@/lib/workouts/domain";
import {
    buildLogWorkoutCommand,
    effectiveMenuId,
    filterStrengthExercises,
    initialQuickLogState,
    isMenuPrefillLoading,
    livePace as selectLivePace,
    loggedMessage,
    menuSignature,
    quickLogReducer,
    submitButton as selectSubmitButton,
    type LastSession,
    type SetField,
} from "@/lib/workouts/quick-log-state";
import { useAuth } from "./auth-provider";
import { DurationHmsInput } from "./duration-hms-input";
import { RecentWorkoutsFeed } from "./recent-workouts-feed";

const STRENGTH_TRACKING_OPTIONS: { value: Exclude<TrackingType, "cardio">; label: string }[] = [
    { value: "weighted", label: "Weighted (kg + reps)" },
    { value: "bodyweight", label: "Bodyweight (reps)" },
    { value: "timed", label: "Timed Hold (sec)" },
];

export function QuickLogClient({
    initialExercises,
    initialRecentSets,
    initialMenus = [],
    preferredMenuId = null,
    onOpenMenuManager,
    onSelectSet,
    onWorkoutsLogged,
    onExerciseCreated,
    headerActions,
}: {
    initialExercises: ExerciseWithRecency[];
    initialRecentSets: WorkoutSetWithExercise[];
    initialMenus?: WorkoutMenuWithItems[];
    preferredMenuId?: number | null;
    onOpenMenuManager?: (startCreating?: boolean) => void;
    onSelectSet?: (set: WorkoutSetWithExercise) => void;
    onWorkoutsLogged?: (sets: WorkoutSetWithExercise[]) => void;
    onExerciseCreated?: (exercise: ExerciseWithRecency) => void;
    headerActions?: React.ReactNode;
}) {
    const { authenticated, openUnlockModal } = useAuth();

    // The draft being logged, in all three modes (lib/workouts/quick-log-state.ts)
    const [state, dispatch] = useReducer(quickLogReducer, undefined, () =>
        initialQuickLogState({
            date: formatLocalDateKey(),
            hasMenus: initialMenus.length > 0,
            exerciseId:
                initialExercises.find((e) => e.trackingType !== "cardio")
                    ?.id ?? null,
        }),
    );
    const { mode, date } = state;
    const {
        exerciseId: selectedExerciseId,
        sets,
        prefillDate,
        loadingPrefill,
        notes: strengthNotes,
    } = state.strength;
    const menuDrafts = state.menu.drafts;
    const {
        runType,
        distanceKm,
        duration: cardioDuration,
        notes: cardioNotes,
    } = state.cardio;

    const [exercises, setExercises] =
        useState<ExerciseWithRecency[]>(initialExercises);
    const [recentSets, setRecentSets] =
        useState<WorkoutSetWithExercise[]>(initialRecentSets);
    const menus = initialMenus;

    // Sync when parent server props refresh (e.g. after edit/delete in Ticket 05)
    useEffect(() => {
        setExercises(initialExercises);
    }, [initialExercises]);

    useEffect(() => {
        setRecentSets(initialRecentSets);
    }, [initialRecentSets]);

    // Menu selection
    const [selectedMenuId, setSelectedMenuId] = useState<number | null>(
        () => initialMenus[0]?.id ?? null,
    );
    const effectiveSelectedMenuId = useMemo(
        () => effectiveMenuId(menus, selectedMenuId, preferredMenuId),
        [menus, selectedMenuId, preferredMenuId],
    );

    // Exercise search
    const [search, setSearch] = useState("");

    // Inline "+ New exercise" state
    const [creatingExercise, setCreatingExercise] = useState(false);
    const [newExName, setNewExName] = useState("");
    const [newExMuscle, setNewExMuscle] = useState<MuscleGroup | "">("chest");
    const [newExTracking, setNewExTracking] =
        useState<Exclude<TrackingType, "cardio">>("weighted");
    const [newExError, setNewExError] = useState<string | null>(null);
    const [savingExercise, setSavingExercise] = useState(false);

    // Feedback state
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirmation, setConfirmation] = useState<string | null>(null);

    const filteredExercises = useMemo(
        () => filterStrengthExercises(exercises, search),
        [exercises, search],
    );

    const selectedExercise = useMemo(
        () =>
            exercises.find(
                (e) =>
                    e.trackingType !== "cardio" && e.id === selectedExerciseId,
            ) ?? null,
        [exercises, selectedExerciseId],
    );

    const selectedMenu = useMemo(
        () => menus.find((m) => m.id === effectiveSelectedMenuId) ?? null,
        [menus, effectiveSelectedMenuId],
    );

    const selectedMenuSignature = useMemo(
        () => menuSignature(selectedMenu),
        [selectedMenu],
    );

    const loadingMenuPrefill = isMenuPrefillLoading(state, selectedMenu);

    // Auto pre-fill every exercise in the selected menu from its last logged session
    useEffect(() => {
        if (!selectedMenu) {
            return;
        }
        let cancelled = false;
        const loaded = (sessions: Record<number, LastSession | null>) => {
            if (!cancelled) {
                dispatch({
                    type: "menuPrefillLoaded",
                    menu: selectedMenu,
                    sessions,
                });
            }
        };

        fetch(`/api/menus/${selectedMenu.id}/last-sessions`, {
            cache: "no-store",
        })
            .then((res) => (res.ok ? res.json() : null))
            .then(
                (
                    data: {
                        sessions: Record<number, LastSession | null>;
                    } | null,
                ) => loaded(data?.sessions ?? {}),
            )
            .catch(() => loaded({}));

        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedMenuSignature]);

    function handleToggleMenuExercise(exerciseId: number) {
        dispatch({ type: "toggleMenuExercise", exerciseId });
    }

    function handleAddMenuSet(exerciseId: number) {
        dispatch({ type: "addMenuSet", exerciseId });
    }

    function handleRemoveMenuSet(exerciseId: number, key: string) {
        dispatch({ type: "removeMenuSet", exerciseId, key });
    }

    function handleUpdateMenuSet(
        exerciseId: number,
        key: string,
        field: SetField,
        value: string,
    ) {
        dispatch({ type: "updateMenuSet", exerciseId, key, field, value });
    }

    // Auto pre-fill from last session whenever selected exercise changes
    useEffect(() => {
        dispatch({ type: "strengthPrefillStarted" });
        if (!selectedExerciseId) return;
        let cancelled = false;
        const loaded = (session: LastSession | null) => {
            if (!cancelled) {
                dispatch({
                    type: "strengthPrefillLoaded",
                    exerciseId: selectedExerciseId,
                    session,
                });
            }
        };

        fetch(`/api/exercises/${selectedExerciseId}/last-session`, {
            cache: "no-store",
        })
            .then((res) => (res.ok ? res.json() : null))
            .then((data: { session: LastSession | null } | null) =>
                loaded(data?.session ?? null),
            )
            .catch(() => loaded(null));

        return () => {
            cancelled = true;
        };
    }, [selectedExerciseId]);

    const livePace = selectLivePace(state);

    function handleAddSet() {
        dispatch({ type: "addSet" });
    }

    function handleRemoveSet(key: string) {
        dispatch({ type: "removeSet", key });
    }

    function handleUpdateSet(key: string, field: SetField, value: string) {
        dispatch({ type: "updateSet", key, field, value });
    }

    const createNewExercise = useCallback(async () => {
        if (!newExName.trim()) {
            setNewExError("Enter an exercise name.");
            return;
        }
        setSavingExercise(true);
        setNewExError(null);
        try {
            const res = await fetch("/api/exercises", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: newExName.trim(),
                    muscleGroup: newExMuscle || null,
                    trackingType: newExTracking,
                }),
            });
            if (res.status === 401) {
                openUnlockModal(() => void createNewExercise());
                return;
            }
            const data = (await res.json()) as {
                exercise?: ExerciseWithRecency;
                error?: string;
            };
            if (!res.ok || !data.exercise) {
                setNewExError(data.error ?? "Failed to create exercise.");
                return;
            }
            const created: ExerciseWithRecency = {
                ...data.exercise,
                lastUsedDate: null,
                totalSets: 0,
            };
            setExercises((prev) => [created, ...prev]);
            onExerciseCreated?.(created);
            dispatch({ type: "selectExercise", exerciseId: created.id });
            setSearch("");
            setNewExName("");
            setCreatingExercise(false);
            setConfirmation(`Added "${created.name}" to your exercises.`);
        } catch {
            setNewExError("Network error while creating exercise.");
        } finally {
            setSavingExercise(false);
        }
    }, [
        newExName,
        newExMuscle,
        newExTracking,
        openUnlockModal,
        onExerciseCreated,
    ]);

    const submitWorkout = useCallback(async () => {
        setError(null);
        setConfirmation(null);

        const built = buildLogWorkoutCommand(state);
        if (!built.ok) {
            setError(built.error);
            return;
        }

        setSubmitting(true);
        try {
            const res = await fetch("/api/workouts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(built.command),
            });

            if (res.status === 401) {
                openUnlockModal(() => void submitWorkout());
                return;
            }

            const data = (await res.json()) as {
                sets?: WorkoutSetWithExercise[];
                error?: string;
            };

            if (!res.ok) {
                setError(data.error ?? "Could not save workout.");
                return;
            }

            const createdSets = data.sets ?? [];
            if (createdSets.length > 0) {
                setRecentSets((prev) =>
                    [...createdSets, ...prev].slice(0, 30),
                );
                onWorkoutsLogged?.(createdSets);
            }

            dispatch({ type: "logged", mode: state.mode });
            setConfirmation(
                loggedMessage(state, createdSets.length, {
                    menu: selectedMenu,
                    exercise: selectedExercise,
                }),
            );
        } catch {
            setError("Network error while saving workout.");
        } finally {
            setSubmitting(false);
        }
    }, [state, selectedMenu, selectedExercise, openUnlockModal, onWorkoutsLogged]);

    const submit = selectSubmitButton(state, {
        menu: selectedMenu,
        exercise: selectedExercise,
        submitting,
    });

    function handleFormSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!authenticated) {
            openUnlockModal(() => void submitWorkout());
            return;
        }
        void submitWorkout();
    }

    return (
        <div className="space-y-6">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-strong">
                        Quick-Log
                    </h1>
                    <p className="mt-1 text-sm text-muted">
                        Record strength sets or cardio runs directly to your log.
                    </p>
                </div>
                {headerActions}
            </header>

            <form
                onSubmit={handleFormSubmit}
                className="space-y-5 rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5"
            >
                {/* Mode toggle + Date selector */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div
                        role="tablist"
                        aria-label="Workout mode"
                        className="inline-flex rounded-lg border border-border bg-background/60 p-1"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mode === "menu"}
                            onClick={() => {
                                dispatch({ type: "setMode", mode: "menu" });
                                setError(null);
                            }}
                            className={[
                                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition",
                                mode === "menu"
                                    ? "bg-active-wash text-strong"
                                    : "text-muted hover:text-strong",
                            ].join(" ")}
                        >
                            <ListChecks className="h-4 w-4" />
                            Menu
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mode === "strength"}
                            onClick={() => {
                                dispatch({ type: "setMode", mode: "strength" });
                                setError(null);
                            }}
                            className={[
                                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition",
                                mode === "strength"
                                    ? "bg-active-wash text-strong"
                                    : "text-muted hover:text-strong",
                            ].join(" ")}
                        >
                            <Dumbbell className="h-4 w-4" />
                            Exercise
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mode === "cardio"}
                            onClick={() => {
                                dispatch({ type: "setMode", mode: "cardio" });
                                setError(null);
                            }}
                            className={[
                                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition",
                                mode === "cardio"
                                    ? "bg-active-wash text-strong"
                                    : "text-muted hover:text-strong",
                            ].join(" ")}
                        >
                            <Activity className="h-4 w-4" />
                            Cardio
                        </button>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-medium text-muted">
                        <span>Date</span>
                        <input
                            type="date"
                            value={date}
                            onChange={(e) =>
                                dispatch({ type: "setDate", date: e.target.value })
                            }
                            className="h-9 rounded-lg border border-border bg-control px-2.5 text-sm text-strong tabular-nums focus:border-accent focus:outline-none"
                        />
                    </label>
                </div>

                {mode === "menu" ? (
                    <div className="space-y-4">
                        {menus.length === 0 ? (
                            <div className="space-y-3 rounded-lg border border-dashed border-border p-5 text-center">
                                <p className="text-sm font-medium text-strong">
                                    No workout menus yet
                                </p>
                                <p className="text-xs text-muted">
                                    Create a menu like Push Day, Leg Day, or
                                    Shoulder Day to log all exercises at once.
                                </p>
                                {onOpenMenuManager ? (
                                    <button
                                        type="button"
                                        onClick={() => onOpenMenuManager(true)}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-background transition hover:opacity-90"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Create your first menu
                                    </button>
                                ) : null}
                            </div>
                        ) : (
                            <>
                                {/* Menu picker */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-medium tracking-wide text-muted uppercase">
                                            Menu
                                        </span>
                                        {onOpenMenuManager ? (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onOpenMenuManager(true)
                                                }
                                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-accent transition hover:bg-accent-soft"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                New menu
                                            </button>
                                        ) : null}
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {menus.map((m) => {
                                            const active =
                                                m.id ===
                                                effectiveSelectedMenuId;
                                            return (
                                                <button
                                                    key={m.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedMenuId(m.id);
                                                        setError(null);
                                                    }}
                                                    className={[
                                                        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                                                        active
                                                            ? "border-accent bg-accent-soft text-strong"
                                                            : "border-border bg-control text-muted hover:text-strong",
                                                    ].join(" ")}
                                                >
                                                    <span>{m.name}</span>
                                                    <span className="text-[10px] tabular-nums text-faint">
                                                        {m.items.length}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {loadingMenuPrefill ? (
                                    <p className="py-4 text-center text-xs text-muted">
                                        Loading last session sets…
                                    </p>
                                ) : (
                                    <div className="space-y-3">
                                        {menuDrafts.map((ex) => (
                                            <div
                                                key={ex.exerciseId}
                                                className={[
                                                    "rounded-lg border border-border bg-background/40 p-3 transition",
                                                    ex.included
                                                        ? ""
                                                        : "opacity-60",
                                                ].join(" ")}
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <label className="flex cursor-pointer items-center gap-2.5">
                                                        <input
                                                            type="checkbox"
                                                            checked={
                                                                ex.included
                                                            }
                                                            onChange={() =>
                                                                handleToggleMenuExercise(
                                                                    ex.exerciseId,
                                                                )
                                                            }
                                                            aria-label={`Include ${ex.exerciseName}`}
                                                            className="h-4 w-4 rounded border-border accent-accent"
                                                        />
                                                        <span className="text-sm font-medium text-strong">
                                                            {ex.exerciseName}
                                                        </span>
                                                        <span className="rounded-full bg-soft-wash px-2 py-0.5 text-[11px] capitalize text-muted">
                                                            {ex.trackingType}
                                                        </span>
                                                    </label>

                                                    {!ex.included ? (
                                                        <span className="text-xs text-faint">
                                                            Skipped
                                                        </span>
                                                    ) : ex.prefillDate ? (
                                                        <span className="text-xs text-accent tabular-nums">
                                                            Last:{" "}
                                                            {ex.prefillDate}
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-faint">
                                                            First log
                                                        </span>
                                                    )}
                                                </div>

                                                {ex.included ? (
                                                    <div className="mt-3 space-y-2">
                                                        {ex.sets.map(
                                                            (row, idx) => (
                                                                <div
                                                                    key={
                                                                        row.key
                                                                    }
                                                                    className="flex items-center gap-2"
                                                                >
                                                                    <span className="w-7 text-center text-xs font-medium text-muted tabular-nums">
                                                                        #
                                                                        {idx +
                                                                            1}
                                                                    </span>

                                                                    {ex.trackingType ===
                                                                    "weighted" ? (
                                                                        <>
                                                                            <div className="flex-1">
                                                                                <input
                                                                                    type="number"
                                                                                    inputMode="decimal"
                                                                                    step="0.5"
                                                                                    min="0"
                                                                                    aria-label={`${ex.exerciseName} set ${idx + 1} weight (kg)`}
                                                                                    placeholder="Weight (kg)"
                                                                                    value={
                                                                                        row.weightKg
                                                                                    }
                                                                                    onChange={(
                                                                                        e,
                                                                                    ) =>
                                                                                        handleUpdateMenuSet(
                                                                                            ex.exerciseId,
                                                                                            row.key,
                                                                                            "weightKg",
                                                                                            e
                                                                                                .target
                                                                                                .value,
                                                                                        )
                                                                                    }
                                                                                    className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                                                                                />
                                                                            </div>
                                                                            <div className="flex-1">
                                                                                <input
                                                                                    type="number"
                                                                                    inputMode="numeric"
                                                                                    step="1"
                                                                                    min="1"
                                                                                    aria-label={`${ex.exerciseName} set ${idx + 1} reps`}
                                                                                    placeholder="Reps"
                                                                                    value={
                                                                                        row.reps
                                                                                    }
                                                                                    onChange={(
                                                                                        e,
                                                                                    ) =>
                                                                                        handleUpdateMenuSet(
                                                                                            ex.exerciseId,
                                                                                            row.key,
                                                                                            "reps",
                                                                                            e
                                                                                                .target
                                                                                                .value,
                                                                                        )
                                                                                    }
                                                                                    className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                                                                                />
                                                                            </div>
                                                                        </>
                                                                    ) : null}

                                                                    {ex.trackingType ===
                                                                    "bodyweight" ? (
                                                                        <div className="flex-1">
                                                                            <input
                                                                                type="number"
                                                                                inputMode="numeric"
                                                                                step="1"
                                                                                min="1"
                                                                                aria-label={`${ex.exerciseName} set ${idx + 1} reps`}
                                                                                placeholder="Reps"
                                                                                value={
                                                                                    row.reps
                                                                                }
                                                                                onChange={(
                                                                                    e,
                                                                                ) =>
                                                                                    handleUpdateMenuSet(
                                                                                        ex.exerciseId,
                                                                                        row.key,
                                                                                        "reps",
                                                                                        e
                                                                                            .target
                                                                                            .value,
                                                                                    )
                                                                                }
                                                                                className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                                                                            />
                                                                        </div>
                                                                    ) : null}

                                                                    {ex.trackingType ===
                                                                    "timed" ? (
                                                                        <div className="flex-1">
                                                                            <input
                                                                                type="number"
                                                                                inputMode="numeric"
                                                                                step="1"
                                                                                min="1"
                                                                                aria-label={`${ex.exerciseName} set ${idx + 1} duration (seconds)`}
                                                                                placeholder="Hold duration (sec)"
                                                                                value={
                                                                                    row.durationSec
                                                                                }
                                                                                onChange={(
                                                                                    e,
                                                                                ) =>
                                                                                    handleUpdateMenuSet(
                                                                                        ex.exerciseId,
                                                                                        row.key,
                                                                                        "durationSec",
                                                                                        e
                                                                                            .target
                                                                                            .value,
                                                                                    )
                                                                                }
                                                                                className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                                                                            />
                                                                        </div>
                                                                    ) : null}

                                                                    {ex.sets
                                                                        .length >
                                                                    1 ? (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                handleRemoveMenuSet(
                                                                                    ex.exerciseId,
                                                                                    row.key,
                                                                                )
                                                                            }
                                                                            aria-label={`Remove ${ex.exerciseName} set ${idx + 1}`}
                                                                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border text-muted transition hover:bg-danger-soft hover:text-danger"
                                                                        >
                                                                            <Trash2 className="h-4 w-4" />
                                                                        </button>
                                                                    ) : null}
                                                                </div>
                                                            ),
                                                        )}

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleAddMenuSet(
                                                                    ex.exerciseId,
                                                                )
                                                            }
                                                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-control px-2.5 text-xs font-medium text-strong transition hover:bg-hover-wash"
                                                        >
                                                            <Plus className="h-3 w-3" />
                                                            Add set
                                                        </button>
                                                    </div>
                                                ) : null}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                ) : mode === "strength" ? (
                    <div className="space-y-4">
                        {/* Searchable exercise picker */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-muted uppercase tracking-wide">
                                    Exercise
                                </span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCreatingExercise((v) => !v);
                                        setNewExError(null);
                                        if (!creatingExercise && search.trim()) {
                                            setNewExName(search.trim());
                                        }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-accent transition hover:bg-accent-soft"
                                >
                                    {creatingExercise ? (
                                        <>
                                            <X className="h-3.5 w-3.5" />
                                            Cancel
                                        </>
                                    ) : (
                                        <>
                                            <Plus className="h-3.5 w-3.5" />
                                            New exercise
                                        </>
                                    )}
                                </button>
                            </div>

                            {creatingExercise ? (
                                <div className="space-y-3 rounded-lg border border-border bg-background/50 p-3">
                                    <input
                                        type="text"
                                        value={newExName}
                                        onChange={(e) =>
                                            setNewExName(e.target.value)
                                        }
                                        placeholder="Exercise name (e.g. Incline Dumbbell Press)"
                                        className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong placeholder:text-faint focus:border-accent focus:outline-none"
                                    />
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        <select
                                            value={newExMuscle}
                                            onChange={(e) =>
                                                setNewExMuscle(
                                                    e.target.value as
                                                        | MuscleGroup
                                                        | "",
                                                )
                                            }
                                            aria-label="Muscle group"
                                            className="h-10 rounded-lg border border-border bg-control px-2.5 text-sm capitalize text-strong focus:border-accent focus:outline-none"
                                        >
                                            <option value="">
                                                No muscle group
                                            </option>
                                            {MUSCLE_GROUPS.map((m) => (
                                                <option
                                                    key={m}
                                                    value={m}
                                                    className="capitalize"
                                                >
                                                    {m}
                                                </option>
                                            ))}
                                        </select>
                                        <select
                                            value={newExTracking}
                                            onChange={(e) =>
                                                setNewExTracking(
                                                    e.target.value as Exclude<
                                                        TrackingType,
                                                        "cardio"
                                                    >,
                                                )
                                            }
                                            aria-label="Tracking type"
                                            className="h-10 rounded-lg border border-border bg-control px-2.5 text-sm text-strong focus:border-accent focus:outline-none"
                                        >
                                            {STRENGTH_TRACKING_OPTIONS.map(
                                                (opt) => (
                                                    <option
                                                        key={opt.value}
                                                        value={opt.value}
                                                    >
                                                        {opt.label}
                                                    </option>
                                                ),
                                            )}
                                        </select>
                                    </div>
                                    {newExError ? (
                                        <p className="text-xs font-medium text-danger">
                                            {newExError}
                                        </p>
                                    ) : null}
                                    <button
                                        type="button"
                                        disabled={savingExercise}
                                        onClick={() => {
                                            if (!authenticated) {
                                                openUnlockModal(
                                                    () =>
                                                        void createNewExercise(),
                                                );
                                                return;
                                            }
                                            void createNewExercise();
                                        }}
                                        className="h-9 rounded-lg bg-accent px-3.5 text-xs font-semibold text-background transition hover:opacity-90 disabled:opacity-50"
                                    >
                                        {savingExercise
                                            ? "Creating…"
                                            : "Create & Select"}
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <div className="relative">
                                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-faint" />
                                        <input
                                            type="search"
                                            value={search}
                                            onChange={(e) =>
                                                setSearch(e.target.value)
                                            }
                                            placeholder="Search exercises (recent first)…"
                                            className="h-10 w-full rounded-lg border border-border bg-control pr-3 pl-9 text-sm text-strong placeholder:text-faint focus:border-accent focus:outline-none"
                                        />
                                    </div>

                                    {filteredExercises.length === 0 ? (
                                        <p className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted">
                                            No matching exercises. Tap{" "}
                                            <span className="font-medium text-accent">
                                                + New exercise
                                            </span>{" "}
                                            to add one.
                                        </p>
                                    ) : (
                                        <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border bg-background/40 p-2">
                                            {filteredExercises.map((ex) => {
                                                const active =
                                                    ex.id ===
                                                    selectedExerciseId;
                                                return (
                                                    <button
                                                        key={ex.id}
                                                        type="button"
                                                        onClick={() =>
                                                            dispatch({
                                                                type: "selectExercise",
                                                                exerciseId: ex.id,
                                                            })
                                                        }
                                                        className={[
                                                            "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
                                                            active
                                                                ? "border-accent bg-accent-soft text-strong"
                                                                : "border-border bg-control text-muted hover:text-strong",
                                                        ].join(" ")}
                                                    >
                                                        <span>{ex.name}</span>
                                                        {ex.muscleGroup ? (
                                                            <span className="text-[10px] capitalize text-faint">
                                                                {ex.muscleGroup}
                                                            </span>
                                                        ) : null}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* Dynamic set rows */}
                        {selectedExercise ? (
                            <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-medium tracking-wide text-muted uppercase">
                                            Sets — {selectedExercise.name}
                                        </span>
                                        <span className="rounded-full bg-soft-wash px-2 py-0.5 text-[11px] capitalize text-muted">
                                            {selectedExercise.trackingType}
                                        </span>
                                    </div>
                                    {loadingPrefill ? (
                                        <span className="text-xs text-faint">
                                            Loading last session…
                                        </span>
                                    ) : prefillDate ? (
                                        <span className="text-xs text-accent tabular-nums">
                                            Pre-filled from {prefillDate}
                                        </span>
                                    ) : null}
                                </div>

                                <div className="space-y-2">
                                    {sets.map((row, idx) => (
                                        <div
                                            key={row.key}
                                            className="flex items-center gap-2"
                                        >
                                            <span className="w-7 text-center text-xs font-medium text-muted tabular-nums">
                                                #{idx + 1}
                                            </span>

                                            {selectedExercise.trackingType ===
                                            "weighted" ? (
                                                <>
                                                    <div className="flex-1">
                                                        <input
                                                            type="number"
                                                            inputMode="decimal"
                                                            step="0.5"
                                                            min="0"
                                                            aria-label={`Set ${idx + 1} weight (kg)`}
                                                            placeholder="Weight (kg)"
                                                            value={row.weightKg}
                                                            onChange={(e) =>
                                                                handleUpdateSet(
                                                                    row.key,
                                                                    "weightKg",
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                                                        />
                                                    </div>
                                                    <div className="flex-1">
                                                        <input
                                                            type="number"
                                                            inputMode="numeric"
                                                            step="1"
                                                            min="1"
                                                            aria-label={`Set ${idx + 1} reps`}
                                                            placeholder="Reps"
                                                            value={row.reps}
                                                            onChange={(e) =>
                                                                handleUpdateSet(
                                                                    row.key,
                                                                    "reps",
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                                                        />
                                                    </div>
                                                </>
                                            ) : null}

                                            {selectedExercise.trackingType ===
                                            "bodyweight" ? (
                                                <div className="flex-1">
                                                    <input
                                                        type="number"
                                                        inputMode="numeric"
                                                        step="1"
                                                        min="1"
                                                        aria-label={`Set ${idx + 1} reps`}
                                                        placeholder="Reps"
                                                        value={row.reps}
                                                        onChange={(e) =>
                                                            handleUpdateSet(
                                                                row.key,
                                                                "reps",
                                                                e.target.value,
                                                            )
                                                        }
                                                        className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                                                    />
                                                </div>
                                            ) : null}

                                            {selectedExercise.trackingType ===
                                            "timed" ? (
                                                <div className="flex-1">
                                                    <input
                                                        type="number"
                                                        inputMode="numeric"
                                                        step="1"
                                                        min="1"
                                                        aria-label={`Set ${idx + 1} duration (seconds)`}
                                                        placeholder="Hold duration (sec)"
                                                        value={row.durationSec}
                                                        onChange={(e) =>
                                                            handleUpdateSet(
                                                                row.key,
                                                                "durationSec",
                                                                e.target.value,
                                                            )
                                                        }
                                                        className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                                                    />
                                                </div>
                                            ) : null}

                                            {sets.length > 1 ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleRemoveSet(row.key)
                                                    }
                                                    aria-label={`Remove set ${idx + 1}`}
                                                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border text-muted transition hover:bg-danger-soft hover:text-danger"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            ) : null}
                                        </div>
                                    ))}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <button
                                        type="button"
                                        onClick={handleAddSet}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-control px-3 text-xs font-medium text-strong transition hover:bg-hover-wash"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Add set
                                    </button>
                                </div>

                                <input
                                    type="text"
                                    value={strengthNotes}
                                    onChange={(e) =>
                                        dispatch({
                                            type: "setStrengthNotes",
                                            notes: e.target.value,
                                        })
                                    }
                                    placeholder="Optional notes…"
                                    className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong placeholder:text-faint focus:border-accent focus:outline-none"
                                />
                            </div>
                        ) : null}
                    </div>
                ) : (
                    /* Cardio Mode */
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <span className="text-xs font-medium tracking-wide text-muted uppercase">
                                Run type
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                                {RUN_TYPES.map((rt) => {
                                    const active = runType === rt;
                                    return (
                                        <button
                                            key={rt}
                                            type="button"
                                            onClick={() =>
                                                dispatch({ type: "setRunType", runType: rt })
                                            }
                                            className={[
                                                "rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                                                active
                                                    ? "border-accent bg-accent-soft text-strong"
                                                    : "border-border bg-control text-muted hover:text-strong",
                                            ].join(" ")}
                                        >
                                            {rt}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
                            <label className="space-y-1">
                                <span className="text-xs font-medium text-muted">
                                    Distance (km)
                                </span>
                                <input
                                    type="number"
                                    inputMode="decimal"
                                    step="0.01"
                                    min="0.01"
                                    placeholder="5.00"
                                    value={distanceKm}
                                    onChange={(e) =>
                                        dispatch({
                                            type: "setDistance",
                                            distanceKm: e.target.value,
                                        })
                                    }
                                    className="h-11 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                                />
                            </label>
                            <DurationHmsInput
                                value={cardioDuration}
                                onChange={(duration) =>
                                    dispatch({ type: "setDuration", duration })
                                }
                                size="lg"
                            />
                        </div>

                        {livePace ? (
                            <p className="text-xs text-muted tabular-nums">
                                Estimated pace:{" "}
                                <span className="font-semibold text-strong">
                                    {livePace} /km
                                </span>
                            </p>
                        ) : null}

                        <input
                            type="text"
                            value={cardioNotes}
                            onChange={(e) =>
                                dispatch({
                                    type: "setCardioNotes",
                                    notes: e.target.value,
                                })
                            }
                            placeholder="Optional notes…"
                            className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong placeholder:text-faint focus:border-accent focus:outline-none"
                        />
                    </div>
                )}

                {error ? (
                    <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
                        {error}
                    </p>
                ) : null}

                {confirmation ? (
                    <p className="flex items-center gap-2 rounded-lg bg-accent-soft px-3 py-2 text-xs font-medium text-accent">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{confirmation}</span>
                    </p>
                ) : null}

                <button
                    type="submit"
                    disabled={submit.disabled}
                    className="h-11 w-full rounded-xl bg-accent px-4 text-sm font-semibold text-background transition hover:opacity-90 disabled:opacity-50"
                >
                    {submit.label}
                </button>
            </form>

            <RecentWorkoutsFeed
                sets={recentSets}
                onSelectSet={onSelectSet}
                emptyMessage="No workouts logged yet. Log your first set or run above."
            />
        </div>
    );
}
