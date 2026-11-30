import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { fixtureOffsetOf } from '../helpers/fixtures';
import { simulateSelectionChanged } from '../helpers/simulate-selection';
import { getCapturedMessages, clearCapturedMessages } from '../helpers/capture-messages';

/*
 * What a bullet opening and closing does to the boxes around it, driven in the browser against the real
 * bundle. A nested list that opens makes its card taller, and everything the layout derives from that
 * height has to follow it exactly: the clipped body's own height, the Show more bar, and in a windowed
 * group the rows below, which sit at positions the group computed from each row's measured height.
 *
 * bullets-windowed.md holds a 40 card group, which windows, and a three card group, which does not. Odd
 * cards are tall (every target clips them) and even cards are short (only their opened bullets reach a
 * clip), so a bar appears and goes on the short cards and stays on the tall ones.
 */

const FIXTURE = 'bullets-windowed.md';
const SECTION_FIXTURE = 'sections-windowed.md';

// a couple of subpixel roundings, nothing structural
const PIXEL_TOLERANCE = 1.5;

async function setupBoard(page: Page, fixture: string = FIXTURE): Promise<void> {
    await page.setViewportSize({ width: 520, height: 800 });
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    const { path: doc_path } = await injectDocsFromFixture(page, fixture);
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await simulateSelectionChanged(page, doc_path, 2);
    await page.waitForSelector('[data-auto-selected-viewtype="kanban"]', { timeout: 5000 });
    await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });
}

function cardNamed(page: Page, heading: string): Locator {
    return page.locator('[data-column-card-id]').filter({ has: page.getByRole('heading', { name: heading }) });
}

function bulletToggle(card: Locator, index: number): Locator {
    return card.locator('li[data-expandable="true"] > button[aria-expanded]').nth(index);
}

function sectionToggle(card: Locator, index: number): Locator {
    return card.locator('[data-section="true"] > [role="rowheader"] > button[aria-expanded]').nth(index);
}

interface CardGeometry {
    top: number;
    bottom: number;
    height: number;
    body_height: number;
    show_more: boolean;
    show_less: boolean;
}

/** the card's box, its clipped body's box (the element carrying the inline max-height) and which bar it shows */
async function geometry(card: Locator): Promise<CardGeometry> {
    return card.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const body = Array.from(el.querySelectorAll<HTMLElement>('div')).find(d => d.style.maxHeight !== '');
        const has_button = (pattern: RegExp): boolean => Array.from(el.querySelectorAll('button, [role="button"]')).some(b => pattern.test(`${b.textContent || ''} ${b.getAttribute('aria-label') || ''}`));
        return {
            top: rect.top,
            bottom: rect.bottom,
            height: rect.height,
            body_height: body ? body.getBoundingClientRect().height : 0,
            show_more: has_button(/show more/i),
            show_less: has_button(/show less/i),
        };
    });
}

/** the scrollTop of whatever scrolls the board, which no bullet gesture may change */
async function pageScroll(page: Page): Promise<number> {
    return page.evaluate(() => {
        const board = document.querySelector<HTMLElement>('[data-flip-root]');
        let node: HTMLElement | null = board ? board.parentElement : null;
        while (node) {
            if (/(auto|scroll)/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) { return node.scrollTop; }
            node = node.parentElement;
        }
        return ((document.scrollingElement as HTMLElement | null) ?? document.body).scrollTop;
    });
}

async function setPageScroll(page: Page, top: number): Promise<void> {
    await page.evaluate((target) => {
        const board = document.querySelector<HTMLElement>('[data-flip-root]');
        let node: HTMLElement | null = board ? board.parentElement : null;
        while (node) {
            if (/(auto|scroll)/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) { node.scrollTop = target; return; }
            node = node.parentElement;
        }
        ((document.scrollingElement as HTMLElement | null) ?? document.body).scrollTop = target;
    }, top);
}

/**
 * Opens then closes the card's first bullet and holds the layout to what a height change owes it: the card
 * moves by its own delta, the card below moves by exactly that delta with the same gap (no overlap, no
 * hole), the clipped body keeps its target height wherever it clips, and the bar is there exactly when the
 * body overflows its clip.
 */
async function openAndCloseKeepsLayout(page: Page, card_name: string, below_name: string, tall: boolean, toggle_of: (card: Locator) => Locator = (card) => bulletToggle(card, 0), tall_reference?: string): Promise<void> {
    const card = cardNamed(page, card_name);
    const below = cardNamed(page, below_name);
    await expect(card).toBeVisible();
    await expect(below).toBeVisible();
    // the group measures each row once it mounts, so wait for a still layout before taking the first reading
    await expect.poll(async () => (await geometry(below)).top, { intervals: [150] }).toBe((await geometry(below)).top);
    // the bar is decided by a measurement after mount, so wait for it rather than reading the first frame
    await expect.poll(async () => (await geometry(card)).show_more, { message: `${card_name} shows a bar only when its closed body overflows` }).toBe(tall);
    const closed = await geometry(card);
    const closed_below = await geometry(below);
    const gap = closed_below.top - closed.bottom;
    expect(gap).toBeGreaterThanOrEqual(-PIXEL_TOLERANCE);
    expect(closed.show_more).toBe(tall);

    const toggle = toggle_of(card);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    // the card grows by what the clip lets through, and the card below follows it by the same amount
    await expect.poll(async () => {
        const open = await geometry(card);
        const open_below = await geometry(below);
        return Math.abs((open_below.top - open.bottom) - gap) <= PIXEL_TOLERANCE
            && Math.abs((open_below.top - closed_below.top) - (open.height - closed.height)) <= PIXEL_TOLERANCE;
    }, { message: 'the card below moves by exactly the card height change, leaving the same gap' }).toBe(true);

    const open = await geometry(card);
    if (tall) {
        // already clipped, so opening a bullet inside the clip changes neither the target height nor the bar
        expect(open.show_more).toBe(true);
        expect(Math.abs(open.body_height - closed.body_height)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    } else {
        // the opened list is longer than the target, so the body now clips and offers the bar
        expect(open.show_more).toBe(true);
        expect(open.height).toBeGreaterThan(closed.height + PIXEL_TOLERANCE);
        // a body clipped by its opened bullets stands at the same target height as the group's tall cards
        if (tall_reference !== undefined) {
            const reference = await geometry(cardNamed(page, tall_reference));
            expect(Math.abs(open.body_height - reference.body_height)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
        }
    }

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(async () => {
        const back = await geometry(card);
        const back_below = await geometry(below);
        return Math.abs(back.height - closed.height) <= PIXEL_TOLERANCE
            && Math.abs(back_below.top - closed_below.top) <= PIXEL_TOLERANCE
            && back.show_more === tall;
    }, { message: 'closing puts the card, the card below and the bar back where they were' }).toBe(true);
}

test.describe('Bullets opening and closing keep the layout right', () => {

    test.beforeEach(async ({ page }) => {
        await setupBoard(page);
    });

    test('in a plain group the cards below move by the height change, on a tall and a short card', async ({ page }) => {
        const doing = page.locator('[role="region"][aria-label="doing"]');
        await expect(doing.getByRole('heading', { name: 'Doing Task 01' })).toBeVisible();
        await openAndCloseKeepsLayout(page, 'Doing Task 01', 'Doing Task 02', true);
        await openAndCloseKeepsLayout(page, 'Doing Task 02', 'Doing Task 03', false, undefined, 'Doing Task 01');
    });

    test('in a windowed group the rows below move by the height change, on a tall and a short card', async ({ page }) => {
        const backlog = page.locator('[role="region"][aria-label="backlog"]');
        await expect(backlog.getByRole('heading', { name: 'Backlog Task 01' })).toBeVisible();
        // a group this long mounts a window, so the bullet is opened where its neighbours are positioned by estimate
        expect(await backlog.locator('[data-column-card-id]').count()).toBeLessThan(30);
        await openAndCloseKeepsLayout(page, 'Backlog Task 01', 'Backlog Task 02', true);
        await openAndCloseKeepsLayout(page, 'Backlog Task 02', 'Backlog Task 03', false, undefined, 'Backlog Task 01');
    });

    test('a bullet opened far down a windowed group still shifts the rows below, with the page scroll untouched', async ({ page }) => {
        await setPageScroll(page, 600);
        const before_scroll = await pageScroll(page);
        expect(before_scroll).toBeGreaterThan(0);
        const visible_cards = page.locator('[role="region"][aria-label="backlog"] [data-column-card-id]');
        // the first card whose top is on screen after the scroll
        const index = await visible_cards.evaluateAll((els) => els.findIndex(el => el.getBoundingClientRect().top > 60 && el.getBoundingClientRect().bottom < innerHeight - 60));
        expect(index).toBeGreaterThanOrEqual(0);
        const card = visible_cards.nth(index);
        const below = visible_cards.nth(index + 1);
        const card_before = await geometry(card);
        const below_before = await geometry(below);
        await bulletToggle(card, 0).click();
        await expect.poll(async () => {
            const open = await geometry(card);
            const open_below = await geometry(below);
            return open.height > card_before.height + PIXEL_TOLERANCE
                && Math.abs((open_below.top - below_before.top) - (open.height - card_before.height)) <= PIXEL_TOLERANCE;
        }).toBe(true);
        expect(await pageScroll(page)).toBe(before_scroll);
    });

    test('a checkbox click inside an opened bullet toggles that task only and leaves the bullet open and the page still', async ({ page }) => {
        const card = cardNamed(page, 'Doing Task 01');
        await expect(card).toBeVisible();
        const task_toggle = bulletToggle(card, 1);
        await task_toggle.click();
        await expect(task_toggle).toHaveAttribute('aria-expanded', 'true');

        const sub = card.locator('li', { hasText: 'subtask 101.1' }).last().locator('input[type="checkbox"]').first();
        await expect(sub).toBeVisible();
        await expect(sub).not.toBeChecked();
        const scroll_before = await pageScroll(page);
        await clearCapturedMessages(page);
        await sub.click();
        await page.waitForTimeout(200);

        const edits = (await getCapturedMessages(page)).filter(m => m.type === 'editText') as Array<{ changes?: Array<{ from: number; to: number; insert: string }> }>;
        expect(edits.length).toBe(1);
        const changes = edits[0].changes ?? [];
        // exactly the state char of that one subtask, not its parent task and not another card's
        expect(changes.length).toBe(1);
        const doc_offset = fixtureOffsetOf(FIXTURE, '[ ] subtask 101.1') + 1;
        expect(changes[0]).toEqual({ from: doc_offset, to: doc_offset + 1, insert: 'X' });
        // the click did not toggle the fold, and the page did not move
        await expect(task_toggle).toHaveAttribute('aria-expanded', 'true');
        expect(await pageScroll(page)).toBe(scroll_before);
    });

    test('a click on the parent task checkbox toggles the parent task and does not fold its bullets', async ({ page }) => {
        const card = cardNamed(page, 'Doing Task 01');
        await expect(card).toBeVisible();
        const task_toggle = bulletToggle(card, 1);
        await expect(task_toggle).toHaveAttribute('aria-expanded', 'false');
        const parent_box = card.locator('li', { hasText: 'Task bullet 101' }).first().locator('input[type="checkbox"]').first();
        await clearCapturedMessages(page);
        await parent_box.click();
        await page.waitForTimeout(200);
        const edits = (await getCapturedMessages(page)).filter(m => m.type === 'editText') as Array<{ changes?: Array<{ from: number; to: number; insert: string }> }>;
        expect(edits.length).toBe(1);
        const doc_offset = fixtureOffsetOf(FIXTURE, '[ ] Task bullet 101') + 1;
        expect(edits[0].changes).toEqual([{ from: doc_offset, to: doc_offset + 1, insert: 'X' }]);
        await expect(task_toggle).toHaveAttribute('aria-expanded', 'false');
    });
});

test.describe('Sections opening and closing keep the layout right', () => {

    test.beforeEach(async ({ page }) => {
        await setupBoard(page, SECTION_FIXTURE);
    });

    test('in a plain group the cards below move by the height change, on a tall and a short card', async ({ page }) => {
        await expect(page.locator('[role="region"][aria-label="doing"]').getByRole('heading', { name: 'Doing Task 01' })).toBeVisible();
        await openAndCloseKeepsLayout(page, 'Doing Task 01', 'Doing Task 02', true, card => sectionToggle(card, 0));
        await openAndCloseKeepsLayout(page, 'Doing Task 02', 'Doing Task 03', false, card => sectionToggle(card, 0), 'Doing Task 01');
    });

    test('in a windowed group the rows below move by the height change, on a tall and a short card', async ({ page }) => {
        const backlog = page.locator('[role="region"][aria-label="backlog"]');
        await expect(backlog.getByRole('heading', { name: 'Backlog Task 01' })).toBeVisible();
        expect(await backlog.locator('[data-column-card-id]').count()).toBeLessThan(30);
        await openAndCloseKeepsLayout(page, 'Backlog Task 01', 'Backlog Task 02', true, card => sectionToggle(card, 0));
        await openAndCloseKeepsLayout(page, 'Backlog Task 02', 'Backlog Task 03', false, card => sectionToggle(card, 0), 'Backlog Task 01');
    });

    test('a checkbox click inside an opened section toggles that task only, leaves the section open and the page still', async ({ page }) => {
        const card = cardNamed(page, 'Doing Task 01');
        await expect(card).toBeVisible();
        const tasks_toggle = sectionToggle(card, 1);
        await tasks_toggle.click();
        await expect(tasks_toggle).toHaveAttribute('aria-expanded', 'true');
        const box = card.locator('li', { hasText: 'section task 101.2' }).last().locator('input[type="checkbox"]').first();
        await expect(box).toBeVisible();
        const scroll_before = await pageScroll(page);
        await clearCapturedMessages(page);
        await box.click();
        await page.waitForTimeout(200);
        const edits = (await getCapturedMessages(page)).filter(m => m.type === 'editText') as Array<{ changes?: Array<{ from: number; to: number; insert: string }> }>;
        expect(edits.length).toBe(1);
        const doc_offset = fixtureOffsetOf(SECTION_FIXTURE, '[ ] section task 101.2') + 1;
        expect(edits[0].changes).toEqual([{ from: doc_offset, to: doc_offset + 1, insert: 'X' }]);
        await expect(tasks_toggle).toHaveAttribute('aria-expanded', 'true');
        expect(await pageScroll(page)).toBe(scroll_before);
    });
});
