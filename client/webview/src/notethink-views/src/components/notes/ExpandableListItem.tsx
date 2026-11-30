import { Fragment } from "react";
import type { ReactElement } from "react";
import * as l10n from "@vscode/l10n";
import { isCaretInListItemFold, isListItemForcedOpen } from "../../lib/noteops";
import { getStandardNoteDataProps, renderBodyItems } from "../../lib/renderops";
import type { NoteProps } from "../../types/NoteProps";
import Chevron from "../Chevron";
import { useFoldToggle } from "./useFoldToggle";
import styles from "./ExpandableListItem.module.scss";

/**
 * A list item that has a nested list: a chevron button stands where the bullet was and the nested list is
 * folded until it is opened. The folded list is hidden, not unrendered, so the DOM that the caret framing
 * and the drag code look up is still there. Open state is the view's, on view_expanded_ids under the
 * item's stable_id plus a suffix, so a re-render, a re-parse or a windowed card scrolled away keeps it;
 * an item with no identity keeps its own state. A caret or next task inside the folded list draws it open
 * without storing anything. The toggle never reaches the card's click or drag handlers.
 */
export default function ExpandableListItem(props: NoteProps): ReactElement {
    const note = props;
    const { open, toggle: handleToggle, stopPointer } = useFoldToggle(note, isListItemForcedOpen(note), isCaretInListItemFold(note));
    return (
        <li id={note.display_options?.id} className={styles.expandableItem} data-expandable="true" {...getStandardNoteDataProps(note)}>
            <button type="button" className={styles.toggle} aria-expanded={open}
                    aria-label={open ? l10n.t('Collapse item') : l10n.t('Expand item')}
                    onClick={handleToggle} onMouseDown={stopPointer} onPointerDown={stopPointer}>
                <Chevron direction={open ? 'down' : 'right'} />
            </button>
            {note.children_body.map((child, index) => {
                const child_key = (child as NoteProps).stable_id ?? (child as NoteProps).seq ?? index;
                const rendered = renderBodyItems(note, [child], { checked: note.checked });
                return (child as NoteProps).type === 'list' && 'seq' in child
                    ? <div key={child_key} hidden={!open}>{rendered}</div>
                    : <Fragment key={child_key}>{rendered}</Fragment>;
            })}
        </li>
    );
}
