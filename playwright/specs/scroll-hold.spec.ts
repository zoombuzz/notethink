import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { injectMultipleDocsFromFixtures, selectFolderMode } from '../helpers/inject-multi-docs';
import { activityFixtureSnapshot } from '../helpers/inject-activity';
import { fixtureOffsetOf } from '../helpers/fixtures';
import { sendCommand, sendPendingChange } from '../helpers/send-command';

/*
 * The viewer scrolls only in answer to a user action. A reader scrolled down a board must stay where
 * they are while the board changes around them: an agent rewriting the file on disk, an agent filing a
 * story above, the activity scan posting a snapshot, settings arriving, a pending-work tick. Each test
 * scrolls the reader to a story well down the board, fires the background updates, and asserts that the
 * story the reader was looking at sits where it did in the viewport. Where the update grows the board
 * above the reader, holding the story in place is the browser's scroll anchoring doing its job; the
 * regression this guards is the view framing the scope note (the board's H1) on every re-render, which
 * threw the reader back to the top of the board.
 */

const WORKSPACE_ROOT = '/mnt/workspace/in_development';
const BOARD = 'demo/docstech/users/dev/todo.md';
const BOARD_PATH = `${WORKSPACE_ROOT}/${BOARD}`;
const OTHER = 'other/docstech/users/dev/todo.md';
const OTHER_PATH = `${WORKSPACE_ROOT}/${OTHER}`;
// the story the reader scrolls to; far enough down that the board's H1 is well out of view
const READ_STORY = 'Hold story 10';
// a folder board caps the stories it shows per file, and a story filed at the top pushes the last one out
const FOLDER_READ_STORY = 'Hold story 07';
// the activity scan posts every few seconds; a soak this long spans two scans in the host
const SOAK_MS = 1200;
// a story may sit a pixel or two off after a relayout, never a viewport away
const HOLD_TOLERANCE_PX = 3;

// a short viewport keeps a card four places down a group clearly out of view from the top
const SHORT_VIEWPORT_HEIGHT = 480;

async function openHarness(page: Page, height = 700): Promise<void> {
    await page.setViewportSize({ width: 1100, height });
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
}

async function injectBoard(page: Page, fixture: string): Promise<void> {
    await injectDocsFromFixture(page, fixture, BOARD_PATH, { workspace_root: WORKSPACE_ROOT, relative_path: BOARD });
}

async function openSingleFile(page: Page, view: string, height?: number): Promise<void> {
    await openHarness(page, height);
    await injectBoard(page, 'scroll-hold.md');
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await sendCommand(page, 'setViewType', { viewType: view });
    await expect(storyHeading(page, READ_STORY)).toBeAttached({ timeout: 5000 });
}

async function openFolder(page: Page, fixture: string): Promise<void> {
    await injectMultipleDocsFromFixtures(page, [
        { fixture, doc_path: BOARD_PATH, relative_path: BOARD },
        // a long second board keeps the page taller than the reader's place, so shortening the first board cannot clamp the scroll
        { fixture: 'board-lines-long.md', doc_path: OTHER_PATH, relative_path: OTHER },
    ], { workspace_root: WORKSPACE_ROOT });
}

function storyHeading(page: Page, title: string): Locator {
    return page.getByRole('heading', { name: title, exact: true }).first();
}

/** Scroll whichever scroller holds the story until the story's top sits a little below the toolbar, and return that top. */
async function scrollReaderTo(page: Page, title: string): Promise<number> {
    const heading = storyHeading(page, title);
    await heading.evaluate((el) => {
        const toolbar = document.querySelector('[data-testid="view-toolbar"]');
        const below = (toolbar?.getBoundingClientRect().bottom ?? 0) + 120;
        let node: HTMLElement | null = el.parentElement;
        while (node) {
            const style = getComputedStyle(node);
            if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight) { break; }
            node = node.parentElement;
        }
        const scroller = node ?? (document.scrollingElement as HTMLElement);
        scroller.scrollTop += el.getBoundingClientRect().top - below;
    });
    // the page settles before the reading is taken, so a late layout pass cannot pass for a jump
    await page.waitForTimeout(300);
    return storyTop(page, title);
}

/**
 * Wait for a user action's own smooth frame to finish before the reader scrolls on: a real wheel scroll
 * interrupts a smooth scroll, but a test's scrollTop write does not, so the frame would carry on past it.
 */
async function settleScroll(page: Page): Promise<void> {
    let last = '';
    await expect.poll(async () => {
        const now = await page.evaluate(() => {
            const offsets = [window.scrollY];
            for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
                if (el.scrollTop > 0) { offsets.push(el.scrollTop); }
            }
            return offsets.join(',');
        });
        const settled = now === last;
        last = now;
        return settled;
    }, { intervals: [150] }).toBe(true);
}

async function storyTop(page: Page, title: string): Promise<number> {
    return (await storyHeading(page, title).boundingBox())!.y;
}

async function postActivity(page: Page): Promise<void> {
    const payload = { ...activityFixtureSnapshot({ sessions: [] }), coordinators: [], board_lines: [] };
    await page.evaluate(snapshot => {
        window.dispatchEvent(new MessageEvent('message', { data: { type: 'activity', activity: snapshot } }));
    }, payload);
}

async function republishSettings(page: Page): Promise<void> {
    await page.evaluate(() => {
        (window as unknown as { __nt_publishSettings: () => void }).__nt_publishSettings();
    });
}

/**
 * The selection the host resends after it re-parses a document, which follows the text rather than the
 * user: an edit above the caret shifts its offset without the user moving it.
 */
async function resendSelectionAfterEdit(page: Page, doc_path: string, head: number): Promise<void> {
    await page.evaluate(({ doc_path, head }) => {
        window.dispatchEvent(new MessageEvent('message', {
            data: { type: 'selectionChanged', docPath: doc_path, selection: { head, anchor: head }, follows_document: true },
        }));
    }, { doc_path, head });
}

async function moveEditorCaret(page: Page, doc_path: string, head: number): Promise<void> {
    await page.evaluate(({ doc_path, head }) => {
        window.dispatchEvent(new MessageEvent('message', {
            data: { type: 'selectionChanged', docPath: doc_path, selection: { head, anchor: head } },
        }));
    }, { doc_path, head });
}

// every background update the viewer meets while the reader is scrolled down, ending on a soak
async function runBackgroundUpdates(page: Page, inject: (fixture: string) => Promise<void>, fixtures = { same: 'scroll-hold.md', edited: 'scroll-hold-edited.md' }): Promise<void> {
    await postActivity(page);
    await sendPendingChange(page, 'discovery', true);
    await republishSettings(page);
    await inject(fixtures.same);
    await sendPendingChange(page, 'discovery', false);
    await postActivity(page);
    // an agent files a story above the reader, as a rewrite on disk arrives
    await inject(fixtures.edited);
    await expect(page.getByText('Story an agent filed').first()).toBeAttached({ timeout: 5000 });
    await page.waitForTimeout(SOAK_MS);
    await postActivity(page);
    await page.waitForTimeout(SOAK_MS);
}

test.describe('The viewer holds the reader in place through background updates', () => {

    for (const view of ['document', 'kanban']) {
        test(`a single-file ${view} view with no editor keeps the story the reader scrolled to`, async ({ page }) => {
            await openSingleFile(page, view);
            const before = await scrollReaderTo(page, READ_STORY);
            await runBackgroundUpdates(page, fixture => injectBoard(page, fixture));
            expect(Math.abs(await storyTop(page, READ_STORY) - before)).toBeLessThanOrEqual(HOLD_TOLERANCE_PX);
        });
    }

    test('a folder board with no editor keeps the story the reader scrolled to', async ({ page }) => {
        await openHarness(page);
        await openFolder(page, 'scroll-hold.md');
        await selectFolderMode(page);
        await page.waitForSelector('[data-folder-mode="true"]');
        await sendCommand(page, 'setViewType', { viewType: 'kanban' });
        await expect(storyHeading(page, FOLDER_READ_STORY)).toBeAttached({ timeout: 5000 });
        const before = await scrollReaderTo(page, FOLDER_READ_STORY);
        await runBackgroundUpdates(page, fixture => openFolder(page, fixture));
        expect(Math.abs(await storyTop(page, FOLDER_READ_STORY) - before)).toBeLessThanOrEqual(HOLD_TOLERANCE_PX);
    });

    test('a windowed group keeps the story the reader scrolled to when a story is filed above it', async ({ page }) => {
        await openHarness(page);
        await injectBoard(page, 'board-lines-long.md');
        await page.waitForSelector('[data-seq]', { timeout: 5000 });
        await sendCommand(page, 'setViewType', { viewType: 'kanban' });
        await expect(storyHeading(page, 'Long story 01')).toBeAttached({ timeout: 5000 });
        // the group windows its 40 cards, so the reader scrolls the group itself until a card well down it is mounted
        await page.evaluate(() => {
            const card = document.querySelector<HTMLElement>('[data-column-card-id]');
            let node: HTMLElement | null = card?.parentElement ?? null;
            while (node && !(/(auto|scroll)/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight)) { node = node.parentElement; }
            if (node) { node.scrollTop = node.scrollHeight / 2; }
        });
        await page.waitForTimeout(300);
        const reader_story = (await page.locator('[data-column-card-id]').nth(3).getByRole('heading').first().textContent())!.trim();
        const before = await scrollReaderTo(page, reader_story);
        await runBackgroundUpdates(page, fixture => injectBoard(page, fixture), { same: 'board-lines-long.md', edited: 'scroll-hold-long-edited.md' });
        expect(Math.abs(await storyTop(page, reader_story) - before)).toBeLessThanOrEqual(HOLD_TOLERANCE_PX);
    });

    test('the group under the pointer keeps the reader\'s story when a story is filed at its top, beside other groups', async ({ page }) => {
        await openSingleFile(page, 'kanban');
        // the untagged group, where the agent's story lands at the top
        const reader_story = 'Hold story 11';
        await expect(storyHeading(page, reader_story)).toBeAttached({ timeout: 5000 });
        const before = await scrollReaderTo(page, reader_story);
        // the reader scrolls with the wheel, so the pointer rests on the group being read
        const box = (await storyHeading(page, reader_story).boundingBox())!;
        await page.mouse.move(box.x + 10, box.y + 40);
        await runBackgroundUpdates(page, fixture => injectBoard(page, fixture));
        expect(Math.abs(await storyTop(page, reader_story) - before)).toBeLessThanOrEqual(HOLD_TOLERANCE_PX);
    });

    test('a card the reader clicked stays where it is while the reader scrolls on and the board updates', async ({ page }) => {
        await openSingleFile(page, 'kanban', SHORT_VIEWPORT_HEIGHT);
        const reader_story = 'Hold story 01';
        // the click is a user action, so the viewer may frame the card it focuses, once
        const clicked = page.locator('[role="row"][data-seq]').filter({ has: storyHeading(page, READ_STORY) }).first();
        await clicked.locator('[role="rowheader"]').first().click({ force: true });
        await expect(clicked).toHaveAttribute('aria-current', 'true', { timeout: 3000 });
        // the reader scrolls back up the same group, away from the card they clicked
        await settleScroll(page);
        const before = await scrollReaderTo(page, reader_story);
        await expect(storyHeading(page, READ_STORY)).not.toBeInViewport();
        await runBackgroundUpdates(page, fixture => injectBoard(page, fixture));
        expect(Math.abs(await storyTop(page, reader_story) - before)).toBeLessThanOrEqual(HOLD_TOLERANCE_PX);
        await expect(storyHeading(page, READ_STORY)).not.toBeInViewport();
    });

    test('an edit above the editor caret leaves the reader where they scrolled, and a caret move frames its story again', async ({ page }) => {
        await openSingleFile(page, 'kanban', SHORT_VIEWPORT_HEIGHT);
        // the caret's story sits low in the reader's group, so framing one takes the other out of view
        const caret_story = READ_STORY;
        const reader_story = 'Hold story 01';
        // the user clicks into the story in the editor, and the viewer frames it
        await moveEditorCaret(page, BOARD_PATH, fixtureOffsetOf('scroll-hold.md', `${caret_story} `));
        await expect(storyHeading(page, caret_story)).toBeInViewport({ ratio: 1, timeout: 3000 });
        await settleScroll(page);
        // the reader then scrolls the viewer back up, away from the caret's story
        const before = await scrollReaderTo(page, reader_story);
        await expect(storyHeading(page, caret_story)).not.toBeInViewport();
        // an agent files a story above the caret; the host re-parses and resends the caret, shifted with the text
        await injectBoard(page, 'scroll-hold-edited.md');
        const shifted = fixtureOffsetOf('scroll-hold-edited.md', `${caret_story} `);
        await resendSelectionAfterEdit(page, BOARD_PATH, shifted);
        await page.waitForTimeout(SOAK_MS);
        expect(Math.abs(await storyTop(page, reader_story) - before)).toBeLessThanOrEqual(HOLD_TOLERANCE_PX);
        await expect(storyHeading(page, caret_story)).not.toBeInViewport();
        // the user moves the caret within the story, and the viewer brings it back
        await moveEditorCaret(page, BOARD_PATH, shifted + 2);
        await expect(storyHeading(page, caret_story)).toBeInViewport({ timeout: 3000 });
    });
});
