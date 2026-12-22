"use client";

import { useMemo, useState } from "react";
import {
    ArrowDown,
    ArrowUp,
    Pencil,
    Plus,
    Search,
    Trash2,
    X,
} from "lucide-react";
import type {
    ExerciseWithRecency,
    WorkoutMenuWithItems,
} from "@/lib/db/repository";
import { useAuth } from "./auth-provider";

export function MenuManagerSheet({
    menus,
    exercises,
    startCreating = false,
    onClose,
    onChanged,
}: {
    menus: WorkoutMenuWithItems[];
    exercises: ExerciseWithRecency[];
    startCreating?: boolean;
    onClose: () => void;
    onChanged: (selectedMenuId?: number) => void;
}) {
    const { authenticated, openUnlockModal } = useAuth();

    const [editingId, setEditingId] = useState<number | "new" | null>(() =>
        startCreating ? "new" : null,
    );
    const [name, setName] = useState("");
    const [selectedExerciseIds, setSelectedExerciseIds] = useState<number[]>(
        [],
    );
    const [exerciseSearch, setExerciseSearch] = useState("");
    const [saving, setSaving] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);

    const strengthExercises = useMemo(
        () => exercises.filter((e) => e.trackingType !== "cardio"),
        [exercises],
    );

    const exerciseMap = useMemo(
        () => new Map(strengthExercises.map((e) => [e.id, e])),
        [strengthExercises],
    );

    const selectedSet = useMemo(
        () => new Set(selectedExerciseIds),
        [selectedExerciseIds],
    );

    const availableExercises = useMemo(() => {
        const q = exerciseSearch.trim().toLowerCase();
        return strengthExercises.filter((e) => {
            if (selectedSet.has(e.id)) return false;
            if (!q) return true;
            return (
                e.name.toLowerCase().includes(q) ||
                (e.muscleGroup ?? "").toLowerCase().includes(q)
            );
        });
    }, [strengthExercises, selectedSet, exerciseSearch]);

    const startAdd = () => {
        setEditingId("new");
        setName("");
        setSelectedExerciseIds([]);
        setExerciseSearch("");
        setConfirmDeleteId(null);
        setError(null);
    };

    const startEdit = (menu: WorkoutMenuWithItems) => {
        setEditingId(menu.id);
        setName(menu.name);
        setSelectedExerciseIds(menu.items.map((item) => item.exerciseId));
        setExerciseSearch("");
        setConfirmDeleteId(null);
        setError(null);
    };

    const addExerciseToMenu = (exerciseId: number) => {
        setSelectedExerciseIds((prev) =>
            prev.includes(exerciseId) ? prev : [...prev, exerciseId],
        );
    };

    const removeExerciseFromMenu = (exerciseId: number) => {
        setSelectedExerciseIds((prev) => prev.filter((id) => id !== exerciseId));
    };

    const moveExercise = (index: number, direction: -1 | 1) => {
        setSelectedExerciseIds((prev) => {
            const target = index + direction;
            if (target < 0 || target >= prev.length) return prev;
            const next = [...prev];
            const [moved] = next.splice(index, 1);
            next.splice(target, 0, moved);
            return next;
        });
    };

    async function performSave() {
        if (!name.trim()) {
            setError("Menu name is required.");
            return;
        }
        if (selectedExerciseIds.length === 0) {
            setError("Add at least one exercise to the menu.");
            return;
        }

        setSaving(true);
        setError(null);
        try {
            const isNew = editingId === "new";
            const url = isNew ? "/api/menus" : `/api/menus/${editingId}`;
            const method = isNew ? "POST" : "PATCH";

            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: name.trim(),
                    exerciseIds: selectedExerciseIds,
                }),
            });

            if (res.status === 401) {
                openUnlockModal(() => void performSave());
                return;
            }

            const data = (await res.json()) as {
                menu?: WorkoutMenuWithItems;
                error?: string;
            };
            if (!res.ok) {
                setError(data.error ?? "Could not save menu.");
                return;
            }

            setEditingId(null);
            onChanged(data.menu?.id);
        } catch {
            setError("Network error while saving menu.");
        } finally {
            setSaving(false);
        }
    }

    async function performDelete(menuId: number) {
        setDeletingId(menuId);
        setError(null);
        try {
            const res = await fetch(`/api/menus/${menuId}`, {
                method: "DELETE",
            });

            if (res.status === 401) {
                openUnlockModal(() => void performDelete(menuId));
                return;
            }

            if (!res.ok) {
                const data = (await res.json()) as { error?: string };
                setError(data.error ?? "Could not delete menu.");
                return;
            }

            setConfirmDeleteId(null);
            if (editingId === menuId) {
                setEditingId(null);
            }
            onChanged();
        } catch {
            setError("Network error while deleting menu.");
        } finally {
            setDeletingId(null);
        }
    }

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!authenticated) {
            openUnlockModal(() => void performSave());
            return;
        }
        void performSave();
    }

    function handleDelete(menuId: number) {
        if (!authenticated) {
            openUnlockModal(() => void performDelete(menuId));
            return;
        }
        void performDelete(menuId);
    }

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="menu-manager-title"
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
            onClick={onClose}
        >
            <div
                className="flex max-h-[88dvh] w-full max-w-lg flex-col rounded-2xl border border-border bg-card shadow-xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                    <div>
                        <h2
                            id="menu-manager-title"
                            className="text-base font-semibold text-strong"
                        >
                            Workout Menus
                        </h2>
                        <p className="text-xs text-muted">
                            Group exercises into reusable days for faster logging.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={startAdd}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-accent px-2.5 text-xs font-semibold text-background transition hover:opacity-90"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close"
                            className="rounded-lg p-1.5 text-muted transition hover:bg-hover-wash hover:text-strong"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {editingId !== null ? (
                    <form
                        onSubmit={handleSubmit}
                        className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4"
                    >
                        <div className="text-xs font-semibold tracking-wide text-muted uppercase">
                            {editingId === "new" ? "New Menu" : "Edit Menu"}
                        </div>

                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Menu name (e.g. Push Day, Leg Day)"
                            className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong placeholder:text-faint focus:border-accent focus:outline-none"
                        />

                        {/* Selected exercises in order */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-muted">
                                    Exercises in menu ({selectedExerciseIds.length})
                                </span>
                            </div>

                            {selectedExerciseIds.length === 0 ? (
                                <p className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted">
                                    Tap exercises below to add them in order.
                                </p>
                            ) : (
                                <ul className="divide-y divide-border rounded-lg border border-border bg-background/40">
                                    {selectedExerciseIds.map((exId, idx) => {
                                        const ex = exerciseMap.get(exId);
                                        return (
                                            <li
                                                key={exId}
                                                className="flex items-center justify-between gap-2 px-3 py-2"
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <span className="mr-2 text-xs text-faint tabular-nums">
                                                        {idx + 1}.
                                                    </span>
                                                    <span className="text-sm font-medium text-strong">
                                                        {ex?.name ??
                                                            `Exercise #${exId}`}
                                                    </span>
                                                    {ex?.muscleGroup ? (
                                                        <span className="ml-2 text-xs capitalize text-muted">
                                                            {ex.muscleGroup}
                                                        </span>
                                                    ) : null}
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        disabled={idx === 0}
                                                        onClick={() =>
                                                            moveExercise(idx, -1)
                                                        }
                                                        aria-label={`Move ${ex?.name ?? "exercise"} up`}
                                                        className="rounded-md p-1.5 text-muted transition hover:bg-hover-wash hover:text-strong disabled:opacity-30"
                                                    >
                                                        <ArrowUp className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={
                                                            idx ===
                                                            selectedExerciseIds.length -
                                                                1
                                                        }
                                                        onClick={() =>
                                                            moveExercise(idx, 1)
                                                        }
                                                        aria-label={`Move ${ex?.name ?? "exercise"} down`}
                                                        className="rounded-md p-1.5 text-muted transition hover:bg-hover-wash hover:text-strong disabled:opacity-30"
                                                    >
                                                        <ArrowDown className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            removeExerciseFromMenu(
                                                                exId,
                                                            )
                                                        }
                                                        aria-label={`Remove ${ex?.name ?? "exercise"}`}
                                                        className="rounded-md p-1.5 text-muted transition hover:bg-danger-soft hover:text-danger"
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>

                        {/* Add exercises picker */}
                        <div className="space-y-2">
                            <span className="text-xs font-medium text-muted">
                                Add strength exercises
                            </span>
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                                <input
                                    type="search"
                                    value={exerciseSearch}
                                    onChange={(e) =>
                                        setExerciseSearch(e.target.value)
                                    }
                                    placeholder="Search exercises…"
                                    className="h-9 w-full rounded-lg border border-border bg-control pr-3 pl-8 text-xs text-strong placeholder:text-faint focus:border-accent focus:outline-none"
                                />
                            </div>
                            {availableExercises.length === 0 ? (
                                <p className="text-center text-xs text-muted py-2">
                                    {strengthExercises.length === 0
                                        ? "No strength exercises yet. Create exercises first."
                                        : "No more matching exercises."}
                                </p>
                            ) : (
                                <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border bg-background/40 p-2">
                                    {availableExercises.map((ex) => (
                                        <button
                                            key={ex.id}
                                            type="button"
                                            onClick={() =>
                                                addExerciseToMenu(ex.id)
                                            }
                                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-control px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-accent hover:text-strong"
                                        >
                                            <Plus className="h-3 w-3 text-accent" />
                                            <span>{ex.name}</span>
                                            {ex.muscleGroup ? (
                                                <span className="text-[10px] capitalize text-faint">
                                                    {ex.muscleGroup}
                                                </span>
                                            ) : null}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {error ? (
                            <p className="text-xs font-medium text-danger">
                                {error}
                            </p>
                        ) : null}

                        <div className="flex justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => {
                                    setEditingId(null);
                                    setError(null);
                                }}
                                className="h-9 rounded-lg border border-border px-3 text-xs font-medium text-muted hover:text-strong"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={saving}
                                className="h-9 rounded-lg bg-accent px-3.5 text-xs font-semibold text-background hover:opacity-90 disabled:opacity-50"
                            >
                                {saving ? "Saving…" : "Save Menu"}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="flex-1 overflow-y-auto p-3">
                        {error ? (
                            <p className="mb-2 rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
                                {error}
                            </p>
                        ) : null}
                        {menus.length === 0 ? (
                            <div className="p-6 text-center">
                                <p className="text-sm text-muted">
                                    No workout menus yet.
                                </p>
                                <p className="mt-1 text-xs text-faint">
                                    Create menus like Push Day, Leg Day, or
                                    Shoulder Day to log all exercises at once.
                                </p>
                            </div>
                        ) : (
                            <ul className="divide-y divide-border rounded-lg border border-border">
                                {menus.map((menu) => (
                                    <li
                                        key={menu.id}
                                        className="flex items-center justify-between gap-3 px-3 py-2.5"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2">
                                                <span className="truncate text-sm font-medium text-strong">
                                                    {menu.name}
                                                </span>
                                                <span className="shrink-0 rounded-full bg-soft-wash px-2 py-0.5 text-[11px] text-muted tabular-nums">
                                                    {menu.items.length}{" "}
                                                    {menu.items.length === 1
                                                        ? "exercise"
                                                        : "exercises"}
                                                </span>
                                            </div>
                                            <p className="mt-0.5 truncate text-xs text-muted">
                                                {menu.items
                                                    .map((i) => i.exerciseName)
                                                    .join(" · ")}
                                            </p>
                                        </div>

                                        {confirmDeleteId === menu.id ? (
                                            <div className="flex shrink-0 items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={
                                                        deletingId === menu.id
                                                    }
                                                    onClick={() =>
                                                        handleDelete(menu.id)
                                                    }
                                                    className="h-8 rounded-lg bg-danger px-2.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                                                >
                                                    {deletingId === menu.id
                                                        ? "…"
                                                        : "Delete"}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setConfirmDeleteId(null)
                                                    }
                                                    className="h-8 rounded-lg border border-border px-2 text-xs text-muted hover:text-strong"
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="flex shrink-0 items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        startEdit(menu)
                                                    }
                                                    aria-label={`Edit ${menu.name}`}
                                                    className="rounded-lg p-1.5 text-muted transition hover:bg-hover-wash hover:text-strong"
                                                >
                                                    <Pencil className="h-4 w-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setConfirmDeleteId(
                                                            menu.id,
                                                        )
                                                    }
                                                    aria-label={`Delete ${menu.name}`}
                                                    className="rounded-lg p-1.5 text-muted transition hover:bg-danger-soft hover:text-danger"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
