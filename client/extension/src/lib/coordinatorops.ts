import type { ActivityBoardLines, ActivityCoordinator, ActivityCoordinatorStory } from '../types/AgentActivity';
import type { TextChange } from './editops';
import { fencedLineFlags } from './fenceops';
import type { ResolvedRegistryAgent } from './agentregistryops';
import type { StoryDocument } from './agentstorybindingops';

/**
 * Coordinators beside boards: the pure half. A coordinator is a long-lived agent that owns one
 * repository's board, read from the files coordinators write (`coordinatorfilesops.ts`). This module
 * turns those entries and the repository's own `todo.md` into the rows a view lists, works out where
 * the build and ship lines fall on a board, and builds the envelope a send writes into the agent's mailbox.
 *
 * NoteThink only ever shows and asks: it never starts, stops or restarts an agent. The one thing it
 * writes is an envelope dropped in an agent's inbox, on the user's explicit action. The envelope's layout
 * is thinkersync's public interface, version 0: one JSON file named `<id>.json` in
 * `mailboxes/<agent>/inbox/` under the thinkersync home, whose id is a compact UTC stamp and a short
 * random suffix.
 */

// the agent kind listed as a coordinator; an entry naming none is read as one
export const COORDINATOR_AGENT_KIND = 'coordinator';

// an agent or machine name is a mailbox path segment and half an envelope target, so it is pattern-checked first
const SAFE_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;

// the vendor names a coordinator's session ledger writes, which a vendor-change envelope names its target by
export const COORDINATOR_VENDOR_NAMES = ['claude', 'agy', 'codex', 'grok'] as const;
export type CoordinatorVendorName = typeof COORDINATOR_VENDOR_NAMES[number];

// the longest message a send carries, so a pasted log cannot fill an inbox
export const COORDINATOR_SEND_BODY_MAX_CHARS = 8000;

// the most stories one coordinator row lists, so a very long board cannot bloat every activity post
export const COORDINATOR_BOARD_MAX_STORIES = 300;

// the longest operator step or title carried
const BOARD_TEXT_MAX_CHARS = 160;

// an envelope's sender: NoteThink writes it on the user's explicit action, so it is the operator's own
export const ENVELOPE_SENDER = 'notethink';
export const ENVELOPE_SENDER_KIND = 'operator';
export const ENVELOPE_VERSION = 0;

export const STORY_HEADING = /^### (.*)$/;
// a divider line in any of the webview's four forms, which ends the story above it; mirrors the webview's DIVIDER_LINE
export const DIVIDER_LINE = /^(?:---[ \t]+-[ \t]+(\S.*?)[ \t]+(?:-[ \t]+---|---(?:[ \t]+-)?)|---[ \t]+(\S.*?)[ \t]+---|___[ \t]+(\S.*?)[ \t]+___|===[ \t]+(\S.*?)[ \t]+===)[ \t]*(\[\]\(\?[^)]*\))?[ \t]*$/;
export const LINETAG_PATTERN = /\[\]\(\?([^)]*)\)/g;
const OPEN_TASK = /^\s*[+*-]\s+\[ \]/;
const OPEN_QUESTION_LINE = /^\s*\+ open question(\s*\([^)]*\))?:/;
const BLOCKED_NOTE_LINE = /^\s*\+ blocked\b[^:]*:/;

// statuses that wait on the operator, so a coordinator does not pick them up, and that have passed the release gate
const REVIEW_STATUSES = ['code-review', 'testing'];

/**
 * One story of a board as the build and ship lines see it.
 * - markers: the machines a `coord=` linetag names as allowed to build the story, none when it carries no tag
 * - open_question: whether the story holds an unanswered `+ open question` line
 * - blocked: whether the story holds a `+ blocked` note
 * - line_start: the offset of the story's heading line in the board text
 * - line: the story's heading line as written
 */
export interface BoardStory extends ActivityCoordinatorStory {
    markers: string[];
    open_question: boolean;
    blocked: boolean;
    line_start: number;
    line: string;
}

/**
 * The fields every envelope NoteThink writes carries, in thinkersync's version 0 layout.
 * - sender / sender_kind: who sent it; a send here is the operator's own explicit action
 * - origin_machine: the machine the send was made from, which is the agent's own machine, since the mailbox is read from the host serving the workspace
 * - target: `<agent>@<machine>`
 * - task_id: the envelope's own id, since a send starts a new task
 */
interface CoordinatorEnvelopeBase {
    v: typeof ENVELOPE_VERSION;
    id: string;
    sender: string;
    sender_kind: string;
    origin_machine: string;
    target: string;
    task_id: string;
    reply_to: string;
    state: 'submitted';
    created_at: string;
}

/** a free-text request, whose body is the message as typed */
export interface CoordinatorRequestEnvelope extends CoordinatorEnvelopeBase {
    kind: 'request';
    body: string;
}

/** a vendor change, whose body names the vendor as thinkersync spells it */
export interface CoordinatorVendorEnvelope extends CoordinatorEnvelopeBase {
    kind: 'vendor';
    body: { vendor: CoordinatorVendorName };
}

export type CoordinatorEnvelope = CoordinatorRequestEnvelope | CoordinatorVendorEnvelope;

/** whether a name is a vendor a coordinator can be asked to change to */
export function isCoordinatorVendorName(name: unknown): name is CoordinatorVendorName {
    return typeof name === 'string' && (COORDINATOR_VENDOR_NAMES as ReadonlyArray<string>).includes(name);
}

/** whether a name is safe to use as a mailbox directory and an envelope target half */
export function isSafeCoordinatorName(name: string): boolean {
    return SAFE_NAME_PATTERN.test(name);
}

/** the path segments of an agent's inbox below the thinkersync home; the agent's name must already be safe */
export function mailboxInboxSegments(agent: string): string[] {
    return ['mailboxes', agent, 'inbox'];
}

/** whether an entry is one of the coordinators a view lists: an entry naming no kind is read as one, any other kind is not */
export function isCoordinatorEntry(entry: Pick<ResolvedRegistryAgent, 'agent_kind'>): boolean {
    const kind = entry.agent_kind ?? '';
    return kind === '' || kind === COORDINATOR_AGENT_KIND;
}

/** Lowercase kebab-case: non-alphanumeric runs become one hyphen, leading and trailing hyphens stripped */
export function slugify(text: string): string {
    return text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function clip(text: string): string {
    return text.length > BOARD_TEXT_MAX_CHARS ? text.slice(0, BOARD_TEXT_MAX_CHARS) : text;
}

function linetagParams(line: string): Record<string, string> {
    const params: Record<string, string> = {};
    for (const match of line.matchAll(LINETAG_PATTERN)) {
        for (const pair of match[1].split('&')) {
            if (!pair) { continue; }
            const eq = pair.indexOf('=');
            params[eq < 0 ? pair : pair.slice(0, eq)] = eq < 0 ? '' : pair.slice(eq + 1);
        }
    }
    return params;
}

/** an unticked task line as the text an operator reads: the box and every linetag taken off */
function taskText(line: string): string {
    return clip(line.replace(LINETAG_PATTERN, '').replace(/^\s*[+*-]\s+\[ \]\s*/, '').trim());
}

/**
 * A build target line written in a board.
 * - after: how many stories sit above it
 * - start / end: where its own text sits in the board, before any line break
 */
export interface BuildTargetLine {
    after: number;
    start: number;
    end: number;
}

// the label that makes a divider the build target line
const BUILD_TARGET_LABEL = 'build target';

/** whether a divider line is the build target line: its label in any case, or its `divider=build-target` linetag with either notethink prefix */
function isBuildTargetLine(line: string): boolean {
    const match = DIVIDER_LINE.exec(line);
    if (!match) { return false; }
    const label = match[1] ?? match[2] ?? match[3] ?? match[4];
    const params = linetagParams(line);
    return label.trim().toLowerCase() === BUILD_TARGET_LABEL || params.nt_divider === 'build-target' || params.ng_divider === 'build-target';
}

/** every `###` story of a board, top to bottom (see parseBoardLayout) */
export function parseBoardStories(text: string): BoardStory[] {
    return parseBoardLayout(text).stories;
}

/**
 * The stories of a board and the build target lines written between them, top to bottom. A story runs to
 * the next heading or divider line. An unticked task tagged `delegate=<repo>` is an open convoy on its
 * story, and one tagged `work=manual` is an operator step; a ticked task is neither. A line break may be
 * `\n` or `\r\n`.
 */
export function parseBoardLayout(text: string): { stories: BoardStory[]; build_targets: BuildTargetLine[] } {
    const stories: BoardStory[] = [];
    const build_targets: BuildTargetLine[] = [];
    let current: BoardStory | undefined;
    let offset = 0;
    const raws = text.split('\n');
    const fenced = fencedLineFlags(raws.map(raw => (raw.endsWith('\r') ? raw.slice(0, -1) : raw)));
    for (const [index, raw] of raws.entries()) {
        const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
        const line_start = offset;
        offset += raw.length + 1;
        // fenced code is the body of the story above it, never structure
        if (fenced[index]) { continue; }
        const heading = STORY_HEADING.exec(line);
        if (DIVIDER_LINE.test(line)) {
            current = undefined;
            if (isBuildTargetLine(line)) { build_targets.push({ after: stories.length, start: line_start, end: line_start + line.length }); }
        } else if (heading) {
            const params = linetagParams(line);
            const title = clip(heading[1].replace(LINETAG_PATTERN, '').trim());
            current = {
                id: params.id || slugify(title),
                title,
                status: params.status ?? '',
                convoys: [],
                operator_steps: [],
                markers: (params.coord ?? '').split(',').map(host => host.trim()).filter(host => host.length > 0),
                open_question: false,
                blocked: false,
                line_start,
                line,
            };
            stories.push(current);
        } else if (current) {
            if (OPEN_TASK.test(line)) {
                const params = linetagParams(line);
                if (params.delegate) { current.convoys.push(clip(params.delegate)); }
                if (params.work === 'manual') { current.operator_steps.push(taskText(line)); }
            } else if (OPEN_QUESTION_LINE.test(line)) {
                current.open_question = true;
            } else if (BLOCKED_NOTE_LINE.test(line)) {
                current.blocked = true;
            }
        }
    }
    return { stories, build_targets };
}

/**
 * What the board alone cannot say about where the lines fall, read from the coordinator's own files and
 * git. Every field is optional: with none, the lines come from the board's text alone.
 * - ready_ids: the stories of a ready marker that is not yet pushed, empty once it is
 * - in_flight: the stories the coordinator's assignment ledger shows in flight
 */
export interface BoardLineFacts {
    ready_ids?: ReadonlyArray<string>;
    in_flight?: ReadonlyArray<string>;
}

/** whether a story has passed the release gate: the coordinator's unpushed ready marker names it, or it sits at `code-review` or `testing` */
export function isShippable(story: Pick<BoardStory, 'id' | 'status'>, ready_ids: ReadonlyArray<string>): boolean {
    return REVIEW_STATUSES.includes(story.status) || ready_ids.includes(story.id);
}

/**
 * How many stories sit at or above the ship line, 0 when there is none. The ship line is the end of the
 * unbroken run of shippable stories from the top of the board, so everything above it has passed the
 * release gate, and it is 0 (no line) when the first story has not.
 */
export function shipLinePosition(stories: ReadonlyArray<BoardStory>, facts: BoardLineFacts = {}): number {
    let ship_after = 0;
    while (ship_after < stories.length && isShippable(stories[ship_after], facts.ready_ids ?? [])) { ship_after += 1; }
    return ship_after;
}

/** how many stories sit above the build target line written in a board: the lowest line when it has several, undefined when it has none */
export function buildTargetPosition(lines: ReadonlyArray<BuildTargetLine>): number | undefined {
    return lines.length > 0 ? lines[lines.length - 1].after : undefined;
}

/** the fewest stories that may sit above the build target line once it is moved: the ship line, or the lowest story in flight, whichever is lower on the board */
export function boardLineFloor(stories: ReadonlyArray<BoardStory>, facts: BoardLineFacts = {}): number {
    let floor = shipLinePosition(stories, facts);
    stories.forEach((story, index) => {
        if (facts.in_flight?.includes(story.id)) { floor = Math.max(floor, index + 1); }
    });
    return floor;
}

/**
 * What moving the build target line to sit after `after` stories would do to a board.
 * - changes: the edits that move the line's own text, which touch nothing else in the board
 */
export interface BoardMovePlan {
    changes: TextChange[];
}

// one physical line of a board: `end` is before any line break, `next` is where the following line starts
export interface RawLine {
    start: number;
    end: number;
    next: number;
    blank: boolean;
    boundary: boolean;
}

// the lines of a board, each marked blank and as a boundary (a heading or divider line outside fenced code)
export function rawLines(text: string): RawLine[] {
    const lines: RawLine[] = [];
    const contents: string[] = [];
    let start = 0;
    while (start < text.length) {
        const newline = text.indexOf('\n', start);
        const next = newline < 0 ? text.length : newline + 1;
        let end = newline < 0 ? text.length : newline;
        if (text[end - 1] === '\r') { end -= 1; }
        const content = text.slice(start, end);
        contents.push(content);
        lines.push({ start, end, next, blank: content.trim().length === 0, boundary: STORY_HEADING.test(content) || DIVIDER_LINE.test(content) });
        start = next;
    }
    const fenced = fencedLineFlags(contents);
    lines.forEach((line, index) => { if (fenced[index]) { line.boundary = false; } });
    return lines;
}

// the end of the last line that has text, scanning back from just before `index`, undefined when there is none
export function lastTextEnd(lines: ReadonlyArray<RawLine>, index: number): number | undefined {
    for (let i = index - 1; i >= 0; i -= 1) {
        if (!lines[i].blank) { return lines[i].end; }
    }
    return undefined;
}

// the text of a build target line this host writes into a board that has none
export const BUILD_TARGET_LINE_TEXT = '--- build target --- [](?nt_divider=build-target)';

/**
 * The edit that sets `block_text` in the gap before the line at index `boundary` (the end of the text when it
 * is -1), with exactly two blank lines either side, and no byte changed outside the blank run it joins. The
 * line breaks of the text's first line break are kept, so a CRLF board stays CRLF.
 */
export function joinAtBoundary(text: string, lines: ReadonlyArray<RawLine>, boundary: number, block_text: string): TextChange {
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const gap = eol + eol + eol;
    const join_end = boundary < 0 ? text.length : lines[boundary].start;
    const join_start = lastTextEnd(lines, boundary < 0 ? lines.length : boundary);
    if (boundary >= 0) {
        return join_start === undefined ? { from: 0, to: join_end, insert: block_text + gap } : { from: join_start, to: join_end, insert: gap + block_text + gap };
    }
    const trailing = join_start !== undefined && text.slice(join_start).includes('\n') ? eol : '';
    return { from: join_start ?? 0, to: text.length, insert: (join_start === undefined ? '' : gap) + block_text + trailing };
}

/** the edit that sets `line_text` in the gap after `after` stories: joined where the next heading or divider line begins */
function joinChange(text: string, lines: ReadonlyArray<RawLine>, stories: ReadonlyArray<BoardStory>, after: number, line_text: string): TextChange {
    // joining: just after the text of the story above the target gap, before whatever begins the next block
    const head = after === 0 ? -1 : lines.findIndex(entry => entry.start === stories[after - 1].line_start);
    return joinAtBoundary(text, lines, lines.findIndex((entry, index) => index > head && entry.boundary), line_text);
}

/** the edit that writes the build target line into a board that has none, in the gap after `after` stories */
function insertLineChanges(text: string, stories: ReadonlyArray<BoardStory>, after: number): TextChange[] {
    return [joinChange(text, rawLines(text), stories, after, BUILD_TARGET_LINE_TEXT)];
}

/**
 * The edits that move a build target line to the gap after `after` stories: its own text verbatim, with
 * exactly two blank lines either side, and no byte changed outside the blank runs it leaves and joins.
 */
function moveLineChanges(text: string, stories: ReadonlyArray<BoardStory>, line: BuildTargetLine, after: number): TextChange[] {
    const lines = rawLines(text);
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const gap = eol + eol + eol;
    const own = lines.findIndex(entry => entry.start === line.start);
    const line_text = text.slice(line.start, line.end);
    // leaving: the blank runs either side of the line become the one gap between what was above and below it
    const above_end = lastTextEnd(lines, own);
    const below = lines.slice(own + 1).find(entry => !entry.blank);
    const leave: TextChange = below
        ? (above_end === undefined ? { from: 0, to: below.start, insert: '' } : { from: above_end, to: below.start, insert: gap })
        : { from: above_end ?? line.start, to: line.end, insert: '' };
    const join = joinChange(text, lines, stories, after, line_text);
    return [leave, join].sort((a, b) => a.from - b.from);
}

/**
 * The plan for moving the board's build target line (or writing one into a board that has none), or the
 * reason it cannot go there. The line is the one written in the board (the lowest, when there are
 * several), and the move rewrites only its own text:
 * no story is tagged or untagged. `after_id` is the id of the story the drop sits under (empty for the top
 * of the board) as the view saw it, so a board that changed since is refused rather than moved by a stale
 * count. The line cannot go above the ship line or a story in flight, and a drop where it already is changes
 * nothing. With `insert` the board must have no line, and the plan writes one at the drop.
 */
export function planBoardMove(text: string, facts: BoardLineFacts, after: number, after_id?: string, insert = false): BoardMovePlan | { code: 'bad_position' | 'above_floor' } {
    const { stories, build_targets } = parseBoardLayout(text);
    // an insert is for a board that had no line when drawn, and a move for one that had: a stale view is refused
    if (!Number.isInteger(after) || after < 0 || after > stories.length || (build_targets.length === 0) !== insert) { return { code: 'bad_position' }; }
    if (after_id !== undefined && after_id !== (after === 0 ? '' : stories[after - 1].id)) { return { code: 'bad_position' }; }
    if (after < boardLineFloor(stories, facts)) { return { code: 'above_floor' }; }
    const line = build_targets[build_targets.length - 1];
    const changes = insert ? insertLineChanges(text, stories, after) : line.after === after ? [] : moveLineChanges(text, stories, line, after);
    return { changes };
}

/**
 * Whether a commit sha is the same commit as another, either of them possibly abbreviated: one is a prefix
 * of the other, and neither is shorter than seven digits.
 */
export function sameCommit(a: string | undefined, b: string | undefined): boolean {
    if (!a || !b || a.length < 7 || b.length < 7) { return false; }
    const left = a.toLowerCase();
    const right = b.toLowerCase();
    return left.startsWith(right) || right.startsWith(left);
}

/**
 * What git says about a repository's branch against its upstream.
 * - has_upstream: whether the branch tracks a remote branch
 * - ahead: commits on the branch not on its upstream
 * - upstream_sha: the commit the upstream branch points at
 * - pending_shas: the shas of the commits not on the upstream, newest first
 * - pending_complete: whether pending_shas is the whole list, so a sha missing from it is not pending
 */
export interface PushState {
    has_upstream: boolean;
    ahead?: number;
    upstream_sha?: string;
    pending_shas?: ReadonlyArray<string>;
    pending_complete?: boolean;
}

/**
 * Whether a ready marker's commit has been pushed. It has when the branch has an upstream and nothing
 * ahead of it, when the marker is the upstream's own commit, or when a complete list of the unpushed
 * commits leaves it out. When git cannot say (no state, no upstream, an incomplete list, a marker with no
 * sha) it has not, so the marker still counts.
 */
export function isMarkerPushed(marker_sha: string, state: PushState | undefined): boolean {
    if (!state) { return false; }
    if (state.has_upstream && (state.ahead ?? 0) === 0) { return true; }
    if (sameCommit(marker_sha, state.upstream_sha)) { return true; }
    return !!state.pending_complete && !!state.pending_shas && marker_sha.length >= 7 && !state.pending_shas.some(sha => sameCommit(marker_sha, sha));
}

/** the board a coordinator's repository keeps: the first `docstech/users/<name>/todo.md` under it, in path order */
export function boardDocFor(story_docs: ReadonlyArray<StoryDocument>, repo_relative: string): StoryDocument | undefined {
    const base = repo_relative ? `${repo_relative}/` : '';
    const boards = story_docs
        .filter(doc => doc.doc_path.startsWith(`${base}docstech/users/`) && /^[^/]+\/todo\.md$/.test(doc.doc_path.slice(`${base}docstech/users/`.length)))
        .sort((a, b) => (a.doc_path < b.doc_path ? -1 : a.doc_path > b.doc_path ? 1 : 0));
    return boards[0];
}

/**
 * The coordinator rows for the coordinator entries placed in the open folder, in name order. An entry that
 * is not a coordinator, or whose name or machine is not safe to address, is left out. Each row carries
 * its repository's board stories, which the card send action picks its story from.
 */
export function coordinatorsFrom(agents: ReadonlyArray<ResolvedRegistryAgent>, story_docs: ReadonlyArray<StoryDocument>): ActivityCoordinator[] {
    const rows: ActivityCoordinator[] = [];
    for (const agent of agents) {
        const machine = agent.machine ?? '';
        if (!isCoordinatorEntry(agent) || !isSafeCoordinatorName(agent.agent) || !isSafeCoordinatorName(machine)) { continue; }
        const board = boardDocFor(story_docs, agent.repo_relative);
        const stories = board ? parseBoardStories(board.text) : [];
        rows.push({
            agent: agent.agent,
            vendor: agent.vendor,
            state: agent.state,
            story: agent.story,
            machine,
            open_convoys: agent.open_convoys ?? [],
            root_relative: agent.repo_relative,
            board_doc_path: board?.doc_path,
            board_stories: stories.slice(0, COORDINATOR_BOARD_MAX_STORIES).map(({ id, title, status, convoys, operator_steps }) => ({ id, title, status, convoys, operator_steps })),
        });
    }
    return rows.sort((a, b) => (a.agent < b.agent ? -1 : a.agent > b.agent ? 1 : 0));
}

// a story board file, as opposed to done.md or any other document
const TODO_BOARD_PATH = /(^|\/)docstech\/users\/[^/]+\/todo\.md$/;

/**
 * Where the ship line and the written build target line fall on every `docstech/users/<name>/todo.md`
 * among the documents, in path order. Each entry is computed from the board's own text, so it needs no
 * coordinator and no agent session. A board with no story gets no entry, and one with no build target
 * line gets an entry without `build_after`. `facts_by_doc` holds what the coordinator's files and git add
 * for each board, keyed by its document path; a board missing from it has none, so only the `code-review`
 * and `testing` statuses count as built.
 */
export function boardLinesFrom(story_docs: ReadonlyArray<StoryDocument>, facts_by_doc: ReadonlyMap<string, BoardLineFacts> = new Map()): ActivityBoardLines[] {
    const entries: ActivityBoardLines[] = [];
    for (const doc of story_docs) {
        if (!TODO_BOARD_PATH.test(doc.doc_path)) { continue; }
        const { stories, build_targets } = parseBoardLayout(doc.text);
        if (stories.length === 0) { continue; }
        const facts = facts_by_doc.get(doc.doc_path) ?? {};
        const ship_after = shipLinePosition(stories, facts);
        const build_target = buildTargetPosition(build_targets);
        const shown = stories.slice(0, COORDINATOR_BOARD_MAX_STORIES);
        const story_ids = shown.map(story => story.id);
        entries.push({
            doc_path: doc.doc_path,
            story_ids,
            story_titles: shown.map(story => story.title),
            ...(build_target === undefined ? {} : { build_after: Math.min(build_target, story_ids.length) }),
            ship_after: Math.min(ship_after, story_ids.length),
            floor_after: Math.min(boardLineFloor(stories, facts), story_ids.length),
        });
    }
    return entries.sort((a, b) => (a.doc_path < b.doc_path ? -1 : a.doc_path > b.doc_path ? 1 : 0));
}

/** the compact UTC stamp an envelope id starts with, such as `20261111T093000Z` */
export function compactStamp(now: Date): string {
    return now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

/**
 * The fields of an envelope to build. A request carries a message; a vendor change carries the vendor
 * name as thinkersync spells it.
 * - rand_hex: the id's random suffix, six hex digits
 */
export type CoordinatorEnvelopeFields = { agent: string; machine: string; now: Date; rand_hex: string } & (
    | { kind?: 'request'; body: string }
    | { kind: 'vendor'; vendor: string }
);

/**
 * The envelope that asks a coordinator for something, or undefined when the agent or machine is not
 * safe to address, the random suffix is malformed, a request's message is empty or over the bound, or a
 * vendor change names a vendor outside COORDINATOR_VENDOR_NAMES. A request's message is carried as
 * typed, minus surrounding whitespace. A vendor change is the envelope kind `vendor` with the body
 * `{ "vendor": "<name>" }`; the receiving coordinator treats it as an update.
 */
export function buildCoordinatorEnvelope(fields: CoordinatorEnvelopeFields): CoordinatorEnvelope | undefined {
    if (!isSafeCoordinatorName(fields.agent) || !isSafeCoordinatorName(fields.machine) || !/^[0-9a-f]{6}$/.test(fields.rand_hex)) { return undefined; }
    const id = `${compactStamp(fields.now)}-${fields.rand_hex}`;
    const base: CoordinatorEnvelopeBase = {
        v: ENVELOPE_VERSION,
        id,
        sender: ENVELOPE_SENDER,
        sender_kind: ENVELOPE_SENDER_KIND,
        origin_machine: fields.machine,
        target: `${fields.agent}@${fields.machine}`,
        task_id: id,
        reply_to: '',
        state: 'submitted',
        created_at: fields.now.toISOString().replace(/\.\d+Z$/, 'Z'),
    };
    if (fields.kind === 'vendor') {
        if (!isCoordinatorVendorName(fields.vendor)) { return undefined; }
        return { ...base, kind: 'vendor', body: { vendor: fields.vendor } };
    }
    const body = fields.body.trim();
    if (body.length === 0 || body.length > COORDINATOR_SEND_BODY_MAX_CHARS) { return undefined; }
    return { ...base, kind: 'request', body };
}
