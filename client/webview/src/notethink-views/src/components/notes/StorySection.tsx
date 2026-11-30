import { useMemo } from "react";
import type { ReactElement } from "react";
import * as l10n from "@vscode/l10n";
import { isCaretInSectionFold, isSectionForcedOpen } from "../../lib/noteops";
import { getStandardNoteDataProps, renderBodyItems, renderMarkdownNoteHeadline } from "../../lib/renderops";
import type { NoteProps } from "../../types/NoteProps";
import Chevron from "../Chevron";
import { useFoldToggle } from "./useFoldToggle";
import styles from "./StorySection.module.scss";

/**
 * A heading below a story's own (Questions, Tasks, Review, Release, Background or any deeper one): a chevron
 * and the heading text on one compact row, with everything under it folded until it is opened, drawn in
 * place of a nested note card. The folded content is hidden, not unrendered, so the DOM the caret framing
 * and the drag code look up is still there. Open state is the view's, on view_expanded_ids under the
 * section's stable_id (which carries its story's id) plus the list item suffix, so a re-render, a re-parse
 * or a windowed card scrolled away keeps it; a section with no identity keeps its own state. A caret or the
 * next task inside the folded content draws it open without storing anything. A click on the chevron or
 * on the heading row toggles, and never reaches the card's click or drag handlers, so the heading text
 * takes no caret click.
 */
export default function StorySection(props: NoteProps): ReactElement {
    const note = props;
    const { open, toggle: handleToggle, stopPointer } = useFoldToggle(note, isSectionForcedOpen(note), isCaretInSectionFold(note));
    const headline = useMemo(
        () => renderMarkdownNoteHeadline(note, { render: 'strip_linetags', linetags_from: note.linetags_from }),
        [note.headline_raw, note.linetags_from],
    );
    return (
        <div id={note.display_options?.id} className={styles.section} data-expandable="true" data-section="true" {...getStandardNoteDataProps(note)}>
            <div className={styles.row} role="rowheader" data-offset-start={note.position.start.offset} data-offset-end={note.position.end.offset}
                 onClick={handleToggle} onMouseDown={stopPointer} onPointerDown={stopPointer}>
                <button type="button" className={styles.toggle} aria-expanded={open}
                        aria-label={open ? l10n.t('Collapse section') : l10n.t('Expand section')}
                        onClick={handleToggle} onMouseDown={stopPointer} onPointerDown={stopPointer}>
                    <Chevron direction={open ? 'down' : 'right'} />
                </button>
                <span className={styles.title} data-vc-title="">{headline}</span>
            </div>
            <div className={styles.content} hidden={!open}>{renderBodyItems(note, note.children_body)}</div>
        </div>
    );
}
