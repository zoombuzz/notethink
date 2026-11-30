import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { fixtureOffsetOf } from '../helpers/fixtures';
import { simulateSelectionChanged } from '../helpers/simulate-selection';

/*
 * A story's sections as expandables, driven in the browser against the real bundle. A heading below a
 * story's own (Questions, Tasks, Review, or any deeper one) is a compact row of arrow and title, contracted
 * until it is opened, drawn between the description and the next story. Jest proves which headings count and
 * what forces one open; what only a browser shows is the drawn shape: that opening one opens just that one,
 * that the open state outlives a re-parse and a windowed card scrolled away, that the arrow's ink lines up
 * with the description and the linetags, and that a story with sections draws its bullets plain while one
 * without keeps its sub-bullet expandables.
 */

const FIXTURE = 'story-sections.md';
const EDITED_FIXTURE = 'story-sections-edited.md';
const DOCUMENT_FIXTURE = 'story-sections-document.md';
const WINDOWED_FIXTURE = 'sections-windowed.md';

async function openBoard(page: Page, fixture: string = FIXTURE, width: number = 1000): Promise<string> {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    const { path: doc_path } = await injectDocsFromFixture(page, fixture);
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await simulateSelectionChanged(page, doc_path, 2);
    await page.waitForSelector('[data-auto-selected-viewtype="kanban"]', { timeout: 5000 });
    await page.waitForSelector('[role="columnheader"]', { timeout: 5000 });
    return doc_path;
}

function cardNamed(page: Page, heading: string): Locator {
    return page.locator('[data-column-card-id]').filter({ has: page.getByRole('heading', { name: heading }) });
}

/** the toggle button of the nth section of a card, in document order */
function sectionToggle(card: Locator, index: number): Locator {
    return card.locator('[data-section="true"] > [role="rowheader"] > button[aria-expanded]').nth(index);
}

/** a section's folded content, which is hidden rather than unrendered while the section is contracted */
function sectionContent(card: Locator, index: number): Locator {
    return card.locator('[data-section="true"]').nth(index).locator('> div').last();
}

async function openedStates(card: Locator): Promise<string[]> {
    return card.locator('[data-section="true"] > [role="rowheader"] > button[aria-expanded]').evaluateAll(buttons => buttons.map(b => b.getAttribute('aria-expanded') ?? ''));
}

/** the harness's workspace card settings, published as a reopened window would */
async function setBodyDisplay(page: Page, value: string): Promise<void> {
    await page.evaluate((display) => {
        const harness = window as unknown as { __nt_settings: { workspace: { cards: Record<string, Record<string, unknown>> } }; __nt_publishSettings: () => void };
        harness.__nt_settings.workspace.cards.card = { ...harness.__nt_settings.workspace.cards.card, bodyDisplay: display };
        harness.__nt_publishSettings();
    }, value);
}

async function scrollPage(page: Page, top: number | 'end'): Promise<void> {
    await page.evaluate((target) => {
        const board = document.querySelector<HTMLElement>('[data-flip-root]');
        let node: HTMLElement | null = board ? board.parentElement : null;
        while (node) {
            if (/(auto|scroll)/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) { node.scrollTop = target === 'end' ? node.scrollHeight : target; return; }
            node = node.parentElement;
        }
        const scroller = (document.scrollingElement as HTMLElement | null) ?? document.body;
        scroller.scrollTop = target === 'end' ? scroller.scrollHeight : target;
    }, top);
}

test.describe('Story sections as expandables', () => {

    test('every section is contracted at load and its content is hidden', async ({ page }) => {
        await openBoard(page);
        const alpha = cardNamed(page, 'Alpha story');
        // the Questions, Tasks and Deeper headings below them: the deeper one is inside Tasks' own content
        expect(await openedStates(alpha)).toEqual(['false', 'false', 'false']);
        await expect(sectionToggle(alpha, 0)).toHaveAttribute('aria-label', 'Expand section');
        await expect(sectionContent(alpha, 0)).toBeHidden();
        await expect(alpha.getByText('alpha open task')).toBeHidden();
        // the description above the sections is shown
        await expect(alpha.getByText('alpha description words')).toBeVisible();
        expect(await openedStates(cardNamed(page, 'Beta story'))).toEqual(['false', 'false']);
    });

    test('opening a section opens just that one, and closing it puts it back', async ({ page }) => {
        await openBoard(page);
        const alpha = cardNamed(page, 'Alpha story');
        await sectionToggle(alpha, 1).click();
        expect(await openedStates(alpha)).toEqual(['false', 'true', 'false']);
        await expect(sectionToggle(alpha, 1)).toHaveAttribute('aria-label', 'Collapse section');
        await expect(alpha.getByText('alpha task one')).toBeVisible();
        await expect(alpha.getByText('alpha open task')).toBeHidden();
        await sectionToggle(alpha, 1).click();
        expect(await openedStates(alpha)).toEqual(['false', 'false', 'false']);
        await expect(alpha.getByText('alpha task one')).toBeHidden();
    });

    test('same-named sections in two stories are independent', async ({ page }) => {
        await openBoard(page);
        const alpha = cardNamed(page, 'Alpha story');
        const beta = cardNamed(page, 'Beta story');
        await sectionToggle(alpha, 0).click();
        await expect(sectionToggle(alpha, 0)).toHaveAttribute('aria-expanded', 'true');
        // Beta's own Questions section carries the same heading text and stays closed
        await expect(sectionToggle(beta, 0)).toHaveAttribute('aria-expanded', 'false');
        await expect(beta.getByText('beta question one')).toBeHidden();
        await sectionToggle(beta, 0).click();
        await sectionToggle(alpha, 0).click();
        await expect(sectionToggle(beta, 0)).toHaveAttribute('aria-expanded', 'true');
        await expect(sectionToggle(alpha, 0)).toHaveAttribute('aria-expanded', 'false');
    });

    test('a section stays open when the document is parsed again with text added above it', async ({ page }) => {
        await openBoard(page);
        const alpha = cardNamed(page, 'Alpha story');
        await sectionToggle(alpha, 0).click();
        await expect(sectionToggle(alpha, 0)).toHaveAttribute('aria-expanded', 'true');

        // the same document path with an extra paragraph above every section, so each offset and seq moves
        await injectDocsFromFixture(page, EDITED_FIXTURE, '/workspace/story-sections.md');
        await expect(page.getByText('an extra line added above every section')).toBeVisible();
        const again = cardNamed(page, 'Alpha story');
        expect(await openedStates(again)).toEqual(['true', 'false', 'false']);
        await expect(again.getByText('alpha open task')).toBeVisible();
    });

    test('an open section survives its card being windowed out and back in', async ({ page }) => {
        await openBoard(page, WINDOWED_FIXTURE, 520);
        const backlog = page.locator('[role="region"][aria-label="backlog"]');
        const first = cardNamed(page, 'Backlog Task 01');
        await expect(first).toBeVisible();
        await sectionToggle(first, 0).click();
        await expect(sectionToggle(first, 0)).toHaveAttribute('aria-expanded', 'true');

        await scrollPage(page, 'end');
        await expect(backlog.getByRole('heading', { name: 'Backlog Task 40' })).toBeVisible({ timeout: 3000 });
        // far enough down that the first card has been given up by the window
        await expect(backlog.getByRole('heading', { name: 'Backlog Task 01' })).not.toBeAttached();

        await scrollPage(page, 0);
        await expect(backlog.getByRole('heading', { name: 'Backlog Task 01' })).toBeVisible({ timeout: 3000 });
        await expect(sectionToggle(cardNamed(page, 'Backlog Task 01'), 0)).toHaveAttribute('aria-expanded', 'true');
        await expect(sectionToggle(cardNamed(page, 'Backlog Task 01'), 1)).toHaveAttribute('aria-expanded', 'false');
    });

    test('a story with sections draws its bullets plain, and one without keeps its sub-bullet expandables', async ({ page }) => {
        await openBoard(page);
        const alpha = cardNamed(page, 'Alpha story');
        await sectionToggle(alpha, 1).click();
        // the Tasks section holds a bullet with a nested bullet, which a story with sections does not fold
        const nested = alpha.locator('li', { hasText: 'alpha task done' }).first();
        await expect(nested).toBeVisible();
        expect(await alpha.locator('li[data-expandable="true"]').count()).toBe(0);
        await expect(alpha.getByText('nested under done')).toBeVisible();

        const gamma = cardNamed(page, 'Gamma story');
        expect(await gamma.locator('li[data-expandable="true"]').count()).toBe(1);
        await expect(gamma.getByText('gamma child bullet')).toBeHidden();
        await expect(gamma.getByText('gamma plain bullet')).toBeVisible();
    });

    test('a click on the heading row toggles the section like its arrow', async ({ page }) => {
        await openBoard(page);
        const beta = cardNamed(page, 'Beta story');
        const title = beta.locator('[data-section="true"] [data-vc-title]').first();
        await title.click();
        await expect(sectionToggle(beta, 0)).toHaveAttribute('aria-expanded', 'true');
        await expect(beta.getByText('beta question one')).toBeVisible();
        await title.click();
        await expect(sectionToggle(beta, 0)).toHaveAttribute('aria-expanded', 'false');
        // the empty strip of the row beside the text toggles it as well
        const row = beta.locator('[data-section="true"] > [role="rowheader"]').first();
        const box = await row.boundingBox();
        await page.mouse.click(box!.x + box!.width - 4, box!.y + box!.height / 2);
        await expect(sectionToggle(beta, 0)).toHaveAttribute('aria-expanded', 'true');
    });

    test('a section opens and closes from the keyboard with its state announced', async ({ page }) => {
        await openBoard(page);
        const beta = cardNamed(page, 'Beta story');
        const toggle = sectionToggle(beta, 1);
        await toggle.focus();
        await expect(toggle).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(beta.getByText('beta task one')).toBeVisible();
        await page.keyboard.press('Space');
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        // the name says what the button will do, and the role is a button a screen reader can reach
        await expect(beta.getByRole('button', { name: 'Expand section' })).toHaveCount(2);
    });

    test('a deeper heading inside a section is a section of its own, contracted inside the open one', async ({ page }) => {
        await openBoard(page);
        const alpha = cardNamed(page, 'Alpha story');
        await sectionToggle(alpha, 1).click();
        await expect(sectionToggle(alpha, 2)).toBeVisible();
        await expect(sectionToggle(alpha, 2)).toHaveAttribute('aria-expanded', 'false');
        await expect(alpha.getByText('deeper body words')).toBeHidden();
        await sectionToggle(alpha, 2).click();
        await expect(alpha.getByText('deeper body words')).toBeVisible();
        // closing the outer one hides the inner one's content with it, and leaves the inner one's own state alone
        await sectionToggle(alpha, 1).click();
        await expect(alpha.getByText('deeper body words')).toBeHidden();
        await sectionToggle(alpha, 1).click();
        await expect(sectionToggle(alpha, 2)).toHaveAttribute('aria-expanded', 'true');
    });

    test('the editor caret inside a contracted section draws it open, and it closes again once the caret leaves', async ({ page }) => {
        const doc_path = await openBoard(page);
        const alpha = cardNamed(page, 'Alpha story');
        await expect(sectionToggle(alpha, 1)).toHaveAttribute('aria-expanded', 'false');
        await simulateSelectionChanged(page, doc_path, fixtureOffsetOf(FIXTURE, 'alpha task one') + 3);
        await expect(sectionToggle(alpha, 1)).toHaveAttribute('aria-expanded', 'true');
        await expect(alpha.getByText('alpha task one')).toBeVisible();
        // forced open, not stored: the caret moving to the description lets it contract again
        await simulateSelectionChanged(page, doc_path, fixtureOffsetOf(FIXTURE, 'alpha description') + 3);
        await expect(sectionToggle(alpha, 1)).toHaveAttribute('aria-expanded', 'false');
    });

    test('with Body display on Next task the section holding the first incomplete task is open and the others are not', async ({ page }) => {
        await openBoard(page);
        await setBodyDisplay(page, 'nextTask');
        const alpha = cardNamed(page, 'Alpha story');
        // the first unticked box of Alpha is "alpha open task", in Questions
        await expect(sectionToggle(alpha, 0)).toHaveAttribute('aria-expanded', 'true');
        await expect(sectionToggle(alpha, 1)).toHaveAttribute('aria-expanded', 'false');
        await expect(alpha.getByText('alpha open task')).toBeVisible();
        await setBodyDisplay(page, 'top');
        await expect(sectionToggle(alpha, 0)).toHaveAttribute('aria-expanded', 'false');
    });

    test('the progress pie counts the tasks inside contracted sections', async ({ page }) => {
        await openBoard(page);
        const alpha = cardNamed(page, 'Alpha story');
        expect(await openedStates(alpha)).toEqual(['false', 'false', 'false']);
        const pie = alpha.getByTestId('story-progress-pie').first();
        // 3 task boxes sit in Questions and Tasks, one ticked, and none of them is drawn
        await expect(pie).toHaveAttribute('title', /1 of 3 tasks ticked/);
        await expect(pie).toHaveAttribute('data-pct', '33');
        await expect(cardNamed(page, 'Beta story').getByTestId('story-progress-pie').first()).toHaveAttribute('title', /0 of 1 tasks ticked/);
    });
});

test.describe('Story sections in the document view', () => {

    test.beforeEach(async ({ page }) => {
        await page.goto('/playwright/harness/index.html');
        await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    });

    test('only the headings below a story fold, and a file\'s # and ## headings never do', async ({ page }) => {
        await injectDocsFromFixture(page, DOCUMENT_FIXTURE);
        await page.waitForSelector('[data-seq]', { timeout: 5000 });
        const sections = page.locator('[data-section="true"]');
        await expect(sections).toHaveCount(2);
        await expect(sections.locator('> [role="rowheader"] > button[aria-expanded="false"]')).toHaveCount(2);
        // the file's own headings are plain headings, with their content in view
        for (const heading of ['Project notes', 'Part one', 'Part two']) {
            await expect(page.getByRole('heading', { name: heading })).toBeVisible();
            expect(await page.getByRole('heading', { name: heading }).evaluate(el => el.closest('[data-section="true"]') === null)).toBe(true);
        }
        await expect(page.getByText('intro text')).toBeVisible();
        await expect(page.getByText('part one text')).toBeVisible();
        await expect(page.getByText('story description')).toBeVisible();
        await expect(page.getByText('part two text')).toBeVisible();
        // the story's sections are contracted here too
        await expect(page.getByText('release text')).toBeHidden();
        await sections.nth(1).locator('> [role="rowheader"] > button').click();
        await expect(page.getByText('release text')).toBeVisible();
        await expect(page.getByText('review task')).toBeHidden();
    });

    test('the document view keeps its own indent for each level of heading', async ({ page }) => {
        await injectDocsFromFixture(page, DOCUMENT_FIXTURE);
        await page.waitForSelector('[data-seq]', { timeout: 5000 });
        const lefts = await page.evaluate(() => {
            const left = (text: string): number => {
                const paragraph = Array.from(document.querySelectorAll('p')).find(p => p.textContent === text)!;
                const node = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT).nextNode() as Text;
                const range = document.createRange();
                range.setStart(node, 0);
                range.setEnd(node, 1);
                return range.getBoundingClientRect().left;
            };
            return [left('intro text'), left('part one text'), left('story description')];
        });
        // one 0.4em step in per level, as the document view has always drawn it, so the card rules never reach here
        const step = lefts[1] - lefts[0];
        expect(step).toBeGreaterThan(4);
        expect(step).toBeLessThan(8);
        expect(Math.abs((lefts[2] - lefts[1]) - step)).toBeLessThan(0.5);
    });
});
