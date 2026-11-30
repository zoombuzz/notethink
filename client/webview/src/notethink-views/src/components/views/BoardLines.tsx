import * as l10n from "@vscode/l10n";
import { useMemo } from "react";
import type { HTMLAttributes, ReactElement, RefObject } from "react";
import { useAgentActivityDemand } from "../../lib/activityhooks";
import { useBoardLineSlots, useBuildLineDrag } from "../../lib/boardlinehooks";
import { hasBoardStories } from "../../lib/boardlineops";
import type { BoardLineMark, BoardLineSlots, BuildLineDrag } from "../../lib/boardlineops";
import { buildConfirmTitle, buildMovingLabel } from "../../lib/boardlinedragops";
import { useBuildLineControls } from "../../lib/buildlinehooks";
import { BUILD_TARGET_LABEL } from "../../lib/dividerops";
import ConfirmModal from "../ConfirmModal";
import Spinner from "../Spinner";
import { isChildNote, renderBodyItems } from "../../lib/renderops";
import type { DividerStyle, NoteDivider, NoteProps } from "../../types/NoteProps";
import line_styles from "./BoardLines.module.scss";

/** the words a line carries as its accessible name and its tooltip, saying what it marks */
export function boardLineLabel(kind: BoardLineMark): string {
    if (kind === 'top') {
        return l10n.t('Build target line: no build target is set, so nothing is building for this project. Drag this line to set it');
    }
    if (typeof kind !== 'string') {
        if (kind.build_target) { return l10n.t('Build target line: the coordinator builds the stories above this line and none below it'); }
        return kind.batch ? l10n.t('Batch line: the stories above this line are the batch being built now') : l10n.t('Divider: {0}', kind.label);
    }
    return l10n.t('Ship line: the stories above this line have passed the release gate');
}

// what a mark is called in the DOM: its kind, or `divider` for an authored divider line
function markName(kind: BoardLineMark): string {
    return typeof kind === 'string' ? kind : 'divider';
}

// a stable React key for a mark: two dividers in one gap are told apart by their place in the file
function markKey(kind: BoardLineMark): string {
    return typeof kind === 'string' ? kind : `divider-${kind.position.start.offset}`;
}

// whether a mark is a build target line, written in the file or drawn at the top of a board that has none
function isBuildTargetMark(kind: BoardLineMark): boolean {
    return kind === 'top' || (typeof kind !== 'string' && kind.build_target);
}

// the words and stroke of a build target line, written or top; joined with the ship line the label and tooltip say both
function buildTargetFace(kind: BoardLineMark, joined: boolean): { label: string; style: DividerStyle; aria_label: string } {
    const own_label = typeof kind === 'string' ? BUILD_TARGET_LABEL : kind.label;
    const own_style: DividerStyle = typeof kind === 'string' ? 'single' : kind.style;
    const own_aria = boardLineLabel(kind);
    return joined
        ? { label: `${own_label} & ${l10n.t('ready to push')}`, style: own_style, aria_label: `${own_aria}. ${boardLineLabel('ship')}` }
        : { label: own_label, style: own_style, aria_label: own_aria };
}

/**
 * A labelled rule between two cards, drawn in the lines' own overlay. An authored divider follows its
 * written style (single, double or dashed) and the build target line takes the highlight colour; the ship
 * line is the same rule, dashed, with the words `ready to push`. `controls` makes the rule a focusable
 * separator a pointer or the keyboard can move.
 */
function LabelledRule(props: { label: string; style: DividerStyle; highlight: boolean; ship?: boolean; aria_label: string; extra: Record<string, string>; controls?: MovableRuleControls }): ReactElement {
    const { label, style, highlight, ship, aria_label, extra, controls } = props;
    const classes = [line_styles.divider, line_styles[style]];
    if (highlight) { classes.push(line_styles.highlight); }
    if (ship) { classes.push(line_styles.ship); }
    if (controls) { classes.push(line_styles.draggable); }
    return (
        <div role="separator"
             aria-label={aria_label}
             title={aria_label}
             className={classes.join(' ')}
             {...extra}
             {...controls?.attributes}
             ref={controls?.line_ref}
        >
            <span className={line_styles.dividerLabel}>{label}</span>
            <span className={line_styles.dividerHit} aria-hidden="true" />
            {controls?.ghost && (
                <span className={line_styles.ghost}
                      aria-hidden="true"
                      data-testid="board-line-ghost"
                      style={{ transform: controls.ghost.horizontal ? `translateX(${controls.ghost.offset}px)` : `translateY(${controls.ghost.offset}px)` }} />
            )}
        </div>
    );
}

// the props and ref that make a rule movable, and the ghost it shows while a move is pending
interface MovableRuleControls {
    line_ref: RefObject<HTMLDivElement | null>;
    attributes: HTMLAttributes<HTMLDivElement>;
    ghost: { offset: number; horizontal: boolean } | undefined;
}

// an authored divider: the build target and batch lines are drawn in the highlight colour, any other in grey
function DividerLine(props: { divider: NoteDivider }): ReactElement {
    const { divider } = props;
    return (
        <LabelledRule label={divider.label}
                      style={divider.style}
                      highlight={divider.build_target || !!divider.batch}
                      aria_label={boardLineLabel(divider)}
                      extra={{ 'data-board-divider': divider.build_target ? 'build-target' : divider.batch ? 'batch' : 'label', 'data-testid': 'board-divider' }} />
    );
}

// the ship line: a dashed labelled rule in the highlight colour
function ShipLine(): ReactElement {
    return (
        <LabelledRule label={l10n.t('ready to push')}
                      style="dashed"
                      highlight
                      ship
                      aria_label={boardLineLabel('ship')}
                      extra={{ 'data-board-line': 'ship', 'data-testid': 'board-line-ship' }} />
    );
}

// the build target line where it cannot be moved: sorted away from file order, or with no drag mounted
function BuildTargetLine(props: { kind: BoardLineMark; joined: boolean }): ReactElement {
    const { kind, joined } = props;
    const face = buildTargetFace(kind, joined);
    return (
        <LabelledRule label={face.label}
                      style={face.style}
                      highlight
                      aria_label={face.aria_label}
                      extra={{ 'data-board-divider': 'build-target', 'data-testid': 'board-divider', ...(kind === 'top' ? { 'data-board-top': 'true' } : {}), ...(joined ? { 'data-board-joined': 'ship' } : {}) }} />
    );
}

/**
 * The build target line the user can move: the written divider, or the top line of a board that has none,
 * as a focusable separator that a drag or the arrow keys take to another gap. The move shows as a ghost
 * line in the gap it would take, and a confirmation names the story the line will include in the next
 * build before anything is written. A spinner shows until the line is drawn in its new place (see
 * useBuildLineControls). `joined` is set where the ready to push line shares the gap: the one line says
 * both, and a move takes the build target alone.
 */
function DraggableBuildTargetLine(props: { kind: BoardLineMark; drag: BuildLineDrag; joined: boolean }): ReactElement {
    const { kind, drag, joined } = props;
    const controls = useBuildLineControls(drag);
    const face = buildTargetFace(kind, joined);
    const first = drag.gaps[0]?.after ?? drag.board.ship_after;
    const last = drag.gaps[drag.gaps.length - 1]?.after ?? drag.line_after;
    return (
        <>
            <LabelledRule label={face.label}
                          style={face.style}
                          highlight
                          aria_label={face.aria_label}
                          extra={{
                              'data-board-divider': 'build-target',
                              'data-testid': 'board-divider',
                              ...(kind === 'top' ? { 'data-board-top': 'true' } : {}),
                              ...(joined ? { 'data-board-joined': 'ship' } : {}),
                              ...(controls.dragging ? { 'data-dragging': 'true' } : {}),
                          }}
                          controls={{
                              line_ref: controls.line_ref,
                              ghost: controls.ghost,
                              attributes: {
                                  tabIndex: 0,
                                  'aria-valuemin': first,
                                  'aria-valuemax': last,
                                  'aria-valuenow': drag.line_after,
                                  'aria-valuetext': controls.pending_text,
                                  ...controls.handlers,
                              },
                          }} />
            {controls.moving && <div className={line_styles.notice} data-testid="board-line-moving"><Spinner ariaLabel={buildMovingLabel()} /></div>}
            {controls.notice && <div className={line_styles.notice} role="status" data-testid="board-line-notice">{controls.notice}</div>}
            {controls.confirm && (
                <ConfirmModal
                    opened
                    title={buildConfirmTitle()}
                    message={controls.confirm.message}
                    onConfirm={controls.confirmMove}
                    onCancel={controls.cancelMove}
                />
            )}
        </>
    );
}

/**
 * BoardLines draws the lines that fall at one position among a view's stories. The one component every
 * view shares, so no card type draws a line or branches on one. The ship line is a dashed labelled rule
 * and the build target line a labelled rule, both in the highlight colour; where several fall at one
 * position they stack in the order given, except that the build target line and the ship line in one gap
 * are drawn as the one line.
 * - kinds: the lines at this position
 * - edge: when set, the lines overlay a gap instead of taking room of their own, so no card moves. `before` and `after` are the edges of a windowed group's row (its rows are placed by solved offsets); `top` is the gap between a group's title and its first card, for a group whose container is positioned; `gap` is any other gap, within a zero-size anchor that takes the gap's own room back
 * - drag: when set, the lowest build target line here can be moved
 * - slot: the slot of the list these lines fill, so only the slot holding the written build target line takes the drag; without it the drag applies here
 */
export default function BoardLines(props: { kinds: ReadonlyArray<BoardLineMark>; edge?: 'before' | 'after' | 'top' | 'gap'; drag?: BuildLineDrag; slot?: number }): ReactElement | null {
    const { kinds, edge, slot } = props;
    const drag = props.drag && (slot === undefined || props.drag.line_slot === slot) ? props.drag : undefined;
    if (kinds.length === 0) { return null; }
    // the lowest build target line here takes the drag; the ship line sharing the gap is drawn as part of it
    const target = kinds.reduce((found, kind, index) => (isBuildTargetMark(kind) ? index : found), -1);
    const joined = target >= 0 && kinds.includes('ship');
    const movable = drag ? target : -1;
    const classes = [line_styles.boardLines];
    if (edge === 'before') { classes.push(line_styles.edgeBefore); }
    if (edge === 'after') { classes.push(line_styles.edgeAfter); }
    if (edge === 'top') { classes.push(line_styles.edgeTop); }
    if (edge === 'gap') { classes.push(line_styles.edgeGap); }
    return (
        <div className={classes.join(' ')} data-board-lines={kinds.map(markName).join(' ')} data-testid="board-lines">
            {kinds.map((kind, index) => {
                if (kind === 'ship') { return joined ? null : <ShipLine key={kind} />; }
                if (index === target) {
                    return drag && index === movable
                        ? <DraggableBuildTargetLine key={markKey(kind)} kind={kind} drag={drag} joined={joined} />
                        : <BuildTargetLine key={markKey(kind)} kind={kind} joined={joined} />;
                }
                return typeof kind === 'string' ? null : <DividerLine key={markKey(kind)} divider={kind} />;
            })}
        </div>
    );
}

/**
 * Items with their lines laid between them: slot `i` of `slots` is drawn before item `i`, and the last slot
 * after the final item. Items come back unchanged when no line applies. A line overlays the gap it sits in
 * and takes no room, so adding one never moves an item. Before the first item, in a positioned container
 * (`positioned_parent`, a kanban group's cards) it is placed against the container itself, and elsewhere
 * through a zero-height anchor standing where the first item begins. Any other gap holds a zero-size
 * anchor whose negative margin takes back the room the gap between items gives it.
 */
export function withBoardLines(items: ReadonlyArray<ReactElement>, slots: BoardLineSlots | undefined, positioned_parent = false, drag?: BuildLineDrag): ReactElement[] {
    if (!slots || !slots.some(slot => slot.length > 0)) { return [...items]; }
    const laid: ReactElement[] = [];
    const gapLines = (index: number): ReactElement => (
        <div key={`board-lines-${index}`} className={line_styles.gapAnchor}>
            <BoardLines kinds={slots[index]} edge="gap" drag={drag} slot={index} />
        </div>
    );
    items.forEach((item, index) => {
        if (slots[index]?.length) {
            if (index > 0) { laid.push(gapLines(index)); }
            else {
                const lines = <BoardLines key={`board-lines-${index}`} kinds={slots[index]} edge="top" drag={drag} slot={index} />;
                laid.push(positioned_parent ? lines : <div key={`board-lines-${index}`} className={line_styles.topAnchor}>{lines}</div>);
            }
        }
        laid.push(item);
    });
    if (slots[items.length]?.length) { laid.push(gapLines(items.length)); }
    return laid;
}

/**
 * Asks the host for agent activity while mounted, without holding the scan spinner, because the lines
 * are drawn from the board lines of the activity snapshot. Mounted only by a view showing board stories.
 */
export function BoardLineDemand(props: { post_message: ((message: Record<string, unknown>) => void) | undefined }): null {
    useAgentActivityDemand(props.post_message, false);
    return null;
}

/**
 * A note's body items with the build and ship lines laid among them, for the document view, where a board's
 * stories are the body items of the note holding them. The caller mounts it only for a note that has a
 * story of a board file among its items, since it listens to the activity snapshot.
 */
export function BoardLinedBodyItems(props: { note: NoteProps }): ReactElement {
    const { note } = props;
    const items = note.children_body;
    const doc_path = note.display_options?.activity_doc_path as string | undefined;
    const child_notes = useMemo(() => items.map(item => (isChildNote(item) ? item as NoteProps : undefined)), [items]);
    // activity is asked for only where a story of a board file is shown; a divider needs none
    useAgentActivityDemand(hasBoardStories(child_notes, doc_path) ? note.handlers?.postMessage : undefined, false);
    const slots = useBoardLineSlots(child_notes, doc_path);
    const drag = useBuildLineDrag(child_notes, doc_path, note.handlers?.postMessage);
    return <>{withBoardLines(renderBodyItems(note, items), slots, false, drag)}</>;
}
