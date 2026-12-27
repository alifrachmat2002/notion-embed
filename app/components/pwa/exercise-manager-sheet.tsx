"use client";

import { useCallback, useState } from "react";
import { Pencil, Plus, X } from "lucide-react";
import type { ExerciseWithRecency } from "@/lib/db/repository";
import {
    MUSCLE_GROUPS,
    TRACKING_TYPES,
    type MuscleGroup,
    type TrackingType,
} from "@/lib/workouts/domain";
import { useAuth } from "./auth-provider";

export function ExerciseManagerSheet({
    open,
    exercises,
    onClose,
    onChanged,
}: {
    open: boolean;
    exercises: ExerciseWithRecency[];
    onClose: () => void;
    onChanged: () => void;
}) {
    const { authenticated, openUnlockModal } = useAuth();

    const [editingId, setEditingId] = useState<number | "new" | null>(null);
    const [name, setName] = useState("");
    const [muscleGroup, setMuscleGroup] = useState<MuscleGroup | "">("");
    const [trackingType, setTrackingType] = useState<TrackingType>("weighted");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const startAdd = () => {
        setEditingId("new");
        setName("");
        setMuscleGroup("chest");
        setTrackingType("weighted");
        setError(null);
    };

    const startEdit = (ex: ExerciseWithRecency) => {
        setEditingId(ex.id);
        setName(ex.name);
        setMuscleGroup(ex.muscleGroup ?? "");
        setTrackingType(ex.trackingType);
        setError(null);
    };

    const performSave = useCallback(async () => {
        if (!name.trim()) {
            setError("Exercise name is required.");
            return;
        }
        setSaving(true);
        setError(null);
        try {
            const isNew = editingId === "new";
            const url = isNew
                ? "/api/exercises"
                : `/api/exercises/${editingId}`;
            const method = isNew ? "POST" : "PATCH";

            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: name.trim(),
                    muscleGroup: muscleGroup || null,
                    trackingType,
                }),
            });

            if (res.status === 401) {
                openUnlockModal(() => void performSave());
                return;
            }

            const data = (await res.json()) as { error?: string };
            if (!res.ok) {
                setError(data.error ?? "Could not save exercise.");
                return;
            }

            setEditingId(null);
            onChanged();
        } catch {
            setError("Network error while saving exercise.");
        } finally {
            setSaving(false);
        }
    }, [editingId, name, muscleGroup, trackingType, openUnlockModal, onChanged]);

    if (!open) return null;

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!authenticated) {
            openUnlockModal(() => void performSave());
            return;
        }
        void performSave();
    }

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="exercise-manager-title"
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
            onClick={onClose}
        >
            <div
                className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-2xl border border-border bg-card shadow-xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                    <div>
                        <h2
                            id="exercise-manager-title"
                            className="text-base font-semibold text-strong"
                        >
                            Exercise Catalog
                        </h2>
                        <p className="text-xs text-muted">
                            Add, rename, or update muscle groups without losing history.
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
                        className="space-y-3 border-b border-border bg-background/40 px-5 py-4"
                    >
                        <div className="text-xs font-semibold tracking-wide text-muted uppercase">
                            {editingId === "new"
                                ? "New Exercise"
                                : "Edit Exercise"}
                        </div>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Exercise name"
                            className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong focus:border-accent focus:outline-none"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <select
                                value={muscleGroup}
                                onChange={(e) =>
                                    setMuscleGroup(
                                        e.target.value as MuscleGroup | "",
                                    )
                                }
                                aria-label="Muscle group"
                                className="h-10 rounded-lg border border-border bg-control px-2.5 text-sm capitalize text-strong focus:border-accent focus:outline-none"
                            >
                                <option value="">No muscle group</option>
                                {MUSCLE_GROUPS.map((m) => (
                                    <option key={m} value={m}>
                                        {m}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={trackingType}
                                onChange={(e) =>
                                    setTrackingType(
                                        e.target.value as TrackingType,
                                    )
                                }
                                aria-label="Tracking type"
                                className="h-10 rounded-lg border border-border bg-control px-2.5 text-sm capitalize text-strong focus:border-accent focus:outline-none"
                            >
                                {TRACKING_TYPES.map((t) => (
                                    <option key={t} value={t}>
                                        {t}
                                    </option>
                                ))}
                            </select>
                        </div>
                        {error ? (
                            <p className="text-xs font-medium text-danger">
                                {error}
                            </p>
                        ) : null}
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="h-9 rounded-lg border border-border px-3 text-xs font-medium text-muted hover:text-strong"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={saving}
                                className="h-9 rounded-lg bg-accent px-3.5 text-xs font-semibold text-background hover:opacity-90 disabled:opacity-50"
                            >
                                {saving ? "Saving…" : "Save Exercise"}
                            </button>
                        </div>
                    </form>
                ) : null}

                <div className="flex-1 overflow-y-auto p-3">
                    {exercises.length === 0 ? (
                        <p className="p-4 text-center text-sm text-muted">
                            No exercises yet.
                        </p>
                    ) : (
                        <ul className="divide-y divide-border rounded-lg border border-border">
                            {exercises.map((ex) => (
                                <li
                                    key={ex.id}
                                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate text-sm font-medium text-strong">
                                            {ex.name}
                                        </div>
                                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                                            <span className="capitalize">
                                                {ex.trackingType}
                                            </span>
                                            {ex.muscleGroup ? (
                                                <span className="capitalize">
                                                    · {ex.muscleGroup}
                                                </span>
                                            ) : null}
                                            <span className="tabular-nums text-faint">
                                                · {ex.totalSets}{" "}
                                                {ex.totalSets === 1
                                                    ? "set"
                                                    : "sets"}
                                            </span>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => startEdit(ex)}
                                        aria-label={`Edit ${ex.name}`}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted transition hover:bg-hover-wash hover:text-strong"
                                    >
                                        <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
}
