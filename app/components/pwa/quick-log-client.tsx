"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
    type RunType,
    type TrackingType,
} from "@/lib/db/schema";
import { formatPace } from "@/lib/cardio/format-pace";
import { useAuth } from "./auth-provider";
import { RecentWorkoutsFeed } from "./recent-workouts-feed";

type SetDraft = {
    key: string;
    weightKg: string;
    reps: string;
    durationSec: string;
};

type LastSessionPayload = {
    date: string;
    sets: {
        weightKg: number | null;
        reps: number | null;
        durationSec: number | null;
    }[];
};

type MenuExerciseDraft = {
    exerciseId: number;
    exerciseName: string;
    muscleGroup: MuscleGroup | null;
    trackingType: Exclude<TrackingType, "cardio">;
    included: boolean;
    prefillDate: string | null;
    sets: SetDraft[];
};

function makeDraft(overrides: Partial<Omit<SetDraft, "key">> = {}): SetDraft {
    return {
        key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        weightKg: overrides.weightKg ?? "",
        reps: overrides.reps ?? "",
        durationSec: overrides.durationSec ?? "",
    };
}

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

    const [mode, setMode] = useState<"menu" | "strength" | "cardio">(() =>
        initialMenus.length > 0 ? "menu" : "strength",
    );
    const [date, setDate] = useState(() => formatLocalDateKey());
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

    // Menu state
    const [selectedMenuId, setSelectedMenuId] = useState<number | null>(
        () => initialMenus[0]?.id ?? null,
    );
    const [menuDrafts, setMenuDrafts] = useState<MenuExerciseDraft[]>([]);
    const [loadedMenuSignature, setLoadedMenuSignature] = useState<string>("");

    const effectiveSelectedMenuId = useMemo(() => {
        if (
            selectedMenuId !== null &&
            menus.some((m) => m.id === selectedMenuId)
        ) {
            return selectedMenuId;
        }
        if (
            preferredMenuId !== null &&
            menus.some((m) => m.id === preferredMenuId)
        ) {
            return preferredMenuId;
        }
        return menus[0]?.id ?? null;
    }, [menus, selectedMenuId, preferredMenuId]);

    // Strength state
    const [search, setSearch] = useState("");
    const [selectedExerciseId, setSelectedExerciseId] = useState<number | null>(
        () =>
            initialExercises.find((e) => e.trackingType !== "cardio")?.id ??
            null,
    );
    const [sets, setSets] = useState<SetDraft[]>([makeDraft()]);
    const [prefillDate, setPrefillDate] = useState<string | null>(null);
    const [loadingPrefill, setLoadingPrefill] = useState(false);
    const [strengthNotes, setStrengthNotes] = useState("");

    // Inline "+ New exercise" state
    const [creatingExercise, setCreatingExercise] = useState(false);
    const [newExName, setNewExName] = useState("");
    const [newExMuscle, setNewExMuscle] = useState<MuscleGroup | "">("chest");
    const [newExTracking, setNewExTracking] =
        useState<Exclude<TrackingType, "cardio">>("weighted");
    const [newExError, setNewExError] = useState<string | null>(null);
    const [savingExercise, setSavingExercise] = useState(false);

    // Cardio state
    const [runType, setRunType] = useState<RunType>("Easy Run");
    const [distanceKm, setDistanceKm] = useState("");
    const [durationMin, setDurationMin] = useState("");
    const [cardioNotes, setCardioNotes] = useState("");

    // Feedback state
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirmation, setConfirmation] = useState<string | null>(null);

    const strengthExercises = useMemo(
        () => exercises.filter((e) => e.trackingType !== "cardio"),
        [exercises],
    );

    const filteredExercises = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return strengthExercises;
        return strengthExercises.filter(
            (e) =>
                e.name.toLowerCase().includes(q) ||
                (e.muscleGroup ?? "").toLowerCase().includes(q),
        );
    }, [strengthExercises, search]);

    const selectedExercise = useMemo(
        () =>
            strengthExercises.find((e) => e.id === selectedExerciseId) ?? null,
        [strengthExercises, selectedExerciseId],
    );

    const selectedMenu = useMemo(
        () => menus.find((m) => m.id === effectiveSelectedMenuId) ?? null,
        [menus, effectiveSelectedMenuId],
    );

    const selectedMenuSignature = useMemo(() => {
        if (!selectedMenu) return "";
        return `${selectedMenu.id}:${selectedMenu.items.map((i) => `${i.exerciseId}:${i.exerciseName}:${i.trackingType}`).join(",")}`;
    }, [selectedMenu]);

    const loadingMenuPrefill =
        Boolean(selectedMenu) && loadedMenuSignature !== selectedMenuSignature;

    // Auto pre-fill every exercise in the selected menu from its last logged session
    useEffect(() => {
        if (!selectedMenu) {
            return;
        }
        let cancelled = false;
        const signature = selectedMenuSignature;

        const buildDrafts = (
            sessions: Record<number, LastSessionPayload | null>,
        ): MenuExerciseDraft[] =>
            selectedMenu.items
                .filter(
                    (
                        item,
                    ): item is typeof item & {
                        trackingType: Exclude<TrackingType, "cardio">;
                    } => item.trackingType !== "cardio",
                )
                .map((item) => {
                    const session = sessions[item.exerciseId] ?? null;
                    const setsForExercise =
                        session && session.sets.length > 0
                            ? session.sets.map((s) =>
                                  makeDraft({
                                      weightKg:
                                          s.weightKg !== null
                                              ? String(s.weightKg)
                                              : "",
                                      reps:
                                          s.reps !== null ? String(s.reps) : "",
                                      durationSec:
                                          s.durationSec !== null
                                              ? String(s.durationSec)
                                              : "",
                                  }),
                              )
                            : [makeDraft()];
                    return {
                        exerciseId: item.exerciseId,
                        exerciseName: item.exerciseName,
                        muscleGroup: item.muscleGroup,
                        trackingType: item.trackingType,
                        included: true,
                        prefillDate:
                            session && session.sets.length > 0
                                ? session.date
                                : null,
                        sets: setsForExercise,
                    };
                });

        fetch(`/api/menus/${selectedMenu.id}/last-sessions`, {
            cache: "no-store",
        })
            .then((res) => (res.ok ? res.json() : null))
            .then(
                (
                    data: {
                        sessions: Record<number, LastSessionPayload | null>;
                    } | null,
                ) => {
                    if (cancelled) return;
                    setMenuDrafts(buildDrafts(data?.sessions ?? {}));
                    setLoadedMenuSignature(signature);
                },
            )
            .catch(() => {
                if (!cancelled) {
                    setMenuDrafts(buildDrafts({}));
                    setLoadedMenuSignature(signature);
                }
            });

        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedMenuSignature]);

    const includedMenuExercises = useMemo(
        () => menuDrafts.filter((d) => d.included),
        [menuDrafts],
    );

    const totalMenuSets = useMemo(
        () =>
            includedMenuExercises.reduce((sum, d) => sum + d.sets.length, 0),
        [includedMenuExercises],
    );

    function handleToggleMenuExercise(exerciseId: number) {
        setMenuDrafts((prev) =>
            prev.map((d) =>
                d.exerciseId === exerciseId
                    ? { ...d, included: !d.included }
                    : d,
            ),
        );
    }

    function handleAddMenuSet(exerciseId: number) {
        setMenuDrafts((prev) =>
            prev.map((d) => {
                if (d.exerciseId !== exerciseId) return d;
                const last = d.sets[d.sets.length - 1];
                const nextSet = last
                    ? makeDraft({
                          weightKg: last.weightKg,
                          reps: last.reps,
                          durationSec: last.durationSec,
                      })
                    : makeDraft();
                return { ...d, sets: [...d.sets, nextSet] };
            }),
        );
    }

    function handleRemoveMenuSet(exerciseId: number, key: string) {
        setMenuDrafts((prev) =>
            prev.map((d) => {
                if (d.exerciseId !== exerciseId || d.sets.length <= 1) return d;
                return {
                    ...d,
                    sets: d.sets.filter((s) => s.key !== key),
                };
            }),
        );
    }

    function handleUpdateMenuSet(
        exerciseId: number,
        key: string,
        field: "weightKg" | "reps" | "durationSec",
        value: string,
    ) {
        setMenuDrafts((prev) =>
            prev.map((d) => {
                if (d.exerciseId !== exerciseId) return d;
                return {
                    ...d,
                    sets: d.sets.map((s) =>
                        s.key === key ? { ...s, [field]: value } : s,
                    ),
                };
            }),
        );
    }

    // Auto pre-fill from last session whenever selected exercise changes
    useEffect(() => {
        if (!selectedExerciseId) {
            setPrefillDate(null);
            return;
        }
        let cancelled = false;
        setLoadingPrefill(true);
        setPrefillDate(null);

        fetch(`/api/exercises/${selectedExerciseId}/last-session`, {
            cache: "no-store",
        })
            .then((res) => (res.ok ? res.json() : null))
            .then((data: { session: LastSessionPayload | null } | null) => {
                if (cancelled) return;
                const session = data?.session;
                if (session && session.sets.length > 0) {
                    setSets(
                        session.sets.map((s) =>
                            makeDraft({
                                weightKg:
                                    s.weightKg !== null
                                        ? String(s.weightKg)
                                        : "",
                                reps: s.reps !== null ? String(s.reps) : "",
                                durationSec:
                                    s.durationSec !== null
                                        ? String(s.durationSec)
                                        : "",
                            }),
                        ),
                    );
                    setPrefillDate(session.date);
                } else {
                    setSets([makeDraft()]);
                    setPrefillDate(null);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setSets([makeDraft()]);
                    setPrefillDate(null);
                }
            })
            .finally(() => {
                if (!cancelled) setLoadingPrefill(false);
            });

        return () => {
            cancelled = true;
        };
    }, [selectedExerciseId]);

    const livePace = useMemo(() => {
        const d = Number(distanceKm);
        const m = Number(durationMin);
        if (!Number.isFinite(d) || !Number.isFinite(m) || d <= 0 || m <= 0) {
            return null;
        }
        return formatPace(m / d);
    }, [distanceKm, durationMin]);

    function handleAddSet() {
        setSets((prev) => {
            const last = prev[prev.length - 1];
            if (!last) return [makeDraft()];
            return [
                ...prev,
                makeDraft({
                    weightKg: last.weightKg,
                    reps: last.reps,
                    durationSec: last.durationSec,
                }),
            ];
        });
    }

    function handleRemoveSet(key: string) {
        setSets((prev) =>
            prev.length > 1 ? prev.filter((s) => s.key !== key) : prev,
        );
    }

    function handleUpdateSet(
        key: string,
        field: "weightKg" | "reps" | "durationSec",
        value: string,
    ) {
        setSets((prev) =>
            prev.map((s) => (s.key === key ? { ...s, [field]: value } : s)),
        );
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
            setSelectedExerciseId(created.id);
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

        const payload =
            mode === "menu"
                ? {
                      mode: "menu",
                      date,
                      items: includedMenuExercises.map((ex) => ({
                          exerciseId: ex.exerciseId,
                          sets: ex.sets.map((s) => ({
                              weightKg:
                                  s.weightKg === "" ? null : Number(s.weightKg),
                              reps: s.reps === "" ? null : Number(s.reps),
                              durationSec:
                                  s.durationSec === ""
                                      ? null
                                      : Number(s.durationSec),
                              notes: null,
                          })),
                      })),
                  }
                : mode === "strength"
                  ? {
                        mode: "strength",
                        date,
                        exerciseId: selectedExerciseId,
                        sets: sets.map((s, idx) => ({
                            weightKg:
                                s.weightKg === "" ? null : Number(s.weightKg),
                            reps: s.reps === "" ? null : Number(s.reps),
                            durationSec:
                                s.durationSec === ""
                                    ? null
                                    : Number(s.durationSec),
                            notes: idx === 0 ? strengthNotes : null,
                        })),
                    }
                  : {
                        mode: "cardio",
                        date,
                        distanceKm: Number(distanceKm),
                        durationMin: Number(durationMin),
                        runType,
                        notes: cardioNotes,
                    };

        setSubmitting(true);
        try {
            const res = await fetch("/api/workouts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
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

            if (mode === "menu") {
                setConfirmation(
                    `Logged ${createdSets.length} ${createdSets.length === 1 ? "set" : "sets"} across ${includedMenuExercises.length} ${includedMenuExercises.length === 1 ? "exercise" : "exercises"}${selectedMenu ? ` (${selectedMenu.name})` : ""}.`,
                );
            } else if (mode === "strength") {
                setStrengthNotes("");
                setConfirmation(
                    `Logged ${createdSets.length} ${createdSets.length === 1 ? "set" : "sets"} of ${selectedExercise?.name ?? "exercise"}.`,
                );
            } else {
                setDistanceKm("");
                setDurationMin("");
                setCardioNotes("");
                setConfirmation(`Logged ${runType} (${distanceKm} km).`);
            }
        } catch {
            setError("Network error while saving workout.");
        } finally {
            setSubmitting(false);
        }
    }, [
        mode,
        date,
        includedMenuExercises,
        selectedMenu,
        selectedExerciseId,
        sets,
        strengthNotes,
        distanceKm,
        durationMin,
        runType,
        cardioNotes,
        selectedExercise?.name,
        openUnlockModal,
        onWorkoutsLogged,
    ]);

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
                                setMode("menu");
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
                                setMode("strength");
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
                                setMode("cardio");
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
                            onChange={(e) => setDate(e.target.value)}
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
                                                            setSelectedExerciseId(
                                                                ex.id,
                                                            )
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
                                        setStrengthNotes(e.target.value)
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
                                            onClick={() => setRunType(rt)}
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

                        <div className="grid grid-cols-2 gap-3">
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
                                        setDistanceKm(e.target.value)
                                    }
                                    className="h-11 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                                />
                            </label>
                            <label className="space-y-1">
                                <span className="text-xs font-medium text-muted">
                                    Duration (min)
                                </span>
                                <input
                                    type="number"
                                    inputMode="decimal"
                                    step="0.1"
                                    min="0.1"
                                    placeholder="28.5"
                                    value={durationMin}
                                    onChange={(e) =>
                                        setDurationMin(e.target.value)
                                    }
                                    className="h-11 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                                />
                            </label>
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
                            onChange={(e) => setCardioNotes(e.target.value)}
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
                    disabled={
                        submitting ||
                        (mode === "strength" && !selectedExercise) ||
                        (mode === "menu" &&
                            (!selectedMenu ||
                                loadingMenuPrefill ||
                                includedMenuExercises.length === 0))
                    }
                    className="h-11 w-full rounded-xl bg-accent px-4 text-sm font-semibold text-background transition hover:opacity-90 disabled:opacity-50"
                >
                    {submitting
                        ? "Saving…"
                        : mode === "menu"
                          ? !selectedMenu
                              ? "Select a Menu"
                              : includedMenuExercises.length === 0
                                ? "Include at least 1 exercise"
                                : `Save ${totalMenuSets} ${totalMenuSets === 1 ? "Set" : "Sets"} (${includedMenuExercises.length} ${includedMenuExercises.length === 1 ? "Exercise" : "Exercises"})`
                          : mode === "strength"
                            ? `Save ${sets.length} ${sets.length === 1 ? "Set" : "Sets"}`
                            : "Save Run"}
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
