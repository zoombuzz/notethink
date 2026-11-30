import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { fixtureOffsetOf } from '../helpers/fixtures';
import { clearCapturedMessages, getCapturedMessages } from '../helpers/capture-messages';
import { simulateSelectionChanged } from '../helpers/simulate-selection';

/*
 * A bullet with sub-bullets as a contracted expandable, driven in the browser against the real bundle. The
 * rule holds bullet by bullet and at every depth: a bullet that has sub-bullets is an arrow and a contracted
 * list, one without keeps its disc, and a task keeps its checkbox beside the arrow. Opening one opens only
 * its own list, the state belongs to the story and survives a re-parse, and the editor caret or a Next task
 * inside a contracted bullet draws the bullets above it open.
 */

const FIXTURE = 'expandable-bullets.md';
const EDITED_FIXTURE = 'expandable-bullets-edited.md';
const TICKED_FIXTURE = 'expandable-bullets-ticked.md';

async function openBoard(page: Page, fixture: string = FIXTURE): Promise<string> {
    await page.setViewportSize({ width: 1000, height: 800 });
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

/** the arrow of the bullet carrying this text, found through its own list item and not an ancestor's */
function arrowOf(card: Locator, text: string): Locator {
    return card.locator('li[data-expandable="true"]').filter({ hasText: text }).last().locator('> button[aria-expanded]');
}

async function states(card: Locator): Promise<string[]> {
    return card.locator('li[data-expandable="true"] > button[aria-expanded]').evaluateAll(buttons => buttons.map(b => b.getAttribute('aria-expanded') ?? ''));
}

async function setBodyDisplay(page: Page, value: string): Promise<void> {
    await page.evaluate((display) => {
        const harness = window as unknown as { __nt_settings: { workspace: { cards: Record<string, Record<string, unknown>> } }; __nt_publishSettings: () => void };
        harness.__nt_settings.workspace.cards.card = { ...harness.__nt_settings.workspace.cards.card, bodyDisplay: display };
        harness.__nt_publishSettings();
    }, value);
}

test.describe('Sub-bullets as expandables', () => {

    test('every bullet with sub-bullets is contracted at every depth, and its list is hidden', async ({ page }) => {
        await openBoard(page);
        const nested = cardNamed(page, 'Nested story');
        // four parents: three levels of the first list, and the task, in document order
        expect(await states(nested)).toEqual(['false', 'false', 'false', 'false']);
        await expect(nested.getByText('level two plain')).toBeHidden();
        await expect(nested.getByText('Level four leaf')).toBeHidden();
        await expect(nested.getByText('sub task')).toBeHidden();
        await expect(nested.getByText('plain top bullet')).toBeVisible();
        await expect(arrowOf(nested, 'Level one parent')).toHaveAttribute('aria-label', 'Expand item');
    });

    test('opening a bullet opens only its own list, one depth at a time', async ({ page }) => {
        await openBoard(page);
        const nested = cardNamed(page, 'Nested story');
        await arrowOf(nested, 'Level one parent').click();
        await expect(nested.getByText('Level two parent')).toBeVisible();
        await expect(nested.getByText('level two plain')).toBeVisible();
        // the second level is its own bullet and is still contracted
        await expect(nested.getByText('level three plain')).toBeHidden();
        expect(await states(nested)).toEqual(['true', 'false', 'false', 'false']);

        await arrowOf(nested, 'Level two parent').click();
        await expect(nested.getByText('level three plain')).toBeVisible();
        await expect(nested.getByText('Level four leaf')).toBeHidden();
        await arrowOf(nested, 'Level three parent').click();
        await expect(nested.getByText('Level four leaf')).toBeVisible();
        expect(await states(nested)).toEqual(['true', 'true', 'true', 'false']);
        await expect(arrowOf(nested, 'Level three parent')).toHaveAttribute('aria-label', 'Collapse item');

        // closing the top one hides every level under it, and each keeps its own state for next time
        await arrowOf(nested, 'Level one parent').click();
        await expect(nested.getByText('Level four leaf')).toBeHidden();
        await arrowOf(nested, 'Level one parent').click();
        await expect(nested.getByText('Level four leaf')).toBeVisible();
    });

    test('a bullet without sub-bullets keeps its disc beside an expandable one, at every depth', async ({ page }) => {
        await openBoard(page);
        const nested = cardNamed(page, 'Nested story');
        await arrowOf(nested, 'Level one parent').click();
        const marker = async (text: string): Promise<{ type: string; expandable: boolean }> => nested.locator('li[data-mdast-type="listItem"]').filter({ hasText: text }).last().evaluate(li => ({ type: getComputedStyle(li).listStyleType, expandable: (li as HTMLElement).dataset.expandable === 'true' }));
        expect(await marker('plain top bullet')).toEqual({ type: 'disc', expandable: false });
        expect(await marker('level two plain')).toEqual({ type: 'disc', expandable: false });
        expect(await marker('Level one parent')).toMatchObject({ type: 'none', expandable: true });
        expect(await marker('Level two parent')).toMatchObject({ type: 'none', expandable: true });
    });

    test('a task keeps its checkbox beside the arrow, and the two act separately', async ({ page }) => {
        await openBoard(page);
        const nested = cardNamed(page, 'Nested story');
        const row = nested.locator('li[data-expandable="true"]').filter({ hasText: 'Task parent' }).last();
        const checkbox = row.locator('input[type="checkbox"]').first();
        const arrow = arrowOf(nested, 'Task parent');
        await expect(checkbox).toBeVisible();
        await expect(arrow).toBeVisible();

        await clearCapturedMessages(page);
        await arrow.click();
        await expect(arrow).toHaveAttribute('aria-expanded', 'true');
        await page.waitForTimeout(200);
        // the arrow edits nothing
        expect((await getCapturedMessages(page)).filter(m => m.type === 'editText')).toEqual([]);
        await expect(checkbox).not.toBeChecked();

        await clearCapturedMessages(page);
        await checkbox.click();
        await page.waitForTimeout(200);
        const edits = (await getCapturedMessages(page)).filter(m => m.type === 'editText') as Array<{ changes?: Array<{ from: number; to: number; insert: string }> }>;
        expect(edits.length).toBe(1);
        const offset = fixtureOffsetOf(FIXTURE, '[ ] Task parent') + 1;
        expect(edits[0].changes).toEqual([{ from: offset, to: offset + 1, insert: 'X' }]);
        // the checkbox toggled the task only, and the bullet stays as it was
        await expect(arrow).toHaveAttribute('aria-expanded', 'true');
        await expect(nested.getByText('sub task')).toBeVisible();
    });

    test('an arrow opens and closes from the keyboard with its state announced', async ({ page }) => {
        await openBoard(page);
        const nested = cardNamed(page, 'Nested story');
        const arrow = arrowOf(nested, 'Level one parent');
        await arrow.focus();
        await expect(arrow).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(arrow).toHaveAttribute('aria-expanded', 'true');
        await expect(nested.getByText('level two plain')).toBeVisible();
        await page.keyboard.press('Space');
        await expect(arrow).toHaveAttribute('aria-expanded', 'false');
        await expect(nested.getByText('level two plain')).toBeHidden();
        // the contracted lists' own arrows are hidden with them, so only the two top-level ones are reachable
        await expect(nested.getByRole('button', { name: 'Expand item' })).toHaveCount(2);
    });

    test('open bullets belong to their story: another story is unaffected, and a re-parse keeps them open', async ({ page }) => {
        await openBoard(page);
        const nested = cardNamed(page, 'Nested story');
        const other = cardNamed(page, 'Other story');
        await arrowOf(nested, 'Level one parent').click();
        await expect(arrowOf(nested, 'Level one parent')).toHaveAttribute('aria-expanded', 'true');
        expect(await states(other)).toEqual(['false']);
        await arrowOf(other, 'other parent').click();
        await expect(other.getByText('other child')).toBeVisible();

        // the same document with a paragraph added above every bullet, so each offset and seq moves
        await injectDocsFromFixture(page, EDITED_FIXTURE, '/workspace/expandable-bullets.md');
        await expect(page.getByText('an extra line added above every bullet')).toBeVisible();
        expect(await states(cardNamed(page, 'Nested story'))).toEqual(['true', 'false', 'false', 'false']);
        expect(await states(cardNamed(page, 'Other story'))).toEqual(['true']);
    });

    test('the editor caret inside a contracted bullet draws the bullets above it open, and they close when it leaves', async ({ page }) => {
        const doc_path = await openBoard(page);
        const nested = cardNamed(page, 'Nested story');
        await simulateSelectionChanged(page, doc_path, fixtureOffsetOf(FIXTURE, 'Level four leaf') + 3);
        await expect.poll(() => states(nested)).toEqual(['true', 'true', 'true', 'false']);
        await expect(nested.getByText('Level four leaf')).toBeVisible();
        await simulateSelectionChanged(page, doc_path, fixtureOffsetOf(FIXTURE, 'nested description') + 3);
        await expect.poll(() => states(nested)).toEqual(['false', 'false', 'false', 'false']);
    });

    test('with Body display on Next task a bullet holding the first incomplete task is open and the others are not', async ({ page }) => {
        await openBoard(page, TICKED_FIXTURE);
        await setBodyDisplay(page, 'nextTask');
        const nested = cardNamed(page, 'Nested story');
        // "Task parent" is ticked here, so the first unticked box is "sub task" inside its contracted list
        await expect.poll(() => states(nested)).toEqual(['false', 'false', 'false', 'true']);
        await expect(nested.getByText('sub task')).toBeVisible();
        await setBodyDisplay(page, 'top');
        await expect.poll(() => states(nested)).toEqual(['false', 'false', 'false', 'false']);
    });

    test('with Body display on Next task a task that is itself the first incomplete one opens nothing', async ({ page }) => {
        await openBoard(page);
        await setBodyDisplay(page, 'nextTask');
        const nested = cardNamed(page, 'Nested story');
        await expect(nested.locator('li[data-expandable="true"]').filter({ hasText: 'Task parent' }).last().locator('input[type="checkbox"]').first()).toBeVisible();
        expect(await states(nested)).toEqual(['false', 'false', 'false', 'false']);
    });
});
