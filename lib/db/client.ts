import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

export type AppDb = LibSQLDatabase<typeof schema>;

export const SCHEMA_STATEMENTS = [
    `CREATE TABLE IF NOT EXISTS exercises (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        muscle_group TEXT,
        tracking_type TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS workout_sets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
        workout_type TEXT,
        weight_kg REAL,
        reps INTEGER,
        duration_sec REAL,
        distance_km REAL,
        notes TEXT,
        external_id TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_workout_sets_date ON workout_sets(date)`,
    `CREATE INDEX IF NOT EXISTS idx_workout_sets_exercise_id ON workout_sets(exercise_id)`,
    `CREATE TABLE IF NOT EXISTS workout_menus (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS workout_menu_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        menu_id INTEGER NOT NULL REFERENCES workout_menus(id) ON DELETE CASCADE,
        exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        UNIQUE(menu_id, exercise_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_workout_menu_items_menu_id ON workout_menu_items(menu_id)`,
] as const;

export async function initSchema(client: Client): Promise<void> {
    await client.execute("PRAGMA foreign_keys = ON");
    for (const statement of SCHEMA_STATEMENTS) {
        await client.execute(statement);
    }
}

export function createLibsqlClient(options?: {
    url?: string;
    authToken?: string;
}): Client {
    const url = options?.url ?? process.env.TURSO_DATABASE_URL ?? "file:./local.db";
    const authToken = options?.authToken ?? process.env.TURSO_AUTH_TOKEN;

    return createClient(authToken ? { url, authToken } : { url });
}

export function createDbFromClient(client: Client): AppDb {
    return drizzle(client, { schema });
}

export async function createTestDb(): Promise<{ db: AppDb; client: Client }> {
    const client = createClient({ url: ":memory:" });
    await initSchema(client);
    return { db: createDbFromClient(client), client };
}

let cachedDbPromise: Promise<AppDb> | null = null;

/**
 * Returns the shared Drizzle database instance, initializing the SQLite/Turso
 * schema once per server process. Reads `TURSO_DATABASE_URL` and
 * `TURSO_AUTH_TOKEN`, falling back to a local SQLite file (`file:./local.db`).
 */
export function getDb(): Promise<AppDb> {
    if (!cachedDbPromise) {
        cachedDbPromise = (async () => {
            const client = createLibsqlClient();
            await initSchema(client);
            return createDbFromClient(client);
        })();
    }
    return cachedDbPromise;
}

/** Resets the singleton database promise (intended for tests or CLI tools). */
export function resetDbCache(): void {
    cachedDbPromise = null;
}
