import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { injectMultipleDocsFromFixtures, selectFolderMode } from '../helpers/inject-multi-docs';
import { activityFixtureSnapshot } from '../helpers/inject-activity';
import { sendCommand } from '../helpers/send-command';
import { clearCapturedMessages, getCapturedMessages } from '../helpers/capture-messages';

const WORKSPACE_ROOT = '/mnt/workspace/in_development';
const DEMO_TODO = 'demo/docstech/users/dev/todo.md';

/*
 * The ship line (dashed) and the build target line (a divider written in the board, or the top line drawn
 * for a board that has none) across every view that shows a board's stories in order, driven in the
 * browser against the real bundle and a synthetic snapshot shaped as the analyser posts it. Jest proves
 * where each line falls for each rule; what only a browser shows is that every card type, a grouped view,
 * a windowed group and a board opened as one file or as a folder all draw the lines between the right
 * cards, in the highlight colour, with the stroke each one promises, and that the written line can be
 * moved by pointer and by key, the move read back from the text.
 */

const NAMES = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta'];
const IDS = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta'];

// one board's entry of the snapshot's board_lines list; a board whose file has no build target line has no build_after
function boardRow(ids: string[], build_after: number | undefined, ship_after: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        doc_path: DEMO_TODO,
        story_ids: ids,
        story_titles: ids.map(id => `${id.charAt(0).toUpperCase()}${id.slice(1)}`),
        ...(build_after === undefined ? {} : { build_after }),
        ship_after,
        floor_after: ship_after,
        ...extra,
    };
}

async function postSnapshot(page: Page, board_lines: Array<Record<string, unknown>>): Promise<void> {
    const payload = { ...activityFixtureSnapshot({ sessions: [] }), coordinators: [], board_lines };
    await page.evaluate(snapshot => {
        window.dispatchEvent(new MessageEvent('message', { data: { type: 'activity', activity: snapshot } }));
    }, payload);
}

async function setCardType(page: Page, card_type: string): Promise<void> {
    await page.evaluate((type) => {
        const harness = window as unknown as { __nt_settings: { workspace: { cards: Record<string, Record<string, unknown>> } }; __nt_publishSettings: () => void };
        harness.__nt_settings.workspace.cards.allcards = { ...harness.__nt_settings.workspace.cards.allcards, cardType: type };
        harness.__nt_publishSettings();
    }, card_type);
}

async function openHarness(page: Page): Promise<void> {
    await page.goto('/playwright/harness/index.html');
    await page.waitForSelector('[data-testid="NoteRenderer"]', { state: 'attached' });
}

async function openSingleFile(page: Page, fixture: string, view: string, card_type: string): Promise<void> {
    await openHarness(page);
    await setCardType(page, card_type);
    await injectDocsFromFixture(page, fixture, `${WORKSPACE_ROOT}/${DEMO_TODO}`, { workspace_root: WORKSPACE_ROOT, relative_path: DEMO_TODO });
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await sendCommand(page, 'setViewType', { viewType: view });
}

// the host is asked for activity before the first snapshot can land, which the demand proves
async function demandSeen(page: Page): Promise<void> {
    await expect.poll(async () => (await getCapturedMessages(page)).filter(message => message.type === 'activityDemand').length).toBeGreaterThan(0);
}

/**
 * What a container holds in document order, as `lines:<kinds>` for a line group and the story's name for
 * a story card, so a test can assert that a line sits between exactly the cards it should.
 */
async function sequenceIn(scope: Locator): Promise<string[]> {
    return scope.evaluate((root, names) => {
        const found: string[] = [];
        for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-board-lines], [data-mdast-type="heading"]'))) {
            if (el.hasAttribute('data-board-lines')) { found.push(`lines:${el.getAttribute('data-board-lines')!.replace(' ', '+')}`); continue; }
            const text = (el.textContent ?? '').trimStart();
            const name = names.find(candidate => text.startsWith(`${candidate} story`));
            if (name) { found.push(name); }
        }
        return found;
    }, NAMES);
}

const TARGET = '[data-board-divider="build-target"]';
const ORDERED_IDS = IDS;

// a rule is a zero-height box with its label and two strokes, so it is drawn when its label is shown
async function expectDrawn(rule: Locator): Promise<void> {
    await expect(rule.locator('span').first()).toBeVisible();
}

// the stroke of a rule: its two pseudo-element strokes carry the line, so each is read from `::before`
async function stroke(rule: Locator, horizontal = false): Promise<{ style: string; width: string; colour: string }> {
    return rule.first().evaluate((el, is_horizontal) => {
        const css = getComputedStyle(el, '::before');
        return is_horizontal
            ? { style: css.borderLeftStyle, width: css.borderLeftWidth, colour: css.borderLeftColor }
            : { style: css.borderTopStyle, width: css.borderTopWidth, colour: css.borderTopColor };
    }, horizontal);
}

// the colour the focus ring takes, which every highlighted line is drawn in
async function highlightColour(page: Page): Promise<string> {
    return page.evaluate(() => {
        const probe = document.createElement('div');
        probe.style.borderTop = '2px solid var(--vscode-focusBorder)';
        document.body.appendChild(probe);
        const colour = getComputedStyle(probe).borderTopColor;
        probe.remove();
        return colour;
    });
}

async function openRows(page: Page, fixture: string): Promise<void> {
    await openHarness(page);
    await page.evaluate(() => {
        const harness = window as unknown as { __nt_settings: { workspace: { views: Record<string, Record<string, unknown>> } }; __nt_publishSettings?: () => void };
        harness.__nt_settings.workspace.views.line = { ...harness.__nt_settings.workspace.views.line, orientation: 'rows' };
        harness.__nt_publishSettings?.();
    });
    await injectDocsFromFixture(page, fixture, `${WORKSPACE_ROOT}/${DEMO_TODO}`, { workspace_root: WORKSPACE_ROOT, relative_path: DEMO_TODO });
    await page.waitForSelector('[data-seq]', { timeout: 5000 });
    await sendCommand(page, 'setViewType', { viewType: 'kanban' });
    await demandSeen(page);
    await expect(page.locator('[data-flip-root]')).toHaveAttribute('data-orientation', 'rows');
}

test.describe('Ship line and written build target line', () => {

    for (const card_type of ['card', 'sticky', 'agent']) {
        for (const view of ['document', 'line', 'kanban']) {
            test(`the ${view} view draws the ship line and the written build target line with the ${card_type} card type`, async ({ page }) => {
                await openSingleFile(page, 'board-lines-written-late.md', view, card_type);
                await demandSeen(page);
                await postSnapshot(page, [boardRow(ORDERED_IDS, 4, 2)]);
                if (view === 'document' && card_type !== 'card') {
                    // these card types draw a headline alone, so the document view lists no story to draw a line among
                    await expect(page.getByText('Alpha story')).toHaveCount(0);
                    await expect(page.getByTestId('board-lines')).toHaveCount(0);
                    return;
                }
                await expectDrawn(page.getByTestId('board-line-ship').first());
                await expectDrawn(page.locator(TARGET).first());
            });
        }
    }

    test('the ship line is labelled and dashed, nudged a pixel low to meet a highlighted ring, and named for what it marks', async ({ page }) => {
        await openSingleFile(page, 'board-lines-written-late.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(ORDERED_IDS, 4, 2)]);
        const ship = page.getByTestId('board-line-ship');
        await expect(ship).toHaveCount(1);
        await expect(ship).toHaveText('ready to push');
        await expect(ship).toHaveAttribute('role', 'separator');
        await expect(ship).toHaveAttribute('aria-label', /Ship line/);
        await expect(ship).toHaveAttribute('title', /Ship line/);
        await expect(ship).toHaveCSS('top', '1px');
        const dashed = await stroke(ship);
        expect(dashed).toEqual({ style: 'dashed', width: '2px', colour: await highlightColour(page) });
    });

    test('the document view draws the ship line after the second story and the written line after the fourth, with no older build line', async ({ page }) => {
        await openSingleFile(page, 'board-lines-written-late.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(ORDERED_IDS, 4, 2)]);
        await expect(page.locator('[data-board-line="build"], [data-board-line="idle"]')).toHaveCount(0);
        expect(await sequenceIn(page.locator('[data-testid^="document-"]').first())).toEqual(
            ['Alpha', 'Beta', 'lines:ship', 'Gamma', 'Delta', 'lines:divider', 'Epsilon', 'Zeta'],
        );
    });

    test('two stories sharing one id keep the ship line between the right cards', async ({ page }) => {
        await openSingleFile(page, 'board-lines-duplicate.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(['alpha', 'twin', 'twin', 'delta'], undefined, 2)]);
        await expect(page.getByTestId('board-line-ship')).toHaveCount(1);
        expect(await sequenceIn(page.locator('[data-testid^="document-"]').first())).toEqual(
            ['lines:top', 'Alpha', 'Beta', 'lines:ship', 'Gamma', 'Delta'],
        );
    });

    test('the ship line and the written line in one gap are one joined line saying both, single and in the highlight colour', async ({ page }) => {
        await openSingleFile(page, 'board-lines-written-mid.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(ORDERED_IDS, 2, 2)]);
        const joined = page.locator('[data-board-joined="ship"]');
        await expect(joined).toHaveCount(1);
        await expect(joined).toHaveText('build target & ready to push');
        await expect(joined).toHaveAttribute('data-board-divider', 'build-target');
        await expect(joined).toHaveAttribute('aria-label', /Build target line.*Ship line/);
        await expect(page.getByTestId('board-line-ship')).toHaveCount(0);
        expect(await stroke(joined)).toEqual({ style: 'solid', width: '2px', colour: await highlightColour(page) });
        expect(await sequenceIn(page.locator('[data-testid^="document-"]').first())).toEqual(['Alpha', 'Beta', 'lines:ship+divider', 'Gamma', 'Delta', 'Epsilon', 'Zeta']);
    });

    test('the joined line parts into the ship line and the build target line when the ship line moves up a story', async ({ page }) => {
        await openSingleFile(page, 'board-lines-written-mid.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(ORDERED_IDS, 2, 2)]);
        await expect(page.locator('[data-board-joined="ship"]')).toHaveCount(1);
        await postSnapshot(page, [boardRow(ORDERED_IDS, 2, 1)]);
        await expect(page.locator('[data-board-joined]')).toHaveCount(0);
        await expect(page.getByTestId('board-line-ship')).toHaveCount(1);
        await expect(page.locator(TARGET)).toHaveText('build target');
        expect(await sequenceIn(page.locator('[data-testid^="document-"]').first())).toEqual(['Alpha', 'lines:ship', 'Beta', 'lines:divider', 'Gamma', 'Delta', 'Epsilon', 'Zeta']);
    });

    test('a written line takes the stroke it is written in, the build target line in the highlight colour and a plain divider in grey, labels on no background', async ({ page }) => {
        await openSingleFile(page, 'board-lines-strokes.md', 'document', 'card');
        const highlight = await highlightColour(page);
        const targets = page.locator(TARGET);
        await expect(targets).toHaveCount(3);
        expect(await stroke(targets.nth(0))).toEqual({ style: 'solid', width: '2px', colour: highlight });
        expect(await stroke(targets.nth(1))).toEqual({ style: 'double', width: '3px', colour: highlight });
        expect(await stroke(targets.nth(2))).toEqual({ style: 'dashed', width: '2px', colour: highlight });
        const plain = page.locator('[data-board-divider="label"]');
        await expect(plain).toHaveCount(1);
        const grey = await stroke(plain);
        expect(grey.style).toBe('solid');
        expect(grey.width).toBe('1px');
        expect(grey.colour).not.toBe(highlight);
        for (const rule of [targets.nth(0), targets.nth(1), targets.nth(2), plain]) {
            await expect(rule.locator('span').first()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        }
        await expect(targets.first()).toHaveAttribute('aria-label', /Build target line/);
        await expect(plain).toHaveAttribute('aria-label', 'Divider: ship gate');
    });

    test('the batch line is drawn in the highlight colour and named for what it marks, apart from the build target line', async ({ page }) => {
        await openSingleFile(page, 'board-lines-strokes.md', 'document', 'card');
        const batch = page.locator('[data-board-divider="batch"]');
        await expect(batch).toHaveCount(1);
        await expect(batch).toHaveText('batch');
        await expect(batch).toHaveAttribute('aria-label', /Batch line/);
        expect((await stroke(batch)).colour).toBe(await highlightColour(page));
        await expect(page.locator('[data-board-divider="build-target"][aria-label*="Batch"]')).toHaveCount(0);
    });

    test('each group of a grouped view draws the ship line and the written line between its own cards, first or last when its cards sit wholly on one side', async ({ page }) => {
        await openSingleFile(page, 'board-lines-written-late.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(ORDERED_IDS, 4, 2)]);
        await expectDrawn(page.locator(TARGET).first());
        const group = (name: string): Locator => page.locator(`[data-flip-column-id="${name}"]`);
        // doing holds alpha and beta, both above both lines
        expect(await sequenceIn(group('doing'))).toEqual(['Alpha', 'Beta', 'lines:ship+divider']);
        // testing holds delta: below the ship line, above the written line
        expect(await sequenceIn(group('testing'))).toEqual(['lines:ship', 'Delta', 'lines:divider']);
    });

    test('the lines leave when the board leaves the list, apart from the written line, which needs no board', async ({ page }) => {
        await openSingleFile(page, 'board-lines-written-late.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(ORDERED_IDS, 4, 2)]);
        await expectDrawn(page.getByTestId('board-line-ship').first());
        await postSnapshot(page, []);
        await expect(page.getByTestId('board-line-ship')).toHaveCount(0);
        await expectDrawn(page.locator(TARGET).first());
        await expect(page.locator(`${TARGET}[tabindex]`)).toHaveCount(0);
    });

    test('a board the host does not list draws no ship line and no top line', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [{ ...boardRow(IDS, undefined, 2), doc_path: 'other/docstech/users/dev/todo.md' }]);
        await expect(page.getByTestId('board-lines')).toHaveCount(0);
    });

    test('a stacked-row board stands the ship line and the written line on their side between its cards, dashed and solid, without displacing them', async ({ page }) => {
        await openRows(page, 'board-lines-written-late.md');
        const measure = async (): Promise<{ alpha: DOMRect; beta: DOMRect; delta: DOMRect }> => page.evaluate(() => {
            const rect = (name: string): DOMRect => {
                const heading = Array.from(document.querySelectorAll<HTMLElement>('[data-mdast-type="heading"]'))
                    .find(el => (el.textContent ?? '').trimStart().startsWith(`${name} story`))!;
                return heading.getBoundingClientRect();
            };
            return { alpha: rect('Alpha'), beta: rect('Beta'), delta: rect('Delta') };
        });
        const before = await measure();
        // ship line after Alpha (between Alpha and Beta in doing), written line after Delta (the end of testing)
        await postSnapshot(page, [boardRow(IDS, 4, 1)]);
        const doing = page.locator('[data-flip-column-id="doing"]');
        const testing = page.locator('[data-flip-column-id="testing"]');
        const ship = doing.getByTestId('board-line-ship');
        const target = testing.locator(TARGET);
        await expectDrawn(target);
        await expectDrawn(ship);
        expect(await stroke(target, true)).toEqual({ style: 'solid', width: '2px', colour: await highlightColour(page) });
        expect(await stroke(ship, true)).toEqual({ style: 'dashed', width: '2px', colour: await highlightColour(page) });
        await expect(ship).toHaveCSS('left', '1px');
        const after = await measure();
        const target_box = (await target.boundingBox())!;
        const ship_box = (await ship.boundingBox())!;
        // vertical strokes
        expect(target_box.height).toBeGreaterThan(target_box.width * 4);
        expect(ship_box.height).toBeGreaterThan(ship_box.width * 4);
        // the ship line stands between Alpha and Beta, in the same row as both
        expect(Math.abs(after.alpha.top - after.beta.top)).toBeLessThan(2);
        expect(ship_box.x).toBeGreaterThanOrEqual(after.alpha.right - 1);
        expect(ship_box.x + ship_box.width).toBeLessThanOrEqual(after.beta.left + 1);
        expect(ship_box.y).toBeLessThanOrEqual(after.alpha.top + 1);
        expect(ship_box.y + ship_box.height).toBeGreaterThanOrEqual(after.alpha.bottom - 1);
        // the written line stands beside Delta, the card it follows, over the height of its row
        expect(target_box.x).toBeGreaterThanOrEqual(after.delta.right - 1);
        expect(target_box.y).toBeLessThanOrEqual(after.delta.top + 1);
        expect(target_box.y + target_box.height).toBeGreaterThanOrEqual(after.delta.bottom - 1);
        // no card moves, in either direction, by the lines arriving
        for (const name of ['alpha', 'beta', 'delta'] as const) {
            expect(Math.abs(after[name].top - before[name].top)).toBeLessThan(0.5);
            expect(Math.abs(after[name].left - before[name].left)).toBeLessThan(0.5);
        }
    });

    test('a windowed group draws the ship line and the top line over its row edges without remounting every card', async ({ page }) => {
        const ids = Array.from({ length: 40 }, (_, i) => `long-${String(i + 1).padStart(2, '0')}`);
        await openSingleFile(page, 'board-lines-long.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(ids, undefined, 3)]);
        await expect(page.getByTestId('board-line-ship')).toHaveCount(1);
        await expect(page.locator('[data-board-top="true"]')).toHaveCount(1);
        const mounted = await page.locator('[data-column-card-id]').count();
        expect(mounted).toBeLessThan(40);
        const ship_box = (await page.getByTestId('board-line-ship').boundingBox())!;
        const third = (await page.locator('[data-column-card-id]').nth(2).boundingBox())!;
        const fourth = (await page.locator('[data-column-card-id]').nth(3).boundingBox())!;
        // between the third and fourth cards
        expect(ship_box.y).toBeGreaterThan(third.y + third.height - 2);
        expect(ship_box.y).toBeLessThan(fourth.y + 2);
    });

    test('a board opened as a folder draws the ship line and the written line too, in the document and kanban views', async ({ page }) => {
        await openHarness(page);
        await injectMultipleDocsFromFixtures(page, [{ fixture: 'coordinator-todo.md', doc_path: `${WORKSPACE_ROOT}/${DEMO_TODO}`, relative_path: DEMO_TODO }], { workspace_root: WORKSPACE_ROOT });
        await selectFolderMode(page);
        await page.waitForSelector('[data-folder-mode="true"]');
        for (const view of ['document', 'kanban']) {
            await sendCommand(page, 'setViewType', { viewType: view });
            await demandSeen(page);
            await postSnapshot(page, [boardRow(['alpha', 'beta', 'gamma'], undefined, 1)]);
            await expectDrawn(page.getByTestId('board-line-ship').first());
        }
    });

    test('a written divider after a story with #### sections is drawn between the cards and inside none of them', async ({ page }) => {
        await openSingleFile(page, 'board-lines-sections.md', 'document', 'card');
        expect(await sequenceIn(page.locator('[data-testid^="document-"]').first())).toEqual(['Alpha', 'lines:divider', 'Beta']);
        await expect(page.getByText('--- build target ---')).toHaveCount(0);
        const nested = await page.evaluate(() => Array.from(document.querySelectorAll('[data-board-lines]')).filter(line => {
            let up = line.parentElement;
            while (up) {
                if (up.getAttribute('data-mdast-type') === 'heading' && /^(Alpha|Beta) story/.test((up.textContent ?? '').trimStart())) { return true; }
                up = up.parentElement;
            }
            return false;
        }).length);
        expect(nested).toBe(0);
        await sendCommand(page, 'setViewType', { viewType: 'kanban' });
        await expectDrawn(page.locator(TARGET).first());
        await expect(page.locator(`[data-column-card-id] ${TARGET}`)).toHaveCount(0);
    });
});

// the title and first card boxes of a group, and every line drawn before that card
async function topGap(group: Locator, horizontal: boolean): Promise<{ title: DOMRect; card: DOMRect; lines: DOMRect[] }> {
    return group.evaluate((root, is_horizontal) => {
        const box = (el: Element | null): DOMRect => el!.getBoundingClientRect();
        const heading = root.querySelector('[role="columnheader"]');
        const card = root.querySelector('[data-column-card-id]');
        const lines = Array.from(root.querySelectorAll('[data-board-line], [data-board-divider]')).filter(line => {
            const rule = box(line);
            const first = box(card);
            return is_horizontal ? rule.right <= first.left + 1 : rule.bottom <= first.top + 1;
        }).map(line => box(line));
        return { title: box(heading), card: box(card), lines };
    }, horizontal);
}

function expectInGap(gap: { title: DOMRect; card: DOMRect; lines: DOMRect[] }, count: number, horizontal: boolean): void {
    expect(gap.lines).toHaveLength(count);
    for (const line of gap.lines) {
        if (horizontal) {
            expect(line.left).toBeGreaterThan(gap.title.right);
            expect(line.right).toBeLessThan(gap.card.left);
        } else {
            expect(line.top).toBeGreaterThan(gap.title.bottom);
            expect(line.bottom).toBeLessThan(gap.card.top);
        }
    }
}

test.describe('The top build target line of a board whose file has none', () => {

    test('is drawn first in each group, solid and in the highlight colour, named for a missing target, and moves no card', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, []);
        const doing = page.locator('[data-flip-column-id="doing"]');
        const testing = page.locator('[data-flip-column-id="testing"]');
        const before = { doing: await topGap(doing, false), testing: await topGap(testing, false) };
        expect(before.doing.lines).toHaveLength(0);
        await postSnapshot(page, [boardRow(IDS, undefined, 0)]);
        const top = page.locator('[data-board-top="true"]');
        await expectDrawn(top.first());
        await expect(top.first()).toHaveText('build target');
        await expect(top.first()).toHaveAttribute('aria-label', /no build target is set/);
        expect(await stroke(top)).toEqual({ style: 'solid', width: '2px', colour: await highlightColour(page) });
        expect(await sequenceIn(doing)).toEqual(['lines:top', 'Alpha', 'Beta']);
        expect(await sequenceIn(testing)).toEqual(['lines:top', 'Delta']);
        const after = { doing: await topGap(doing, false), testing: await topGap(testing, false) };
        expectInGap(after.doing, 1, false);
        expectInGap(after.testing, 1, false);
        expect(Math.abs(after.doing.card.top - before.doing.card.top)).toBeLessThan(0.5);
        expect(Math.abs(after.testing.card.top - before.testing.card.top)).toBeLessThan(0.5);
    });

    test('joins the ship line in a group whose cards all sit below it, and the pair moves no card', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, []);
        const doing = page.locator('[data-flip-column-id="doing"]');
        const testing = page.locator('[data-flip-column-id="testing"]');
        const before = { doing: await topGap(doing, false), testing: await topGap(testing, false) };
        await postSnapshot(page, [boardRow(IDS, undefined, 1)]);
        await expectDrawn(page.locator('[data-board-joined="ship"]').first());
        await expect(page.locator('[data-board-joined="ship"]').first()).toHaveText('build target & ready to push');
        expect(await sequenceIn(doing)).toEqual(['lines:top', 'Alpha', 'lines:ship', 'Beta']);
        expect(await sequenceIn(testing)).toEqual(['lines:ship+top', 'Delta']);
        const after = { doing: await topGap(doing, false), testing: await topGap(testing, false) };
        expectInGap(after.testing, 1, false);
        expect(Math.abs(after.doing.card.top - before.doing.card.top)).toBeLessThan(0.5);
        expect(Math.abs(after.testing.card.top - before.testing.card.top)).toBeLessThan(0.5);
    });

    test('in a windowed group sits in the gap above the first card and moves nothing', async ({ page }) => {
        const ids = Array.from({ length: 40 }, (_, i) => `long-${String(i + 1).padStart(2, '0')}`);
        await openSingleFile(page, 'board-lines-long.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, []);
        const group = page.locator('[data-column-group]').first();
        const before = await topGap(group, false);
        await postSnapshot(page, [boardRow(ids, undefined, 0)]);
        await expect(page.locator('[data-board-top="true"]')).toHaveCount(1);
        expect(await page.locator('[data-column-card-id]').count()).toBeLessThan(40);
        const after = await topGap(group, false);
        expectInGap(after, 1, false);
        expect(Math.abs(after.card.top - before.card.top)).toBeLessThan(0.5);
    });

    test('in a stacked-row board sits beside the first card, on its side, without moving the card', async ({ page }) => {
        await openRows(page, 'board-lines.md');
        const doing = page.locator('[data-flip-column-id="doing"]');
        const testing = page.locator('[data-flip-column-id="testing"]');
        await postSnapshot(page, []);
        const before = { doing: await topGap(doing, true), testing: await topGap(testing, true) };
        await postSnapshot(page, [boardRow(IDS, undefined, 0)]);
        await expectDrawn(page.locator('[data-board-top="true"]').first());
        const after = { doing: await topGap(doing, true), testing: await topGap(testing, true) };
        expectInGap(after.doing, 1, true);
        expectInGap(after.testing, 1, true);
        for (const line of [...after.doing.lines, ...after.testing.lines]) { expect(line.height).toBeGreaterThan(line.width * 4); }
        for (const name of ['doing', 'testing'] as const) {
            expect(Math.abs(after[name].card.left - before[name].card.left)).toBeLessThan(0.5);
            expect(Math.abs(after[name].card.top - before[name].card.top)).toBeLessThan(0.5);
        }
    });

    test('in the document view sits between the board title and its first story without moving it', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, []);
        const read = async (): Promise<{ title_bottom: number; card_top: number; lines: Array<[number, number]> }> => page.evaluate(() => {
            const first = Array.from(document.querySelectorAll<HTMLElement>('[data-mdast-type="heading"]')).find(el => (el.textContent ?? '').trimStart().startsWith('Alpha story'))!;
            const title = Array.from(document.querySelectorAll<HTMLElement>('*')).find(el => el.children.length === 0 && (el.textContent ?? '').trim() === 'Todo')!;
            const lines = Array.from(document.querySelectorAll('[data-board-divider]')).map((line): [number, number] => [line.getBoundingClientRect().top, line.getBoundingClientRect().bottom]);
            return { title_bottom: title.getBoundingClientRect().bottom, card_top: first.closest('[data-seq]')!.getBoundingClientRect().top, lines };
        });
        const before = await read();
        await postSnapshot(page, [boardRow(IDS, undefined, 0)]);
        await expect(page.locator('[data-board-top="true"]')).toHaveCount(1);
        const alone = await read();
        expect(alone.lines).toHaveLength(1);
        expect(alone.lines[0][0]).toBeGreaterThan(alone.title_bottom);
        expect(alone.lines[0][1]).toBeLessThan(alone.card_top);
        expect(Math.abs(alone.card_top - before.card_top)).toBeLessThan(0.5);
    });

    test('is drawn but cannot be moved when the cards are sorted away from file order, and never once the file has a line', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(IDS, undefined, 0)]);
        await expect(page.locator('[data-board-top="true"]')).toHaveCount(1);
        await expect(page.locator('[data-board-top="true"][tabindex="0"]')).toHaveCount(1);
        // the board lists its stories in another order than the view shows them, so position says nothing
        await postSnapshot(page, [boardRow([...IDS].reverse(), undefined, 0)]);
        await expect(page.locator('[data-board-top="true"]')).toHaveCount(1);
        await expect(page.locator('[data-board-top="true"][tabindex]')).toHaveCount(0);
        // a board whose file holds a line draws the top line no more
        await postSnapshot(page, [boardRow(IDS, 2, 0)]);
        await expect(page.locator('[data-board-top="true"]')).toHaveCount(0);
    });

    test('is written into the file at the first story the keyboard picks: the move sends an insert naming that story', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(IDS, undefined, 0)]);
        const top = page.locator('[data-board-top="true"]');
        await top.focus();
        await clearCapturedMessages(page);
        await page.keyboard.press('ArrowDown');
        await expect(top).toHaveAttribute('aria-valuetext', 'Move the build target line to include Alpha in the next build?');
        await page.keyboard.press('Enter');
        const modal = page.getByTestId('confirm-modal');
        await expect(modal).toContainText('Move the build target line to include Alpha in the next build?');
        expect((await getCapturedMessages(page)).filter(message => message.type === 'boardLineMove')).toHaveLength(0);
        await page.getByTestId('confirm-modal-ok').click();
        expect((await getCapturedMessages(page)).filter(message => message.type === 'boardLineMove')).toEqual([
            expect.objectContaining({ doc_path: DEMO_TODO, after: 1, after_id: 'alpha', insert: true }),
        ]);
    });
});

/*
 * The written build target line is draggable: a pointer drag or the arrow keys pick a gap between stories,
 * a modal names the story the line will include, and only a confirmed move is sent to the host, which
 * moves the line's own text (its edit is proved in the extension's Jest and on a real host in
 * board-lines-real-host.spec.ts).
 */
test.describe('Moving the written build target line', () => {

    // the pointer over a line's label; the grab band lies over the label, so the pointer is placed by coordinates
    async function hoverLabel(page: Page, line: Locator): Promise<void> {
        const box = (await line.locator('span').first().boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    }

    async function moves(page: Page): Promise<Array<Record<string, unknown>>> {
        return (await getCapturedMessages(page)).filter(message => message.type === 'boardLineMove');
    }

    // a pointer drag along an axis, in steps, so the line sees the moves between where it starts and where it lands
    async function dragLine(page: Page, line: Locator, to: { x: number; y: number }): Promise<void> {
        const box = (await line.boundingBox())!;
        const from = { x: box.x + box.width / 2, y: box.y + Math.max(box.height / 2, 1) };
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        for (let step = 1; step <= 8; step += 1) {
            await page.mouse.move(from.x + ((to.x - from.x) * step) / 8, from.y + ((to.y - from.y) * step) / 8);
        }
        await page.mouse.up();
    }

    // the card boxes of a group, in order
    async function cardBoxes(group: Locator): Promise<Array<{ x: number; y: number; width: number; height: number }>> {
        const count = await group.locator('[data-column-card-id]').count();
        const boxes = [];
        for (let i = 0; i < count; i += 1) { boxes.push((await group.locator('[data-column-card-id]').nth(i).boundingBox())!); }
        return boxes;
    }

    // the kanban of a board whose file writes the line after Alpha, the doing group holding Alpha, the line and Beta
    async function openKanban(page: Page, rows = false): Promise<{ doing: Locator; testing: Locator }> {
        if (rows) { await openRows(page, 'board-lines-written.md'); }
        else { await openSingleFile(page, 'board-lines-written.md', 'kanban', 'card'); }
        await demandSeen(page);
        await expect(page.locator('[data-column-card-id]').nth(3)).toBeVisible();
        return { doing: page.locator('[data-flip-column-id="doing"]'), testing: page.locator('[data-flip-column-id="testing"]') };
    }

    test('no card moves when the lines are drawn in the gaps between stories, in columns, in rows and in a windowed group', async ({ page }) => {
        for (const rows of [false, true]) {
            await openKanban(page, rows);
            await postSnapshot(page, []);
            const measure = async (): Promise<Array<{ x: number; y: number; width: number; height: number }>> => cardBoxes(page.locator('body'));
            const before = await measure();
            expect(before.length).toBeGreaterThan(3);
            await postSnapshot(page, [boardRow(IDS, 1, 1)]);
            await expectDrawn(page.locator('[data-board-joined="ship"]').first());
            const joined = await measure();
            await postSnapshot(page, [boardRow(IDS, 1, 0)]);
            await expectDrawn(page.locator(TARGET).first());
            const alone = await measure();
            for (const after of [joined, alone]) {
                expect(after).toHaveLength(before.length);
                after.forEach((box, i) => {
                    expect(Math.abs(box.x - before[i].x)).toBeLessThan(0.5);
                    expect(Math.abs(box.y - before[i].y)).toBeLessThan(0.5);
                    expect(Math.abs(box.height - before[i].height)).toBeLessThan(0.5);
                    expect(Math.abs(box.width - before[i].width)).toBeLessThan(0.5);
                });
            }
        }
        const ids = Array.from({ length: 40 }, (_, i) => `long-${String(i + 1).padStart(2, '0')}`);
        await openSingleFile(page, 'board-lines-long.md', 'kanban', 'card');
        await demandSeen(page);
        await expect(page.locator('[data-column-card-id]').nth(3)).toBeVisible();
        await postSnapshot(page, []);
        const windowed = async (): Promise<number[]> => (await cardBoxes(page.locator('body'))).map(box => box.y);
        const plain = await windowed();
        await postSnapshot(page, [boardRow(ids, undefined, 2)]);
        await expect(page.getByTestId('board-line-ship')).toHaveCount(1);
        const lined = await windowed();
        expect(lined).toHaveLength(plain.length);
        lined.forEach((y, i) => expect(Math.abs(y - plain[i])).toBeLessThan(0.5));
    });

    test('a middle line sits in the gap between its two cards, centred in it, whichever the orientation', async ({ page }) => {
        for (const rows of [false, true]) {
            const { doing } = await openKanban(page, rows);
            await postSnapshot(page, [boardRow(IDS, 1, 0)]);
            const line = doing.locator(TARGET);
            await expectDrawn(line);
            const [alpha, beta] = await cardBoxes(doing);
            const box = (await line.boundingBox())!;
            if (rows) {
                expect(box.x).toBeGreaterThan(alpha.x + alpha.width);
                expect(box.x + box.width).toBeLessThan(beta.x);
            } else {
                expect(box.y).toBeGreaterThan(alpha.y + alpha.height);
                expect(box.y + box.height).toBeLessThan(beta.y);
            }
        }
    });

    test('a pointer drag takes the line to another gap, and nothing is sent until a modal naming the story is confirmed', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        const line = doing.locator(TARGET);
        await expectDrawn(line);
        await clearCapturedMessages(page);
        const [, beta] = await cardBoxes(doing);
        await dragLine(page, line, { x: beta.x + beta.width / 2, y: beta.y + beta.height + 12 });
        const modal = page.getByTestId('confirm-modal');
        await expect(modal).toBeVisible();
        await expect(modal).toContainText('Move the build target line');
        await expect(modal).toContainText('Move the build target line to include Beta in the next build?');
        await expect(modal).not.toContainText('will be built');
        expect(await moves(page)).toHaveLength(0);
        await page.getByTestId('confirm-modal-ok').click();
        await expect(modal).not.toBeVisible();
        expect(await moves(page)).toEqual([expect.objectContaining({ type: 'boardLineMove', doc_path: DEMO_TODO, after: 2, after_id: 'beta' })]);
        expect((await moves(page))[0]).not.toHaveProperty('insert');
    });

    test('the move shows on the one spinner at the top until the line is drawn in its new place, and draws nothing beside the line or after it', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        const line = doing.locator(TARGET);
        await line.focus();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await page.getByTestId('confirm-modal-ok').click();
        // the only spinner is the one in the breadcrumb, and the line itself says only that it is moving
        await expect(line).toHaveAttribute('aria-valuetext', 'Moving the build target line');
        await expect(page.getByTestId('pending-work-spinner')).toHaveCount(1);
        await expect(page.getByTestId('board-line-moving')).toHaveCount(0);
        await expect(page.getByTestId('board-line-notice')).toHaveCount(0);
        // the host writes the line after Beta and the board's next snapshot reports it
        await injectDocsFromFixture(page, 'board-lines-written-mid.md', `${WORKSPACE_ROOT}/${DEMO_TODO}`, { workspace_root: WORKSPACE_ROOT, relative_path: DEMO_TODO });
        await expect(line).not.toHaveAttribute('aria-valuetext');
        await expect(page.getByTestId('pending-work-spinner')).toHaveCount(0);
        await expect(page.getByTestId('board-line-notice')).toHaveCount(0);
        await expect(page.getByRole('status').filter({ hasText: 'moved' })).toHaveCount(0);
    });

    test('the line can be dragged again the moment it is drawn in its new place, before the host\'s next snapshot', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        await expect(doing.locator(TARGET)).toHaveAttribute('tabindex', '0');
        await doing.locator(TARGET).focus();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await page.getByTestId('confirm-modal-ok').click();
        // the file shows the line after Beta; the snapshot still says after Alpha
        await injectDocsFromFixture(page, 'board-lines-written-mid.md', `${WORKSPACE_ROOT}/${DEMO_TODO}`, { workspace_root: WORKSPACE_ROOT, relative_path: DEMO_TODO });
        const moved = doing.locator(TARGET);
        await expect(moved).toHaveAttribute('tabindex', '0');
        await expect(moved).toHaveAttribute('aria-valuenow', '2');
        await expect(page.locator(`${TARGET}:not([tabindex])`)).toHaveCount(0);
    });

    test('cancelling the modal sends nothing, and a ghost line shows where the drop would go while dragging', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        const line = doing.locator(TARGET);
        await clearCapturedMessages(page);
        const [, beta] = await cardBoxes(doing);
        const box = (await line.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + 1);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2, beta.y + beta.height + 12, { steps: 6 });
        const ghost = page.getByTestId('board-line-ghost');
        await expect(ghost).toBeVisible();
        const ghost_box = (await ghost.boundingBox())!;
        expect(ghost_box.y).toBeGreaterThan(beta.y + beta.height);
        await page.mouse.up();
        await expect(page.getByTestId('confirm-modal')).toBeVisible();
        await page.getByTestId('confirm-modal-cancel').click();
        await expect(page.getByTestId('confirm-modal')).not.toBeVisible();
        await expect(ghost).toHaveCount(0);
        expect(await moves(page)).toHaveLength(0);
    });

    test('the line cannot be dragged above a story in flight: a drop above it lands directly under it', async ({ page }) => {
        await openSingleFile(page, 'board-lines-written-mid.md', 'kanban', 'card');
        await demandSeen(page);
        await expect(page.locator('[data-column-card-id]').nth(3)).toBeVisible();
        const doing = page.locator('[data-flip-column-id="doing"]');
        await postSnapshot(page, [boardRow(IDS, 2, 0, { floor_after: 1 })]);
        const line = doing.locator(TARGET);
        await expect(line).toHaveAttribute('tabindex', '0');
        await clearCapturedMessages(page);
        const [alpha] = await cardBoxes(doing);
        await dragLine(page, line, { x: alpha.x + alpha.width / 2, y: alpha.y - 6 });
        await expect(page.getByTestId('confirm-modal')).toBeVisible();
        await page.getByTestId('confirm-modal-ok').click();
        expect(await moves(page)).toEqual([expect.objectContaining({ after: 1, after_id: 'alpha' })]);
    });

    test('the keyboard moves the line to the same outcome: arrows pick a gap, Enter asks, Escape drops it', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        const line = doing.locator(TARGET);
        await expect(line).toHaveAttribute('tabindex', '0');
        await line.focus();
        await clearCapturedMessages(page);
        await page.keyboard.press('ArrowDown');
        await expect(line).toHaveAttribute('aria-valuetext', 'Move the build target line to include Beta in the next build?');
        await page.keyboard.press('Escape');
        await expect(line).not.toHaveAttribute('aria-valuetext');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(page.getByTestId('confirm-modal')).toBeVisible();
        await page.getByTestId('confirm-modal-ok').click();
        expect(await moves(page)).toEqual([expect.objectContaining({ doc_path: DEMO_TODO, after: 2, after_id: 'beta' })]);
    });

    test('the joined line is moved as the build target line alone, and the ship line stays', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 1)]);
        const line = doing.locator('[data-board-joined="ship"]');
        await expect(line).toHaveText('build target & ready to push');
        await line.focus();
        await clearCapturedMessages(page);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(page.getByTestId('confirm-modal')).toContainText('Move the build target line to include Beta in the next build?');
        await page.getByTestId('confirm-modal-ok').click();
        expect(await moves(page)).toEqual([expect.objectContaining({ after: 2 })]);
    });

    test('a stacked-row board drags the line along the row, and no card moves', async ({ page }) => {
        const { doing } = await openKanban(page, true);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        const line = doing.locator(TARGET);
        await expectDrawn(line);
        await clearCapturedMessages(page);
        const [, beta] = await cardBoxes(doing);
        await dragLine(page, line, { x: beta.x + beta.width + 6, y: beta.y + beta.height / 2 });
        await expect(page.getByTestId('confirm-modal')).toContainText('Move the build target line to include Beta in the next build?');
        await page.getByTestId('confirm-modal-ok').click();
        expect(await moves(page)).toEqual([expect.objectContaining({ after: 2 })]);
    });

    test('a refused or failed move is reported under Warnings, the tab flashes, and nothing is told beside the line', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        const line = doing.locator(TARGET);
        await expectDrawn(line);
        const tab = page.getByTestId('breadcrumb-collision-alert');
        await expect(tab).toHaveCount(0);
        const answer = async (code: string): Promise<void> => {
            await line.focus();
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('Enter');
            await page.getByTestId('confirm-modal-ok').click();
            await expect(line).toHaveAttribute('aria-valuetext', 'Moving the build target line');
            await page.evaluate(([path, result]) => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'boardLineResult', doc_path: path, code: result, ok: false } })); }, [DEMO_TODO, code]);
            await expect(line).not.toHaveAttribute('aria-valuetext');
            await expect(page.getByTestId('pending-work-spinner')).toHaveCount(0);
        };
        await answer('above_floor');
        await expect(tab).toBeVisible();
        await expect(tab).toHaveAttribute('data-flashing', 'true');
        await expect(tab).not.toHaveAttribute('data-flashing', 'true', { timeout: 5000 });
        await tab.click();
        const failed = page.getByTestId('failed-moves-drawer-item');
        await expect(failed).toHaveCount(1);
        await expect(failed).toContainText(DEMO_TODO);
        await expect(failed).toContainText('cannot go above the ship line or a story in flight');
        await answer('write_failed');
        await expect(tab).toHaveAttribute('data-flashing', 'true');
        await expect(failed).toHaveCount(1);
        await expect(failed).toContainText('could not be moved');
        await expect(page.getByTestId('board-line-notice')).toHaveCount(0);
        await expect(page.getByTestId('board-line-moving')).toHaveCount(0);
    });

    test('hovering the movable line thickens it to the group gap\'s 8px band in the focus colour, in columns and in rows, and a line that cannot move stays thin', async ({ page }) => {
        test.setTimeout(90_000);
        let focus = '';
        for (const rows of [false, true]) {
            const { doing } = await openKanban(page, rows);
            focus = await highlightColour(page);
            await postSnapshot(page, [boardRow(IDS, 1, 0)]);
            const line = doing.locator(TARGET);
            await expectDrawn(line);
            await page.mouse.move(0, 0);
            const thin = await stroke(line, rows);
            expect(thin.width).toBe('2px');
            await hoverLabel(page, line);
            await expect.poll(async () => (await stroke(line, rows)).width).toBe('8px');
            expect((await stroke(line, rows)).colour).toBe(focus);
            await page.mouse.move(0, 0);
            await expect.poll(async () => (await stroke(line, rows)).width).toBe('2px');
        }
        // for a board the host does not list the written line is drawn but cannot be moved, and does not thicken
        await openKanban(page);
        await postSnapshot(page, []);
        const fixed = page.locator(TARGET).first();
        await expectDrawn(fixed);
        await expect(fixed).not.toHaveAttribute('tabindex', '0');
        await hoverLabel(page, fixed);
        expect((await stroke(fixed)).width).toBe('2px');
    });

    test('no board line\'s text can be selected, and a press on the label drags the line without selecting any', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 1)]);
        const lines = page.locator('[data-board-divider], [data-board-line]');
        await expect(lines.first().locator('span').first()).toBeVisible();
        for (let i = 0; i < await lines.count(); i += 1) {
            expect(await lines.nth(i).evaluate(el => getComputedStyle(el).userSelect)).toBe('none');
            expect(await lines.nth(i).locator('span').first().evaluate(el => getComputedStyle(el).userSelect)).toBe('none');
        }
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        const line = doing.locator(TARGET);
        await expectDrawn(line);
        await clearCapturedMessages(page);
        const label = (await line.locator('span').first().boundingBox())!;
        const [, beta] = await cardBoxes(doing);
        await page.mouse.move(label.x + label.width / 2, label.y + label.height / 2);
        await page.mouse.down();
        await page.mouse.move(label.x + label.width / 2, beta.y + beta.height + 12, { steps: 8 });
        await page.mouse.up();
        await expect(page.getByTestId('confirm-modal')).toContainText('Move the build target line to include Beta in the next build?');
        expect(await page.evaluate(() => String(window.getSelection()))).toBe('');
        await page.getByTestId('confirm-modal-cancel').click();
        expect(await moves(page)).toHaveLength(0);
    });
});
