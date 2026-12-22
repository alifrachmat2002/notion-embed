"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2, X } from "lucide-react";
import type { WorkoutSetWithExercise } from "@/lib/db/repository";
import { RUN_TYPES, type RunType } from "@/lib/db/schema";
import { useAuth } from "./auth-provider";

export function EditWorkoutSheet({
    set,
    onClose,
    onSaved,
    onDeleted,
}: {
    set: WorkoutSetWithExercise | null;
    onClose: () => void;
    onSaved: (updated: WorkoutSetWithExercise) => void;
    onDeleted: (id: number) => void;
}) {
    const { authenticated, openUnlockModal } = useAuth();

    const [date, setDate] = useState("");
    const [weightKg, setWeightKg] = useState("");
    const [reps, setReps] = useState("");
    const [durationSec, setDurationSec] = useState("");
    const [durationMin, setDurationMin] = useState("");
    const [distanceKm, setDistanceKm] = useState("");
    const [workoutType, setWorkoutType] = useState("");
    const [notes, setNotes] = useState("");

    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!set) return;
        setDate(set.date);
        setWeightKg(set.weightKg !== null ? String(set.weightKg) : "");
        setReps(set.reps !== null ? String(set.reps) : "");
        setDurationSec(set.durationSec !== null ? String(set.durationSec) : "");
        setDurationMin(
            set.durationSec !== null
                ? String(Number((set.durationSec / 60).toFixed(2)))
                : "",
        );
        setDistanceKm(set.distanceKm !== null ? String(set.distanceKm) : "");
        setWorkoutType(set.workoutType ?? "");
        setNotes(set.notes ?? "");
        setConfirmDelete(false);
        setError(null);
    }, [set]);

    const performSave = useCallback(async () => {
        if (!set) return;
        setSaving(true);
        setError(null);

        const body: Record<string, unknown> = {
            date,
            notes,
        };

        if (set.trackingType === "weighted") {
            body.weightKg = weightKg === "" ? null : Number(weightKg);
            body.reps = reps === "" ? null : Number(reps);
        } else if (set.trackingType === "bodyweight") {
            body.reps = reps === "" ? null : Number(reps);
        } else if (set.trackingType === "timed") {
            body.durationSec = durationSec === "" ? null : Number(durationSec);
        } else if (set.trackingType === "cardio") {
            body.distanceKm = distanceKm === "" ? null : Number(distanceKm);
            body.durationSec =
                durationMin === ""
                    ? null
                    : Math.round(Number(durationMin) * 60);
            body.workoutType = workoutType || null;
        }

        try {
            const res = await fetch(`/api/workouts/${set.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });

            if (res.status === 401) {
                openUnlockModal(() => void performSave());
                return;
            }

            const data = (await res.json()) as {
                set?: WorkoutSetWithExercise;
                error?: string;
            };
            if (!res.ok || !data.set) {
                setError(data.error ?? "Failed to update workout.");
                return;
            }
            onSaved(data.set);
            onClose();
        } catch {
            setError("Network error while saving changes.");
        } finally {
            setSaving(false);
        }
    }, [
        set,
        date,
        notes,
        weightKg,
        reps,
        durationSec,
        durationMin,
        distanceKm,
        workoutType,
        openUnlockModal,
        onSaved,
        onClose,
    ]);

    const performDelete = useCallback(async () => {
        if (!set) return;
        setDeleting(true);
        setError(null);
        try {
            const res = await fetch(`/api/workouts/${set.id}`, {
                method: "DELETE",
            });
            if (res.status === 401) {
                openUnlockModal(() => void performDelete());
                return;
            }
            if (!res.ok) {
                const data = (await res.json().catch(() => ({}))) as {
                    error?: string;
                };
                setError(data.error ?? "Failed to delete entry.");
                return;
            }
            onDeleted(set.id);
            onClose();
        } catch {
            setError("Network error while deleting entry.");
        } finally {
            setDeleting(false);
        }
    }, [set, openUnlockModal, onDeleted, onClose]);

    if (!set) return null;

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!authenticated) {
            openUnlockModal(() => void performSave());
            return;
        }
        void performSave();
    }

    function handleDeleteClick() {
        if (!confirmDelete) {
            setConfirmDelete(true);
            return;
        }
        if (!authenticated) {
            openUnlockModal(() => void performDelete());
            return;
        }
        void performDelete();
    }

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-workout-title"
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
            onClick={onClose}
        >
            <div
                className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <h2
                            id="edit-workout-title"
                            className="text-base font-semibold text-strong"
                        >
                            Edit {set.exerciseName}
                        </h2>
                        <p className="text-xs capitalize text-muted">
                            {set.trackingType}
                            {set.muscleGroup ? ` · ${set.muscleGroup}` : ""}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="rounded-lg p-1.5 text-muted transition hover:bg-hover-wash hover:text-strong"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-muted">
                            Date
                        </span>
                        <input
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums focus:border-accent focus:outline-none"
                        />
                    </label>

                    {set.trackingType === "weighted" ? (
                        <div className="grid grid-cols-2 gap-3">
                            <label className="space-y-1">
                                <span className="text-xs font-medium text-muted">
                                    Weight (kg)
                                </span>
                                <input
                                    type="number"
                                    inputMode="decimal"
                                    step="0.5"
                                    min="0"
                                    value={weightKg}
                                    onChange={(e) =>
                                        setWeightKg(e.target.value)
                                    }
                                    className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums focus:border-accent focus:outline-none"
                                />
                            </label>
                            <label className="space-y-1">
                                <span className="text-xs font-medium text-muted">
                                    Reps
                                </span>
                                <input
                                    type="number"
                                    inputMode="numeric"
                                    step="1"
                                    min="1"
                                    value={reps}
                                    onChange={(e) => setReps(e.target.value)}
                                    className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums focus:border-accent focus:outline-none"
                                />
                            </label>
                        </div>
                    ) : null}

                    {set.trackingType === "bodyweight" ? (
                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-muted">
                                Reps
                            </span>
                            <input
                                type="number"
                                inputMode="numeric"
                                step="1"
                                min="1"
                                value={reps}
                                onChange={(e) => setReps(e.target.value)}
                                className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums focus:border-accent focus:outline-none"
                            />
                        </label>
                    ) : null}

                    {set.trackingType === "timed" ? (
                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-muted">
                                Hold duration (seconds)
                            </span>
                            <input
                                type="number"
                                inputMode="numeric"
                                step="1"
                                min="1"
                                value={durationSec}
                                onChange={(e) => setDurationSec(e.target.value)}
                                className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums focus:border-accent focus:outline-none"
                            />
                        </label>
                    ) : null}

                    {set.trackingType === "cardio" ? (
                        <>
                            <div className="space-y-1.5">
                                <span className="text-xs font-medium text-muted">
                                    Run type
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                    {RUN_TYPES.map((rt: RunType) => (
                                        <button
                                            key={rt}
                                            type="button"
                                            onClick={() => setWorkoutType(rt)}
                                            className={[
                                                "rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                                                workoutType === rt
                                                    ? "border-accent bg-accent-soft text-strong"
                                                    : "border-border bg-control text-muted hover:text-strong",
                                            ].join(" ")}
                                        >
                                            {rt}
                                        </button>
                                    ))}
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
                                        value={distanceKm}
                                        onChange={(e) =>
                                            setDistanceKm(e.target.value)
                                        }
                                        className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums focus:border-accent focus:outline-none"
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
                                        value={durationMin}
                                        onChange={(e) =>
                                            setDurationMin(e.target.value)
                                        }
                                        className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums focus:border-accent focus:outline-none"
                                    />
                                </label>
                            </div>
                        </>
                    ) : null}

                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-muted">
                            Notes
                        </span>
                        <input
                            type="text"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Optional notes…"
                            className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong placeholder:text-faint focus:border-accent focus:outline-none"
                        />
                    </label>

                    {error ? (
                        <p className="text-xs font-medium text-danger">
                            {error}
                        </p>
                    ) : null}

                    <div className="flex items-center justify-between gap-2 pt-2">
                        <button
                            type="button"
                            disabled={deleting}
                            onClick={handleDeleteClick}
                            className={[
                                "inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition",
                                confirmDelete
                                    ? "border-danger bg-danger text-white"
                                    : "border-border text-danger hover:bg-danger-soft",
                            ].join(" ")}
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            {deleting
                                ? "Deleting…"
                                : confirmDelete
                                  ? "Confirm Delete"
                                  : "Delete"}
                        </button>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className="h-10 rounded-lg border border-border px-3.5 text-sm font-medium text-muted transition hover:bg-hover-wash hover:text-strong"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={saving}
                                className="h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-background transition hover:opacity-90 disabled:opacity-50"
                            >
                                {saving ? "Saving…" : "Save"}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
