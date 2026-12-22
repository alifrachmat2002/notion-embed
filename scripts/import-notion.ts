import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { Client, collectPaginatedAPI } from "@notionhq/client";
import { getDb } from "@/lib/db/client";
import {
    executeNotionImport,
    formatImportReport,
    type NotionWorkoutRecord,
} from "@/lib/import/notion-import";
import { parseWorkoutPage } from "@/lib/import/notion-parser";

function loadEnvFile(filename: string): void {
    const fullPath = resolve(process.cwd(), filename);
    if (!existsSync(fullPath)) return;
    const content = readFileSync(fullPath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const eqIdx = line.indexOf("=");
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx).trim();
        let value = line.slice(eqIdx + 1).trim();
        if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
        ) {
            value = value.slice(1, -1);
        }
        if (!(key in process.env)) {
            process.env[key] = value;
        }
    }
}

async function fetchNotionRecords(): Promise<NotionWorkoutRecord[]> {
    const apiKey = process.env.NOTION_API_KEY;
    const dataSourceId = process.env.NOTION_DATA_SOURCE_ID;

    if (!apiKey || !dataSourceId) {
        throw new Error(
            "NOTION_API_KEY and NOTION_DATA_SOURCE_ID must be set in the environment.",
        );
    }

    const notion = new Client({ auth: apiKey });
    const pages = await collectPaginatedAPI(notion.dataSources.query, {
        data_source_id: dataSourceId,
        filter: {
            property: "Completed",
            checkbox: {
                equals: true,
            },
        },
    });

    const records: NotionWorkoutRecord[] = [];
    for (const page of pages) {
        const parsed = parseWorkoutPage(page);
        if (!parsed) continue;
        records.push({
            ...parsed,
            externalId: (page as { id: string }).id,
        });
    }

    return records;
}

async function main() {
    loadEnvFile(".env.local");
    loadEnvFile(".env");

    const dryRun = process.argv.includes("--dry-run");
    const records = await fetchNotionRecords();

    if (dryRun) {
        const result = await executeNotionImport(
            null as never,
            records,
            { dryRun: true },
        );
        console.log(formatImportReport(result));
        return;
    }

    const db = await getDb();
    const result = await executeNotionImport(db, records, { dryRun: false });
    console.log(formatImportReport(result));
}

main().catch((err) => {
    console.error("Notion import failed:", err instanceof Error ? err.message : err);
    process.exit(1);
});
