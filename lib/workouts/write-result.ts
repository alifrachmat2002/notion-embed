/**
 * What a write in the workout log can come back with. Expected failures are
 * values, not exceptions, so callers map them to a status in one place.
 */
export type WriteFailure = {
    ok: false;
    /** invalid: the request was wrong; not_found: what it names is missing;
     *  conflict: it clashes with what is stored (a taken name, a fixed type). */
    reason: "invalid" | "not_found" | "conflict";
    error: string;
};

export type WriteResult<T> = ({ ok: true } & T) | WriteFailure;

export const invalid = (error: string): WriteFailure => ({
    ok: false,
    reason: "invalid",
    error,
});

export const notFound = (error: string): WriteFailure => ({
    ok: false,
    reason: "not_found",
    error,
});

export const conflict = (error: string): WriteFailure => ({
    ok: false,
    reason: "conflict",
    error,
});
