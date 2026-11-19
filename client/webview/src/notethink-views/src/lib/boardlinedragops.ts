import * as l10n from "@vscode/l10n";
import type { BuildLineGap } from "./boardlineops";

/**
 * Moving the build line: the pure half of the drag. Where the gaps between a group's cards lie along its
 * axis, which gap a pointer is nearest, which gap a key steps to, and the words the confirmation says.
 */

// the span a measured item takes along the group's axis, in client pixels
export interface AxisSpan {
    start: number;
    end: number;
}

// the space the groups leave between two cards, and above the first card, which the lines overlay
const COLUMN_GAP = 20;
const COLUMN_LEAD = 9;
const ROW_GAP = 8;
const ROW_LEAD = 6;

/**
 * The middle of each gap along the axis, by slot, for the gaps the measured items bound. `spans` holds the
 * items that are on the page (a windowed group mounts only some), by their index in the list. A gap with
 * a measured item on neither side has no position and is left out.
 */
export function gapCentres(spans: ReadonlyMap<number, AxisSpan>, item_count: number, horizontal: boolean): Map<number, number> {
    const gap = horizontal ? ROW_GAP : COLUMN_GAP;
    const lead = horizontal ? ROW_LEAD : COLUMN_LEAD;
    const centres = new Map<number, number>();
    for (let slot = 0; slot <= item_count; slot += 1) {
        const before = spans.get(slot - 1);
        const after = spans.get(slot);
        if (before && after) { centres.set(slot, (before.end + after.start) / 2); }
        else if (before) { centres.set(slot, before.end + gap / 2); }
        else if (after) { centres.set(slot, after.start - (slot === 0 ? lead : gap / 2)); }
    }
    return centres;
}

/** the gap whose middle is nearest a point along the axis, among the gaps that have a position */
export function nearestGap(centres: ReadonlyMap<number, number>, gaps: ReadonlyArray<BuildLineGap>, point: number): BuildLineGap | undefined {
    let best: BuildLineGap | undefined;
    let best_distance = Number.POSITIVE_INFINITY;
    for (const gap of gaps) {
        const centre = centres.get(gap.slot);
        if (centre === undefined) { continue; }
        const distance = Math.abs(centre - point);
        if (distance < best_distance) { best = gap; best_distance = distance; }
    }
    return best;
}

/**
 * The gap a key steps to from the gap at `from_after` stories: the next one up or down, or the first or
 * last. A line above every gap it may take steps onto the first one when moved down. Undefined when there
 * is nowhere to go.
 */
export function stepGap(gaps: ReadonlyArray<BuildLineGap>, from_after: number, step: 'up' | 'down' | 'first' | 'last'): BuildLineGap | undefined {
    if (gaps.length === 0) { return undefined; }
    if (step === 'first') { return gaps[0]; }
    if (step === 'last') { return gaps[gaps.length - 1]; }
    if (step === 'up') { return [...gaps].reverse().find(gap => gap.after < from_after); }
    return gaps.find(gap => gap.after > from_after);
}

/** the confirmation's title */
export function buildConfirmTitle(): string {
    return l10n.t('Move the build line');
}

/** how many stories a drop would build, and the parked stories it leaves out by name */
export function buildConfirmMessage(count: number, parked: ReadonlyArray<string>): string {
    const built = count === 0
        ? l10n.t('No story will be built.')
        : count === 1 ? l10n.t('1 story will be built.') : l10n.t('{0} stories will be built.', count);
    if (parked.length === 0) { return built; }
    return `${built} ${l10n.t('Not built, because it is waiting on you or another agent: {0}.', parked.join(', '))}`;
}

/** the notice for a move the host could not make */
export function boardLineFailureMessage(code: string): string {
    switch (code) {
        case 'moved_unsaved': return l10n.t('Moved, but the board has other unsaved edits, so it is not saved yet.');
        case 'above_floor': return l10n.t('The build line cannot go above the ship line or a story in flight.');
        case 'unknown_board': return l10n.t('This board is no longer listed.');
        default: return l10n.t('The build line could not be moved.');
    }
}
