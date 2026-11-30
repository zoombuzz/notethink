import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { injectMultipleDocsFromFixtures, selectFolderMode } from '../helpers/inject-multi-docs';
import { sendCommand } from '../helpers/send-command';
import { fixtureText } from '../helpers/fixtures';
import { clearCapturedMessages, getCapturedMessages } from '../helpers/capture-messages';
import { pointerDrag } from '../helpers/pointer-drag';
import { allStoryMoves, chooseLinetagsDragReorder, dragChangesOf, findEditText, findStoryMove } from '../helpers/drag-reorder';

/*
 * What the Drag reorder setting does to a board drag in the browser, against the real bundle with no
 * extension host: the choice in the drawer, the `storyMove` request a drop posts under file order (and the
 * `editText` under line tags only), how cards are ordered for display, and how the board answers the
 * host's refusal. The text the host writes for a request is proved by storymoveops.test.ts and, against a
 * real host, by story-move-real-host.spec.ts.
 */

const WORKSPACE_ROOT = '/mnt/workspace/in_development';
const BOARD_PATH = `${WORKSPACE_ROOT}/demo/docstech/users/dev/todo.md`;
const BOARD_RELATIVE = 'demo/docstech/users/dev/todo.md';
const PATH_A = `${WORKSPACE_ROOT}/alpha/docstech/board.md`;
const PATH_B = `${WORKSPACE_ROOT}/beta/docstech/board.md`;
const TARGET = '[data-board-divider="build-target"]';

// the cards of a column by the story name they show, top to bottom
async function cardsIn(column: Locator): Promise<string[]> {
    return column.locator('[data-rfd-drag-handle-draggable-id]').evaluateAll(nodes => nodes.map(node => (node.querySelector('h1, h2, h3, h4')?.textContent ?? '').trim().replace(/ story$/, '')));
}

// the vertical order of every story name in a column, whatever the markup, so a card hidden behind a line is still counted
async function columnOrder(page: Page, label: string): Promise<string[]> {
    return cardsIn(page.locator(`[role="region"][aria-label="${label}"]`));
}

async function openBoard(page: Page, fixture = 'story-move-board.md'): Promise<void> {
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    await injectDocsFromFixture(page, fixture, BOARD_PATH, { workspace_root: WORKSPACE_ROOT, relative_path: BOARD_RELATIVE });
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await sendCommand(page, 'setViewType', { viewType: 'kanban' });
    await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });
}

// the keyboard sensor of the drag library: Space lifts, an arrow key moves one place, Space drops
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

function handleOf(page: Page, column: string, story: string): Locator {
    return page.locator(`[role="region"][aria-label="${column}"] [data-rfd-drag-handle-draggable-id]`).filter({ hasText: `${story} story` });
}

test.describe('Drag reorder: a drop under file order', () => {

    test('a drop within a group posts one storyMove naming the story and its neighbours, with no linetag edit and no editText', async ({ page }) => {
        await openBoard(page);
        expect(await columnOrder(page, 'doing')).toEqual(['Alpha', 'Beta', 'Gamma', 'Delta']);
        await clearCapturedMessages(page);
        // down two places lands the story between Gamma and Delta
        await keyboardMove(page, handleOf(page, 'doing', 'Alpha'), 'ArrowDown', 2);
        const messages = await getCapturedMessages(page);
        expect(allStoryMoves(messages)).toHaveLength(1);
        expect(findEditText(messages)).toBeUndefined();
        const move = findStoryMove(messages)!;
        expect(move.docPath).toBe(BOARD_PATH);
        expect(move.story!.id).toBe('alpha');
        expect(move.above!.id).toBe('gamma');
        expect(move.below!.id).toBe('delta');
        expect(move.group_changed).toBe(false);
        expect(move.field_changes).toEqual([]);
        expect(Object.keys(move.doc_hashes ?? {})).toEqual([BOARD_PATH]);
        expect(await columnOrder(page, 'doing')).toEqual(['Beta', 'Gamma', 'Alpha', 'Delta']);
    });

    test('a drop up the group posts the neighbours it landed between, and a drop that changes nothing posts nothing', async ({ page }) => {
        await openBoard(page);
        await clearCapturedMessages(page);
        // up three places lands the story at the top, above Alpha
        await keyboardMove(page, handleOf(page, 'doing', 'Delta'), 'ArrowUp', 3);
        const move = findStoryMove(await getCapturedMessages(page))!;
        expect(move.story!.id).toBe('delta');
        expect(move.above).toBeUndefined();
        expect(move.below!.id).toBe('alpha');
        expect(await columnOrder(page, 'doing')).toEqual(['Delta', 'Alpha', 'Beta', 'Gamma']);
        // the card back where the file holds it posts nothing: it already sits among its own file's cards as dropped
        await openBoard(page);
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'doing', 'Beta'), 'ArrowDown', 0);
        expect(allStoryMoves(await getCapturedMessages(page))).toHaveLength(0);
        expect(await columnOrder(page, 'doing')).toEqual(['Alpha', 'Beta', 'Gamma', 'Delta']);
    });

    test('a pointer drag within a group posts the same request', async ({ page }) => {
        await openBoard(page);
        await clearCapturedMessages(page);
        await pointerDrag(page, handleOf(page, 'doing', 'Alpha'), handleOf(page, 'doing', 'Gamma'));
        const moves = allStoryMoves(await getCapturedMessages(page));
        expect(moves).toHaveLength(1);
        expect(moves[0].story!.id).toBe('alpha');
        expect(moves[0].group_changed).toBe(false);
        expect(moves[0].field_changes).toEqual([]);
        expect(moves[0].above ?? moves[0].below, 'the drop named no neighbour').toBeDefined();
    });

    test('a drop into another group posts one storyMove carrying both the move and the group linetag', async ({ page }) => {
        await openBoard(page);
        await clearCapturedMessages(page);
        // doing -> testing, one column to the right
        await keyboardMove(page, handleOf(page, 'doing', 'Beta'), 'ArrowRight', 1);
        const messages = await getCapturedMessages(page);
        expect(allStoryMoves(messages)).toHaveLength(1);
        expect(findEditText(messages)).toBeUndefined();
        const move = findStoryMove(messages)!;
        expect(move.story!.id).toBe('beta');
        expect(move.group_changed).toBe(true);
        const changes = dragChangesOf(move);
        expect(changes.some(change => change.insert === 'testing')).toBe(true);
        // the neighbours are the testing cards it landed among
        expect([move.above?.id, move.below?.id].filter(Boolean).every(id => id === 'epsilon' || id === 'zeta')).toBe(true);
        expect(await columnOrder(page, 'testing')).toContain('Beta');
        expect(await columnOrder(page, 'doing')).not.toContain('Beta');
    });

    test('the build target line stays drawn once through every drop in the gap that holds it, and the request names the cards either side of it', async ({ page }) => {
        // cases: [story, key, places, expected above, expected below], the line sitting between Beta and Gamma
        const cases: Array<[string, 'ArrowUp' | 'ArrowDown', number, string | undefined, string | undefined, string]> = [
            ['Alpha', 'ArrowDown', 1, 'beta', 'gamma', 'dropped in the gap from above'],
            ['Delta', 'ArrowUp', 1, 'beta', 'gamma', 'dropped in the gap from below'],
            ['Alpha', 'ArrowDown', 2, 'gamma', 'delta', 'dropped past the line from above'],
            ['Delta', 'ArrowUp', 2, 'alpha', 'beta', 'dropped past the line from below'],
        ];
        const doing_line = page.locator(`[role="region"][aria-label="doing"] ${TARGET}`);
        for (const [story, key, places, above, below, label] of cases) {
            await openBoard(page);
            await expect(doing_line).toHaveCount(1);
            await clearCapturedMessages(page);
            await keyboardMove(page, handleOf(page, 'doing', story), key, places);
            const moves = allStoryMoves(await getCapturedMessages(page));
            expect(moves, label).toHaveLength(1);
            expect(moves[0].story!.id, label).toBe(story.toLowerCase());
            expect(moves[0].above?.id, label).toBe(above);
            expect(moves[0].below?.id, label).toBe(below);
            await expect(doing_line, label).toHaveCount(1);
        }
    });

    test('a second drag before the echo carries the same hash and the heading offsets of the text the board was drawn from, so the host can refuse it', async ({ page }) => {
        await openBoard(page);
        const text = fixtureText('story-move-board.md');
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'doing', 'Alpha'), 'ArrowDown', 1);
        // no echo has reached the board, so it still holds the text it was drawn from
        await keyboardMove(page, handleOf(page, 'doing', 'Delta'), 'ArrowUp', 3);
        const moves = allStoryMoves(await getCapturedMessages(page));
        expect(moves).toHaveLength(2);
        expect(moves[1].doc_hashes).toBeDefined();
        expect(moves[1].doc_hashes).toEqual(moves[0].doc_hashes);
        for (const move of moves) {
            for (const ref of [move.story, move.above, move.below]) {
                if (ref) { expect(text.indexOf(`### ${ref.id.charAt(0).toUpperCase()}${ref.id.slice(1)} story`), `${ref.id} is not at the offset the board was drawn from`).toBe(ref.offset); }
            }
        }
    });

    test('a refused move shows its notice and the card returns to where the file holds it', async ({ page }) => {
        await openBoard(page);
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'doing', 'Alpha'), 'ArrowDown', 2);
        expect(await columnOrder(page, 'doing')).toEqual(['Beta', 'Gamma', 'Alpha', 'Delta']);
        // the host answers that the file changed before the move landed
        await page.evaluate((doc_path) => {
            window.dispatchEvent(new MessageEvent('message', { data: { type: 'storyMoveResult', doc_path, code: 'stale', ok: false } }));
        }, BOARD_PATH);
        const notice = page.getByTestId('story-move-notice');
        await expect(notice).toBeVisible();
        await expect(notice).toContainText('The file changed before the move landed, so nothing was moved.');
        await expect.poll(() => columnOrder(page, 'doing')).toEqual(['Alpha', 'Beta', 'Gamma', 'Delta']);
    });

    test('a move the host made and saved shows no notice, and one made in a file with unsaved edits says it is not saved yet', async ({ page }) => {
        await openBoard(page);
        await keyboardMove(page, handleOf(page, 'doing', 'Alpha'), 'ArrowDown', 1);
        await page.evaluate((doc_path) => {
            window.dispatchEvent(new MessageEvent('message', { data: { type: 'storyMoveResult', doc_path, code: 'moved', ok: true } }));
        }, BOARD_PATH);
        await expect(page.getByTestId('story-move-notice')).toHaveCount(0);
        await page.evaluate((doc_path) => {
            window.dispatchEvent(new MessageEvent('message', { data: { type: 'storyMoveResult', doc_path, code: 'moved_unsaved', ok: true } }));
        }, BOARD_PATH);
        await expect(page.getByTestId('story-move-notice')).toContainText('not saved yet');
        expect(await columnOrder(page, 'doing')).toEqual(['Beta', 'Alpha', 'Gamma', 'Delta']);
    });

    test('the page does not scroll when a card is dropped', async ({ page }) => {
        await openBoard(page);
        // the window and every element that scrolls before the drop, read again after it
        await page.evaluate(() => {
            const scrollers = Array.from(document.querySelectorAll<HTMLElement>('*')).filter(el => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
            (window as unknown as { __scrollers: HTMLElement[] }).__scrollers = scrollers;
        });
        const scrolls = (): Promise<number[]> => page.evaluate(() => {
            const scrollers = (window as unknown as { __scrollers: HTMLElement[] }).__scrollers;
            return [window.scrollX, window.scrollY, ...scrollers.flatMap(el => [el.scrollTop, el.scrollLeft])];
        });
        const before = await scrolls();
        await keyboardMove(page, handleOf(page, 'doing', 'Alpha'), 'ArrowDown', 2);
        await keyboardMove(page, handleOf(page, 'doing', 'Delta'), 'ArrowRight', 1);
        expect(await scrolls()).toEqual(before);
    });
});

test.describe('Drag reorder: how cards are ordered for display', () => {

    test('under file order the ordering weights are ignored, and under line tags only they are honoured', async ({ page }) => {
        await openBoard(page, 'story-move-weighted.md');
        // weights 3, 2, 1 against file order alpha, beta, gamma
        expect(await columnOrder(page, 'doing')).toEqual(['Alpha', 'Beta', 'Gamma']);
        await chooseLinetagsDragReorder(page);
        await expect.poll(() => columnOrder(page, 'doing')).toEqual(['Gamma', 'Beta', 'Alpha']);
    });

    test('a drop under line tags only writes ordering weights through editText and posts no storyMove', async ({ page }) => {
        await openBoard(page, 'story-move-weighted.md');
        await chooseLinetagsDragReorder(page);
        await expect.poll(() => columnOrder(page, 'doing')).toEqual(['Gamma', 'Beta', 'Alpha']);
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'doing', 'Gamma'), 'ArrowDown', 1);
        const messages = await getCapturedMessages(page);
        expect(allStoryMoves(messages)).toHaveLength(0);
        const edit = findEditText(messages)!;
        expect(edit).toBeDefined();
        // the order is written as weight values rewritten in place, which a story move never does
        expect(dragChangesOf(edit).some(change => /^\d+$/.test(change.insert) && change.to !== undefined)).toBe(true);
    });
});

test.describe('Drag reorder: a column holding several files', () => {

    async function openFolder(page: Page): Promise<void> {
        await page.goto('/playwright/harness/index.html');
        await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
        await injectMultipleDocsFromFixtures(page, [
            { fixture: 'story-move-folder-a.md', doc_path: PATH_A, relative_path: 'alpha/docstech/board.md' },
            { fixture: 'story-move-folder-b.md', doc_path: PATH_B, relative_path: 'beta/docstech/board.md' },
        ], { workspace_root: WORKSPACE_ROOT });
        await selectFolderMode(page);
        await page.waitForSelector('[data-folder-mode="true"]');
        await sendCommand(page, 'setViewType', { viewType: 'kanban' });
        await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });
    }

    function folderHandle(page: Page, name: string): Locator {
        return page.locator('[role="region"][aria-label="doing"] [data-rfd-drag-handle-draggable-id]').filter({ hasText: name });
    }

    // the file ranking interleaves the two files' cards, so each card has the other file's cards between its own
    const INTERLEAVED = ['Ayy one', 'Bee one', 'Ayy two', 'Bee two', 'Ayy three'];

    test('a card is ordered against its own file alone: the neighbours it names are never another file\'s', async ({ page }) => {
        await openFolder(page);
        expect(await columnOrder(page, 'doing')).toEqual(INTERLEAVED);
        await clearCapturedMessages(page);
        // the last of file A up three places lands between Ayy one and Bee one in the column
        await keyboardMove(page, folderHandle(page, 'Ayy three'), 'ArrowUp', 3);
        const moves = allStoryMoves(await getCapturedMessages(page));
        expect(moves).toHaveLength(1);
        expect(moves[0].docPath).toBe(PATH_A);
        expect(moves[0].story!.id).toBe('ayy-three');
        expect(moves[0].above!.id).toBe('ayy-one');
        expect(moves[0].below!.id).toBe('ayy-two');
        expect(Object.keys(moves[0].doc_hashes ?? {})).toEqual([PATH_A]);
    });

    test('a drop that leaves a card where it sits among its own file\'s cards posts nothing, and the card returns', async ({ page }) => {
        await openFolder(page);
        expect(await columnOrder(page, 'doing')).toEqual(INTERLEAVED);
        await clearCapturedMessages(page);
        // moving Bee one up one place passes Ayy one, which is no card of its file, so it is still first among its own
        await keyboardMove(page, folderHandle(page, 'Bee one'), 'ArrowUp', 1);
        expect(allStoryMoves(await getCapturedMessages(page))).toHaveLength(0);
        await expect.poll(() => columnOrder(page, 'doing')).toEqual(INTERLEAVED);
    });
});

test.describe('Drag reorder: the drawer control', () => {

    async function openDrawer(page: Page): Promise<void> {
        await page.getByTestId('view-settings-button').click();
        await expect(page.locator('[data-testid="settings-drawer-grid"]')).toHaveAttribute('data-open', 'true');
    }

    test('the Kanban drawer offers Drag reorder with both choices, set to file order by default', async ({ page }) => {
        await openBoard(page);
        await openDrawer(page);
        await expect(page.getByTestId('setting-row-dragReorder')).toContainText('Drag reorder');
        const control = page.getByTestId('setting-control-dragReorder');
        await expect(control).toHaveValue('fileOrder');
        const options = await control.locator('option').evaluateAll(nodes => nodes.map(node => ({ value: (node as HTMLOptionElement).value, label: (node.textContent ?? '').trim() })));
        expect(options.map(option => option.value)).toEqual(['fileOrder', 'linetags']);
        expect(options[0].label).toContain('Updates file order');
        expect(options[1].label).toContain('Updates line tags only');
    });

    test('choosing line tags only is saved at the workspace scope and changes what a drop posts', async ({ page }) => {
        await openBoard(page);
        await openDrawer(page);
        await page.selectOption('[data-testid="setting-control-dragReorder"]', 'linetags');
        await expect.poll(() => page.evaluate(() => (window as unknown as { __nt_settings: { workspace: { views: Record<string, Record<string, unknown>> } } }).__nt_settings.workspace.views.kanban?.dragReorder)).toBe('linetags');
        await expect(page.getByTestId('setting-control-dragReorder')).toHaveValue('linetags');
        // close the drawer so it does not overlay the board, then drop a card
        await page.getByTestId('view-settings-button').click();
        await expect(page.locator('[data-testid="settings-drawer-grid"]')).toHaveAttribute('data-open', 'false');
        await clearCapturedMessages(page);
        await keyboardMove(page, handleOf(page, 'doing', 'Alpha'), 'ArrowDown', 2);
        const messages = await getCapturedMessages(page);
        expect(findEditText(messages)).toBeDefined();
        expect(allStoryMoves(messages)).toHaveLength(0);
        // and back to file order
        await openDrawer(page);
        await page.selectOption('[data-testid="setting-control-dragReorder"]', 'fileOrder');
        await expect.poll(() => page.evaluate(() => (window as unknown as { __nt_settings: { workspace: { views: Record<string, Record<string, unknown>> } } }).__nt_settings.workspace.views.kanban?.dragReorder)).toBe('fileOrder');
    });
});
