import type { WorkoutEntry } from "@/types/workout";

type TitleProperty = { title?: { plain_text: string }[] };

function parseTitle(property: TitleProperty | undefined): string {
    return (property?.title ?? [])
        .map((fragment) => fragment.plain_text)
        .join("");
}

/**
 * Pure parser converting a raw Notion database page object into a `WorkoutEntry`
 * for the one-time CLI import script (`scripts/import-notion.ts`).
 */
export function parseWorkoutPage(page: any): WorkoutEntry | null {
    const date = page.properties.Date.date?.start;

    if (!date) {
        console.warn(`Skipping workout with no date set (page ${page.id})`);
        return null;
    }

    return {
        date,
        completed: page.properties.Completed.checkbox,
        activityType: page.properties["Activity Type"].select?.name ?? null,
        muscle: page.properties.Muscle.select?.name ?? null,
        name: parseTitle(page.properties.Name),
        exercise: page.properties.Exercise.select?.name ?? null,
        weight: page.properties.Weight.number,
        reps: page.properties.Reps.number,
        distanceKm: page.properties["Distance (km)"].number,
        durationMin: page.properties["Duration(min)"].number,
        workoutType: page.properties["Workout Type"].select?.name ?? null,
    };
}
