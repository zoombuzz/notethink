import { DIVIDER_LINE, LINETAG_PATTERN, STORY_HEADING, joinAtBoundary, slugify, lastTextEnd, rawLines, type RawLine } from './coordinatorops';
import type { TextChange } from './editops';
import { fencedLineFlags, setextHeadingStarts } from './fenceops';

/**
 * Moving a story's own text within its file on a board drag. The plan is worked out here, in the host,
 * from the document's text as it is at that moment: the view names the story and the stories either
 * side of the drop by id and by where their headings stood, and a request the text no longer matches is
 * refused rather than guessed at.
 */

// a heading shallower than a story ends it, and never moves
const SHALLOW_HEADING = /^#{1,2}[ \t]/;

/**
 * One story of a file: its `###` heading to the next `###`, shallower heading or divider line, `####`
 * sections and fenced code included.
 * - id: the `id=` linetag, else the slug of the heading's text, as a board names a story
 * - heading_line / last_line / next_line: the index of the heading line, of the last line that has text,
 *   and of the first line that ends the story (the line count when it runs to the end of the file)
 * - start / end: the offsets of the heading's first character and of the end of the story's last text line
 */
export interface FileStory {
    id: string;
    heading_line: number;
    last_line: number;
    next_line: number;
    start: number;
    end: number;
}

/** the stories, divider lines and structure of a file, with the lines they sit on */
export interface FileLayout {
    lines: RawLine[];
    stories: FileStory[];
    divider_lines: number[];
}

// a heading line's story id: its `id=` linetag, else the slug of its text with the linetags taken off
function storyIdOf(heading_text: string): string {
    for (const match of heading_text.matchAll(LINETAG_PATTERN)) {
        for (const pair of match[1].split('&')) {
            if (pair.startsWith('id=') && pair.length > 3) { return pair.slice(3); }
        }
    }
    return slugify(heading_text.replace(LINETAG_PATTERN, ''));
}

// the first line index after any front matter, which holds no story and whose lines are never read as structure
function bodyStart(text: string, lines: ReadonlyArray<RawLine>): number {
    if (lines.length === 0 || text.slice(lines[0].start, lines[0].end).trimEnd() !== '---') { return 0; }
    for (let i = 1; i < lines.length; i += 1) {
        if (text.slice(lines[i].start, lines[i].end).trimEnd() === '---') { return i + 1; }
    }
    return 0;
}

/**
 * Reads a file's stories the way the parser does: a heading or divider line inside fenced code is
 * code, so it neither starts a story nor ends one, and a setext heading ends a story as an ATX one does. A line break may be `\n` or `\r\n`.
 */
export function scanFileLayout(text: string): FileLayout {
    const lines = rawLines(text);
    // each line's kind, outside fences only: a story heading, a divider line, a shallower heading, or text
    const kinds: Array<'story' | 'divider' | 'shallow' | undefined> = lines.map(() => undefined);
    const texts = lines.map(line => text.slice(line.start, line.end));
    const fenced = fencedLineFlags(texts, bodyStart(text, lines));
    for (let i = bodyStart(text, lines); i < lines.length; i += 1) {
        if (fenced[i]) { continue; }
        const line = texts[i];
        if (DIVIDER_LINE.test(line)) { kinds[i] = 'divider'; }
        else if (STORY_HEADING.test(line)) { kinds[i] = 'story'; }
        else if (SHALLOW_HEADING.test(line)) { kinds[i] = 'shallow'; }
    }
    // a setext heading is of depth 1 or 2, so it ends a story as a `#` or `##` heading does
    for (const start of setextHeadingStarts(texts, fenced, bodyStart(text, lines))) { if (kinds[start] === undefined) { kinds[start] = 'shallow'; } }
    const stories: FileStory[] = [];
    const divider_lines: number[] = [];
    kinds.forEach((kind, index) => {
        if (kind === 'divider') { divider_lines.push(index); }
        if (kind !== 'story') { return; }
        let next_line = index + 1;
        while (next_line < lines.length && kinds[next_line] === undefined) { next_line += 1; }
        const end = lastTextEnd(lines, next_line) ?? lines[index].end;
        let last_line = next_line - 1;
        while (last_line > index && lines[last_line].blank) { last_line -= 1; }
        const heading = STORY_HEADING.exec(text.slice(lines[index].start, lines[index].end));
        stories.push({ id: storyIdOf(heading?.[1] ?? ''), heading_line: index, last_line, next_line, start: lines[index].start, end });
    });
    return { lines, stories, divider_lines };
}

/**
 * A story as the view saw it.
 * - id: the story's id as a board names it
 * - offset: where its heading line began in the file text the view drew from
 */
export interface StoryRef {
    id: string;
    offset: number;
}

/**
 * What the view asks for when a card is dropped under file order.
 * - story: the card dragged
 * - above / below: the nearest cards of the same file above and below the drop in the group, as the view saw them; either may be absent
 * - group_changed: the card was dropped into another group, so the side of a divider line follows the neighbours rather than the card's own place
 * - field_changes: the edits that write the group's linetag, as offsets into the same text, each within the story's own heading line
 */
export interface StoryMoveRequest {
    story: StoryRef;
    above?: StoryRef;
    below?: StoryRef;
    group_changed: boolean;
    field_changes: TextChange[];
}

/** why a move was refused: the text no longer matches what the view drew from, or the request is not a well-formed one */
export type StoryMoveRefusal = 'stale' | 'bad_request';

// an id the view could only invent (a heading with no slug) cannot be compared with the file's
const INVENTED_ID = /^headline-\d+$/;

// the story a reference names, or undefined when no story starts there or its id differs from the one named
function resolveStory(layout: FileLayout, ref: StoryRef): FileStory | undefined {
    const story = layout.stories.find(entry => entry.start === ref.offset);
    if (!story) { return undefined; }
    return story.id === ref.id || INVENTED_ID.test(ref.id) ? story : undefined;
}

function isWellFormedRef(value: unknown): value is StoryRef {
    return typeof value === 'object' && value !== null
        && typeof (value as StoryRef).id === 'string' && Number.isInteger((value as StoryRef).offset) && (value as StoryRef).offset >= 0;
}

function isWellFormedChange(value: unknown): value is TextChange {
    if (typeof value !== 'object' || value === null) { return false; }
    const change = value as TextChange;
    return Number.isInteger(change.from) && change.from >= 0 && typeof change.insert === 'string' && (change.to === undefined || (Number.isInteger(change.to) && change.to >= change.from));
}

/**
 * The line index a story is set before, as the file's order puts it: after the card above the drop,
 * else before the card below it. A divider line in the gap between the two keeps a card that stays in
 * its group on the side it came from, so the drag crosses the line only when dropped past the card
 * beyond it. `undefined` means no text moves.
 */
function targetLine(layout: FileLayout, story: FileStory, above: FileStory | undefined, below: FileStory | undefined, group_changed: boolean): number | undefined {
    const after_above = above ? above.next_line : undefined;
    const before_below = below ? below.heading_line : undefined;
    if (group_changed || !above && !below) { return after_above ?? before_below; }
    // the divider lines lying between the two neighbours, or beyond the one there is
    const low = above ? above.heading_line : -1;
    const high = below ? below.heading_line : layout.lines.length;
    const between = layout.divider_lines.filter(line => line > low && line < high);
    if (between.length === 0) { return after_above ?? before_below; }
    const dividers_above_story = between.filter(line => line < story.heading_line).length;
    // the card came from above every line in the gap: it stays above them, after the card above the drop, or where it is
    if (dividers_above_story === 0) { return after_above ?? story.heading_line; }
    // the card came from below every line in the gap: it stays below them, before the card below the drop, else after them
    if (dividers_above_story === between.length) {
        if (before_below !== undefined) { return before_below; }
        const last_divider = between[between.length - 1];
        let next = last_divider + 1;
        while (next < layout.lines.length && layout.lines[next].blank) { next += 1; }
        return next;
    }
    // the card sits between two of the lines: it stays where it is
    return undefined;
}

// the story's text with the group's linetag edits applied, each given as an offset into the file
function storyTextWithFieldChanges(text: string, story: FileStory, changes: ReadonlyArray<TextChange>): string {
    let block = text.slice(story.start, story.end);
    for (const change of [...changes].sort((a, b) => b.from - a.from)) {
        block = block.slice(0, change.from - story.start) + change.insert + block.slice((change.to ?? change.from) - story.start);
    }
    return block;
}

/**
 * The edit that takes a story's text out of where it is, leaving exactly two blank lines between what was
 * above and below it, and no byte changed outside the blank runs it leaves.
 */
function leaveChange(text: string, layout: FileLayout, story: FileStory): TextChange {
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const gap = eol + eol + eol;
    const above_end = lastTextEnd(layout.lines, story.heading_line);
    const below = layout.lines.slice(story.last_line + 1).find(entry => !entry.blank);
    if (!below) { return { from: above_end ?? story.start, to: story.end, insert: '' }; }
    return above_end === undefined ? { from: 0, to: below.start, insert: '' } : { from: above_end, to: below.start, insert: gap };
}

/**
 * The edits for dropping a story where the request says, or why they cannot be made. The story's own
 * bytes move verbatim, with the group's linetag applied when the card changed group, as one set of
 * edits that touches nothing else. A request whose story, neighbours or heading offsets the text no
 * longer holds is `stale`, and changes nothing. No edits come back when the story is already where it
 * would go and the group is unchanged.
 */
export function planStoryMove(text: string, request: StoryMoveRequest): { changes: TextChange[] } | { code: StoryMoveRefusal } {
    if (!isWellFormedRef(request.story) || (request.above !== undefined && !isWellFormedRef(request.above)) || (request.below !== undefined && !isWellFormedRef(request.below))
        || !Array.isArray(request.field_changes) || !request.field_changes.every(isWellFormedChange)) {
        return { code: 'bad_request' };
    }
    const layout = scanFileLayout(text);
    const story = resolveStory(layout, request.story);
    const above = request.above ? resolveStory(layout, request.above) : undefined;
    const below = request.below ? resolveStory(layout, request.below) : undefined;
    if (!story || (request.above && !above) || (request.below && !below) || above === story || below === story) { return { code: 'stale' }; }
    // the group's linetag lives on the heading line, so an edit anywhere else is not one this move can carry
    const heading = layout.lines[story.heading_line];
    if (request.field_changes.some(change => change.from < heading.start || (change.to ?? change.from) > heading.end)) { return { code: 'bad_request' }; }
    const target = targetLine(layout, story, above, below, request.group_changed);
    // already in place: the story's own gap, or just after it
    const in_place = target === undefined || target === story.heading_line || target === story.next_line;
    if (in_place) { return { changes: request.field_changes.map(change => ({ ...change })) }; }
    const block = storyTextWithFieldChanges(text, story, request.field_changes);
    const join = joinAtBoundary(text, layout.lines, target >= layout.lines.length ? -1 : target, block);
    return { changes: [leaveChange(text, layout, story), join].sort((a, b) => a.from - b.from) };
}
