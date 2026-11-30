import type { Doc, HashMapOf } from "../types/general";
import { decideAutoIntegrationReconcile, declTargetKey, pickMostRecentlySentDoc, resolveFileIntegrationDeclaration, withDocHashes, type AutoReconcileInputs } from "./docops";
import { INTEGRATION_MODE_CURRENT_FILE, INTEGRATION_MODE_FOLDER } from "../notethink-views/src/types/IntegrationMode";

function buildDoc(overrides: Partial<Doc> = {}): Doc {
    return {
        id: 'doc',
        path: '/test.md',
        ...overrides,
    };
}

// build a Doc with manually-offset MDAST headings so resolveFileIntegrationDeclaration can parse the H1
function parsedDoc(lines: Array<{ line: string; depth: number }>, overrides: Partial<Doc> = {}): Doc {
    let offset = 0;
    const children = lines.map(({ line, depth }) => {
        const node = {
            type: 'heading',
            depth,
            position: { start: { offset, line: 0 }, end: { offset: offset + line.length, line: 0 } },
            children: [],
        };
        offset += line.length + 1;
        return node;
    });
    const text = lines.map(l => l.line).join('\n') + '\n';
    return {
        id: 'doc-1',
        path: '/repo/portfolio/atlas.md',
        relative_path: 'portfolio/atlas.md',
        content: { type: 'root', position: { start: { offset: 0, line: 0 }, end: { offset: text.length, line: 0 } }, children } as unknown as Doc['content'],
        text,
        ...overrides,
    };
}

describe('docops.withDocHashes', () => {
    const HASHES: Record<string, string> = { '/w/a.md': 'hash-a', '/w/b.md': 'hash-b' };
    const hashForPath = (doc_path: string): string | undefined => HASHES[doc_path];
    it('adds the hash of the doc a single-doc edit names', () => {
        const message = { type: 'editText', docPath: '/w/a.md', changes: [{ from: 0, insert: 'x' }] };
        expect(withDocHashes(message, hashForPath)).toEqual({ ...message, doc_hashes: { '/w/a.md': 'hash-a' } });
    });
    it('falls back to the given doc when a single-doc edit names none', () => {
        const message = { type: 'editText', changes: [{ from: 0, insert: 'x' }] };
        expect(withDocHashes(message, hashForPath, '/w/b.md')).toEqual({ ...message, doc_hashes: { '/w/b.md': 'hash-b' } });
    });
    it('adds a hash for every doc of a multi-doc edit whose hash is known', () => {
        const message = { type: 'editText', changes_by_doc: { '/w/a.md': [], '/w/b.md': [], '/w/unknown.md': [] } };
        expect(withDocHashes(message, hashForPath)).toEqual({ ...message, doc_hashes: { '/w/a.md': 'hash-a', '/w/b.md': 'hash-b' } });
    });
    it('adds the hash of the file a story move names, so the host can refuse a move worked out on text that has since changed', () => {
        const message = { type: 'storyMove', docPath: '/w/a.md', story: { id: 'x', offset: 0 }, group_changed: false, field_changes: [] };
        expect(withDocHashes(message, hashForPath)).toEqual({ ...message, doc_hashes: { '/w/a.md': 'hash-a' } });
        expect(withDocHashes({ ...message, docPath: undefined }, hashForPath, '/w/b.md')).toEqual({ ...message, docPath: undefined, doc_hashes: { '/w/b.md': 'hash-b' } });
    });
    it('returns the very same message when it is not an edit, already carries hashes, or names no known doc', () => {
        const reveal = { type: 'revealRange', docPath: '/w/a.md', from: 0 };
        const hashed = { type: 'editText', docPath: '/w/a.md', changes: [], doc_hashes: { '/w/a.md': 'earlier' } };
        const unknown = { type: 'editText', docPath: '/w/unknown.md', changes: [] };
        expect(withDocHashes(reveal, hashForPath)).toBe(reveal);
        expect(withDocHashes(hashed, hashForPath)).toBe(hashed);
        expect(withDocHashes(unknown, hashForPath)).toBe(unknown);
        expect(withDocHashes(undefined, hashForPath)).toBeUndefined();
        expect(withDocHashes('editText', hashForPath)).toBe('editText');
    });
});

describe('docops.pickMostRecentlySentDoc', () => {

    it('returns undefined for an empty map', () => {
        const result = pickMostRecentlySentDoc({});
        expect(result).toBeUndefined();
    });

    it('returns the only entry when the map has one doc (even without updateSentAt)', () => {
        const docs: HashMapOf<Doc> = {
            'doc-1': buildDoc({ id: 'doc-1' }),
        };
        const result = pickMostRecentlySentDoc(docs);
        expect(result).toEqual({ note_id: 'doc-1', note: docs['doc-1'] });
    });

    it('picks the doc with the latest ISO updateSentAt', () => {
        const docs: HashMapOf<Doc> = {
            'a': buildDoc({ id: 'a', updateSentAt: '2026-01-01T00:00:00.000Z' }),
            'b': buildDoc({ id: 'b', updateSentAt: '2026-03-15T12:00:00.000Z' }),
            'c': buildDoc({ id: 'c', updateSentAt: '2026-02-10T08:30:00.000Z' }),
        };
        const result = pickMostRecentlySentDoc(docs);
        expect(result?.note_id).toBe('b');
    });

    it('prefers any stamped doc over an unstamped doc', () => {
        const docs: HashMapOf<Doc> = {
            'unstamped': buildDoc({ id: 'unstamped' }),
            'stamped': buildDoc({ id: 'stamped', updateSentAt: '2026-01-01T00:00:00.000Z' }),
        };
        const result = pickMostRecentlySentDoc(docs);
        expect(result?.note_id).toBe('stamped');
    });

    it('returns the first iterated entry when every doc has the same updateSentAt (strict > tiebreak)', () => {
        const docs: HashMapOf<Doc> = {
            'first': buildDoc({ id: 'first', updateSentAt: '2026-01-01T00:00:00.000Z' }),
            'second': buildDoc({ id: 'second', updateSentAt: '2026-01-01T00:00:00.000Z' }),
            'third': buildDoc({ id: 'third', updateSentAt: '2026-01-01T00:00:00.000Z' }),
        };
        const result = pickMostRecentlySentDoc(docs);
        expect(result?.note_id).toBe('first');
    });

    it('returns the first iterated entry when no docs have updateSentAt (all equal at "")', () => {
        const docs: HashMapOf<Doc> = {
            'alpha': buildDoc({ id: 'alpha' }),
            'beta': buildDoc({ id: 'beta' }),
        };
        const result = pickMostRecentlySentDoc(docs);
        expect(result?.note_id).toBe('alpha');
    });

});

describe('docops.resolveFileIntegrationDeclaration', () => {

    it('defaults to current_file for a file that declares nothing', () => {
        const decl = resolveFileIntegrationDeclaration(parsedDoc([{ line: '# Atlas', depth: 1 }]), '/repo');
        expect(decl).toEqual({ mode: 'current_file' });
    });

    it('resolves nt_integration_mode=folder to folder, scoped to the file\'s own parent folder', () => {
        const decl = resolveFileIntegrationDeclaration(parsedDoc([{ line: '# Atlas [](?nt_integration_mode=folder)', depth: 1 }]), '/repo');
        expect(decl.mode).toBe('folder');
        expect(decl.integration_path).toBe('/repo/portfolio');
    });

    it('ignores an unrecognised nt_integration_mode value and degrades to current_file (no throw)', () => {
        const decl = resolveFileIntegrationDeclaration(parsedDoc([{ line: '# Atlas [](?nt_integration_mode=bogus)', depth: 1 }]), '/repo');
        expect(decl.mode).toBe('current_file');
        expect(decl.integration_path).toBeUndefined();
    });

    it('resolves an nt_breadcrumb_last folder label to that segment, implying folder mode', () => {
        const decl = resolveFileIntegrationDeclaration(parsedDoc([{ line: '# Atlas [](?nt_breadcrumb_last=portfolio)', depth: 1 }]), '/repo');
        expect(decl.mode).toBe('folder');
        expect(decl.integration_path).toBe('/repo/portfolio');
    });

    it('combines nt_integration_mode=folder with an nt_breadcrumb_last folder scope (the headline case)', () => {
        const decl = resolveFileIntegrationDeclaration(
            parsedDoc([{ line: '# Atlas [](?nt_integration_mode=folder&nt_breadcrumb_last=portfolio)', depth: 1 }]),
            '/repo',
        );
        expect(decl.mode).toBe('folder');
        expect(decl.integration_path).toBe('/repo/portfolio');
    });

    it('resolves an nt_breadcrumb_last epic label to a parent_context_label in current_file mode', () => {
        const decl = resolveFileIntegrationDeclaration(
            parsedDoc([
                { line: '# Atlas [](?nt_breadcrumb_last=Backend)', depth: 1 },
                { line: '## Backend', depth: 2 },
                { line: '### Wire alerts', depth: 3 },
            ], { path: '/repo/atlas.md', relative_path: 'atlas.md' }),
            '/repo',
        );
        expect(decl.mode).toBe('current_file');
        expect(decl.integration_path).toBeUndefined();
        // the authored label is carried through, not the seq it resolved to
        expect(decl.parent_context_label).toBe('Backend');
    });

    it('gives a folder-segment match precedence over a same-label heading (folder wins, no parent_context_label)', () => {
        const decl = resolveFileIntegrationDeclaration(
            parsedDoc([
                { line: '# Atlas [](?nt_breadcrumb_last=portfolio)', depth: 1 },
                { line: '## portfolio', depth: 2 },
            ]),
            '/repo',
        );
        // the default parsedDoc path is /repo/portfolio/atlas.md, so "portfolio" matches a folder segment
        expect(decl.mode).toBe('folder');
        expect(decl.integration_path).toBe('/repo/portfolio');
        expect(decl.parent_context_label).toBeUndefined();
    });

    it('degrades to the default scope with no throw when nt_breadcrumb_last matches nothing', () => {
        const decl = resolveFileIntegrationDeclaration(
            parsedDoc([{ line: '# Atlas [](?nt_breadcrumb_last=nope)', depth: 1 }], { path: '/repo/atlas.md', relative_path: 'atlas.md' }),
            '/repo',
        );
        expect(decl).toEqual({ mode: 'current_file' });
    });

    it('returns current_file for a doc with no content (no throw)', () => {
        expect(resolveFileIntegrationDeclaration(undefined, '/repo')).toEqual({ mode: 'current_file' });
        expect(resolveFileIntegrationDeclaration({ id: 'x', path: '/x.md' }, '/repo')).toEqual({ mode: 'current_file' });
    });

});

describe('docops.declTargetKey', () => {
    it('keys a folder declaration on mode + path', () => {
        expect(declTargetKey({ mode: INTEGRATION_MODE_FOLDER, integration_path: '/repo/portfolio' })).toBe('folder:/repo/portfolio');
    });

    it('keys a current_file declaration with an empty path', () => {
        expect(declTargetKey({ mode: INTEGRATION_MODE_CURRENT_FILE })).toBe('current_file:');
    });

    it('two declarations resolving the same board share a key (content edit not touching tags)', () => {
        expect(declTargetKey({ mode: INTEGRATION_MODE_FOLDER, integration_path: '/repo/a' }))
            .toBe(declTargetKey({ mode: INTEGRATION_MODE_FOLDER, integration_path: '/repo/a' }));
    });
});

describe('docops.decideAutoIntegrationReconcile', () => {
    function makeInputs(overrides: Partial<AutoReconcileInputs> = {}): AutoReconcileInputs {
        return {
            decl: { mode: INTEGRATION_MODE_CURRENT_FILE },
            opened_doc_path: '/repo/portfolio/mobile-app.md',
            persisted_raw_mode: undefined,
            persisted_concrete: INTEGRATION_MODE_CURRENT_FILE,
            persisted_path: undefined,
            active_file_changed: false,
            decl_changed: false,
            ...overrides,
        };
    }

    it('never overrides a concrete folder pin', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_FOLDER, integration_path: '/repo/portfolio' },
            persisted_raw_mode: INTEGRATION_MODE_FOLDER,
            persisted_concrete: INTEGRATION_MODE_FOLDER,
            persisted_path: '/repo',
        }))).toBeNull();
    });

    it('never overrides a concrete current_file pin', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_FOLDER, integration_path: '/repo/portfolio' },
            persisted_raw_mode: INTEGRATION_MODE_CURRENT_FILE,
            persisted_concrete: INTEGRATION_MODE_CURRENT_FILE,
        }))).toBeNull();
    });

    it('cold open: a folder-declaring file over a current_file board ENTERs the declared folder', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_FOLDER, integration_path: '/repo/portfolio' },
            persisted_concrete: INTEGRATION_MODE_CURRENT_FILE,
        }))).toEqual({ resolved_mode: INTEGRATION_MODE_FOLDER, folder_path: '/repo/portfolio' });
    });

    it('a folder declaration with no resolvable path does nothing', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_FOLDER },
            persisted_concrete: INTEGRATION_MODE_CURRENT_FILE,
        }))).toBeNull();
    });

    it('reload (cold): an already-folder board at a navigated path is preserved, not re-snapped', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_FOLDER, integration_path: '/repo/portfolio' },
            persisted_raw_mode: 'auto',
            persisted_concrete: INTEGRATION_MODE_FOLDER,
            persisted_path: '/repo/elsewhere',
            active_file_changed: false,
            decl_changed: false,
        }))).toBeNull();
    });

    it('re-snap (D1): switching the active editor to a file declaring a DIFFERENT folder re-snaps', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_FOLDER, integration_path: '/repo/folderB' },
            persisted_raw_mode: 'auto',
            persisted_concrete: INTEGRATION_MODE_FOLDER,
            persisted_path: '/repo/folderA',
            active_file_changed: true,
        }))).toEqual({ resolved_mode: INTEGRATION_MODE_FOLDER, folder_path: '/repo/folderB' });
    });

    it('re-snap: editing the active file to declare a different folder re-snaps (decl changed)', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_FOLDER, integration_path: '/repo/folderB' },
            persisted_raw_mode: 'auto',
            persisted_concrete: INTEGRATION_MODE_FOLDER,
            persisted_path: '/repo/folderA',
            decl_changed: true,
        }))).toEqual({ resolved_mode: INTEGRATION_MODE_FOLDER, folder_path: '/repo/folderB' });
    });

    it('preserve (D2): a breadcrumb descent (declaration unchanged) is not yanked back on re-derive', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_FOLDER, integration_path: '/repo/folderA' },
            persisted_raw_mode: 'auto',
            persisted_concrete: INTEGRATION_MODE_FOLDER,
            persisted_path: '/repo/folderA/deeper',
            active_file_changed: false,
            decl_changed: false,
        }))).toBeNull();
    });

    it('congruent folder declaration matching the persisted scope does nothing', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_FOLDER, integration_path: '/repo/portfolio' },
            persisted_raw_mode: 'auto',
            persisted_concrete: INTEGRATION_MODE_FOLDER,
            persisted_path: '/repo/portfolio',
            active_file_changed: true,
        }))).toBeNull();
    });

    it('EXIT (the bug): switching to a current_file file OUTSIDE the scope drops to current_file', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_CURRENT_FILE },
            opened_doc_path: '/repo/intro.md',
            persisted_raw_mode: 'auto',
            persisted_concrete: INTEGRATION_MODE_FOLDER,
            persisted_path: '/repo/portfolio',
            active_file_changed: true,
            decl_changed: true,
        }))).toEqual({ resolved_mode: INTEGRATION_MODE_CURRENT_FILE, folder_path: undefined });
    });

    it('card-click gate: revealing a member file INSIDE the scope keeps the board', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_CURRENT_FILE },
            opened_doc_path: '/repo/portfolio/member.md',
            persisted_raw_mode: 'auto',
            persisted_concrete: INTEGRATION_MODE_FOLDER,
            persisted_path: '/repo/portfolio',
            active_file_changed: true,
            decl_changed: true,
        }))).toBeNull();
    });

    it('reactive edit: the active file editing its own declaration away from folder EXITs (inside the scope)', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_CURRENT_FILE },
            opened_doc_path: '/repo/portfolio/mobile-app.md',
            persisted_raw_mode: 'auto',
            persisted_concrete: INTEGRATION_MODE_FOLDER,
            persisted_path: '/repo/portfolio',
            active_file_changed: false,
            decl_changed: true,
        }))).toEqual({ resolved_mode: INTEGRATION_MODE_CURRENT_FILE, folder_path: undefined });
    });

    it('already current_file does nothing', () => {
        expect(decideAutoIntegrationReconcile(makeInputs({
            decl: { mode: INTEGRATION_MODE_CURRENT_FILE },
            persisted_concrete: INTEGRATION_MODE_CURRENT_FILE,
            active_file_changed: true,
            decl_changed: true,
        }))).toBeNull();
    });
});
