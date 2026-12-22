"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { MuscleBodyMap } from "./MuscleBodyMap";
import { MuscleHeatmapData, HeatmapMuscle } from "@/types/muscle";

type Props = {
    heatmap: MuscleHeatmapData;
};

interface TooltipState {
    muscle: HeatmapMuscle;
    x: number;
    y: number;
}

function formatMuscleName(muscle: HeatmapMuscle): string {
    return muscle.charAt(0).toUpperCase() + muscle.slice(1);
}

export function MuscleHeatmap({ heatmap }: Props) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [selectedMuscle, setSelectedMuscle] = useState<HeatmapMuscle | null>(
        null,
    );
    const [hoveredMuscle, setHoveredMuscle] = useState<HeatmapMuscle | null>(
        null,
    );
    const [tooltip, setTooltip] = useState<TooltipState | null>(null);

    // Dismiss tapped selection when clicking/tapping outside the heatmap
    useEffect(() => {
        if (!selectedMuscle) return;
        function handleOutside(e: PointerEvent) {
            if (
                containerRef.current &&
                !containerRef.current.contains(e.target as Node)
            ) {
                setSelectedMuscle(null);
            }
        }
        document.addEventListener("pointerdown", handleOutside);
        return () => document.removeEventListener("pointerdown", handleOutside);
    }, [selectedMuscle]);

    const handleHover = (muscle: HeatmapMuscle, e: React.MouseEvent) => {
        setHoveredMuscle(muscle);
        // Clamp hover tooltip inside viewport bounds so it never clips off-screen
        const tooltipWidth = 160;
        const tooltipHeight = 68;
        const maxX =
            typeof window !== "undefined"
                ? window.innerWidth - tooltipWidth - 12
                : e.clientX;
        const maxY =
            typeof window !== "undefined"
                ? window.innerHeight - tooltipHeight - 12
                : e.clientY;
        setTooltip({
            muscle,
            x: Math.max(12, Math.min(e.clientX + 14, maxX)),
            y: Math.max(12, Math.min(e.clientY + 14, maxY)),
        });
    };

    const handleLeave = () => {
        setHoveredMuscle(null);
        setTooltip(null);
    };

    const handleSelect = (muscle: HeatmapMuscle) => {
        setSelectedMuscle((prev) => (prev === muscle ? null : muscle));
        setTooltip(null);
    };

    const activeMuscle = selectedMuscle ?? hoveredMuscle;
    const inspectedMuscle = selectedMuscle;

    return (
        <div ref={containerRef} className="relative w-full space-y-3">
            {/* Viewport-safe inline callout when a muscle is tapped/selected */}
            <div className="min-h-[2.75rem]">
                {inspectedMuscle ? (
                    <div
                        role="status"
                        aria-live="polite"
                        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3.5 py-2 shadow-xs"
                    >
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                            <span className="text-xs font-bold tracking-wider text-muted uppercase">
                                {formatMuscleName(inspectedMuscle)}
                            </span>
                            <span className="text-sm font-semibold text-strong tabular-nums">
                                <span className="text-accent">
                                    {heatmap.volume[inspectedMuscle]}
                                </span>{" "}
                                {heatmap.volume[inspectedMuscle] === 1
                                    ? "set"
                                    : "sets"}
                            </span>
                            <span className="text-xs text-muted tabular-nums">
                                {heatmap.weeklyAverage[inspectedMuscle]} /wk avg
                                ({heatmap.rangeDays}D)
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setSelectedMuscle(null)}
                            aria-label="Dismiss muscle details"
                            className="rounded-md p-1 text-muted transition hover:bg-hover-wash hover:text-strong"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                ) : (
                    <p className="flex h-[2.75rem] items-center justify-center text-xs text-faint">
                        Tap or hover any muscle group to inspect set volume
                    </p>
                )}
            </div>

            <MuscleBodyMap
                intensity={heatmap.intensity}
                activeMuscle={activeMuscle}
                onHover={handleHover}
                onLeave={handleLeave}
                onSelect={handleSelect}
                onClearSelection={() => setSelectedMuscle(null)}
            />

            {/* Desktop floating tooltip (clamped to viewport, hidden while a tap callout is pinned) */}
            {tooltip && !selectedMuscle ? (
                <div
                    className="pointer-events-none fixed z-50 hidden flex-col gap-0.5 rounded-lg border border-border bg-surface/95 px-3 py-2 text-sm text-strong shadow-xl backdrop-blur-md md:flex"
                    style={{
                        left: `${tooltip.x}px`,
                        top: `${tooltip.y}px`,
                    }}
                >
                    <span className="text-[10px] font-bold tracking-wider text-muted uppercase">
                        {formatMuscleName(tooltip.muscle)}
                    </span>
                    <span className="text-xs text-foreground tabular-nums">
                        <span className="mr-1 text-sm font-extrabold text-accent">
                            {heatmap.volume[tooltip.muscle]}
                        </span>
                        {heatmap.volume[tooltip.muscle] === 1 ? "set" : "sets"}
                    </span>
                    <span className="text-[11px] text-muted tabular-nums">
                        {heatmap.weeklyAverage[tooltip.muscle]} /wk avg
                    </span>
                </div>
            ) : null}
        </div>
    );
}
