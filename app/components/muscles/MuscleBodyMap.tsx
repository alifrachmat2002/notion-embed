import { frontPaths } from "@/assets/front-paths";
import { backPaths } from "@/assets/back-paths";
import { FRONT_LOOKUP, BACK_LOOKUP } from "@/lib/muscles/lookups";
import { DEFAULT_BODY_COLOR, MUSCLE_COLORS } from "./muscle-colors";
import { MuscleIntensity, HeatmapMuscle } from "@/types/muscle";

type Props = {
    intensity: MuscleIntensity;
    activeMuscle: HeatmapMuscle | null;
    onHover: (muscle: HeatmapMuscle, e: React.MouseEvent) => void;
    onLeave: () => void;
    onSelect: (muscle: HeatmapMuscle) => void;
    onClearSelection: () => void;
};

const SIDES = [
    {
        key: "front",
        viewBox: "0 0 750 1544",
        paths: frontPaths,
        lookup: FRONT_LOOKUP,
    },
    {
        key: "back",
        viewBox: "789 0 750 1544",
        paths: backPaths,
        lookup: BACK_LOOKUP,
    },
] as const;

export function MuscleBodyMap({
    intensity,
    activeMuscle,
    onHover,
    onLeave,
    onSelect,
    onClearSelection,
}: Props) {
    return (
        <div
            className="flex justify-center gap-3 sm:gap-4"
            onClick={onClearSelection}
        >
            {SIDES.map((side) => (
                <div key={side.key} className="w-full max-w-[220px] sm:max-w-[260px]">
                    <svg
                        viewBox={side.viewBox}
                        className="h-full w-full select-none"
                        preserveAspectRatio="xMidYMid meet"
                    >
                        <rect
                            width="100%"
                            height="100%"
                            fill="transparent"
                            onClick={(e) => {
                                e.stopPropagation();
                                onClearSelection();
                            }}
                        />

                        {side.paths.map((d, index) => {
                            const muscle = side.lookup[index] as
                                | HeatmapMuscle
                                | undefined;

                            const fill = muscle
                                ? MUSCLE_COLORS[intensity[muscle]]
                                : DEFAULT_BODY_COLOR;

                            const isActive =
                                Boolean(muscle) && muscle === activeMuscle;
                            const isDimmed =
                                Boolean(activeMuscle) &&
                                muscle !== activeMuscle;

                            return (
                                <path
                                    key={index}
                                    d={d}
                                    fill={fill}
                                    role={muscle ? "button" : undefined}
                                    tabIndex={muscle ? 0 : undefined}
                                    aria-label={
                                        muscle
                                            ? `Inspect ${muscle} volume`
                                            : undefined
                                    }
                                    className="cursor-pointer transition-all duration-150 focus:outline-none"
                                    style={{
                                        opacity: isDimmed ? 0.35 : 1,
                                        stroke: isActive
                                            ? "var(--strong)"
                                            : "none",
                                        strokeWidth: isActive ? 4 : 0,
                                        strokeLinejoin: "round",
                                    }}
                                    onMouseEnter={
                                        muscle
                                            ? (e) => onHover(muscle, e)
                                            : undefined
                                    }
                                    onMouseMove={
                                        muscle
                                            ? (e) => onHover(muscle, e)
                                            : undefined
                                    }
                                    onMouseLeave={
                                        muscle ? onLeave : undefined
                                    }
                                    onClick={
                                        muscle
                                            ? (e) => {
                                                  e.stopPropagation();
                                                  onSelect(muscle);
                                              }
                                            : undefined
                                    }
                                    onKeyDown={
                                        muscle
                                            ? (e) => {
                                                  if (
                                                      e.key === "Enter" ||
                                                      e.key === " "
                                                  ) {
                                                      e.preventDefault();
                                                      onSelect(muscle);
                                                  }
                                              }
                                            : undefined
                                    }
                                />
                            );
                        })}
                    </svg>
                </div>
            ))}
        </div>
    );
}
