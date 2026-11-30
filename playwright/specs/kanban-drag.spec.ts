import { test, expect, type Page, type Locator } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { simulateSelectionChanged } from '../helpers/simulate-selection';
import { getCapturedMessages, clearCapturedMessages } from '../helpers/capture-messages';
import { chooseLinetagsDragReorder, dragChangesOf, findEditText, findStoryMove } from '../helpers/drag-reorder';

test.describe('Kanban Drag and Drop', () => {

    test.beforeEach(async ({ page }) => {
        await page.goto('/playwright/harness/index.html');
        await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    });

    async function setupKanbanView(page: Page): Promise<{ id: string; path: string }> {
        const { id, path: doc_path } = await injectDocsFromFixture(page, 'kanban.md');
        await page.waitForSelector('[data-seq]', { timeout: 5000 });
        await simulateSelectionChanged(page, doc_path, 2);
        await page.waitForTimeout(500);
        return { id, path: doc_path };
    }

    /**
     * Perform keyboard-based drag with @hello-pangea/dnd.
     * The library supports keyboard drag: focus the draggable, press Space to
     * lift, arrow keys to move between droppables, Space to drop.
     */
    async function keyboardDrag(page: Page, draggable_locator: Locator, direction: 'right' | 'left', moves: number): Promise<void> {
        // focus the drag handle element
        await draggable_locator.focus();
        await page.waitForTimeout(100);

        // space lifts the item
        await page.keyboard.press('Space');
        await page.waitForTimeout(200);

        // arrow key moves between columns
        const key = direction === 'right' ? 'ArrowRight' : 'ArrowLeft';
        for (let i = 0; i < moves; i++) {
            await page.keyboard.press(key);
            await page.waitForTimeout(150);
        }

        // space drops the item
        await page.keyboard.press('Space');
        await page.waitForTimeout(300);
    }

    // a drag from `doing` one column right (to `done`) or left (to `untagged`), as the message it posts
    async function dragTaskB(page: Page, direction: 'right' | 'left'): Promise<Awaited<ReturnType<typeof getCapturedMessages>>> {
        await setupKanbanView(page);
        await page.waitForSelector('[data-auto-selected-viewtype="kanban"]', { timeout: 5000 });
        await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });
        // dragging from `doing` rather than `backlog` stays resilient to the default order, where backlog sits rightmost
        const doing_column = page.locator('[role="region"][aria-label="doing"]');
        await expect(doing_column.getByRole('heading', { name: 'Task B' })).toBeVisible({ timeout: 3000 });
        const task_b_draggable = doing_column.locator('[data-rfd-drag-handle-draggable-id]').first();
        await clearCapturedMessages(page);
        await keyboardDrag(page, task_b_draggable, direction, 1);
        return getCapturedMessages(page);
    }

    test('dragging a card between columns sends a story move carrying the status change, and no editText', async ({ page }) => {
        const messages = await dragTaskB(page, 'right');
        const move = findStoryMove(messages);
        expect(move).toBeDefined();
        expect(move!.group_changed).toBe(true);
        // the change replaces the old value (`doing`) with the new column value
        const changes = dragChangesOf(move!);
        expect(changes.length).toBeGreaterThanOrEqual(1);
        expect(changes.some(c => c.to !== undefined && c.insert !== 'doing')).toBe(true);
        // the story is named by id and heading offset, and the message carries the hash the offsets were drawn from
        expect(move!.story!.id).toBe('task-b');
        expect(Object.keys(move!.doc_hashes ?? {})).toHaveLength(1);
        expect(findEditText(messages)).toBeUndefined();
    });

    test('dragging a card to the untagged column sends a story move that removes the status tag', async ({ page }) => {
        // with the default ordering [untagged, doing, done, backlog], a one-column left-drag from doing lands on untagged
        const move = findStoryMove(await dragTaskB(page, 'left'));
        expect(move).toBeDefined();
        expect(move!.group_changed).toBe(true);
        // should remove the status tag, not set it to "untagged"
        expect(dragChangesOf(move!).some(c => c.insert.includes('status=untagged'))).toBe(false);
    });

    test('under line tags only, dragging a card between columns sends editText with status change', async ({ page }) => {
        await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
        await chooseLinetagsDragReorder(page);
        const messages = await dragTaskB(page, 'right');
        const edit_msg = findEditText(messages);
        expect(edit_msg).toBeDefined();
        expect(edit_msg!.changes).toBeDefined();
        // the changes should include a status linetag value replacement
        const changes = edit_msg!.changes!;
        expect(changes.length).toBeGreaterThanOrEqual(1);
        expect(changes.some(c => c.to !== undefined && c.insert !== 'doing')).toBe(true);
        expect(findStoryMove(messages)).toBeUndefined();
    });

    test('under line tags only, dragging a card to the untagged column sends editText that removes status tag', async ({ page }) => {
        await chooseLinetagsDragReorder(page);
        const edit_msg = findEditText(await dragTaskB(page, 'left'));
        expect(edit_msg).toBeDefined();
        // should remove the status tag, not set it to "untagged"
        expect(edit_msg!.changes!.some(c => c.insert.includes('status=untagged'))).toBe(false);
    });

    test('view does not blank after drag completes', async ({ page }) => {
        await setupKanbanView(page);

        await page.waitForSelector('[data-auto-selected-viewtype="kanban"]', { timeout: 5000 });
        await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });

        // doing → done is a real cross-column move under the default ordering, so the drag actually completes
        const doing_column = page.locator('[role="region"][aria-label="doing"]');
        const task_b_draggable = doing_column.locator('[data-rfd-drag-handle-draggable-id]').first();
        const has_draggable = await task_b_draggable.count() > 0;

        if (has_draggable) {
            await keyboardDrag(page, task_b_draggable, 'right', 1);
        }

        await page.waitForTimeout(300);

        // view should still be rendered (not blank)
        const column_headers = page.locator('[role="columnheader"]');
        const header_count = await column_headers.count();
        expect(header_count).toBeGreaterThanOrEqual(3);

        // data-seq notes should still be present
        const notes = page.locator('[data-seq]');
        const note_count = await notes.count();
        expect(note_count).toBeGreaterThanOrEqual(3);
    });

    test('card appears in destination column after extension sends updated doc', async ({ page }) => {
        const { path: doc_path } = await setupKanbanView(page);

        await page.waitForSelector('[data-auto-selected-viewtype="kanban"]', { timeout: 5000 });
        await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });

        // verify initial placement: Task A in backlog
        const backlog_column = page.locator('[role="region"][aria-label="backlog"]');
        await expect(backlog_column.getByRole('heading', { name: 'Task A' })).toBeVisible({ timeout: 3000 });

        // simulates the extension responding with an updated doc, by re-injecting the fixture at the same path/id
        await injectDocsFromFixture(page, 'kanban-moved.md', doc_path);

        await page.waitForTimeout(300);

        // re-simulate selection to keep kanban view active
        await simulateSelectionChanged(page, doc_path, 2);
        await page.waitForTimeout(500);

        // Task A should now appear in doing column
        const doing_column = page.locator('[role="region"][aria-label="doing"]');
        await expect(doing_column.getByRole('heading', { name: 'Task A' })).toBeVisible({ timeout: 5000 });

        // Task A should no longer be in backlog column
        const task_a_in_backlog = await backlog_column.getByRole('heading', { name: 'Task A' }).count();
        expect(task_a_in_backlog).toBe(0);
    });
});
