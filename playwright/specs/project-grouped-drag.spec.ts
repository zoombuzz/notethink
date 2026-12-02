import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectMultipleDocsFromFixtures, selectFolderMode } from '../helpers/inject-multi-docs';
import { clearCapturedMessages, getCapturedMessages } from '../helpers/capture-messages';
import { pointerDrag } from '../helpers/pointer-drag';
import { allStoryMoves, chooseLinetagsDragReorder, dragChangesOf, findEditText, findStoryMove, seedWorkspaceViewSetting } from '../helpers/drag-reorder';

/*
 * A card on a board grouped by first level folder, here a saved type parented on Kanban the way Next up by
 * project is, drags within its own project and nowhere else. Under file order a drop posts one `storyMove`
 * with no field change; under line tags only it posts one `editText` holding ordering weights alone; a
 * release over another project posts nothing and the card goes back. What the host writes for either is proved by
 * story-move-real-host.spec.ts.
 */

const WORKSPACE_ROOT = '/workspace';
const SAVED_TYPE_ID = 'user-next-up-by-project';
const FOLDER_KEY = 'nt_first_level_folder';

// the story names of a group, top to bottom, whatever card holds them
async function cardsIn(page: Page, group: string): Promise<string[]> {
    return page.locator(`[role="region"][aria-label="${group}"] [data-rfd-drag-handle-draggable-id]`)
        .evaluateAll(nodes => nodes.map(node => (node.querySelector('h1, h2, h3, h4')?.textContent ?? '').trim()));
}

function handleOf(page: Page, group: string, story: string): Locator {
    return page.locator(`[role="region"][aria-label="${group}"] [data-rfd-drag-handle-draggable-id]`).filter({ hasText: story });
}

// the drag library's keyboard sensor: Space lifts, an arrow key moves one place, Space drops
async function keyboardMove(page: Page, handle: Locator, key: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight', times: number): Promise<void> {
    await handle.scrollIntoViewIfNeeded();
    await handle.focus();
    await page.waitForTimeout(150);
    await page.keyboard.press('Space');
    await page.waitForTimeout(200);
    for (let i = 0; i < times; i++) {
        await page.keyboard.press(key);
        await page.waitForTimeout(200);
    }
    await page.keyboard.press('Space');
    await page.waitForTimeout(500);
}

interface OpenOptions {
    alpha_fixture?: string;
    orientation?: 'columns' | 'rows';
    card_type?: string;
}

// brings up two project folders on the saved type grouped by first level folder
async function openProjectBoard(page: Page, options: OpenOptions = {}): Promise<void> {
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    await injectMultipleDocsFromFixtures(page, [
        { fixture: options.alpha_fixture ?? 'story-move-folder-a.md', doc_path: `${WORKSPACE_ROOT}/alpha/todo.md`, relative_path: 'alpha/todo.md' },
        { fixture: 'story-move-folder-b.md', doc_path: `${WORKSPACE_ROOT}/beta/todo.md`, relative_path: 'beta/todo.md' },
    ], { workspace_root: WORKSPACE_ROOT });
    await selectFolderMode(page);
    await page.waitForSelector('[data-folder-mode="true"]');
    if (options.card_type) { await seedWorkspaceViewSetting(page, 'kanban', 'defaultCardType', options.card_type); }
    await seedWorkspaceViewSetting(page, SAVED_TYPE_ID, 'parent', 'kanban');
    await seedWorkspaceViewSetting(page, SAVED_TYPE_ID, 'label', 'Next up by project');
    await seedWorkspaceViewSetting(page, SAVED_TYPE_ID, 'groupBy', FOLDER_KEY);
    if (options.orientation) { await seedWorkspaceViewSetting(page, SAVED_TYPE_ID, 'orientation', options.orientation); }
    await seedWorkspaceViewSetting(page, 'root', 'viewType', SAVED_TYPE_ID);
    await expect(page.locator('[role="region"][aria-label="alpha"]')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('[role="region"][aria-label="beta"]')).toBeVisible();
}

// every message the drop posted that writes a file, as one string, for what it must not name
function writesOf(messages: Array<{ type?: string }>): string {
    return JSON.stringify(messages.filter(m => m.type === 'storyMove' || m.type === 'editText'));
}

test.describe('Drag on a board grouped by project', () => {

    test('cards have a drag handle and a drop under file order posts one storyMove with no field change', async ({ page }) => {
        await openProjectBoard(page);
        await expect(page.locator('[role="region"][aria-label="alpha"] [data-rfd-drag-handle-draggable-id]')).toHaveCount(3);
        await expect(page.locator('[role="region"][aria-label="beta"] [data-rfd-drag-handle-draggable-id]')).toHaveCount(2);
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'alpha', 'Ayy one'), 'ArrowDown', 1);
        const messages = await getCapturedMessages(page);
        expect(allStoryMoves(messages)).toHaveLength(1);
        expect(findEditText(messages)).toBeUndefined();
        const move = findStoryMove(messages)!;
        expect(move.story!.id).toBe('ayy-one');
        expect(move.above!.id).toBe('ayy-two');
        expect(move.below!.id).toBe('ayy-three');
        expect(move.group_changed).toBe(false);
        expect(move.field_changes).toEqual([]);
        expect(writesOf(messages)).not.toContain(FOLDER_KEY);
    });

    test('a pointer drop within the project posts the same storyMove', async ({ page }) => {
        await openProjectBoard(page);
        await clearCapturedMessages(page);
        await pointerDrag(page, handleOf(page, 'alpha', 'Ayy one'), handleOf(page, 'alpha', 'Ayy three'));
        const messages = await getCapturedMessages(page);
        const move = findStoryMove(messages)!;
        expect(move).toBeDefined();
        expect(move.story!.id).toBe('ayy-one');
        expect(move.group_changed).toBe(false);
        expect(move.field_changes).toEqual([]);
        expect(writesOf(messages)).not.toContain(FOLDER_KEY);
    });

    test('under line tags only a drop posts one editText holding ordering weights and no project field', async ({ page }) => {
        await openProjectBoard(page);
        await chooseLinetagsDragReorder(page);
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'alpha', 'Ayy one'), 'ArrowDown', 1);
        const messages = await getCapturedMessages(page);
        expect(findStoryMove(messages)).toBeUndefined();
        const edit = findEditText(messages)!;
        expect(edit).toBeDefined();
        const inserts = dragChangesOf(edit).map(change => change.insert).join('');
        expect(inserts).toContain('nt_kanban_ordering_weight');
        expect(writesOf(messages)).not.toContain(FOLDER_KEY);
    });

    test('a drop on another project posts nothing and the card returns, with the pointer', async ({ page }) => {
        await openProjectBoard(page);
        const before = await cardsIn(page, 'alpha');
        await clearCapturedMessages(page);
        await pointerDrag(page, handleOf(page, 'alpha', 'Ayy one'), handleOf(page, 'beta', 'Bee one'));
        const messages = await getCapturedMessages(page);
        expect(writesOf(messages)).toBe('[]');
        expect(await cardsIn(page, 'alpha')).toEqual(before);
        expect(await cardsIn(page, 'beta')).toHaveLength(2);
    });

    test('a move toward another project posts nothing and the card returns, with the keyboard', async ({ page }) => {
        await openProjectBoard(page);
        const before = await cardsIn(page, 'alpha');
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'alpha', 'Ayy one'), 'ArrowRight', 1);
        expect(writesOf(await getCapturedMessages(page))).toBe('[]');
        expect(await cardsIn(page, 'alpha')).toEqual(before);
    });

    test('a drop on another project posts nothing under line tags only either', async ({ page }) => {
        await openProjectBoard(page);
        await chooseLinetagsDragReorder(page);
        await clearCapturedMessages(page);
        await pointerDrag(page, handleOf(page, 'alpha', 'Ayy one'), handleOf(page, 'beta', 'Bee one'));
        expect(writesOf(await getCapturedMessages(page))).toBe('[]');
    });

    test('groups stacked as rows drag within a project and post the same storyMove', async ({ page }) => {
        await openProjectBoard(page, { orientation: 'rows' });
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'alpha', 'Ayy one'), 'ArrowDown', 1);
        const move = findStoryMove(await getCapturedMessages(page))!;
        expect(move).toBeDefined();
        expect(move.story!.id).toBe('ayy-one');
        expect(move.field_changes).toEqual([]);
    });

    test('a windowed group drags within its project and writes no project field', async ({ page }) => {
        await openProjectBoard(page, { alpha_fixture: 'project-drag-long.md' });
        const mounted = await page.locator('[role="region"][aria-label="alpha"] [data-rfd-drag-handle-draggable-id]').count();
        // only the cards in view are mounted, so this group is windowed
        expect(mounted).toBeGreaterThan(0);
        expect(mounted).toBeLessThan(40);
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'alpha', 'Long 01'), 'ArrowDown', 1);
        const messages = await getCapturedMessages(page);
        const move = findStoryMove(messages)!;
        expect(move).toBeDefined();
        expect(move.story!.id).toBe('long-01');
        expect(move.above!.id).toBe('long-02');
        expect(move.group_changed).toBe(false);
        expect(writesOf(messages)).not.toContain(FOLDER_KEY);
    });

    test('a group holding a virtual session card leaves it undraggable and out of the write', async ({ page }) => {
        await openProjectBoard(page, { card_type: 'agent' });
        await page.evaluate(() => {
            const usage = { input_tokens: 100, output_tokens: 50, cache_read_tokens: 0, cache_write_tokens: 0, is_estimate: true };
            const capabilities = { live_tool_call: 'supported', question: 'unsupported', file_attribution: 'supported' };
            const activity = {
                analyser: { state: 'live', refusals: [] },
                sessions: [{
                    root_path: '/workspace/beta',
                    session: {
                        session_id: 'beta-coordinator', vendor: 'claude-code', project: 'notethink', session_name: 'coord-demo',
                        started_at: '2026-09-01T00:00:00Z', updated_at: '2026-10-02T00:00:00Z', state: 'idle',
                        story_binding: 'none', capabilities, usage,
                    },
                }],
                trees: [{ root_path: '/workspace/beta', root_relative: 'beta', tree: { generated_at: '2026-10-02T00:00:00Z', branch: 'staging', head_commit: 'a'.repeat(40), uncommitted: [], committed: [] } }],
            };
            window.dispatchEvent(new MessageEvent('message', { data: { type: 'activity', activity } }));
        });
        const beta = page.locator('[data-flip-column-id="beta"]');
        await expect(beta.getByText('CC coord-demo')).toHaveCount(1);
        // two stories drag, the session card does not
        await expect(beta.locator('[data-rfd-drag-handle-draggable-id]')).toHaveCount(2);
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'beta', 'Bee one'), 'ArrowDown', 2);
        const messages = await getCapturedMessages(page);
        expect(writesOf(messages)).not.toContain('nt-virtual');
        expect(writesOf(messages)).not.toContain(FOLDER_KEY);
    });

    test('a group holding a virtual session card writes ordering weights to real files only under line tags only', async ({ page }) => {
        await openProjectBoard(page, { card_type: 'agent' });
        await chooseLinetagsDragReorder(page);
        await page.evaluate(() => {
            const usage = { input_tokens: 100, output_tokens: 50, cache_read_tokens: 0, cache_write_tokens: 0, is_estimate: true };
            const capabilities = { live_tool_call: 'supported', question: 'unsupported', file_attribution: 'supported' };
            const activity = {
                analyser: { state: 'live', refusals: [] },
                sessions: [{
                    root_path: '/workspace/beta',
                    session: {
                        session_id: 'beta-coordinator', vendor: 'claude-code', project: 'notethink', session_name: 'coord-demo',
                        started_at: '2026-09-01T00:00:00Z', updated_at: '2026-10-02T00:00:00Z', state: 'idle',
                        story_binding: 'none', capabilities, usage,
                    },
                }],
                trees: [{ root_path: '/workspace/beta', root_relative: 'beta', tree: { generated_at: '2026-10-02T00:00:00Z', branch: 'staging', head_commit: 'a'.repeat(40), uncommitted: [], committed: [] } }],
            };
            window.dispatchEvent(new MessageEvent('message', { data: { type: 'activity', activity } }));
        });
        await expect(page.locator('[data-flip-column-id="beta"]').getByText('CC coord-demo')).toHaveCount(1);
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'beta', 'Bee one'), 'ArrowDown', 2);
        const messages = await getCapturedMessages(page);
        const edit = findEditText(messages)!;
        expect(edit).toBeDefined();
        expect(edit.docPath).toBe(`${WORKSPACE_ROOT}/beta/todo.md`);
        expect(writesOf(messages)).not.toContain('nt-virtual');
    });
});
