import * as l10n from "@vscode/l10n";
import { useMemo } from "react";
import type { ReactElement } from "react";
import { useAgentActivityDemand } from "../../lib/activityhooks";
import { useBoardLineSlots, useBuildLineDrag } from "../../lib/boardlinehooks";
import { hasBoardStories } from "../../lib/boardlineops";
import type { BoardLineMark, BoardLineSlots, BuildLineDrag } from "../../lib/boardlineops";
import { buildConfirmMessage, buildConfirmTitle } from "../../lib/boardlinedragops";
import { useBuildLineControls } from "../../lib/buildlinehooks";
import ConfirmModal from "../ConfirmModal";
import { isChildNote, renderBodyItems } from "../../lib/renderops";
import type { NoteDivider, NoteProps } from "../../types/NoteProps";
import line_styles from "./BoardLines.module.scss";

/** the words a line carries as its accessible name and its tooltip, saying what it marks */
export function boardLineLabel(kind: BoardLineMark): string {
    if (typeof kind !== 'string') {
        return kind.build_target
            ? l10n.t('Build target line: the coordinator builds the stories above this line and none below it')
            : l10n.t('Divider: {0}', kind.label);
    }
    if (kind === 'idle') { return l10n.t('Build line: the coordinator has no work set on this board'); }
    return kind === 'build'
        ? l10n.t('Build line: the coordinator will build the stories above this line if left to run')
        : l10n.t('Ship line: the stories above this line have passed the release gate');
}

// what a mark is called in the DOM: its kind, or `divider` for an authored divider line
function markName(kind: BoardLineMark): string {
    return typeof kind === 'string' ? kind : 'divider';
}

// a stable React key for a mark: two dividers in one gap are told apart by their place in the file
function markKey(kind: BoardLineMark): string {
    return typeof kind === 'string' ? kind : `divider-${kind.position.start.offset}`;
}

/**
 * An authored divider: a labelled rule between two cards. The build target line is drawn apart from the
 * rest (a double rule in purple, never the highlight colour the build and ship lines use), so it
 * cannot be taken for the solid build line beside it.
 */
function DividerLine(props: { divider: NoteDivider }): ReactElement {
    const { divider } = props;
    const classes = [line_styles.divider];
    if (divider.build_target) { classes.push(line_styles.buildTarget); }
    return (
        <div role="separator"
             aria-label={boardLineLabel(divider)}
             title={boardLineLabel(divider)}
             className={classes.join(' ')}
             data-board-divider={divider.build_target ? 'build-target' : 'label'}
             data-testid="board-divider"
        >
            <span className={line_styles.dividerLabel}>{divider.label}</span>
        </div>
    );
}

// the class a line is drawn with: the ship line dashed, the build line and the idle line solid
function lineClass(kind: Exclude<BoardLineMark, NoteDivider>): string {
    return `${line_styles.boardLine} ${kind === 'ship' ? line_styles.ship : line_styles.build}`;
}

/**
 * The build line (or the idle line) the user can move: a focusable separator that a drag or the arrow
 * keys take to another gap. The move shows as a ghost line in the gap it would take, and a confirmation
 * names how many stories it will build before anything is written (see useBuildLineControls).
 */
function DraggableBuildLine(props: { kind: 'build' | 'idle'; drag: BuildLineDrag }): ReactElement {
    const { kind, drag } = props;
    const controls = useBuildLineControls(drag);
    const first = drag.gaps[0]?.after ?? drag.board.ship_after;
    const last = drag.gaps[drag.gaps.length - 1]?.after ?? drag.board.build_after;
    return (
        <>
            <div ref={controls.line_ref}
                 role="separator"
                 tabIndex={0}
                 aria-label={boardLineLabel(kind)}
                 aria-valuemin={first}
                 aria-valuemax={last}
                 aria-valuenow={drag.board.build_after}
                 aria-valuetext={controls.pending_text}
                 title={boardLineLabel(kind)}
                 className={`${lineClass(kind)} ${line_styles.draggable}`}
                 data-board-line={kind}
                 data-testid={`board-line-${kind}`}
                 data-dragging={controls.dragging ? 'true' : undefined}
                 {...controls.handlers}
            >
                {controls.ghost && (
                    <span className={line_styles.ghost}
                          aria-hidden="true"
                          data-testid="board-line-ghost"
                          style={{ transform: controls.ghost.horizontal ? `translateX(${controls.ghost.offset}px)` : `translateY(${controls.ghost.offset}px)` }} />
                )}
            </div>
            {controls.notice && <div className={line_styles.notice} role="status" data-testid="board-line-notice">{controls.notice}</div>}
            {controls.confirm && (
                <ConfirmModal
                    opened
                    title={buildConfirmTitle()}
                    message={buildConfirmMessage(controls.confirm.count, controls.confirm.parked)}
                    onConfirm={controls.confirmMove}
                    onCancel={controls.cancelMove}
                />
            )}
        </>
    );
}

/**
 * BoardLines draws the lines that fall at one position among a view's stories. The one component every
 * view shares, so no card type draws a line or branches on one. The build line is solid and the ship line
 * dashed, both in the highlight colour; when both fall at the same position they stack, ship first, so the
 * build line is never above the ship line. The idle line is the build line of a board with nothing to
 * build, drawn solid with words of its own.
 * - kinds: the lines at this position
 * - edge: when set, the lines overlay a gap instead of taking room of their own, so no card moves. `before` and `after` are the edges of a windowed group's row (its rows are placed by solved offsets); `top` is the gap between a group's title and its first card, for a group whose container is positioned; `gap` is any other gap, within a zero-size anchor that takes the gap's own room back
 * - drag: when set, the build line (or idle line) here can be moved
 */
export default function BoardLines(props: { kinds: ReadonlyArray<BoardLineMark>; edge?: 'before' | 'after' | 'top' | 'gap'; drag?: BuildLineDrag }): ReactElement | null {
    const { kinds, edge, drag } = props;
    if (kinds.length === 0) { return null; }
    const classes = [line_styles.boardLines];
    if (edge === 'before') { classes.push(line_styles.edgeBefore); }
    if (edge === 'after') { classes.push(line_styles.edgeAfter); }
    if (edge === 'top') { classes.push(line_styles.edgeTop); }
    if (edge === 'gap') { classes.push(line_styles.edgeGap); }
    return (
        <div className={classes.join(' ')} data-board-lines={kinds.map(markName).join(' ')} data-testid="board-lines">
            {kinds.map(kind => (typeof kind !== 'string'
                ? <DividerLine key={markKey(kind)} divider={kind} />
                : drag && kind !== 'ship'
                ? <DraggableBuildLine key={kind} kind={kind} drag={drag} />
                : (
                    <div key={kind}
                         role="separator"
                         aria-label={boardLineLabel(kind)}
                         title={boardLineLabel(kind)}
                         className={lineClass(kind)}
                         data-board-line={kind}
                         data-testid={`board-line-${kind}`}
                    />
                )))}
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
            <BoardLines kinds={slots[index]} edge="gap" drag={drag} />
        </div>
    );
    items.forEach((item, index) => {
        if (slots[index]?.length) {
            if (index > 0) { laid.push(gapLines(index)); }
            else {
                const lines = <BoardLines key={`board-lines-${index}`} kinds={slots[index]} edge="top" drag={drag} />;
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
