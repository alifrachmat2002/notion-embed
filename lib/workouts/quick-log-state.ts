import {
    durationPartsToSeconds,
    EMPTY_DURATION_PARTS,
    type DurationParts,
} from "@/lib/cardio/duration";
import { formatPace } from "@/lib/cardio/format-pace";
import type { MuscleGroup, RunType, TrackingType } from "./domain";
import { parseNewSets, type Measure } from "./set-shape";
import type { LogWorkoutCommand } from "./workout-log";

/**
 * The Quick-Log draft: what is being written on `/log` before it is saved,
 * in each of the three modes, and the `LogWorkoutCommand` it becomes. Pure,
 * with no React or database imports: the screen keeps the fetches and feeds
 * their results in as actions, so every rule here is testable on its own.
 */

export type QuickLogMode = "menu" | "strength" | "cardio";
export type StrengthTrackingType = Exclude<TrackingType, "cardio">;
/** The measures a strength set is typed in. */
export type SetField = Exclude<Measure, "distanceKm">;

/** One set as typed: every measure is the raw text of its input. */
export type SetDraft = {
    key: string;
    weightKg: string;
    reps: string;
    durationSec: string;
};

/** The last session of one exercise, as the last-session endpoints send it. */
export type LastSession = {
    date: string;
    sets: {
        weightKg: number | null;
        reps: number | null;
        durationSec: number | null;
    }[];
};

export type MenuExerciseDraft = {
    exerciseId: number;
    exerciseName: string;
    muscleGroup: MuscleGroup | null;
    trackingType: StrengthTrackingType;
    included: boolean;
    prefillDate: string | null;
    sets: SetDraft[];
};

/** The parts of a Menu the draft reads. */
export type QuickLogMenu = {
    id: number;
    name: string;
    items: {
        exerciseId: number;
        exerciseName: string;
        muscleGroup: MuscleGroup | null;
        trackingType: TrackingType;
    }[];
};

export type QuickLogState = {
    mode: QuickLogMode;
    date: string;
    strength: {
        exerciseId: number | null;
        sets: SetDraft[];
        prefillDate: string | null;
        loadingPrefill: boolean;
        notes: string;
    };
    menu: {
        drafts: MenuExerciseDraft[];
        /** Which Menu, with which exercises, the drafts were filled for. */
        loadedSignature: string;
    };
    cardio: {
        runType: RunType;
        distanceKm: string;
        duration: DurationParts;
        notes: string;
    };
    /** Next number for a set draft's key, so keys stay unique and testable. */
    nextKey: number;
};

export type QuickLogAction =
    | { type: "setMode"; mode: QuickLogMode }
    | { type: "setDate"; date: string }
    | { type: "selectExercise"; exerciseId: number | null }
    | { type: "strengthPrefillStarted" }
    | {
          type: "strengthPrefillLoaded";
          exerciseId: number;
          session: LastSession | null;
      }
    | { type: "addSet" }
    | { type: "removeSet"; key: string }
    | { type: "updateSet"; key: string; field: SetField; value: string }
    /** Copy set 1's measures into every other strength set. */
    | { type: "applySetToAll" }
    | { type: "setStrengthNotes"; notes: string }
    | {
          type: "menuPrefillLoaded";
          menu: QuickLogMenu;
          sessions: Record<number, LastSession | null>;
      }
    | { type: "toggleMenuExercise"; exerciseId: number }
    | { type: "addMenuSet"; exerciseId: number }
    | { type: "removeMenuSet"; exerciseId: number; key: string }
    /** Copy set 1's measures into every other set of one Menu exercise. */
    | { type: "applyMenuSetToAll"; exerciseId: number }
    | {
          type: "updateMenuSet";
          exerciseId: number;
          key: string;
          field: SetField;
          value: string;
      }
    | { type: "setRunType"; runType: RunType }
    | { type: "setDistance"; distanceKm: string }
    | { type: "setDuration"; duration: DurationParts }
    | { type: "setCardioNotes"; notes: string }
    /** A workout in `mode` was saved: clear what that mode clears. */
    | { type: "logged"; mode: QuickLogMode };

type Measures = Omit<SetDraft, "key">;
const EMPTY_MEASURES: Measures = { weightKg: "", reps: "", durationSec: "" };

/** Draft keys taken in order from `nextKey`. */
function keyMaker(state: QuickLogState) {
    let next = state.nextKey;
    return {
        draft(measures: Measures = EMPTY_MEASURES): SetDraft {
            next += 1;
            return { key: `set-${next - 1}`, ...measures };
        },
        get nextKey() {
            return next;
        },
    };
}

const toText = (n: number | null) => (n !== null ? String(n) : "");

function sessionMeasures(session: LastSession | null): Measures[] {
    if (!session || session.sets.length === 0) return [EMPTY_MEASURES];
    return session.sets.map((s) => ({
        weightKg: toText(s.weightKg),
        reps: toText(s.reps),
        durationSec: toText(s.durationSec),
    }));
}

/** The date a draft was pre-filled from: only a session with sets counts. */
function prefillDateOf(session: LastSession | null): string | null {
    return session && session.sets.length > 0 ? session.date : null;
}

const measuresOf = ({ weightKg, reps, durationSec }: SetDraft): Measures => ({
    weightKg,
    reps,
    durationSec,
});

export function initialQuickLogState({
    date,
    hasMenus,
    exerciseId,
}: {
    date: string;
    hasMenus: boolean;
    exerciseId: number | null;
}): QuickLogState {
    return {
        mode: hasMenus ? "menu" : "strength",
        date,
        strength: {
            exerciseId,
            sets: [{ key: "set-1", ...EMPTY_MEASURES }],
            prefillDate: null,
            loadingPrefill: false,
            notes: "",
        },
        menu: { drafts: [], loadedSignature: "" },
        cardio: {
            runType: "Easy Run",
            distanceKm: "",
            duration: EMPTY_DURATION_PARTS,
            notes: "",
        },
        nextKey: 2,
    };
}

/** Which Menu, and which exercises in it, a set of drafts belongs to. */
export function menuSignature(menu: QuickLogMenu | null): string {
    if (!menu) return "";
    return `${menu.id}:${menu.items.map((i) => `${i.exerciseId}:${i.exerciseName}:${i.trackingType}`).join(",")}`;
}

function addCopyOfLast(
    sets: SetDraft[],
    keys: ReturnType<typeof keyMaker>,
): SetDraft[] {
    const last = sets[sets.length - 1];
    return [...sets, keys.draft(last ? measuresOf(last) : EMPTY_MEASURES)];
}

/** The only set of an exercise is never removed. */
function removeSet(sets: SetDraft[], key: string): SetDraft[] {
    return sets.length > 1 ? sets.filter((s) => s.key !== key) : sets;
}

function updateSet(
    sets: SetDraft[],
    key: string,
    field: SetField,
    value: string,
): SetDraft[] {
    return sets.map((s) => (s.key === key ? { ...s, [field]: value } : s));
}

const sameMeasures = (a: SetDraft, b: SetDraft) =>
    a.weightKg === b.weightKg &&
    a.reps === b.reps &&
    a.durationSec === b.durationSec;

/**
 * Every set takes set 1's measures exactly, blanks included; keys stay. Sets
 * that already match keep their identity, so nothing changes when all do.
 */
function applyFirstToAll(sets: SetDraft[]): SetDraft[] {
    const first = sets[0];
    if (!first || sets.every((s) => sameMeasures(s, first))) return sets;
    return sets.map((s) =>
        sameMeasures(s, first) ? s : { key: s.key, ...measuresOf(first) },
    );
}

/**
 * The "Apply to all sets" button under set 1: hidden with only one set,
 * disabled while every set already matches set 1.
 */
export function applyToAllButton(
    sets: readonly SetDraft[],
): "hidden" | "disabled" | "enabled" {
    if (sets.length < 2) return "hidden";
    const first = sets[0];
    return sets.every((s) => sameMeasures(s, first)) ? "disabled" : "enabled";
}

function mapDraft(
    state: QuickLogState,
    exerciseId: number,
    change: (draft: MenuExerciseDraft) => MenuExerciseDraft,
): QuickLogState {
    return {
        ...state,
        menu: {
            ...state.menu,
            drafts: state.menu.drafts.map((d) =>
                d.exerciseId === exerciseId ? change(d) : d,
            ),
        },
    };
}

export function quickLogReducer(
    state: QuickLogState,
    action: QuickLogAction,
): QuickLogState {
    switch (action.type) {
        case "setMode":
            return { ...state, mode: action.mode };
        case "setDate":
            return { ...state, date: action.date };
        case "selectExercise":
            return {
                ...state,
                strength: { ...state.strength, exerciseId: action.exerciseId },
            };
        case "strengthPrefillStarted":
            return {
                ...state,
                strength: {
                    ...state.strength,
                    prefillDate: null,
                    loadingPrefill:
                        state.strength.exerciseId !== null ||
                        state.strength.loadingPrefill,
                },
            };
        case "strengthPrefillLoaded": {
            if (action.exerciseId !== state.strength.exerciseId) return state;
            const keys = keyMaker(state);
            const sets = sessionMeasures(action.session).map((m) =>
                keys.draft(m),
            );
            return {
                ...state,
                nextKey: keys.nextKey,
                strength: {
                    ...state.strength,
                    sets,
                    prefillDate: prefillDateOf(action.session),
                    loadingPrefill: false,
                },
            };
        }
        case "addSet": {
            const keys = keyMaker(state);
            const sets = addCopyOfLast(state.strength.sets, keys);
            return {
                ...state,
                nextKey: keys.nextKey,
                strength: { ...state.strength, sets },
            };
        }
        case "removeSet":
            return {
                ...state,
                strength: {
                    ...state.strength,
                    sets: removeSet(state.strength.sets, action.key),
                },
            };
        case "updateSet":
            return {
                ...state,
                strength: {
                    ...state.strength,
                    sets: updateSet(
                        state.strength.sets,
                        action.key,
                        action.field,
                        action.value,
                    ),
                },
            };
        case "applySetToAll": {
            const sets = applyFirstToAll(state.strength.sets);
            if (sets === state.strength.sets) return state;
            return { ...state, strength: { ...state.strength, sets } };
        }
        case "setStrengthNotes":
            return {
                ...state,
                strength: { ...state.strength, notes: action.notes },
            };
        case "menuPrefillLoaded": {
            const keys = keyMaker(state);
            const drafts: MenuExerciseDraft[] = [];
            for (const item of action.menu.items) {
                if (item.trackingType === "cardio") continue;
                const session = action.sessions[item.exerciseId] ?? null;
                drafts.push({
                    exerciseId: item.exerciseId,
                    exerciseName: item.exerciseName,
                    muscleGroup: item.muscleGroup,
                    trackingType: item.trackingType,
                    included: true,
                    prefillDate: prefillDateOf(session),
                    sets: sessionMeasures(session).map((m) => keys.draft(m)),
                });
            }
            return {
                ...state,
                nextKey: keys.nextKey,
                menu: {
                    drafts,
                    loadedSignature: menuSignature(action.menu),
                },
            };
        }
        case "toggleMenuExercise":
            return mapDraft(state, action.exerciseId, (d) => ({
                ...d,
                included: !d.included,
            }));
        case "addMenuSet": {
            const keys = keyMaker(state);
            const next = mapDraft(state, action.exerciseId, (d) => ({
                ...d,
                sets: addCopyOfLast(d.sets, keys),
            }));
            return { ...next, nextKey: keys.nextKey };
        }
        case "removeMenuSet":
            return mapDraft(state, action.exerciseId, (d) => ({
                ...d,
                sets: removeSet(d.sets, action.key),
            }));
        case "applyMenuSetToAll": {
            const draft = state.menu.drafts.find(
                (d) => d.exerciseId === action.exerciseId,
            );
            if (!draft || applyFirstToAll(draft.sets) === draft.sets) {
                return state;
            }
            return mapDraft(state, action.exerciseId, (d) => ({
                ...d,
                sets: applyFirstToAll(d.sets),
            }));
        }
        case "updateMenuSet":
            return mapDraft(state, action.exerciseId, (d) => ({
                ...d,
                sets: updateSet(d.sets, action.key, action.field, action.value),
            }));
        case "setRunType":
            return {
                ...state,
                cardio: { ...state.cardio, runType: action.runType },
            };
        case "setDistance":
            return {
                ...state,
                cardio: { ...state.cardio, distanceKm: action.distanceKm },
            };
        case "setDuration":
            return {
                ...state,
                cardio: { ...state.cardio, duration: action.duration },
            };
        case "setCardioNotes":
            return {
                ...state,
                cardio: { ...state.cardio, notes: action.notes },
            };
        case "logged":
            if (action.mode === "strength") {
                return { ...state, strength: { ...state.strength, notes: "" } };
            }
            if (action.mode === "cardio") {
                return {
                    ...state,
                    cardio: {
                        ...state.cardio,
                        distanceKm: "",
                        duration: EMPTY_DURATION_PARTS,
                        notes: "",
                    },
                };
            }
            return state;
    }
}

export function includedMenuExercises(
    state: QuickLogState,
): MenuExerciseDraft[] {
    return state.menu.drafts.filter((d) => d.included);
}

export function totalMenuSets(state: QuickLogState): number {
    return includedMenuExercises(state).reduce(
        (sum, d) => sum + d.sets.length,
        0,
    );
}

/** True while the drafts on screen belong to another Menu than `menu`. */
export function isMenuPrefillLoading(
    state: QuickLogState,
    menu: QuickLogMenu | null,
): boolean {
    return Boolean(menu) && state.menu.loadedSignature !== menuSignature(menu);
}

export function cardioDurationSec(state: QuickLogState): number | null {
    return durationPartsToSeconds(state.cardio.duration);
}

/** Pace as `m:ss` per km, once distance and duration are both valid. */
export function livePace(state: QuickLogState): string | null {
    const distance = Number(state.cardio.distanceKm);
    const seconds = cardioDurationSec(state);
    if (
        !Number.isFinite(distance) ||
        distance <= 0 ||
        seconds === null ||
        seconds <= 0
    ) {
        return null;
    }
    return formatPace(seconds / 60 / distance);
}

/**
 * A set as sent: empty measures become null, anything else goes as typed
 * (Set shape is checked on the server, against the exercise's tracking type).
 */
function toSet(draft: SetDraft, notes: string | null) {
    const read = (text: string) => (text === "" ? null : Number(text));
    return {
        weightKg: read(draft.weightKg),
        reps: read(draft.reps),
        durationSec: read(draft.durationSec),
        notes,
    };
}

/** The draft as the command the server logs, or why it can't be sent yet. */
export function buildLogWorkoutCommand(
    state: QuickLogState,
): { ok: true; command: LogWorkoutCommand } | { ok: false; error: string } {
    const { date } = state;

    if (state.mode === "cardio") {
        const durationSec = cardioDurationSec(state);
        if (durationSec === null) {
            return {
                ok: false,
                error: "Enter a valid duration (minutes and seconds between 0 and 59).",
            };
        }
        return {
            ok: true,
            command: {
                kind: "run",
                date,
                exerciseId: null,
                run: {
                    distanceKm: Number(state.cardio.distanceKm),
                    durationSec,
                    runType: state.cardio.runType,
                    notes: state.cardio.notes,
                },
            },
        };
    }

    if (state.mode === "strength") {
        const { exerciseId, sets, notes } = state.strength;
        if (exerciseId === null) return { ok: false, error: "Select an exercise" };
        return {
            ok: true,
            command: {
                kind: "sets",
                date,
                entries: [
                    {
                        exerciseId,
                        sets: sets.map((s, i) => toSet(s, i === 0 ? notes : null)),
                    },
                ],
            },
        };
    }

    const included = includedMenuExercises(state);
    if (included.length === 0) {
        return { ok: false, error: "Include at least one exercise to log" };
    }
    return {
        ok: true,
        command: {
            kind: "sets",
            date,
            entries: included.map((d) => ({
                exerciseId: d.exerciseId,
                sets: d.sets.map((s) => toSet(s, null)),
            })),
        },
    };
}

/**
 * The first set on screen that breaks its Set shape, worded as the server
 * would word it ("Squat — Set 2: …"), or null when every set is whole. The
 * screen checks this before posting, so a set that only the app's own rule
 * can judge (reps, time under tension, or both) is never left to the
 * browser's per-field checks.
 */
export function draftSetError(
    state: QuickLogState,
    exercise: { name: string; trackingType: TrackingType } | null,
): string | null {
    const entries: { name: string; trackingType: TrackingType; sets: SetDraft[] }[] =
        state.mode === "strength"
            ? exercise
                ? [{ ...exercise, sets: state.strength.sets }]
                : []
            : state.mode === "menu"
              ? includedMenuExercises(state).map((d) => ({
                    name: d.exerciseName,
                    trackingType: d.trackingType,
                    sets: d.sets,
                }))
              : [];
    for (const entry of entries) {
        const parsed = parseNewSets(
            entry.trackingType,
            entry.sets.map((s) => toSet(s, null)),
        );
        if (!parsed.ok) return `${entry.name} — ${parsed.error}`;
    }
    return null;
}

/** What the screen has selected outside the draft. */
export type QuickLogSelection = {
    menu: QuickLogMenu | null;
    exercise: { name: string } | null;
};

const plural = (n: number, one: string, many: string) =>
    `${n} ${n === 1 ? one : many}`;

export function submitButton(
    state: QuickLogState,
    { menu, exercise, submitting }: QuickLogSelection & { submitting: boolean },
): { label: string; disabled: boolean } {
    const included = includedMenuExercises(state);
    const disabled =
        submitting ||
        (state.mode === "strength" && !exercise) ||
        (state.mode === "menu" &&
            (!menu ||
                isMenuPrefillLoading(state, menu) ||
                included.length === 0));

    let label: string;
    if (submitting) label = "Saving…";
    else if (state.mode === "menu") {
        if (!menu) label = "Select a Menu";
        else if (included.length === 0) label = "Include at least 1 exercise";
        else {
            label = `Save ${plural(totalMenuSets(state), "Set", "Sets")} (${plural(included.length, "Exercise", "Exercises")})`;
        }
    } else if (state.mode === "strength") {
        label = `Save ${plural(state.strength.sets.length, "Set", "Sets")}`;
    } else label = "Save Run";

    return { label, disabled };
}

/** The confirmation shown once the draft, as it was sent, is logged. */
export function loggedMessage(
    sent: QuickLogState,
    setCount: number,
    { menu, exercise }: QuickLogSelection,
): string {
    const sets = plural(setCount, "set", "sets");
    if (sent.mode === "menu") {
        const exercises = plural(
            includedMenuExercises(sent).length,
            "exercise",
            "exercises",
        );
        return `Logged ${sets} across ${exercises}${menu ? ` (${menu.name})` : ""}.`;
    }
    if (sent.mode === "strength") {
        return `Logged ${sets} of ${exercise?.name ?? "exercise"}.`;
    }
    return `Logged ${sent.cardio.runType} (${sent.cardio.distanceKm} km).`;
}

/** The Menu on screen: the one picked, else the preferred one, else the first. */
export function effectiveMenuId(
    menus: readonly { id: number }[],
    selectedId: number | null,
    preferredId: number | null,
): number | null {
    const has = (id: number | null) =>
        id !== null && menus.some((m) => m.id === id);
    if (has(selectedId)) return selectedId;
    if (has(preferredId)) return preferredId;
    return menus[0]?.id ?? null;
}

/** Strength exercises whose name or muscle group contains the search. */
export function filterStrengthExercises<
    E extends {
        name: string;
        muscleGroup: MuscleGroup | null;
        trackingType: TrackingType;
    },
>(exercises: readonly E[], search: string): E[] {
    const strength = exercises.filter((e) => e.trackingType !== "cardio");
    const q = search.trim().toLowerCase();
    if (!q) return strength;
    return strength.filter(
        (e) =>
            e.name.toLowerCase().includes(q) ||
            (e.muscleGroup ?? "").toLowerCase().includes(q),
    );
}
