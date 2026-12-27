"use client";

import type { TrackingType } from "@/lib/workouts/domain";
import { measuresOf } from "@/lib/workouts/set-shape";
import type {
    SetDraft,
    SetField,
    StrengthTrackingType,
} from "@/lib/workouts/quick-log-state";

type FieldInput = {
    inputMode: "decimal" | "numeric";
    step: string;
    min: string;
    placeholder: string;
    /** Read after "set N" in the input's accessible name. */
    label: string;
};

const WEIGHT: FieldInput = {
    inputMode: "decimal",
    step: "0.5",
    min: "0",
    placeholder: "Weight (kg)",
    label: "weight (kg)",
};
const REPS: FieldInput = {
    inputMode: "numeric",
    step: "1",
    min: "1",
    placeholder: "Reps",
    label: "reps",
};
const TUT: FieldInput = {
    inputMode: "numeric",
    step: "1",
    min: "1",
    placeholder: "TUT (sec)",
    label: "time under tension (seconds)",
};
const HOLD: FieldInput = {
    inputMode: "numeric",
    step: "1",
    min: "1",
    placeholder: "Hold duration (sec)",
    label: "duration (seconds)",
};

/** A strength set's seconds are time under tension; a timed set's, a hold. */
function inputFor(trackingType: StrengthTrackingType, field: SetField) {
    if (field === "weightKg") return WEIGHT;
    if (field === "reps") return REPS;
    return trackingType === "timed" ? HOLD : TUT;
}

/**
 * The inputs of one set draft on `/log`: one per measure its tracking type
 * records (see "Set shape"), in display order.
 */
export function SetMeasureInputs({
    trackingType,
    row,
    labelPrefix,
    onChange,
}: {
    /** Runs are typed on the Cardio tab, so a cardio exercise shows none. */
    trackingType: TrackingType;
    row: SetDraft;
    /** Start of each input's accessible name, e.g. "Squat set 2". */
    labelPrefix: string;
    onChange: (field: SetField, value: string) => void;
}) {
    if (trackingType === "cardio") return null;
    const fields = measuresOf(trackingType).filter(
        (field): field is SetField => field !== "distanceKm",
    );
    return (
        <>
            {fields.map((field) => {
                const input = inputFor(trackingType, field);
                return (
                    <div key={field} className="min-w-0 flex-1">
                        <input
                            type="number"
                            inputMode={input.inputMode}
                            step={input.step}
                            min={input.min}
                            aria-label={`${labelPrefix} ${input.label}`}
                            placeholder={input.placeholder}
                            value={row[field]}
                            onChange={(e) => onChange(field, e.target.value)}
                            className="h-10 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none"
                        />
                    </div>
                );
            })}
        </>
    );
}
