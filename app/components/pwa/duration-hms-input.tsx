"use client";

import type { DurationParts } from "@/lib/cardio/duration";

export function DurationHmsInput({
    value,
    onChange,
    size = "lg",
}: {
    value: DurationParts;
    onChange: (next: DurationParts) => void;
    size?: "md" | "lg";
}) {
    const heightClass = size === "lg" ? "h-11" : "h-10";
    const inputClasses = `${heightClass} w-full rounded-lg border border-border bg-control pr-10 pl-3 text-sm text-strong tabular-nums placeholder:text-faint focus:border-accent focus:outline-none`;

    return (
        <div className="space-y-1">
            <span className="text-xs font-medium text-muted">
                Duration (hrs : min : sec)
            </span>
            <div className="grid grid-cols-3 gap-2">
                <div className="relative">
                    <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        aria-label="Duration hours"
                        placeholder="0"
                        value={value.hours}
                        onChange={(e) =>
                            onChange({ ...value, hours: e.target.value })
                        }
                        className={inputClasses}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-faint">
                        hrs
                    </span>
                </div>
                <div className="relative">
                    <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={59}
                        step={1}
                        aria-label="Duration minutes"
                        placeholder="00"
                        value={value.minutes}
                        onChange={(e) =>
                            onChange({ ...value, minutes: e.target.value })
                        }
                        className={inputClasses}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-faint">
                        min
                    </span>
                </div>
                <div className="relative">
                    <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={59}
                        step={1}
                        aria-label="Duration seconds"
                        placeholder="00"
                        value={value.seconds}
                        onChange={(e) =>
                            onChange({ ...value, seconds: e.target.value })
                        }
                        className={inputClasses}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-faint">
                        sec
                    </span>
                </div>
            </div>
        </div>
    );
}
