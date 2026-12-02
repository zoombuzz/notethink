import { buildKanbanDragEndPayload } from './kanbanDragEndPayload';
import { makeVirtualNote } from '../../../lib/virtualnoteops';
import type { NoteProps } from '../../../types/NoteProps';

// a story `## Task [](?<field>=<value>)` with the linetag offsets calculated so the linetag-edit helpers resolve correctly
function noteWithLinetag(field: string, value: string): NoteProps {
    const prefix = '## Task ';
    const linetag_str = `[](?${field}=${value})`;
    const headline_raw = prefix + linetag_str;
    return {
        seq: 1,
        level: 3,
        children_body: [],
        children: [],
        headline_raw,
        body_raw: '',
        position: { start: { offset: 0, line: 1 }, end: { offset: headline_raw.length, line: 1 } },
        linetags_from: prefix.length,
        linetags: {
            [field]: { key: field, value, key_offset: linetag_str.indexOf(field), value_offset: linetag_str.indexOf(value), linktext_offset: 0, note_seq: 1 },
        },
    } as NoteProps;
}

describe('buildKanbanDragEndPayload group-key inverse projection', () => {
    it('writes the group field to the destination group value (group by an arbitrary attribute)', () => {
        const dragged = noteWithLinetag('assignee', 'alex');
        const payload = buildKanbanDragEndPayload({
            dragged_note: dragged,
            destination_column_value: 'sam',
            destination_column_children: [],
            destination_column_position: 0,
            group_field: 'assignee',
        });
        expect(payload).not.toBeNull();
        const changes = (payload as { changes: Array<{ insert: string }> }).changes;
        expect(changes.some(c => c.insert === 'sam')).toBe(true);
    });

    it('deletes the group linetag when dropped on the absent-value group', () => {
        const dragged = noteWithLinetag('assignee', 'alex');
        const payload = buildKanbanDragEndPayload({
            dragged_note: dragged,
            destination_column_value: 'untagged',
            destination_column_children: [],
            destination_column_position: 0,
            group_field: 'assignee',
        });
        expect(payload).not.toBeNull();
        const changes = (payload as { changes: Array<{ from: number; to?: number; insert: string }> }).changes;
        // the absent group removes the linetag: a deletion (empty insert spanning a range)
        expect(changes.some(c => c.insert === '' && c.to !== undefined && c.to > c.from)).toBe(true);
    });

    it('defaults to the status field so kanban is unchanged', () => {
        const dragged = noteWithLinetag('status', 'doing');
        const payload = buildKanbanDragEndPayload({
            dragged_note: dragged,
            destination_column_value: 'done',
            destination_column_children: [],
            destination_column_position: 0,
        });
        const changes = (payload as { changes: Array<{ insert: string }> }).changes;
        expect(changes.some(c => c.insert === 'done')).toBe(true);
    });
});

// a project card: a story in its project's file with the weight it carries, if any
function projectCard(seq: number, project: string, weight?: number): NoteProps {
    const prefix = '## Task ';
    const tag_str = weight === undefined ? '' : `[](?nt_kanban_ordering_weight=${weight})`;
    const headline_raw = prefix + tag_str;
    return {
        seq,
        level: 3,
        children_body: [],
        children: [],
        headline_raw,
        body_raw: '',
        stable_id: `${project}:${seq}`,
        position: { start: { offset: seq * 100, line: seq }, end: { offset: seq * 100 + headline_raw.length, line: seq } },
        linetags_from: prefix.length,
        linetags: weight === undefined ? undefined : {
            nt_kanban_ordering_weight: { key: 'nt_kanban_ordering_weight', value: String(weight), value_numeric: weight, key_offset: prefix.length + 5, value_offset: prefix.length + 5 + 'nt_kanban_ordering_weight='.length, linktext_offset: 0, note_seq: seq },
        },
        origin: { doc_id: project, doc_path: `/${project}/f.md`, relative_path: `${project}/f.md` },
    } as NoteProps;
}

describe('buildKanbanDragEndPayload on a read-only group axis', () => {
    const FIELD = 'nt_first_level_folder';

    it('writes no group field under line tags only, whatever the drop, and weights the project cards', () => {
        const [a, b, c] = [projectCard(1, 'alpha'), projectCard(2, 'alpha'), projectCard(3, 'alpha')];
        const payload = buildKanbanDragEndPayload({
            dragged_note: a, destination_column_value: 'alpha', destination_column_children: [a, b, c],
            destination_column_position: 1, group_field: FIELD, group_read_only: true, drag_reorder: 'linetags',
        });
        expect(payload?.type).toBe('editText');
        const inserts = ((payload as { changes: Array<{ insert: string }> }).changes).map(change => change.insert).join('');
        expect(inserts).not.toContain(FIELD);
        expect(inserts).toContain('nt_kanban_ordering_weight');
    });

    it('writes no group field for a drop in another group either', () => {
        const [a, b] = [projectCard(1, 'alpha'), projectCard(2, 'beta')];
        const payload = buildKanbanDragEndPayload({
            dragged_note: a, destination_column_value: 'beta', destination_column_children: [b],
            destination_column_position: 0, group_field: FIELD, group_read_only: true, drag_reorder: 'linetags',
        });
        const flat = JSON.stringify(payload);
        expect(flat).not.toContain(FIELD);
    });

    it('moves the story in its file by file order with no field change and group_changed false', () => {
        const [a, b, c] = [projectCard(1, 'alpha'), projectCard(2, 'alpha'), projectCard(3, 'alpha')];
        const payload = buildKanbanDragEndPayload({
            dragged_note: a, destination_column_value: 'alpha', destination_column_children: [a, b, c],
            destination_column_position: 2, group_field: FIELD, group_read_only: true, drag_reorder: 'fileOrder',
        }) as { type: string; group_changed: boolean; field_changes: unknown[]; above?: { id: string }; below?: unknown };
        expect(payload.type).toBe('storyMove');
        expect(payload.group_changed).toBe(false);
        expect(payload.field_changes).toEqual([]);
        expect(payload.above).toBeDefined();
        expect(payload.below).toBeUndefined();
    });

    it('posts nothing for a file order drop that leaves the card where it is', () => {
        const [a, b] = [projectCard(1, 'alpha'), projectCard(2, 'alpha')];
        const payload = buildKanbanDragEndPayload({
            dragged_note: a, destination_column_value: 'alpha', destination_column_children: [a, b],
            destination_column_position: 0, group_field: FIELD, group_read_only: true, drag_reorder: 'fileOrder',
        });
        expect(payload).toBeNull();
    });

    it('keeps a virtual card out of the ordering, so a group holding one still counts as one file', () => {
        const [a, b, c] = [projectCard(1, 'alpha'), projectCard(2, 'alpha'), projectCard(3, 'alpha')];
        const virtual = { ...makeVirtualNote({ namespace: 'agent', key: 'one', headline: 'session', relative_path: 'alpha/x.md' }), seq: 9 };
        // shown order: virtual, a, b with c dropped after the virtual card; counted as a file it would leave nothing to write
        const payload = buildKanbanDragEndPayload({
            dragged_note: c, destination_column_value: 'alpha', destination_column_children: [virtual, a, c, b],
            destination_column_position: 1, group_field: FIELD, group_read_only: true, drag_reorder: 'linetags',
        });
        expect(payload?.type).toBe('editText');
        expect(JSON.stringify(payload)).not.toContain('nt-virtual');
        expect((payload as { docPath?: string }).docPath).toBe('/alpha/f.md');
    });
});
