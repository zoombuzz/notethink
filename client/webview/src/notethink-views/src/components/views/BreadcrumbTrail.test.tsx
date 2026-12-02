import React from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react';
import BreadcrumbTrail from './BreadcrumbTrail';
import { recordBoardLineFailure, resetBoardLineMoves } from '../../lib/buildlinehooks';
import { PendingWorkProvider } from '../../hooks/PendingWorkContext';
import type { UsePendingWorkApi } from '../../hooks/usePendingWork';
import type { NoteProps } from '../../types/NoteProps';

// mock renderops to avoid ESM dependencies in test
jest.mock('../../lib/renderops', () => ({
    renderMarkdownNoteHeadline: (note: NoteProps, _options?: { output_type?: string }) => {
        return <span>{note.headline_raw}</span>;
    },
}));

function makeNote(overrides: Partial<NoteProps> = {}): NoteProps {
    return {
        seq: 0,
        level: 1,
        children_body: [],
        children: [],
        position: {
            start: { offset: 0, line: 1 },
            end: { offset: 10, line: 1 },
        },
        headline_raw: '# Root',
        body_raw: '',
        ...overrides,
    };
}

describe('BreadcrumbTrail', () => {

    it('renders without parent notes', () => {
        const { container } = render(<BreadcrumbTrail {...makeNote()} />);
        const trail = container.querySelector('[class*="breadcrumbTrail"]');
        expect(trail).toBeInTheDocument();
    });

    it('renders breadcrumb items for each parent note', () => {
        const parent1 = makeNote({ seq: 0, headline_raw: '# Doc' });
        const parent2 = makeNote({ seq: 1, headline_raw: '## Section' });
        const current = makeNote({
            seq: 2,
            headline_raw: '### Item',
            parent_notes: [parent1, parent2],
        });
        render(<BreadcrumbTrail {...current} />);
        expect(screen.getByText('# Doc')).toBeInTheDocument();
        expect(screen.getByText('## Section')).toBeInTheDocument();
    });

    it('renders separator between breadcrumb items', () => {
        const parent1 = makeNote({ seq: 0, headline_raw: '# Doc' });
        const parent2 = makeNote({ seq: 1, headline_raw: '## Section' });
        const current = makeNote({
            seq: 2,
            parent_notes: [parent1, parent2],
        });
        const { container } = render(<BreadcrumbTrail {...current} />);
        const separators = container.querySelectorAll('[class*="breadcrumbSeparator"]');
        expect(separators).toHaveLength(1);
    });

    it('calls setParentContextId with the clicked note stable_id', () => {
        const set_parent_context_id = jest.fn();
        const parent1 = makeNote({ seq: 0, stable_id: 'doc:__root__', headline_raw: '# Doc' });
        const parent2 = makeNote({ seq: 5, stable_id: 'doc:section', headline_raw: '## Section' });
        const current = makeNote({
            seq: 10,
            parent_notes: [parent1, parent2],
            handlers: {
                setParentContextId: set_parent_context_id,
            },
        });
        render(<BreadcrumbTrail {...current} />);
        fireEvent.click(screen.getByText('# Doc'));
        expect(set_parent_context_id).toHaveBeenCalledWith('doc:__root__');
    });

    it('calls setParentContextId with the stable_id for a non-first breadcrumb, never the seq', () => {
        const set_parent_context_id = jest.fn();
        const parent1 = makeNote({ seq: 0, stable_id: 'doc:__root__', headline_raw: '# Doc' });
        const parent2 = makeNote({ seq: 5, stable_id: 'doc:section', headline_raw: '## Section' });
        const current = makeNote({
            seq: 10,
            parent_notes: [parent1, parent2],
            handlers: {
                setParentContextId: set_parent_context_id,
            },
        });
        render(<BreadcrumbTrail {...current} />);
        fireEvent.click(screen.getByText('## Section'));
        expect(set_parent_context_id).toHaveBeenCalledWith('doc:section');
    });

    it('does not render separator before first item', () => {
        const parent1 = makeNote({ seq: 0, headline_raw: '# Only' });
        const current = makeNote({
            seq: 1,
            parent_notes: [parent1],
        });
        const { container } = render(<BreadcrumbTrail {...current} />);
        const separators = container.querySelectorAll('[class*="breadcrumbSeparator"]');
        expect(separators).toHaveLength(0);
    });

    it('renders breadcrumb items as button elements', () => {
        const parent1 = makeNote({ seq: 0, headline_raw: '# Doc' });
        const parent2 = makeNote({ seq: 1, headline_raw: '## Section' });
        const current = makeNote({
            seq: 2,
            parent_notes: [parent1, parent2],
        });
        const { container } = render(<BreadcrumbTrail {...current} />);
        const buttons = container.querySelectorAll('button');
        expect(buttons).toHaveLength(2);
    });

    it('renders breadcrumb buttons with aria-label attributes stripped of markdown', () => {
        const parent1 = makeNote({ seq: 0, headline_raw: '# Doc' });
        const parent2 = makeNote({ seq: 1, headline_raw: '## Section' });
        const current = makeNote({
            seq: 2,
            parent_notes: [parent1, parent2],
        });
        render(<BreadcrumbTrail {...current} />);
        expect(screen.getByRole('button', { name: 'Doc' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Section' })).toBeInTheDocument();
    });

    it('renders breadcrumb container with role="navigation"', () => {
        const parent1 = makeNote({ seq: 0, headline_raw: '# Doc' });
        const current = makeNote({
            seq: 1,
            parent_notes: [parent1],
        });
        render(<BreadcrumbTrail {...current} />);
        const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
        expect(nav).toBeInTheDocument();
    });

    it('renders file path segments when doc_path is provided', () => {
        const current = makeNote({ seq: 0 });
        render(<BreadcrumbTrail {...current} doc_path="/workspace/docs/todo.md" />);
        expect(screen.getByText('workspace')).toBeInTheDocument();
        expect(screen.getByText('docs')).toBeInTheDocument();
        expect(screen.getByText('todo.md')).toBeInTheDocument();
    });

    it('renders file path segments before note breadcrumbs', () => {
        const parent1 = makeNote({ seq: 0, headline_raw: '# Doc' });
        const current = makeNote({
            seq: 1,
            parent_notes: [parent1],
        });
        const { container } = render(<BreadcrumbTrail {...current} doc_path="/docs/todo.md" />);
        // the terminal segment is the Jump to tab, so it carries the tab class rather than .breadcrumbItem
        const items = container.querySelectorAll('[class*="breadcrumbItem"], [data-testid="breadcrumb-leaf"]');
        // 1 path segment + the leaf tab + 1 note breadcrumb
        expect(items).toHaveLength(3);
        expect(items[0]).toHaveTextContent('docs');
        expect(items[1]).toHaveTextContent('todo.md');
        expect(items[2]).toHaveTextContent('# Doc');
    });

    it('uses chevron separator between all breadcrumb segments', () => {
        const parent1 = makeNote({ seq: 0, headline_raw: '# Doc' });
        const current = makeNote({
            seq: 1,
            parent_notes: [parent1],
        });
        const { container } = render(<BreadcrumbTrail {...current} doc_path="/docs/todo.md" />);
        const separators = container.querySelectorAll('[class*="breadcrumbSeparator"]');
        // 1 between path segments + 1 between path and notes
        expect(separators).toHaveLength(2);
        expect(separators[0].textContent).toBe('›');
        expect(separators[1].textContent).toBe('›');
    });

    it('renders path segments with data-path attribute', () => {
        const current = makeNote({ seq: 0 });
        const { container } = render(<BreadcrumbTrail {...current} doc_path="/workspace/docs/todo.md" />);
        const path_items = container.querySelectorAll('[data-path]');
        expect(path_items).toHaveLength(3);
        expect(path_items[0]).toHaveAttribute('data-path', '/workspace');
        expect(path_items[1]).toHaveAttribute('data-path', '/workspace/docs');
        expect(path_items[2]).toHaveAttribute('data-path', '/workspace/docs/todo.md');
    });

    it('renders path segments as clickable buttons', () => {
        const current = makeNote({ seq: 0 });
        const { container } = render(<BreadcrumbTrail {...current} doc_path="/docs/todo.md" />);
        const path_buttons = container.querySelectorAll('button[data-path]');
        expect(path_buttons).toHaveLength(2);
    });

    it('calls onFolderClick with segment path when a path segment is clicked', () => {
        const on_folder_click = jest.fn();
        const current = makeNote({ seq: 0 });
        render(<BreadcrumbTrail {...current} doc_path="/workspace/docs/todo.md" onFolderClick={on_folder_click} />);
        fireEvent.click(screen.getByText('docs'));
        expect(on_folder_click).toHaveBeenCalledWith('/workspace/docs');
    });

    it('keeps the opened workspace folder as the first clickable segment', () => {
        const current = makeNote({ seq: 0 });
        render(<BreadcrumbTrail {...current} doc_path="/home/user/workspace/project/docs/todo.md" workspace_root="/home/user/workspace" />);
        // path above the opened workspace folder stays hidden
        expect(screen.queryByText('home')).not.toBeInTheDocument();
        expect(screen.queryByText('user')).not.toBeInTheDocument();
        // the opened workspace folder itself is now the first segment
        expect(screen.getByText('workspace')).toBeInTheDocument();
        expect(screen.getByText('project')).toBeInTheDocument();
        expect(screen.getByText('docs')).toBeInTheDocument();
        expect(screen.getByText('todo.md')).toBeInTheDocument();
    });

    it('keeps the realistic workspace root (in_development) as the first segment', () => {
        const current = makeNote({ seq: 0 });
        const workspace_root = '/mnt/secure/home/dev/git/github.com/in_development';
        const doc_path = workspace_root + '/cobalt/nodejs/lumen/docs/todo.md';
        render(<BreadcrumbTrail {...current} doc_path={doc_path} workspace_root={workspace_root} />);
        // everything ABOVE the opened folder stays hidden
        expect(screen.queryByText('mnt')).not.toBeInTheDocument();
        expect(screen.queryByText('secure')).not.toBeInTheDocument();
        expect(screen.queryByText('home')).not.toBeInTheDocument();
        expect(screen.queryByText('dev')).not.toBeInTheDocument();
        expect(screen.queryByText('git')).not.toBeInTheDocument();
        expect(screen.queryByText('github.com')).not.toBeInTheDocument();
        // the opened folder itself is the first segment, project sits below it
        expect(screen.getByText('in_development')).toBeInTheDocument();
        expect(screen.getByText('cobalt')).toBeInTheDocument();
        expect(screen.getByText('nodejs')).toBeInTheDocument();
        expect(screen.getByText('todo.md')).toBeInTheDocument();
    });

    it('first data-path segment is the workspace root itself', () => {
        const current = makeNote({ seq: 0 });
        const { container } = render(<BreadcrumbTrail {...current} doc_path="/home/user/workspace/project/docs/todo.md" workspace_root="/home/user/workspace" />);
        const path_items = container.querySelectorAll('[data-path]');
        expect(path_items).toHaveLength(4);
        expect(path_items[0]).toHaveAttribute('data-path', '/home/user/workspace');
        expect(path_items[1]).toHaveAttribute('data-path', '/home/user/workspace/project');
        expect(path_items[2]).toHaveAttribute('data-path', '/home/user/workspace/project/docs');
        expect(path_items[3]).toHaveAttribute('data-path', '/home/user/workspace/project/docs/todo.md');
    });

    it('preserves full paths in data-path with realistic workspace root', () => {
        const current = makeNote({ seq: 0 });
        const workspace_root = '/mnt/secure/home/dev/git/github.com/in_development';
        const doc_path = workspace_root + '/notethink/docstech/users/cleverlight/todo.md';
        const { container } = render(<BreadcrumbTrail {...current} doc_path={doc_path} workspace_root={workspace_root} />);
        const path_items = container.querySelectorAll('[data-path]');
        expect(path_items).toHaveLength(6);
        expect(path_items[0]).toHaveAttribute('data-path', workspace_root);
        expect(path_items[1]).toHaveAttribute('data-path', workspace_root + '/notethink');
        expect(path_items[2]).toHaveAttribute('data-path', workspace_root + '/notethink/docstech');
        expect(path_items[3]).toHaveAttribute('data-path', workspace_root + '/notethink/docstech/users');
        expect(path_items[4]).toHaveAttribute('data-path', workspace_root + '/notethink/docstech/users/cleverlight');
        expect(path_items[5]).toHaveAttribute('data-path', workspace_root + '/notethink/docstech/users/cleverlight/todo.md');
    });

    it('calls onLeafClick (not onFolderClick) when the terminal segment is clicked', () => {
        const on_folder_click = jest.fn();
        const on_leaf_click = jest.fn();
        const current = makeNote({ seq: 0 });
        render(<BreadcrumbTrail {...current} doc_path="/workspace/docs/todo.md" onFolderClick={on_folder_click} onLeafClick={on_leaf_click} />);
        const leaf = screen.getByTestId('breadcrumb-leaf');
        leaf.click();
        expect(on_leaf_click).toHaveBeenCalledTimes(1);
        expect(on_leaf_click.mock.calls[0][0]).toBe('/workspace/docs/todo.md');
        expect(on_leaf_click.mock.calls[0][1]).toBe(leaf);
        expect(on_folder_click).not.toHaveBeenCalled();
    });

    it('still calls onFolderClick for a non-terminal segment while the leaf calls onLeafClick', () => {
        const on_folder_click = jest.fn();
        const on_leaf_click = jest.fn();
        const current = makeNote({ seq: 0 });
        render(<BreadcrumbTrail {...current} doc_path="/workspace/docs/todo.md" onFolderClick={on_folder_click} onLeafClick={on_leaf_click} />);
        // 'docs' is a non-terminal segment, 'todo.md' is the terminal leaf
        fireEvent.click(screen.getByText('docs'));
        expect(on_folder_click).toHaveBeenCalledWith('/workspace/docs');
        expect(on_leaf_click).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText('todo.md'));
        expect(on_leaf_click).toHaveBeenCalledTimes(1);
        expect(on_leaf_click.mock.calls[0][0]).toBe('/workspace/docs/todo.md');
    });

    it('renders the terminal segment with the jump-leaf testid and aria-haspopup', () => {
        const current = makeNote({ seq: 0 });
        render(<BreadcrumbTrail {...current} doc_path="/workspace/docs/todo.md" />);
        const leaf = screen.getByTestId('breadcrumb-leaf');
        expect(leaf).toHaveTextContent('todo.md');
        expect(leaf).toHaveAttribute('aria-haspopup', 'menu');
        expect(leaf).toHaveAttribute('data-path', '/workspace/docs/todo.md');
    });

    describe('leaf as the Jump to tab', () => {

        it('renders the leaf as a tab titled with the leaf label, carrying a chevron', () => {
            const current = makeNote({ seq: 0 });
            render(<BreadcrumbTrail {...current} doc_path="/workspace/docs/todo.md" view_id="v1" />);
            const leaf = screen.getByTestId('breadcrumb-leaf');
            expect(leaf).toHaveAttribute('aria-expanded', 'false');
            expect(leaf).toHaveAttribute('aria-controls', 'vv1-jump-drawer');
            expect(screen.getByTestId('breadcrumb-leaf-chevron')).toHaveAttribute('data-direction', 'down');
        });

        it('renders the leaf exactly once - as the tab, never also as a plain segment', () => {
            const current = makeNote({ seq: 0 });
            render(<BreadcrumbTrail {...current} doc_path="/workspace/docs/todo.md" />);
            expect(screen.getAllByTestId('breadcrumb-leaf')).toHaveLength(1);
            // the label appears in the trail once: inside the tab, and nowhere else
            expect(screen.getAllByText('todo.md')).toHaveLength(1);
            expect(screen.getByText('todo.md').closest('button')).toBe(screen.getByTestId('breadcrumb-leaf'));
        });

        it('points the leaf chevron up while the jump drawer is the open one', () => {
            const current = makeNote({ seq: 0 });
            render(<BreadcrumbTrail {...current} doc_path="/workspace/docs/todo.md" active_drawer="jump" />);
            expect(screen.getByTestId('breadcrumb-leaf')).toHaveAttribute('aria-expanded', 'true');
            expect(screen.getByTestId('breadcrumb-leaf-chevron')).toHaveAttribute('data-direction', 'up');
        });

        it('leaves the leaf chevron down while a different drawer is open', () => {
            const current = makeNote({ seq: 0 });
            render(<BreadcrumbTrail {...current} doc_path="/workspace/docs/todo.md" active_drawer="settings" />);
            expect(screen.getByTestId('breadcrumb-leaf')).toHaveAttribute('aria-expanded', 'false');
            expect(screen.getByTestId('breadcrumb-leaf-chevron')).toHaveAttribute('data-direction', 'down');
        });
    });

    it('calls onFolderClick with full path when workspace_root is set', () => {
        const on_folder_click = jest.fn();
        const current = makeNote({ seq: 0 });
        render(<BreadcrumbTrail {...current} doc_path="/home/user/workspace/project/docs/todo.md" workspace_root="/home/user/workspace" onFolderClick={on_folder_click} />);
        fireEvent.click(screen.getByText('docs'));
        expect(on_folder_click).toHaveBeenCalledWith('/home/user/workspace/project/docs');
    });

    it('uses doc_relative_path when provided (handles symlinks)', () => {
        const current = makeNote({ seq: 0 });
        // simulates a symlinked workspace root: doc_path resolves via the real path, asRelativePath handles it
        render(<BreadcrumbTrail {...current}
            doc_path="/mnt/secure/home/dev/git/github.com/in_development/cobalt/docs/todo.md"
            doc_relative_path="cobalt/docs/todo.md"
        />);
        // absolute prefix above the opened folder stays hidden
        expect(screen.queryByText('mnt')).not.toBeInTheDocument();
        expect(screen.queryByText('secure')).not.toBeInTheDocument();
        // the opened folder is derived from doc_path minus the relative suffix
        expect(screen.getByText('in_development')).toBeInTheDocument();
        expect(screen.getByText('cobalt')).toBeInTheDocument();
        expect(screen.getByText('docs')).toBeInTheDocument();
        expect(screen.getByText('todo.md')).toBeInTheDocument();
    });

    it('data-path attributes use full paths when doc_relative_path is provided', () => {
        const current = makeNote({ seq: 0 });
        const { container } = render(<BreadcrumbTrail {...current}
            doc_path="/mnt/secure/home/dev/git/github.com/in_development/cobalt/docs/todo.md"
            doc_relative_path="cobalt/docs/todo.md"
        />);
        const path_items = container.querySelectorAll('[data-path]');
        expect(path_items).toHaveLength(4);
        // first segment is the opened folder, then full paths reconstructed from doc_path minus relative suffix
        expect(path_items[0]).toHaveAttribute('data-path', '/mnt/secure/home/dev/git/github.com/in_development');
        expect(path_items[1]).toHaveAttribute('data-path', '/mnt/secure/home/dev/git/github.com/in_development/cobalt');
        expect(path_items[2]).toHaveAttribute('data-path', '/mnt/secure/home/dev/git/github.com/in_development/cobalt/docs');
        expect(path_items[3]).toHaveAttribute('data-path', '/mnt/secure/home/dev/git/github.com/in_development/cobalt/docs/todo.md');
    });

    it('doc_relative_path takes precedence over workspace_root', () => {
        const current = makeNote({ seq: 0 });
        // even with mismatched workspace_root (symlink), doc_relative_path wins
        render(<BreadcrumbTrail {...current}
            doc_path="/mnt/secure/home/dev/git/github.com/in_development/notethink/README.md"
            doc_relative_path="notethink/README.md"
            workspace_root="/home/dev/github.com/in_development"
        />);
        expect(screen.queryByText('mnt')).not.toBeInTheDocument();
        expect(screen.getByText('notethink')).toBeInTheDocument();
        expect(screen.getByText('README.md')).toBeInTheDocument();
    });

    it('shows all path segments when workspace_root is empty string', () => {
        const current = makeNote({ seq: 0 });
        render(<BreadcrumbTrail {...current} doc_path="/mnt/secure/home/file.md" workspace_root="" />);
        expect(screen.getByText('mnt')).toBeInTheDocument();
        expect(screen.getByText('secure')).toBeInTheDocument();
        expect(screen.getByText('home')).toBeInTheDocument();
        expect(screen.getByText('file.md')).toBeInTheDocument();
    });

    it('shows all path segments when workspace_root is undefined', () => {
        const current = makeNote({ seq: 0 });
        render(<BreadcrumbTrail {...current} doc_path="/mnt/secure/home/file.md" workspace_root={undefined} />);
        expect(screen.getByText('mnt')).toBeInTheDocument();
        expect(screen.getByText('secure')).toBeInTheDocument();
    });

    describe('folder mode integration_path', () => {

        it('keeps the opened workspace folder as the first segment', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
            />);
            // one level up: in_development is now the root, carbon below it
            expect(screen.getByText('in_development')).toBeInTheDocument();
            expect(screen.getByText('carbon')).toBeInTheDocument();
            // nothing above the workspace folder leaks in
            expect(screen.queryByText('github.com')).not.toBeInTheDocument();
            expect(screen.queryByText('home')).not.toBeInTheDocument();
        });

        it('data-path on the workspace-folder segment is the workspace root itself', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            const { container } = render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
            />);
            const path_items = container.querySelectorAll('[data-path]');
            expect(path_items).toHaveLength(2);
            expect(path_items[0]).toHaveAttribute('data-path', workspace_root);
            expect(path_items[1]).toHaveAttribute('data-path', workspace_root + '/carbon');
        });

        it('clicking the workspace-folder segment re-discovers the whole opened folder', () => {
            const on_folder_click = jest.fn();
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                onFolderClick={on_folder_click}
            />);
            fireEvent.click(screen.getByText('in_development'));
            expect(on_folder_click).toHaveBeenCalledWith(workspace_root);
        });

        it('segments deeper subdirectories below the workspace folder', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            const { container } = render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon/docstech'}
            />);
            const path_items = container.querySelectorAll('[data-path]');
            expect(path_items).toHaveLength(3);
            expect(path_items[0]).toHaveAttribute('data-path', workspace_root);
            expect(path_items[1]).toHaveAttribute('data-path', workspace_root + '/carbon');
            expect(path_items[2]).toHaveAttribute('data-path', workspace_root + '/carbon/docstech');
        });

        it('when integration_path is the workspace root, shows just the workspace folder', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            const { container } = render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root}
            />);
            const path_items = container.querySelectorAll('[data-path]');
            expect(path_items).toHaveLength(1);
            expect(path_items[0]).toHaveAttribute('data-path', workspace_root);
            expect(screen.getByText('in_development')).toBeInTheDocument();
        });

        it('falls back to absolute segments when integration_path is outside workspace_root', () => {
            const current = makeNote({ seq: 0 });
            const { container } = render(<BreadcrumbTrail {...current}
                workspace_root="/home/dev/github.com/in_development"
                integration_path="/tmp/elsewhere/notes"
            />);
            const path_items = container.querySelectorAll('[data-path]');
            expect(path_items).toHaveLength(3);
            expect(path_items[0]).toHaveAttribute('data-path', '/tmp');
            expect(path_items[2]).toHaveAttribute('data-path', '/tmp/elsewhere/notes');
        });

        it('shows "(X in Y files)" after the path in folder mode', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                file_count={17}
                note_count={214}
            />);
            expect(screen.getByText('(214 in 17 files)')).toBeInTheDocument();
        });

        it('shows "(X in Y of M files)" when the discovery cap truncated the set', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root}
                file_count={200}
                note_count={1800}
                aggregate_total_discovered={615}
            />);
            expect(screen.getByText('(1800 in 200 of 615 files)')).toBeInTheDocument();
        });

        it('shows the plain form when discovered total is not greater than loaded', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                file_count={17}
                note_count={214}
                aggregate_total_discovered={17}
            />);
            expect(screen.getByText('(214 in 17 files)')).toBeInTheDocument();
            expect(screen.queryByText(/of 17 files/)).not.toBeInTheDocument();
        });

        it('treats a missing note_count as 0', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                file_count={17}
            />);
            expect(screen.getByText('(0 in 17 files)')).toBeInTheDocument();
        });

        it('calls onFileCountClick with the count element when the count is clicked', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            const onFileCountClick = jest.fn();
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                file_count={17}
                note_count={214}
                onFileCountClick={onFileCountClick}
            />);
            const count = screen.getByTestId('breadcrumb-file-count');
            count.click();
            expect(onFileCountClick).toHaveBeenCalledTimes(1);
            expect(onFileCountClick.mock.calls[0][0]).toBe(count);
        });

        it('renders the count as the Files tab, titled with the count itself', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                view_id="v1"
                active_drawer="files"
                file_count={17}
                note_count={214}
            />);
            const tab = screen.getByTestId('breadcrumb-file-count');
            expect(tab).toHaveTextContent('(214 in 17 files)');
            expect(tab).toHaveAttribute('aria-controls', 'vv1-files-drawer');
            expect(tab).toHaveAttribute('aria-expanded', 'true');
            expect(screen.getByTestId('breadcrumb-file-count-chevron')).toHaveAttribute('data-direction', 'up');
        });

        it('shows "(scanning…)" instead of a count while discovery is still enumerating', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                file_count={0}
                note_count={0}
                discovery_scanning={true}
            />);
            expect(screen.getByText('(scanning…)')).toBeInTheDocument();
            expect(screen.queryByText(/in 0 files/)).not.toBeInTheDocument();
        });

        it('shows the real counts, not "(scanning…)", once a doc has streamed in mid-scan', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                file_count={1}
                note_count={3}
                discovery_scanning={true}
            />);
            expect(screen.queryByText('(scanning…)')).not.toBeInTheDocument();
            expect(screen.getByText('(3 in 1 files)')).toBeInTheDocument();
        });

        it('stops showing the scanning label once discovery_scanning clears', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                file_count={17}
                note_count={214}
                discovery_scanning={false}
            />);
            expect(screen.queryByText('(scanning…)')).not.toBeInTheDocument();
            expect(screen.getByText('(214 in 17 files)')).toBeInTheDocument();
        });

        it('announces scanning rather than a stale count in the Files tab aria-label', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                file_count={0}
                note_count={0}
                discovery_scanning={true}
            />);
            expect(screen.getByTestId('breadcrumb-file-count')).toHaveAttribute('aria-label', 'Scanning for files - open the Files panel');
        });

        it('announces the real counts once a doc has streamed in mid-scan', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                file_count={1}
                note_count={3}
                discovery_scanning={true}
            />);
            expect(screen.getByTestId('breadcrumb-file-count')).toHaveAttribute('aria-label', '3 notes in 1 files - open the Files panel');
        });

        it('does not render a count when file_count is undefined', () => {
            const current = makeNote({ seq: 0 });
            const workspace_root = '/home/dev/github.com/in_development';
            const { container } = render(<BreadcrumbTrail {...current}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
            />);
            expect(container.textContent).not.toMatch(/\(\d/);
        });

        describe('discoveryProgress label and tooltip', () => {
            const workspace_root = '/home/dev/github.com/in_development';

            it('shows a walking-phase variant naming files found so far, in place of "(scanning…)"', () => {
                const current = makeNote({ seq: 0 });
                render(<BreadcrumbTrail {...current}
                    workspace_root={workspace_root}
                    integration_path={workspace_root + '/carbon'}
                    file_count={0}
                    note_count={0}
                    discovery_scanning={true}
                    discovery_progress={{ phase: 'walking', dirs_walked: 42, files_found: 7 }}
                />);
                expect(screen.getByText('(7 files found…)')).toBeInTheDocument();
                expect(screen.queryByText('(scanning…)')).not.toBeInTheDocument();
            });

            it('falls back to "(scanning…)" for a loading-phase tick that arrives before anything has streamed in', () => {
                const current = makeNote({ seq: 0 });
                render(<BreadcrumbTrail {...current}
                    workspace_root={workspace_root}
                    integration_path={workspace_root + '/carbon'}
                    file_count={0}
                    note_count={0}
                    discovery_scanning={true}
                    discovery_progress={{ phase: 'loading', files_loaded: 0, files_total: 50 }}
                />);
                expect(screen.getByText('(scanning…)')).toBeInTheDocument();
            });

            it('shows "(X in Y of M files)" from a loading-phase tick\'s total before the aggregate payload lands', () => {
                const current = makeNote({ seq: 0 });
                render(<BreadcrumbTrail {...current}
                    workspace_root={workspace_root}
                    integration_path={workspace_root + '/carbon'}
                    file_count={2}
                    note_count={5}
                    discovery_progress={{ phase: 'loading', files_loaded: 2, files_total: 12 }}
                />);
                expect(screen.getByText('(5 in 2 of 12 files)')).toBeInTheDocument();
            });

            it('prefers the aggregate total over a loading-phase tick once the aggregate has landed', () => {
                const current = makeNote({ seq: 0 });
                render(<BreadcrumbTrail {...current}
                    workspace_root={workspace_root}
                    integration_path={workspace_root + '/carbon'}
                    file_count={17}
                    note_count={214}
                    aggregate_total_discovered={615}
                    discovery_progress={{ phase: 'loading', files_loaded: 17, files_total: 200 }}
                />);
                expect(screen.getByText('(214 in 17 of 615 files)')).toBeInTheDocument();
            });

            it('falls back to today\'s labels when no progress tick has arrived', () => {
                const current = makeNote({ seq: 0 });
                render(<BreadcrumbTrail {...current}
                    workspace_root={workspace_root}
                    integration_path={workspace_root + '/carbon'}
                    file_count={17}
                    note_count={214}
                />);
                expect(screen.getByText('(214 in 17 files)')).toBeInTheDocument();
            });

            it('puts the folders-searched count in the tab tooltip, not the label', () => {
                const current = makeNote({ seq: 0 });
                render(<BreadcrumbTrail {...current}
                    workspace_root={workspace_root}
                    integration_path={workspace_root + '/carbon'}
                    file_count={0}
                    note_count={0}
                    discovery_scanning={true}
                    discovery_progress={{ phase: 'walking', dirs_walked: 42, files_found: 7 }}
                />);
                const tab = screen.getByTestId('breadcrumb-file-count');
                expect(tab).toHaveAttribute('title', 'Searched 42 folders - File settings');
                expect(tab).not.toHaveTextContent('42');
            });

            it('falls back to the plain "File settings" tooltip once the loading phase drops dirs_walked', () => {
                const current = makeNote({ seq: 0 });
                render(<BreadcrumbTrail {...current}
                    workspace_root={workspace_root}
                    integration_path={workspace_root + '/carbon'}
                    file_count={2}
                    note_count={5}
                    discovery_progress={{ phase: 'loading', files_loaded: 2, files_total: 12 }}
                />);
                expect(screen.getByTestId('breadcrumb-file-count')).toHaveAttribute('title', 'File settings');
            });
        });
    });

    it('does not show a file count in single-file mode even when file_count is passed', () => {
        const current = makeNote({ seq: 0 });
        const { container } = render(<BreadcrumbTrail {...current}
            doc_path="/home/user/workspace/project/docs/todo.md"
            workspace_root="/home/user/workspace"
            file_count={42}
        />);
        // single-file mode (no integration_path): the count is meaningless and omitted
        expect(screen.queryByText('(42)')).not.toBeInTheDocument();
        expect(container.textContent).not.toMatch(/\(\d/);
    });

    describe('pending-work spinner', () => {
        function withPending(pending: boolean, ui: React.ReactElement): React.ReactElement {
            const api: UsePendingWorkApi = {
                pending,
                markPending: jest.fn(),
                clearPending: jest.fn(),
                clearAll: jest.fn(),
            };
            return <PendingWorkProvider api={api}>{ui}</PendingWorkProvider>;
        }

        function folderModeTrail(): React.ReactElement {
            const workspace_root = '/home/dev/github.com/in_development';
            return <BreadcrumbTrail {...makeNote({ seq: 0 })}
                workspace_root={workspace_root}
                integration_path={workspace_root + '/carbon'}
                file_count={17}
                note_count={214}
            />;
        }

        it('renders the spinner when context reports pending=true', () => {
            render(withPending(true, folderModeTrail()));
            expect(screen.getByTestId('pending-work-spinner')).toBeInTheDocument();
        });

        it('does not render the spinner when context reports pending=false', () => {
            render(withPending(false, folderModeTrail()));
            expect(screen.queryByTestId('pending-work-spinner')).not.toBeInTheDocument();
        });

        it('does not render the spinner with no provider mounted', () => {
            render(folderModeTrail());
            expect(screen.queryByTestId('pending-work-spinner')).not.toBeInTheDocument();
        });

        it('places the spinner immediately to the right of the file count', () => {
            render(withPending(true, folderModeTrail()));
            const count = screen.getByTestId('breadcrumb-file-count');
            const spinner = screen.getByTestId('pending-work-spinner');
            // the spinner is the count button's immediate next sibling in the breadcrumb
            expect(count.nextElementSibling).toBe(spinner);
        });
    });

    describe('collision alert as the Warnings tab', () => {

        it('does not render the Warnings tab when nothing collides', () => {
            render(<BreadcrumbTrail {...makeNote({ seq: 0 })} />);
            expect(screen.queryByTestId('breadcrumb-collision-alert')).not.toBeInTheDocument();
        });

        it('renders the Warnings tab titled with the word followed by the alert glyph', () => {
            render(<BreadcrumbTrail {...makeNote({ seq: 0 })} has_collisions view_id="v1" />);
            const tab = screen.getByTestId('breadcrumb-collision-alert');
            expect(tab).toHaveTextContent('Warnings');
            expect(tab).toHaveTextContent('⚠');
            expect(tab).toHaveAttribute('aria-controls', 'vv1-collisions-drawer');
        });

        it('calls onCollisionsClick with the tab element when the Warnings tab is clicked', () => {
            const on_collisions_click = jest.fn();
            render(<BreadcrumbTrail {...makeNote({ seq: 0 })} has_collisions onCollisionsClick={on_collisions_click} />);
            const tab = screen.getByTestId('breadcrumb-collision-alert');
            tab.click();
            expect(on_collisions_click).toHaveBeenCalledTimes(1);
            expect(on_collisions_click.mock.calls[0][0]).toBe(tab);
        });

        it('points the Warnings chevron up while the collisions drawer is open', () => {
            render(<BreadcrumbTrail {...makeNote({ seq: 0 })} has_collisions active_drawer="collisions" />);
            expect(screen.getByTestId('breadcrumb-collision-alert')).toHaveAttribute('aria-expanded', 'true');
            expect(screen.getByTestId('breadcrumb-collision-alert-chevron')).toHaveAttribute('data-direction', 'up');
        });

        describe('a failed build target line move', () => {
            afterEach(() => { resetBoardLineMoves(); jest.useRealTimers(); });

            it('shows the Warnings tab with no collision, titled for the failed move', () => {
                render(<BreadcrumbTrail {...makeNote({ seq: 0 })} view_id="v1" />);
                expect(screen.queryByTestId('breadcrumb-collision-alert')).not.toBeInTheDocument();
                act(() => { recordBoardLineFailure('a/todo.md', 'above_floor'); });
                const tab = screen.getByTestId('breadcrumb-collision-alert');
                expect(tab).toHaveTextContent('Warnings');
                expect(tab).toHaveAttribute('title', 'The build target line could not be moved - open the Warnings panel');
                expect(tab).toHaveAttribute('aria-controls', 'vv1-collisions-drawer');
            });

            it('keeps the collision title while a collision stands beside the failure', () => {
                render(<BreadcrumbTrail {...makeNote({ seq: 0 })} has_collisions />);
                act(() => { recordBoardLineFailure('a/todo.md', 'above_floor'); });
                expect(screen.getByTestId('breadcrumb-collision-alert')).toHaveAttribute('title', 'Duplicate note IDs detected - open the Collisions panel');
            });

            it('pulses when a failure arrives, and stops after a moment', () => {
                jest.useFakeTimers();
                render(<BreadcrumbTrail {...makeNote({ seq: 0 })} />);
                act(() => { recordBoardLineFailure('a/todo.md', 'above_floor'); });
                expect(screen.getByTestId('breadcrumb-collision-alert')).toHaveAttribute('data-flashing', 'true');
                act(() => { jest.advanceTimersByTime(1400); });
                expect(screen.getByTestId('breadcrumb-collision-alert')).not.toHaveAttribute('data-flashing');
            });

            it('pulses again for the next failure, and not for a collision alone', () => {
                jest.useFakeTimers();
                render(<BreadcrumbTrail {...makeNote({ seq: 0 })} has_collisions />);
                expect(screen.getByTestId('breadcrumb-collision-alert')).not.toHaveAttribute('data-flashing');
                act(() => { recordBoardLineFailure('a/todo.md', 'above_floor'); });
                act(() => { jest.advanceTimersByTime(1400); });
                act(() => { recordBoardLineFailure('a/todo.md', 'timeout'); });
                expect(screen.getByTestId('breadcrumb-collision-alert')).toHaveAttribute('data-flashing', 'true');
            });
        });
    });
});
