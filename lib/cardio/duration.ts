export type DurationParts = {
    hours: string;
    minutes: string;
    seconds: string;
};

export const EMPTY_DURATION_PARTS: DurationParts = {
    hours: "",
    minutes: "",
    seconds: "",
};

export function isDurationPartsEmpty(parts: DurationParts): boolean {
    return (
        parts.hours.trim() === "" &&
        parts.minutes.trim() === "" &&
        parts.seconds.trim() === ""
    );
}

function parseNonNegativeInt(raw: string, max?: number): number | null {
    const trimmed = raw.trim();
    if (trimmed === "") return 0;
    const n = Number(trimmed);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) {
        return null;
    }
    if (max !== undefined && n > max) {
        return null;
    }
    return n;
}

/**
 * Converts hrs / min / sec form inputs into total positive integer seconds.
 * Empty fields are treated as 0. Returns null when any field is invalid
 * (negative, non-integer, minutes/seconds > 59) or when the total is 0.
 */
export function durationPartsToSeconds(parts: DurationParts): number | null {
    const hours = parseNonNegativeInt(parts.hours);
    const minutes = parseNonNegativeInt(parts.minutes, 59);
    const seconds = parseNonNegativeInt(parts.seconds, 59);

    if (hours === null || minutes === null || seconds === null) {
        return null;
    }

    const total = hours * 3600 + minutes * 60 + seconds;
    return total > 0 ? total : null;
}

/**
 * Splits a duration in seconds into hrs / min / sec string fields for editing.
 */
export function secondsToDurationParts(
    totalSeconds: number | null,
): DurationParts {
    if (
        totalSeconds === null ||
        !Number.isFinite(totalSeconds) ||
        totalSeconds <= 0
    ) {
        return { ...EMPTY_DURATION_PARTS };
    }

    const rounded = Math.round(totalSeconds);
    const hours = Math.floor(rounded / 3600);
    const minutes = Math.floor((rounded % 3600) / 60);
    const seconds = rounded % 60;

    return {
        hours: hours > 0 ? String(hours) : "",
        minutes: hours > 0 || minutes > 0 ? String(minutes) : "",
        seconds: String(seconds),
    };
}
