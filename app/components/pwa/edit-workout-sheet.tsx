"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2, X } from "lucide-react";
import type { WorkoutSetWithExercise } from "@/lib/db/repository";
import {
    durationPartsToSeconds,
    EMPTY_DURATION_PARTS,
    isDurationPartsEmpty,
    secondsToDurationParts,
    type DurationParts,
} from "@/lib/cardio/duration";
import { RUN_TYPES, type RunType } from "@/lib/workouts/domain";
import {
    applySetPatch,
    measuresOf,
    type Measure,
} from "@/lib/workouts/set-shape";
import { useAuth } from "./auth-provider";
import { DurationHmsInput } from "./duration-hms-input";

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
    const [cardioDuration, setCardioDuration] =
        useState<DurationParts>(EMPTY_DURATION_PARTS);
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
        setCardioDuration(secondsToDurationParts(set.durationSec));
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

        const drafts: Record<Measure, string> = {
            weightKg,
            reps,
            durationSec,
            distanceKm,
        };
        const body: Record<string, unknown> = { date, notes };
        for (const field of measuresOf(set.trackingType)) {
            body[field] = drafts[field] === "" ? null : Number(drafts[field]);
        }

        // A run's duration comes from the h:m:s input, not the hold box.
        if (set.trackingType === "cardio") {
            if (isDurationPartsEmpty(cardioDuration)) {
                body.durationSec = null;
            } else {
                const parsedSec = durationPartsToSeconds(cardioDuration);
                if (parsedSec === null) {
                    setError(
                        "Enter a valid duration (minutes and seconds between 0 and 59).",
                    );
                    setSaving(false);
                    return;
                }
                body.durationSec = parsedSec;
            }
            body.workoutType = workoutType || null;
        }

        // Same check the server runs, so a broken set is caught before saving.
        const shaped = applySetPatch(set, body);
        if (!shaped.ok) {
            setError(shaped.error);
            setSaving(false);
            return;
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
        cardioDuration,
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

                {/* noValidate: applySetPatch checks the whole set before saving. */}
                <form
                    noValidate
                    onSubmit={handleSubmit}
                    className="mt-4 space-y-3"
                >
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
                        <div className="grid grid-cols-3 gap-3">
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
                            <label className="space-y-1">
                                <span className="text-xs font-medium text-muted">
                                    TUT (sec)
                                </span>
                                <input
                                    type="number"
                                    inputMode="numeric"
                                    step="1"
                                    min="1"
                                    aria-label="Time under tension (seconds)"
                                    value={durationSec}
                                    onChange={(e) =>
                                        setDurationSec(e.target.value)
                                    }
                                    className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums focus:border-accent focus:outline-none"
                                />
                            </label>
                        </div>
                    ) : null}

                    {set.trackingType === "bodyweight" ? (
                        <div className="grid grid-cols-2 gap-3">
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
                            <label className="space-y-1">
                                <span className="text-xs font-medium text-muted">
                                    TUT (sec)
                                </span>
                                <input
                                    type="number"
                                    inputMode="numeric"
                                    step="1"
                                    min="1"
                                    aria-label="Time under tension (seconds)"
                                    value={durationSec}
                                    onChange={(e) =>
                                        setDurationSec(e.target.value)
                                    }
                                    className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums focus:border-accent focus:outline-none"
                                />
                            </label>
                        </div>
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
                            <label className="block space-y-1">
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
                            <DurationHmsInput
                                value={cardioDuration}
                                onChange={setCardioDuration}
                                size="md"
                            />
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
