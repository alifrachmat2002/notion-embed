/**
 * Extracts a normalized `YYYY-MM-DD` calendar date key from an ISO date or
 * timestamp string (e.g. `2026-03-01T14:30:00.000Z` -> `2026-03-01`).
 *
 * Returns `null` when the input does not begin with a valid `YYYY-MM-DD` prefix.
 */
export function normalizeDateKey(raw: string): string | null {
    const trimmed = raw.trim();
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
    return match ? match[1] : null;
}

/** Formats a `Date` in local calendar time as `YYYY-MM-DD`. */
export function formatLocalDateKey(date: Date = new Date()): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}
