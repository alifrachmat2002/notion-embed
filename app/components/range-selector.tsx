import Link from "next/link";
import { MUSCLE_RANGES, MuscleRange } from "@/types/date-range";

type Props = {
    selected: MuscleRange;
};

/**
 * The 7D / 30D / 90D Muscle range selector on `/embed/muscles`.
 */
export function RangeSelector({ selected }: Props) {
    return (
        <div className="flex gap-1">
            {MUSCLE_RANGES.map((range) => {
                const active = selected === range;

                return (
                    <Link
                        key={range}
                        href={`?range=${range}`}
                        aria-current={active ? "page" : undefined}
                        className={[
                            "flex h-8 min-w-10 items-center justify-center rounded-md px-2.5",
                            "border border-border text-xs font-medium tabular-nums transition",
                            active
                                ? "bg-active-wash text-strong"
                                : "text-muted hover:bg-hover-wash hover:text-strong",
                        ].join(" ")}
                    >
                        {range}D
                    </Link>
                );
            })}
        </div>
    );
}
