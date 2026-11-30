import { test, expect, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { activityFixtureSnapshot } from '../helpers/inject-activity';
import { sendCommand } from '../helpers/send-command';

const WORKSPACE_ROOT = '/mnt/workspace/in_development';
const DEMO_TODO = 'demo/docstech/users/dev/todo.md';

/*
 * A `--- label ---` line between two stories ends the story above it and is drawn as a labelled rule
 * between the cards either side, with the build target line drawn apart from the build and ship lines.
 * Jest proves the parse and where each divider falls; what only a browser shows is that the rule is
 * really drawn between the right cards in each view, takes no room, and is distinct from the build line.
 */

async function openBoard(page: Page, view: string, fixture = 'board-dividers.md'): Promise<void> {
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
    await injectDocsFromFixture(page, fixture, `${WORKSPACE_ROOT}/${DEMO_TODO}`, { workspace_root: WORKSPACE_ROOT, relative_path: DEMO_TODO });
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await sendCommand(page, 'setViewType', { viewType: view });
}

async function postSnapshot(page: Page, build_after: number, ship_after: number): Promise<void> {
    const ids = ['alpha-story', 'beta-story', 'gamma-story', 'delta-story'];
    const board = {
        doc_path: DEMO_TODO,
        story_ids: ids,
        story_titles: ['Alpha story', 'Beta story', 'Gamma story', 'Delta story'],
        story_states: ids.map((_, index) => (index < ship_after ? 'built' : 'unsent')),
        build_after,
        ship_after,
        floor_after: ship_after,
    };
    const payload = { ...activityFixtureSnapshot({ sessions: [] }), coordinators: [], board_lines: [board] };
    await page.evaluate(snapshot => {
        window.dispatchEvent(new MessageEvent('message', { data: { type: 'activity', activity: snapshot } }));
    }, payload);
}

// the stories and dividers a scope holds in document order, as the story's name or `divider:<label>`
async function sequence(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const found: string[] = [];
        const names = ['Alpha', 'Beta', 'Gamma', 'Delta'];
        for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-board-divider], [data-mdast-type="heading"]'))) {
            if (el.hasAttribute('data-board-divider')) { found.push(`divider:${(el.textContent ?? '').trim()}`); continue; }
            const text = (el.textContent ?? '').trimStart();
            const name = names.find(candidate => text.startsWith(`${candidate} story`));
            if (name) { found.push(name); }
        }
        return found;
    });
}

// each kanban group's cards and dividers in order, as the story's name or `divider:<label>`
async function groupSequences(page: Page): Promise<string[][]> {
    return page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('[data-column-group]')).map(column => (
        Array.from(column.querySelectorAll<HTMLElement>('[data-board-divider], [data-column-card-id]')).map(el => (
            el.hasAttribute('data-board-divider') ? `divider:${(el.textContent ?? '').trim()}` : (el.textContent ?? '').trim().split(' ')[0]
        ))
    )));
}

test.describe('Divider lines', () => {
    test('the document view draws each divider as a rule between the cards either side of it, with no board listed', async ({ page }) => {
        await openBoard(page, 'document');
        await expect(page.getByTestId('board-divider')).toHaveCount(2);
        expect(await sequence(page)).toEqual(['Alpha', 'Beta', 'divider:build target', 'Gamma', 'divider:ship gate', 'Delta']);
    });

    test('the kanban view draws each divider in every group it separates cards of, and after the last card of a group wholly above it', async ({ page }) => {
        await openBoard(page, 'kanban');
        await expect(page.getByTestId('board-divider')).toHaveCount(4);
        expect(await groupSequences(page)).toEqual([
            ['Beta', 'divider:build target', 'Gamma', 'divider:ship gate', 'Delta'],
            ['Alpha', 'divider:build target', 'divider:ship gate'],
        ]);
    });

    test('the document view shows the divider once, as a rule and not also as its own text', async ({ page }) => {
        await openBoard(page, 'document');
        await expect(page.getByText('--- build target ---')).toHaveCount(0);
        await expect(page.getByTestId('board-divider')).toHaveCount(2);
    });

    test('the build target line is distinct from a labelled divider and from the build line', async ({ page }) => {
        await openBoard(page, 'kanban');
        await postSnapshot(page, 2, 0);
        const target = page.locator('[data-board-divider="build-target"]');
        const other = page.locator('[data-board-divider="label"]');
        await expect(target).toHaveCount(2);
        await expect(other).toHaveCount(2);
        await expect(page.getByTestId('board-line-build').first()).toBeVisible();
        const style = (locator: ReturnType<Page['locator']>): Promise<{ style: string; color: string }> => locator.first().evaluate(el => {
            const css = getComputedStyle(el);
            return { style: css.borderTopStyle, color: css.borderTopColor };
        });
        const build = await style(page.getByTestId('board-line-build'));
        const target_style = await style(target);
        const other_style = await style(other);
        expect(target_style.style).toBe('double');
        expect(other_style.style).toBe('solid');
        expect(target_style.style).not.toBe(build.style);
        expect(target_style.color).not.toBe(build.color);
        await expect(target.first()).toContainText('build target');
        await expect(target.first()).toHaveAttribute('aria-label', /Build target line/);
    });

    test('a divider takes no room: no card moves when the build line is drawn beside it', async ({ page }) => {
        await openBoard(page, 'kanban');
        const tops = (): Promise<number[]> => page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('[data-column-card-id]')).map(el => Math.round(el.getBoundingClientRect().top)));
        await expect(page.locator('[data-column-card-id]').first()).toBeVisible();
        const before = await tops();
        expect(before.length).toBeGreaterThan(0);
        await postSnapshot(page, 2, 0);
        await expect(page.getByTestId('board-line-build').first()).toBeVisible();
        expect(await tops()).toEqual(before);
    });

    test('a divider is not folded into the story above it, nor left as text under the file title', async ({ page }) => {
        await openBoard(page, 'kanban');
        await expect(page.getByText('--- build target ---')).toHaveCount(0);
        await expect(page.getByText('--- ship gate ---')).toHaveCount(0);
        const beta = page.locator('[data-mdast-type="heading"]').filter({ hasText: 'Beta story' }).first();
        await expect(beta).not.toContainText('build target');
    });

    test('a grouped board draws the line in every group it separates cards of, whichever group the story above it sits in', async ({ page }) => {
        await openBoard(page, 'kanban', 'board-dividers-grouped.md');
        // the doing group holds only Beta, above the line; the other group holds Alpha above it and Gamma below it
        await expect(page.getByTestId('board-divider')).toHaveCount(2);
        const groups = await groupSequences(page);
        expect(groups).toContainEqual(['Alpha', 'divider:build target', 'Gamma']);
        expect(groups).toContainEqual(['Beta', 'divider:build target']);
    });

    for (const view of ['kanban', 'document']) {
        test(`the ${view} view draws a line directly under the file title before the first card, and one after another in the same gap`, async ({ page }) => {
            await openBoard(page, view, 'board-dividers-top.md');
            await expect(page.getByTestId('board-divider')).toHaveCount(2);
            expect(await sequence(page)).toEqual(['divider:build target', 'divider:ship gate', 'Alpha', 'Beta']);
            await expect(page.getByText('--- build target ---')).toHaveCount(0);
            await expect(page.getByText('--- ship gate ---')).toHaveCount(0);
        });
    }
});
