import * as l10n from "@vscode/l10n";
import { useMemo } from "react";
import type { HTMLAttributes, ReactElement, RefObject } from "react";
import { useAgentActivityDemand } from "../../lib/activityhooks";
import { useBoardLineSlots, useBuildLineDrag } from "../../lib/boardlinehooks";
import { hasBoardStories } from "../../lib/boardlineops";
import type { BoardLineMark, BoardLineSlots, BuildLineDrag } from "../../lib/boardlineops";
import { buildConfirmTitle } from "../../lib/boardlinedragops";
import { useBuildLineControls } from "../../lib/buildlinehooks";
import { BUILD_TARGET_LABEL } from "../../lib/dividerops";
import ConfirmModal from "../ConfirmModal";
import { isChildNote, renderBodyItems } from "../../lib/renderops";
import type { DividerStyle, NoteProps } from "../../types/NoteProps";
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

// whether a mark is a build target line, written in the file or drawn at the top of a board that has none
function isBuildTargetMark(kind: BoardLineMark): boolean {
    return kind === 'top' || (typeof kind !== 'string' && kind.build_target);
}

// what a mark is called in its rule's data-board-divider and data-board-joined attributes
function ruleName(kind: BoardLineMark): string {
    if (isBuildTargetMark(kind)) { return 'build-target'; }
    if (typeof kind === 'string') { return kind; }
    return kind.batch ? 'batch' : 'label';
}

// the words a mark puts on its rule
function markWords(kind: BoardLineMark): string {
    if (kind === 'ship') { return l10n.t('ready to push'); }
    return kind === 'top' ? BUILD_TARGET_LABEL : kind.label;
}

// whether a mark is drawn in the highlight colour: every line but a plain labelled divider
function isHighlightMark(kind: BoardLineMark): boolean {
    return typeof kind === 'string' || kind.build_target || !!kind.batch;
}

/**
 * The one rule drawn for every line in a gap, since a gap has room for one. The lead mark gives the rule its
 * stroke and its drag: the lowest build target line, else the first batch line, else the first divider,
 * else the ship line. The words and tooltip name every mark in file order, the ship line last.
 * - joined: the marks other than the lead, drawn as part of its rule
 */
interface GapFace {
    lead: BoardLineMark;
    joined: BoardLineMark[];
    label: string;
    style: DividerStyle;
    highlight: boolean;
    aria_label: string;
}

// the face of the one rule for the lines in a gap (see GapFace)
function gapFace(kinds: ReadonlyArray<BoardLineMark>): GapFace {
    const target = kinds.reduce((found, kind, index) => (isBuildTargetMark(kind) ? index : found), -1);
    const batch = kinds.findIndex(kind => typeof kind !== 'string' && !!kind.batch);
    const divider = kinds.findIndex(kind => kind !== 'ship');
    const lead = kinds[target >= 0 ? target : batch >= 0 ? batch : divider >= 0 ? divider : 0];
    const ordered = [...kinds.filter(kind => kind !== 'ship'), ...kinds.filter(kind => kind === 'ship')];
    return {
        lead,
        joined: kinds.filter(kind => kind !== lead),
        label: ordered.map(markWords).join(' & '),
        style: lead === 'ship' ? 'dashed' : lead === 'top' ? 'single' : lead.style,
        highlight: kinds.some(isHighlightMark),
        aria_label: ordered.map(boardLineLabel).join('. '),
    };
}

// the attributes naming what a gap's rule draws: its lead, whether it is the top line, and the marks joined into it
function gapRuleAttributes(face: GapFace): Record<string, string> {
    return {
        'data-board-divider': ruleName(face.lead),
        'data-testid': 'board-divider',
        ...(face.lead === 'top' ? { 'data-board-top': 'true' } : {}),
        ...(face.joined.length > 0 ? { 'data-board-joined': face.joined.map(ruleName).join(' ') } : {}),
    };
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

// the ship line alone in its gap: a dashed labelled rule in the highlight colour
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

// the rule for the lines in a gap where it cannot be moved: no build target line leads it, or no drag is mounted
function GapLine(props: { face: GapFace }): ReactElement {
    const { face } = props;
    return <LabelledRule label={face.label} style={face.style} highlight={face.highlight} aria_label={face.aria_label} extra={gapRuleAttributes(face)} />;
}

/**
 * The build target line the user can move: the written divider, or the top line of a board that has none,
 * as a focusable separator that a drag or the arrow keys take to another gap. The move shows as a ghost
 * line in the gap it would take, and a confirmation names the story the line will include in the next
 * build before anything is written. The move shows on the view's one pending-work spinner until the line is
 * drawn in its new place, and a refused or lost move is reported under Warnings (see useBuildLineControls).
 * Where other lines share the gap (the batch line, the ready to push line) the one rule says them all, and
 * a move takes the build target alone.
 */
function DraggableBuildTargetLine(props: { face: GapFace; drag: BuildLineDrag }): ReactElement {
    const { face, drag } = props;
    const controls = useBuildLineControls(drag);
    const first = drag.gaps[0]?.after ?? drag.board.ship_after;
    const last = drag.gaps[drag.gaps.length - 1]?.after ?? drag.line_after;
    return (
        <>
            <LabelledRule label={face.label}
                          style={face.style}
                          highlight={face.highlight}
                          aria_label={face.aria_label}
                          extra={{
                              ...gapRuleAttributes(face),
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
 * and the build target line a labelled rule, both in the highlight colour. Lines overlay the gap and take
 * no room, so a gap has room for one rule: where several fall at one position (the batch line and the
 * build target line, say) they are drawn as the one rule naming them all (see GapFace).
 * - kinds: the lines at this position
 * - edge: when set, the lines overlay a gap instead of taking room of their own, so no card moves. `before` and `after` are the edges of a windowed group's row (its rows are placed by solved offsets); `top` is the gap between a group's title and its first card, for a group whose container is positioned; `gap` is any other gap, within a zero-size anchor that takes the gap's own room back
 * - drag: when set, the rule can be moved where a build target line leads it
 * - slot: the slot of the list these lines fill, so only the slot holding the written build target line takes the drag; without it the drag applies here
 */
export default function BoardLines(props: { kinds: ReadonlyArray<BoardLineMark>; edge?: 'before' | 'after' | 'top' | 'gap'; drag?: BuildLineDrag; slot?: number }): ReactElement | null {
    const { kinds, edge, slot } = props;
    const drag = props.drag && (slot === undefined || props.drag.line_slot === slot) ? props.drag : undefined;
    if (kinds.length === 0) { return null; }
    const face = gapFace(kinds);
    const classes = [line_styles.boardLines];
    if (edge === 'before') { classes.push(line_styles.edgeBefore); }
    if (edge === 'after') { classes.push(line_styles.edgeAfter); }
    if (edge === 'top') { classes.push(line_styles.edgeTop); }
    if (edge === 'gap') { classes.push(line_styles.edgeGap); }
    return (
        <div className={classes.join(' ')} data-board-lines={kinds.map(markName).join(' ')} data-testid="board-lines">
            {face.lead === 'ship' && face.joined.length === 0
                ? <ShipLine />
                : drag && isBuildTargetMark(face.lead)
                    ? <DraggableBuildTargetLine face={face} drag={drag} />
                    : <GapLine face={face} />}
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
