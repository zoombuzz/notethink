import React from 'react';
import { render } from '@testing-library/react';
import { parse } from '../../lib/parseops';
import type { ViewProps } from '../../notethink-views/src/types/ViewProps';
import type { Doc, HashMapOf } from '../../types/general';
import type { NoteRendererProps } from '../NoteRenderer';

// capture GenericView props for assertion
const captured_props: ViewProps[] = [];

jest.mock('../../notethink-views/src/components', () => ({
    GenericView: (props: ViewProps) => {
        captured_props.push(props);
        return <div data-testid={`folderview-${props.id}`}>GenericView</div>;
    },
}));

// import after the mock
import FolderTreeComposer from './FolderTreeComposer';

const INTEGRATION_PATH = '/workspace';
const TEXT = '# File [](?nt_view=kanban)\n\n### Story 1\n\n+ [ ] task one\n';

function textOnlyDoc(): Doc {
    return { id: 'doc-1', path: `${INTEGRATION_PATH}/todo.md`, relative_path: 'todo.md', text: TEXT, hash_sha256: 'h1' };
}

function withParsedContent(doc: Doc): Doc {
    return { ...doc, content: parse(doc.text!) };
}

function buildProps(overrides: Partial<NoteRendererProps> = {}): NoteRendererProps {
    return { notes: {}, ...overrides };
}

describe('FolderTreeComposer', () => {

    beforeEach(() => {
        captured_props.length = 0;
    });

    it('a text-only doc contributes no stories until its worker/fallback parse fills in content', () => {
        const docs: HashMapOf<Doc> = { 'doc-1': textOnlyDoc() };
        const { rerender } = render(<FolderTreeComposer docs={docs} integration_path={INTEGRATION_PATH} props={buildProps()} />);
        expect(captured_props[captured_props.length - 1].note_count).toBe(0);

        // same doc id and hash, content now attached - the merge memo's key must notice this transition
        const parsed_docs: HashMapOf<Doc> = { 'doc-1': withParsedContent(docs['doc-1']) };
        rerender(<FolderTreeComposer docs={parsed_docs} integration_path={INTEGRATION_PATH} props={buildProps()} />);

        expect(captured_props[captured_props.length - 1].note_count).toBe(1);
    });

    it('sends a story move with the hash of the file the story is in alone, and re-reads it when that file changes', () => {
        const posted: unknown[] = [];
        const postMessage = (message: unknown): void => { posted.push(message); };
        const doc_a = withParsedContent({ ...textOnlyDoc(), id: 'doc-a', path: `${INTEGRATION_PATH}/a/todo.md`, relative_path: 'a/todo.md', hash_sha256: 'hash-a1' });
        const doc_b = withParsedContent({ ...textOnlyDoc(), id: 'doc-b', path: `${INTEGRATION_PATH}/b/todo.md`, relative_path: 'b/todo.md', hash_sha256: 'hash-b1' });
        const move = (doc_path: string): Record<string, unknown> => ({ type: 'storyMove', docPath: doc_path, story: { id: 'story-1', offset: 0 }, group_changed: false, field_changes: [] });
        const { rerender } = render(<FolderTreeComposer docs={{ 'doc-a': doc_a, 'doc-b': doc_b }} integration_path={INTEGRATION_PATH} props={buildProps({ postMessage })} />);
        captured_props[captured_props.length - 1].handlers!.postMessage!(move(doc_a.path));
        // a column holding cards of both files still names only the dragged story's own file
        expect(posted[0]).toMatchObject({ doc_hashes: { [doc_a.path]: 'hash-a1' } });
        expect(Object.keys((posted[0] as { doc_hashes: object }).doc_hashes)).toEqual([doc_a.path]);
        // file A changed, file B did not: the next move in A names the new hash and a move in B its own unchanged one
        rerender(<FolderTreeComposer docs={{ 'doc-a': { ...doc_a, hash_sha256: 'hash-a2' }, 'doc-b': doc_b }} integration_path={INTEGRATION_PATH} props={buildProps({ postMessage })} />);
        captured_props[captured_props.length - 1].handlers!.postMessage!(move(doc_a.path));
        captured_props[captured_props.length - 1].handlers!.postMessage!(move(doc_b.path));
        expect(posted[1]).toMatchObject({ doc_hashes: { [doc_a.path]: 'hash-a2' } });
        expect(posted[2]).toMatchObject({ doc_hashes: { [doc_b.path]: 'hash-b1' } });
    });

    it('a handler a memoized card kept from an earlier render still names the file\'s current hash', () => {
        const posted: unknown[] = [];
        const postMessage = (message: unknown): void => { posted.push(message); };
        const doc = withParsedContent({ ...textOnlyDoc(), hash_sha256: 'hash-1' });
        const edit = { type: 'editText', docPath: doc.path, changes: [{ from: 0, to: 0, insert: 'x' }] };
        const { rerender } = render(<FolderTreeComposer docs={{ 'doc-1': doc }} integration_path={INTEGRATION_PATH} props={buildProps({ postMessage })} />);
        // a card the view's memo kept mounted holds the handlers of this first render
        const first_render_handlers = captured_props[captured_props.length - 1].handlers!;
        rerender(<FolderTreeComposer docs={{ 'doc-1': { ...doc, hash_sha256: 'hash-2' } }} integration_path={INTEGRATION_PATH} props={buildProps({ postMessage })} />);
        first_render_handlers.postMessage!(edit);
        expect(posted[0]).toMatchObject({ doc_hashes: { [doc.path]: 'hash-2' } });
    });

    it('posts a board that built a group with no project to the host log once, naming the docs with no relative path', () => {
        const posted: unknown[] = [];
        const postMessage = (message: unknown): void => { posted.push(message); };
        const doc = withParsedContent({ ...textOnlyDoc(), relative_path: undefined });
        const { rerender } = render(<FolderTreeComposer docs={{ 'doc-1': doc }} integration_path={INTEGRATION_PATH} props={buildProps({ postMessage })} />);
        rerender(<FolderTreeComposer docs={{ 'doc-1': doc }} integration_path={INTEGRATION_PATH} props={buildProps({ postMessage })} />);
        expect(posted).toEqual([{
            type: 'webviewLog',
            source: 'FolderTreeComposer',
            message: `built 1 stories in groups (none)=1; docs with no relative_path: ${doc.path}`,
        }]);
    });

    it('posts nothing when every story belongs to a project', () => {
        const posted: unknown[] = [];
        render(<FolderTreeComposer docs={{ 'doc-1': withParsedContent(textOnlyDoc()) }} integration_path={INTEGRATION_PATH} props={buildProps({ postMessage: (message: unknown) => { posted.push(message); } })} />);
        expect(posted).toEqual([]);
    });
});
