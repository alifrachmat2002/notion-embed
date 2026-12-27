/**
 * True when a database error (from Drizzle or the libSQL driver, alone or in
 * a batch) is a UNIQUE constraint failure. The one place that reads driver
 * errors, so their text never decides a status anywhere else.
 */
export function isUniqueViolation(error: unknown): boolean {
    for (
        let current: unknown = error, depth = 0;
        current && typeof current === "object" && depth < 5;
        current = (current as { cause?: unknown }).cause, depth += 1
    ) {
        const { code, extendedCode, message } = current as {
            code?: unknown;
            extendedCode?: unknown;
            message?: unknown;
        };
        if (
            code === "SQLITE_CONSTRAINT_UNIQUE" ||
            extendedCode === "SQLITE_CONSTRAINT_UNIQUE" ||
            (typeof message === "string" &&
                message.includes("UNIQUE constraint failed"))
        ) {
            return true;
        }
    }
    return false;
}
