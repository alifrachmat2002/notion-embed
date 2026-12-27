import { CalendarActivity } from "@/types/calendar";
import { DateRangeValue } from "@/types/date-range";

/**
 * Whether an exercise is loaded externally or by bodyweight alone.
 *
 * Bodyweight exercises record every set at weight 0 or null, so `weight × reps`
 * is permanently zero for them. They measure volume in reps instead.
 */
export type ExerciseKind = "weighted" | "bodyweight" | "timed";

/** A set that survived hygiene filtering, so its numbers can be relied on. */
export type AnalyticsSet = {
    /** `YYYY-MM-DD`, normalised from the record's date. */
    date: string;
    exercise: string;
    weight: number;
    reps: number;
};

export type ExerciseOption = {
    name: string;
    kind: ExerciseKind;
    /** Every set logged against this exercise, including unusable ones. */
    setCount: number;
    /**
     * Sets whose numbers can actually be plotted. Zero means the exercise is
     * logged entirely as legacy unparsed holds or without rep counts — it stays
     * in the selector so the work is not silently invisible, but its panels
     * explain themselves rather than drawing empty axes.
     */
    usableSets: number;
};

export type WeightPoint = {
    date: string;
    /** Heaviest weight used that session. Always 0 for bodyweight exercises. */
    maxWeight: number;
    /**
     * Epley (`weight × (1 + reps / 30)`) for the session's best set.
     *
     * A relative progression index only — comparable against itself for one
     * exercise, never a real one-rep max. Null for bodyweight exercises.
     */
    strengthIndex: number | null;
};

export type RepPoint = {
    date: string;
    weight: number;
    reps: number;
    /** Sets sharing this exact date/weight/reps, collapsed into one mark. */
    setCount: number;
};

export type VolumePoint = {
    date: string;
    /** Σ(weight × reps), or Σ(reps) when the exercise is bodyweight. */
    volume: number;
};

/**
 * One session's seconds: a timed exercise's holds, or a weighted or
 * bodyweight exercise's time under tension.
 */
export type DurationPoint = {
    date: string;
    /** Longest single set in seconds for that session. */
    maxDurationSec: number;
    /** Combined seconds across all sets in that session. */
    totalDurationSec: number;
};

export type ExerciseStats = {
    sessions: number;
    /** Every set logged, including those excluded from the figures below. */
    sets: number;
    volume: number;
    /**
     * Heaviest weight recorded. Bodyweight exercises log every set at 0, so
     * this reads 0 kg for them rather than being suppressed — a deliberate
     * choice to keep all four cards literal.
     */
    maxWeight: number;
    /** Longest single hold in seconds (timed exercises only; 0 otherwise). */
    maxDurationSec: number;
    /** Combined hold time in seconds across the period (timed exercises only; 0 otherwise). */
    totalDurationSec: number;
};

/** What was withheld from the figures, so the page can disclose it. */
export type Exclusions = {
    /** Sets dropped for a missing or zero rep count, with no time under tension either. */
    missingReps: number;
    /**
     * Sets counted in time under tension instead of reps: left out of the
     * weight × reps figures, and plotted in the time under tension panel.
     */
    tutOnly: number;
    /** Sets dropped as timed holds, where reps actually store seconds. */
    holds: number;
};

/** Why an exercise has nothing to plot, so the page can say so. */
export type UnchartableReason =
    | "all-holds"
    | "no-reps"
    | "tut-only"
    | "none-in-period";

export type AnalyticsView = {
    exercises: ExerciseOption[];
    /** The resolved selection: the requested exercise, or the default. */
    selected: string | null;
    kind: ExerciseKind;
    stats: ExerciseStats;
    exclusions: Exclusions;
    weightSeries: WeightPoint[];
    repSeries: RepPoint[];
    volumeSeries: VolumePoint[];
    /** Hold seconds for a timed exercise; time under tension for the others. */
    durationSeries: DurationPoint[];
    /**
     * Whether a weighted or bodyweight exercise has ever been logged with
     * time under tension, so its panel shows even in a period without any.
     */
    tracksTut: boolean;
    /** Full calendar year for `calendarYear`, filtered to `selected`. */
    calendar: CalendarActivity[];
    calendarYear: number;
    /** Set when the charts have nothing to draw and why; null when they do. */
    unchartable: UnchartableReason | null;
};

export type AnalyticsOptions = {
    exercise: string | null;
    range: DateRangeValue;
    /**
     * Which calendar year the consistency panel shows, independent of `range`.
     * Defaults to the current one — see docs/adr/0001 for why that stands.
     */
    year?: number;
    /** Injectable clock, so range boundaries and the calendar year are testable. */
    now?: Date;
};
