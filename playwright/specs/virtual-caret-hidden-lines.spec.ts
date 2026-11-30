import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { fixtureOffsetOf } from '../helpers/fixtures';
import { simulateSelectionChanged } from '../helpers/simulate-selection';

const FIXTURE = 'caret-folds.md';

/*
 * When the virtual caret is removed, driven in the browser against the real bundle. The caret mirrors the
 * editor's own caret and is drawn only where its text can be seen, in the story the view highlights. A line
 * that Show less clips away, a section or bullet that contracts over it, a story that loses the highlight:
 * each removes the caret, and the viewer never moves the editor's caret to do it, so it stays gone until the
 * editor next moves. A caret on a line that is still visible, and a page scroll, leave it alone.
 *
 * caret-folds.md has a tall story whose sections sit below a long description, so its card is clipped and the
 * sections are only seen once the body is scrolled to them, a short story that is not clipped, another
 * story, and enough filler to give the page a scroll of its own.
 */

async function openBoard(page: Page): Promise<string> {
    await page.setViewportSize({ width: 520, height: 800 });
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    const { path: doc_path } = await injectDocsFromFixture(page, FIXTURE);
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await simulateSelectionChanged(page, doc_path, 2);
    await page.waitForSelector('[data-auto-selected-viewtype="kanban"]', { timeout: 5000 });
    await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });
    return doc_path;
}

function caretAt(heading_text: string, inside: number): number {
    return fixtureOffsetOf(FIXTURE, heading_text) + inside;
}

function cardNamed(page: Page, heading: string): Locator {
    return page.locator('[data-column-card-id]').filter({ has: page.getByRole('heading', { name: heading }) });
}

function caretLocator(page: Page): Locator {
    return page.getByTestId('virtual-caret');
}

// the tall card's clipped body, the element carrying the inline max-height, which Show less returns to its top
async function bodyScrollTop(card: Locator): Promise<number> {
    return card.evaluate((el) => {
        const body = Array.from(el.querySelectorAll<HTMLElement>('div')).find(d => d.style.maxHeight !== '');
        return body ? body.scrollTop : -1;
    });
}

async function pageScroller(page: Page, top: number): Promise<void> {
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

test.describe('The virtual caret is removed when its line is hidden or its story is deselected', () => {

    test('Show less drops a caret in a section it hides, Show more does not bring it back, and the editor moving does', async ({ page }) => {
        const doc_path = await openBoard(page);
        const tall = cardNamed(page, 'Tall story');
        // the caret sits in a section low in the tall card, so the clipped body frames it
        await simulateSelectionChanged(page, doc_path, caretAt('#### Beta section', 8));
        await expect(caretLocator(page)).toHaveCount(1);

        await tall.getByRole('button', { name: /show more/i }).first().click();
        await expect(tall.getByRole('button', { name: /show less/i })).toBeVisible();
        // opened out, the line is still seen, so the caret stays
        await expect(caretLocator(page)).toHaveCount(1);

        await tall.getByRole('button', { name: /show less/i }).click();
        await expect(caretLocator(page)).toHaveCount(0);
        expect(await bodyScrollTop(tall)).toBe(0);

        await tall.getByRole('button', { name: /show more/i }).first().click();
        await expect(tall.getByRole('button', { name: /show less/i })).toBeVisible();
        // the viewer does not move the editor's caret, so it holds the mirror off until the editor moves
        await page.waitForTimeout(300);
        await expect(caretLocator(page)).toHaveCount(0);

        await simulateSelectionChanged(page, doc_path, caretAt('Tall story', 3));
        await expect(caretLocator(page)).toHaveCount(1);
    });

    test('a caret in the story title or on a visible line survives Show more and Show less', async ({ page }) => {
        const doc_path = await openBoard(page);
        const tall = cardNamed(page, 'Tall story');
        await simulateSelectionChanged(page, doc_path, caretAt('Tall story', 3));
        await expect(caretLocator(page)).toHaveCount(1);

        await tall.getByRole('button', { name: /show more/i }).first().click();
        await expect(tall.getByRole('button', { name: /show less/i })).toBeVisible();
        await expect(caretLocator(page)).toHaveCount(1);
        await tall.getByRole('button', { name: /show less/i }).click();
        await expect(tall.getByRole('button', { name: /show more/i }).first()).toBeVisible();
        await expect(caretLocator(page)).toHaveCount(1);
        // and it sits on the title, not somewhere left over from the clip
        const title = await tall.getByRole('heading', { name: 'Tall story' }).boundingBox();
        const caret = await caretLocator(page).boundingBox();
        expect(caret!.y).toBeGreaterThanOrEqual(title!.y - 2);
        expect(caret!.y).toBeLessThanOrEqual(title!.y + title!.height);
    });

    test('contracting the section that holds the caret drops it, and the fold the caret held open closes', async ({ page }) => {
        const doc_path = await openBoard(page);
        const short = cardNamed(page, 'Short story');
        const gamma = short.locator('[data-section="true"]').first().locator('> [role="rowheader"] > button[aria-expanded]');
        await expect(gamma).toHaveAttribute('aria-expanded', 'false');

        // the caret is inside Gamma's folded body, on a nested heading, which draws Gamma open without storing it
        await simulateSelectionChanged(page, doc_path, caretAt('##### Inner heading', 8));
        await expect(gamma).toHaveAttribute('aria-expanded', 'true');
        await expect(caretLocator(page)).toHaveCount(1);

        await gamma.click();
        await expect(caretLocator(page)).toHaveCount(0);
        await expect(gamma).toHaveAttribute('aria-expanded', 'false');

        // opening it again brings back no caret, as the editor has not moved
        await gamma.click();
        await expect(gamma).toHaveAttribute('aria-expanded', 'true');
        await page.waitForTimeout(300);
        await expect(caretLocator(page)).toHaveCount(0);
    });

    test('toggling the section whose own heading holds the caret leaves the caret where it is', async ({ page }) => {
        const doc_path = await openBoard(page);
        const short = cardNamed(page, 'Short story');
        const gamma = short.locator('[data-section="true"]').first().locator('> [role="rowheader"] > button[aria-expanded]');
        await simulateSelectionChanged(page, doc_path, caretAt('#### Gamma section', 8));
        await expect(caretLocator(page)).toHaveCount(1);
        await gamma.click();
        await expect(gamma).toHaveAttribute('aria-expanded', 'true');
        await expect(caretLocator(page)).toHaveCount(1);
        await gamma.click();
        await expect(gamma).toHaveAttribute('aria-expanded', 'false');
        await expect(caretLocator(page)).toHaveCount(1);
    });

    test('a click on the board background removes the caret and an editor move brings it back', async ({ page }) => {
        const doc_path = await openBoard(page);
        await simulateSelectionChanged(page, doc_path, caretAt('Short story', 3));
        await expect(caretLocator(page)).toHaveCount(1);

        // the view's own inner frame, at its corner, is background and never a card
        await page.locator('[id$="-inner"]').first().click({ position: { x: 2, y: 2 } });
        await expect(caretLocator(page)).toHaveCount(0);
        await expect(page.locator('[role="row"][aria-current="true"]')).toHaveCount(0);

        await simulateSelectionChanged(page, doc_path, caretAt('Short story', 5));
        await expect(caretLocator(page)).toHaveCount(1);
    });

    test('the caret moves with the editor to another story and leaves the first', async ({ page }) => {
        const doc_path = await openBoard(page);
        await simulateSelectionChanged(page, doc_path, caretAt('Short story', 3));
        await expect(caretLocator(page)).toHaveCount(1);

        // the editor's caret moves to another story, which takes the highlight; the first story keeps no caret
        await simulateSelectionChanged(page, doc_path, caretAt('Other story', 3));
        await expect(page.locator('[role="row"][aria-current="true"]').filter({ hasText: 'other description' })).toHaveCount(1);
        await expect(caretLocator(page)).toHaveCount(1);
        const other_title = await cardNamed(page, 'Other story').getByRole('heading', { name: 'Other story' }).boundingBox();
        const caret = await caretLocator(page).boundingBox();
        expect(caret!.y).toBeGreaterThanOrEqual(other_title!.y - 2);
        expect(caret!.y).toBeLessThanOrEqual(other_title!.y + other_title!.height);
    });

    test('scrolling the page does not drop the caret, and it follows its line', async ({ page }) => {
        const doc_path = await openBoard(page);
        await simulateSelectionChanged(page, doc_path, caretAt('Short story', 3));
        await expect(caretLocator(page)).toHaveCount(1);
        const title = cardNamed(page, 'Short story').getByRole('heading', { name: 'Short story' });
        const before = await title.boundingBox();

        await pageScroller(page, 40);
        await expect.poll(async () => (await title.boundingBox())!.y).toBeLessThan(before!.y);
        await expect(caretLocator(page)).toHaveCount(1);
        await expect.poll(async () => {
            const caret = await caretLocator(page).boundingBox();
            const moved = await title.boundingBox();
            return caret !== null && caret.y >= moved!.y - 2 && caret.y <= moved!.y + moved!.height;
        }).toBe(true);
    });
});
