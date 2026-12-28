"use client";

import { ChevronsDown } from "lucide-react";
import {
    applyToAllButton,
    type SetDraft,
} from "@/lib/workouts/quick-log-state";

/**
 * The "Apply to all sets" button that sits under set 1 on `/log`: copies
 * set 1 into every other set of the same exercise. Hidden with one set,
 * disabled while every set already matches set 1.
 */
export function ApplyToAllSetsButton({
    sets,
    ariaLabel,
    onApply,
}: {
    sets: readonly SetDraft[];
    /** Accessible name, e.g. "Apply Squat set 1 to all sets". */
    ariaLabel: string;
    onApply: () => void;
}) {
    const state = applyToAllButton(sets);
    if (state === "hidden") return null;
    return (
        <div className="pl-9">
            <button
                type="button"
                onClick={onApply}
                disabled={state === "disabled"}
                aria-label={ariaLabel}
                className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-accent transition hover:bg-hover-wash disabled:cursor-default disabled:text-faint disabled:hover:bg-transparent"
            >
                <ChevronsDown className="h-3.5 w-3.5" />
                Apply to all sets
            </button>
        </div>
    );
}
