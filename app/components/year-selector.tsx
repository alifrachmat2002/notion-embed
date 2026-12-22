import Link from "next/link";

type Props = {
    years: number[];
    selected: number;
};

/**
 * The consistency calendar's year selector on `/embed/calendar`.
 * Uses query-param links so the embed stays server-rendered and lightweight.
 */
export function YearSelector({ years, selected }: Props) {
    return (
        <div className="flex flex-wrap gap-1">
            {years.map((year) => {
                const active = selected === year;

                return (
                    <Link
                        key={year}
                        href={`?year=${year}`}
                        aria-current={active ? "page" : undefined}
                        className={[
                            "flex h-8 items-center justify-center rounded-md px-2.5",
                            "border border-border text-xs font-medium tabular-nums transition",
                            active
                                ? "bg-active-wash text-strong"
                                : "text-muted hover:bg-hover-wash hover:text-strong",
                        ].join(" ")}
                    >
                        {year}
                    </Link>
                );
            })}
        </div>
    );
}
