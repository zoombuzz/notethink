import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { simulateSelectionChanged } from '../helpers/simulate-selection';

/*
 * The shape a card comes out at side by side, driven in the browser against the real bundle.
 *
 * The ratio setting is a claim about the clipped BODY side by side, and about the whole CARD stacked. A
 * column board set to 1 : 1.4 clips every long body to 1.4 times the card's width, so a card with a long
 * headline stands taller by its own headline; a row board still draws the whole card at the ratio, the
 * body taking whatever is left once the heading and attribute rows are taken off. Either claim can only
 * be checked where text really reflows and a clip really applies, which is a browser and not jsdom. What
 * the hook does with a measurement is asked of the hook directly, in useColumnWidth.test.ts.
 *
 * The fixture is the one with a card far too tall for any target and a card far too short for one, so
 * both halves of the rule are on the same board.
 */

// the tall card, which every target clips, and the one-line card, which no target reaches
const CLIPPED_CARD = 'Long Story';
const SHORT_CARD = 'Short Story';

// the two clipped cards of the body-height board: a plain headline, and one long enough to wrap with many linetags
const PLAIN_CARD = 'Plain Story';
const LONG_TITLED_CARD = 'A very long story title';

// how far off the target a card may land, as a fraction: a couple of subpixel roundings, nothing structural
const RATIO_TOLERANCE = 0.02;

// the same for a stacked card's solved width, which carries the probe's rounding as well as its own
const WIDTH_TOLERANCE = 0.03;

async function setupKanbanBoard(page: Page, fixture: string): Promise<void> {
    const { path: doc_path } = await injectDocsFromFixture(page, fixture);
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await simulateSelectionChanged(page, doc_path, 2);
    await page.waitForSelector('[data-auto-selected-viewtype="kanban"]', { timeout: 5000 });
    await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });
}

async function openKanbanSettings(page: Page): Promise<void> {
    const tab = page.getByTestId('view-settings-button');
    if (await tab.getAttribute('aria-expanded') !== 'true') {
        await tab.click();
    }
    await expect(page.getByTestId('setting-row-cardRatio')).toBeVisible();
}

/** the card carrying that heading, which is the box the ratio is a claim about */
function cardNamed(page: Page, heading: string): Locator {
    return page.locator('[data-column-card-id]').filter({ has: page.getByRole('heading', { name: heading }) });
}

/** the drawn box of that card, border box included, since that is what the clip is measured against */
async function cardShape(page: Page, heading: string): Promise<{ width: number; height: number }> {
    return cardNamed(page, heading).evaluate((card) => {
        const rect = card.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
    });
}

/** the drawn box of the card's clipped body, the element carrying the inline max-height the clip sets */
async function clippedBodyHeight(page: Page, heading: string): Promise<number> {
    return cardNamed(page, heading).evaluate((card) => {
        const body = Array.from(card.querySelectorAll<HTMLElement>('div')).find(el => el.style.maxHeight !== '');
        return body ? body.getBoundingClientRect().height : 0;
    });
}

/** how far the clipped body's height sits from the card's width times the ratio, as a fraction of that target */
async function bodyRatioError(page: Page, heading: string, ratio: number): Promise<number> {
    const shape = await cardShape(page, heading);
    const body_height = await clippedBodyHeight(page, heading);
    if (shape.width === 0 || body_height === 0) { return 1; }
    return Math.abs(body_height / shape.width - ratio) / ratio;
}

/** the width the stacked solve gave that card, read off the custom property the board hands it */
async function solvedCardWidth(page: Page, heading: string): Promise<number> {
    return cardNamed(page, heading).evaluate((card) => parseFloat((card as HTMLElement).style.getPropertyValue('--nt-card-width')) || 0);
}

/** put an orientation at the workspace scope before the board first renders, so the first probe runs under it */
async function seedOrientation(page: Page, orientation: string): Promise<void> {
    await page.evaluate((value) => {
        const harness = window as unknown as { __nt_settings: { workspace: { views: Record<string, Record<string, unknown>> } }; __nt_publishSettings?: () => void };
        harness.__nt_settings.workspace.views.line = { ...harness.__nt_settings.workspace.views.line, orientation: value };
        harness.__nt_publishSettings?.();
    }, orientation);
}

test.describe('Kanban card ratio', () => {

    test.beforeEach(async ({ page }) => {
        await page.goto('/playwright/harness/index.html');
        await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    });

    /*
     * What the setting promises. Side by side the ratio used to reach the group and stop there: no target
     * height reached the card, so its body clipped at its own width instead and a board asked for 1 : 1.4
     * drew cards nearer 1 : 1.5, moving the group far more than it moved the card.
     */
    test('in columns a clipped body stands at the target ratio of the card width, and a short card is left short', async ({ page }) => {
        await page.setViewportSize({ width: 520, height: 800 });
        await setupKanbanBoard(page, 'manual-expand.md');
        await openKanbanSettings(page);

        for (const ratio of [1, 2]) {
            await page.selectOption('[data-testid="setting-control-cardRatio"]', `${ratio}`);
            // the card has more to say than any of these targets, so it is the clip that lands its body on the ratio
            await expect(cardNamed(page, CLIPPED_CARD).getByRole('button', { name: /show more/i }).first()).toBeVisible();
            await expect.poll(() => bodyRatioError(page, CLIPPED_CARD, ratio)).toBeLessThan(RATIO_TOLERANCE);

            // the clip applies only to a body that overflows, so a one-line card keeps its own height
            const short = await cardShape(page, SHORT_CARD);
            expect(short.height).toBeLessThan(short.width * ratio * 0.5);
        }
    });

    /*
     * The options start at 1 : 0.6 and 1 : 0.8, shortest first, and a board nobody has set stands at 1 : 1.
     * A shorter target is only worth offering if the body really clips at it, so the shortest is driven too.
     */
    test('the ratio options run from 1 : 0.6 upward and the default is 1 : 1', async ({ page }) => {
        await page.setViewportSize({ width: 520, height: 800 });
        await setupKanbanBoard(page, 'manual-expand.md');
        await openKanbanSettings(page);
        const options = await page.locator('[data-testid="setting-control-cardRatio"] option').evaluateAll(els => els.map(el => (el as HTMLOptionElement).value));
        expect(options.slice(0, 4)).toEqual(['0.6', '0.8', '1', '1.2']);
        expect(options.map(Number)).toEqual([...options.map(Number)].sort((a, b) => a - b));
        await expect(page.locator('[data-testid="setting-control-cardRatio"]')).toHaveValue('1');
        // nothing is saved, and the board's clipped body stands at the default
        await expect(cardNamed(page, CLIPPED_CARD).getByRole('button', { name: /show more/i }).first()).toBeVisible();
        await expect.poll(() => bodyRatioError(page, CLIPPED_CARD, 1)).toBeLessThan(RATIO_TOLERANCE);
    });

    test('in columns a body clips at 1 : 0.6 and at 1 : 0.8 of the card width', async ({ page }) => {
        await page.setViewportSize({ width: 520, height: 800 });
        await setupKanbanBoard(page, 'manual-expand.md');
        await openKanbanSettings(page);
        for (const ratio of [0.6, 0.8]) {
            await page.selectOption('[data-testid="setting-control-cardRatio"]', `${ratio}`);
            await expect(cardNamed(page, CLIPPED_CARD).getByRole('button', { name: /show more/i }).first()).toBeVisible();
            await expect.poll(() => bodyRatioError(page, CLIPPED_CARD, ratio)).toBeLessThan(RATIO_TOLERANCE);
        }
    });

    test('a ratio already saved keeps its value and is not replaced by the new default', async ({ page }) => {
        await page.setViewportSize({ width: 520, height: 800 });
        await page.goto('/playwright/harness/index.html');
        await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
        await page.evaluate(() => {
            const harness = window as unknown as { __nt_settings: { workspace: { views: Record<string, Record<string, unknown>> } }; __nt_publishSettings: () => void };
            harness.__nt_settings.workspace.views.kanban = { ...harness.__nt_settings.workspace.views.kanban, cardRatio: 1.4 };
            harness.__nt_publishSettings();
        });
        await setupKanbanBoard(page, 'manual-expand.md');
        await openKanbanSettings(page);
        await expect(page.locator('[data-testid="setting-control-cardRatio"]')).toHaveValue('1.4');
        await expect(cardNamed(page, CLIPPED_CARD).getByRole('button', { name: /show more/i }).first()).toBeVisible();
        await expect.poll(() => bodyRatioError(page, CLIPPED_CARD, 1.4)).toBeLessThan(RATIO_TOLERANCE);
    });

    /*
     * The point of the standard body height: a story whose long title and linetags spend height before its
     * body starts is not given less body for it. Both cards have more body than any target, so both clip,
     * and it is the card, not the body, that differs.
     */
    test('in columns a long title and many linetags make a taller card with the same body height', async ({ page }) => {
        await page.setViewportSize({ width: 520, height: 800 });
        await setupKanbanBoard(page, 'kanban-body-height.md');
        await expect(cardNamed(page, LONG_TITLED_CARD).getByRole('button', { name: /show more/i }).first()).toBeVisible();
        await expect(cardNamed(page, PLAIN_CARD).getByRole('button', { name: /show more/i }).first()).toBeVisible();
        await expect.poll(async () => {
            const plain = await clippedBodyHeight(page, PLAIN_CARD);
            const long = await clippedBodyHeight(page, LONG_TITLED_CARD);
            return plain > 0 && Math.abs(plain - long) <= 1;
        }).toBe(true);
        const plain_card = await cardShape(page, PLAIN_CARD);
        const long_card = await cardShape(page, LONG_TITLED_CARD);
        expect(long_card.height).toBeGreaterThan(plain_card.height + 20);
        expect(long_card.width).toBeCloseTo(plain_card.width, 0);
    });

    /*
     * The whole-card rule is kept stacked, where a row is one card tall and a card's width is solved from
     * its own text, so the body there still takes whatever the card's chrome leaves.
     */
    test('in rows cards keep one whole-card height, whatever the title and linetags', async ({ page }) => {
        await page.setViewportSize({ width: 520, height: 800 });
        await seedOrientation(page, 'rows');
        await setupKanbanBoard(page, 'kanban-body-height.md');
        await expect(cardNamed(page, PLAIN_CARD).getByRole('button', { name: /show more/i }).first()).toBeAttached();
        await expect(cardNamed(page, LONG_TITLED_CARD).getByRole('button', { name: /show more/i }).first()).toBeAttached();
        await expect.poll(async () => {
            const plain = await cardShape(page, PLAIN_CARD);
            const long = await cardShape(page, LONG_TITLED_CARD);
            return plain.height > 0 && Math.abs(plain.height - long.height) <= 2;
        }).toBe(true);
    });

    /*
     * The measurement that decides a stacked card's width has to be independent of the clip that height
     * produces, or the two chase each other: the probe clones the live cards, so a clone that kept its inline
     * max-height would be reading back the height the last solve handed it. Expanding the tall card takes
     * the live clip away without touching a word of the content, so the probe must answer the same.
     */
    test('the probe reads the same cards whether the live board is clipped or not', async ({ page }) => {
        await page.setViewportSize({ width: 520, height: 800 });
        await seedOrientation(page, 'rows');
        await setupKanbanBoard(page, 'manual-expand.md');
        await openKanbanSettings(page);
        await expect.poll(() => solvedCardWidth(page, CLIPPED_CARD)).toBeGreaterThan(0);
        // the first reading says nothing unless the board really is carrying a clip for the probe to read
        await expect(cardNamed(page, CLIPPED_CARD).getByRole('button', { name: /show more/i }).first()).toBeVisible();
        const while_clipped = await solvedCardWidth(page, CLIPPED_CARD);

        // dispatched rather than clicked: stacked, the wordy card is several screens wide and the bar sits off-screen
        await cardNamed(page, CLIPPED_CARD).getByRole('button', { name: /show more/i }).first().dispatchEvent('click');
        await expect(page.getByRole('button', { name: /show less/i })).toBeAttached();

        // the model is cached against the cards and the layout, so an orientation round trip is what re-probes
        await page.selectOption('[data-testid="setting-control-orientation"]', 'columns');
        await expect(page.locator('[data-flip-root]')).toHaveAttribute('data-orientation', 'columns');
        await page.selectOption('[data-testid="setting-control-orientation"]', 'rows');
        await expect(page.locator('[data-flip-root]')).toHaveAttribute('data-orientation', 'rows');

        await expect.poll(async () => {
            return Math.abs(await solvedCardWidth(page, CLIPPED_CARD) - while_clipped) / while_clipped;
        }).toBeLessThan(WIDTH_TOLERANCE);
    });
});
