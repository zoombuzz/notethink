import { test, expect, type Locator, type Page } from '@playwright/test';
import { injectDocsFromFixture } from '../helpers/inject-docs';
import { injectMultipleDocsFromFixtures, selectFolderMode } from '../helpers/inject-multi-docs';
import { activityFixtureSnapshot } from '../helpers/inject-activity';
import { sendCommand } from '../helpers/send-command';
import { clearCapturedMessages, getCapturedMessages } from '../helpers/capture-messages';

const WORKSPACE_ROOT = '/mnt/workspace/in_development';
const DEMO_TODO = 'demo/docstech/users/dev/todo.md';

/*
 * The build line (solid) and the ship line (dashed) across every view that shows a board's stories in
 * order, driven in the browser against the real bundle and a synthetic snapshot shaped as the analyser
 * posts it. Jest proves where each line falls for each rule; what only a browser shows is that every
 * card type, a grouped view, a windowed group and a board opened as one file or as a folder all draw the
 * lines between the right cards, in the highlight colour, with the stroke each one promises.
 */

const NAMES = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta'];
const IDS = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta'];

// one board's entry of the snapshot's board_lines list; every story is unsent unless the states say otherwise
function boardRow(ids: string[], build_after: number, ship_after: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        doc_path: DEMO_TODO,
        story_ids: ids,
        story_titles: ids.map(id => `${id.charAt(0).toUpperCase()}${id.slice(1)}`),
        story_states: ids.map((_, index) => (index < ship_after ? 'built' : 'unsent')),
        build_after,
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

test.describe('Build and ship lines', () => {

    for (const card_type of ['card', 'sticky', 'agent']) {
        for (const view of ['document', 'line', 'kanban']) {
            test(`the ${view} view draws both lines with the ${card_type} card type`, async ({ page }) => {
                await openSingleFile(page, 'board-lines.md', view, card_type);
                await demandSeen(page);
                await postSnapshot(page, [boardRow(IDS, 4, 2)]);
                if (view === 'document' && card_type !== 'card') {
                    // these card types draw a headline alone, so the document view lists no story to draw a line among
                    await expect(page.getByText('Alpha story')).toHaveCount(0);
                    await expect(page.getByTestId('board-lines')).toHaveCount(0);
                    return;
                }
                await expect(page.getByTestId('board-line-build').first()).toBeVisible();
                await expect(page.getByTestId('board-line-ship').first()).toBeVisible();
            });
        }
    }

    test('the ship line sits a pixel low and the build line a pixel high, so each meets a highlighted ring cleanly', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(IDS, 4, 2)]);
        await expect(page.getByTestId('board-line-build').first()).toBeVisible();
        const offset = (kind: string): Promise<string> => page.getByTestId(`board-line-${kind}`).first().evaluate(el => getComputedStyle(el).top);
        expect(await offset('ship')).toBe('1px');
        expect(await offset('build')).toBe('-1px');
    });

    test('the document view draws the ship line after the second story and the build line after the fourth', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(IDS, 4, 2)]);
        await expect(page.getByTestId('board-line-build')).toHaveCount(1);
        expect(await sequenceIn(page.locator('[data-testid^="document-"]').first())).toEqual(
            ['Alpha', 'Beta', 'lines:ship', 'Gamma', 'Delta', 'lines:build', 'Epsilon', 'Zeta'],
        );
    });

    test('two stories sharing one id keep both lines, each between the right cards', async ({ page }) => {
        await openSingleFile(page, 'board-lines-duplicate.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(['alpha', 'twin', 'twin', 'delta'], 3, 2)]);
        await expect(page.getByTestId('board-line-build')).toHaveCount(1);
        expect(await sequenceIn(page.locator('[data-testid^="document-"]').first())).toEqual(
            ['Alpha', 'Beta', 'lines:ship', 'Gamma', 'lines:build', 'Delta'],
        );
    });

    test('both lines stack, the build line under the ship line, when nothing is left to build below it', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(IDS, 3, 3)]);
        await expect(page.getByTestId('board-lines')).toHaveCount(1);
        await expect(page.getByTestId('board-lines')).toHaveAttribute('data-board-lines', 'ship idle');
        const ship = await page.getByTestId('board-line-ship').boundingBox();
        const idle = await page.getByTestId('board-line-idle').boundingBox();
        expect(idle!.y).toBeGreaterThan(ship!.y + 1);
        await expect(page.getByTestId('board-line-idle')).toHaveCSS('border-top-style', 'solid');
        await expect(page.getByTestId('board-line-ship')).toHaveCSS('border-top-style', 'dashed');
    });

    test('the build line is solid and the ship line dashed, both in the highlight colour, each named for what it marks', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(IDS, 4, 2)]);
        const build = page.getByTestId('board-line-build');
        const ship = page.getByTestId('board-line-ship');
        await expect(build).toHaveCSS('border-top-style', 'solid');
        await expect(ship).toHaveCSS('border-top-style', 'dashed');
        const focus_border = await page.evaluate(() => {
            const probe = document.createElement('div');
            probe.style.borderTop = '2px solid var(--vscode-focusBorder)';
            document.body.appendChild(probe);
            const colour = getComputedStyle(probe).borderTopColor;
            probe.remove();
            return colour;
        });
        await expect(build).toHaveCSS('border-top-color', focus_border);
        await expect(ship).toHaveCSS('border-top-color', focus_border);
        await expect(build).toHaveAttribute('role', 'separator');
        await expect(build).toHaveAttribute('aria-label', /Build line/);
        await expect(build).toHaveAttribute('title', /Build line/);
        await expect(ship).toHaveAttribute('aria-label', /Ship line/);
        await expect(ship).toHaveAttribute('title', /Ship line/);
    });

    test('each group of a grouped view draws the line between its own cards, first or last when its cards sit wholly on one side', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(IDS, 4, 2)]);
        await expect(page.getByTestId('board-line-build').first()).toBeVisible();
        const group = (name: string): Locator => page.locator(`[data-flip-column-id="${name}"]`);
        // doing holds alpha and beta, both above both lines
        expect(await sequenceIn(group('doing'))).toEqual(['Alpha', 'Beta', 'lines:ship+build']);
        // testing holds delta: below the ship line, above the build line
        expect(await sequenceIn(group('testing'))).toEqual(['lines:ship', 'Delta', 'lines:build']);
    });

    test('a group with no cards draws no line, and the lines leave when the board leaves the list', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(IDS, 4, 2)]);
        await expect(page.getByTestId('board-line-build').first()).toBeVisible();
        await postSnapshot(page, []);
        await expect(page.getByTestId('board-lines')).toHaveCount(0);
    });

    test('a board the host does not list draws no line', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, [{ ...boardRow(IDS, 4, 2), doc_path: 'other/docstech/users/dev/todo.md' }]);
        await expect(page.getByTestId('board-lines')).toHaveCount(0);
    });

    test('a stacked-row board stands both lines on their side between its cards, solid and dashed, without displacing them', async ({ page }) => {
        await openHarness(page);
        await page.evaluate(() => {
            const harness = window as unknown as { __nt_settings: { workspace: { views: Record<string, Record<string, unknown>> } }; __nt_publishSettings?: () => void };
            harness.__nt_settings.workspace.views.line = { ...harness.__nt_settings.workspace.views.line, orientation: 'rows' };
            harness.__nt_publishSettings?.();
        });
        await injectDocsFromFixture(page, 'board-lines.md', `${WORKSPACE_ROOT}/${DEMO_TODO}`, { workspace_root: WORKSPACE_ROOT, relative_path: DEMO_TODO });
        await page.waitForSelector('[data-seq]', { timeout: 5000 });
        await sendCommand(page, 'setViewType', { viewType: 'kanban' });
        await demandSeen(page);
        await expect(page.locator('[data-flip-root]')).toHaveAttribute('data-orientation', 'rows');
        const measure = async (): Promise<{ alpha: DOMRect; beta: DOMRect; delta: DOMRect }> => page.evaluate(() => {
            const rect = (name: string): DOMRect => {
                const heading = Array.from(document.querySelectorAll<HTMLElement>('[data-mdast-type="heading"]'))
                    .find(el => (el.textContent ?? '').trimStart().startsWith(`${name} story`))!;
                return heading.getBoundingClientRect();
            };
            return { alpha: rect('Alpha'), beta: rect('Beta'), delta: rect('Delta') };
        });
        await postSnapshot(page, []);
        const before = await measure();
        // ship line after Alpha (between Alpha and Beta in doing), build line after Delta (the end of testing)
        await postSnapshot(page, [boardRow(IDS, 4, 1)]);
        const doing = page.locator('[data-flip-column-id="doing"]');
        const testing = page.locator('[data-flip-column-id="testing"]');
        const ship = doing.getByTestId('board-line-ship');
        const build = testing.getByTestId('board-line-build');
        await expect(build).toBeVisible();
        await expect(ship).toBeVisible();
        await expect(build).toHaveCSS('border-left-style', 'solid');
        await expect(build).toHaveCSS('border-left-width', '2px');
        await expect(build).toHaveCSS('border-top-width', '0px');
        await expect(ship).toHaveCSS('border-left-style', 'dashed');
        await expect(ship).toHaveCSS('border-left-width', '2px');
        const after = await measure();
        const build_box = (await build.boundingBox())!;
        const ship_box = (await ship.boundingBox())!;
        // vertical strokes
        expect(build_box.height).toBeGreaterThan(build_box.width * 4);
        expect(ship_box.height).toBeGreaterThan(ship_box.width * 4);
        // the ship line stands between Alpha and Beta, in the same row as both
        expect(Math.abs(after.alpha.top - after.beta.top)).toBeLessThan(2);
        expect(ship_box.x).toBeGreaterThanOrEqual(after.alpha.right - 1);
        expect(ship_box.x + ship_box.width).toBeLessThanOrEqual(after.beta.left + 1);
        expect(ship_box.y).toBeLessThanOrEqual(after.alpha.top + 1);
        expect(ship_box.y + ship_box.height).toBeGreaterThanOrEqual(after.alpha.bottom - 1);
        // the build line stands beside Delta, the card it follows, over the height of its row
        expect(build_box.x).toBeGreaterThanOrEqual(after.delta.right - 1);
        expect(build_box.y).toBeLessThanOrEqual(after.delta.top + 1);
        expect(build_box.y + build_box.height).toBeGreaterThanOrEqual(after.delta.bottom - 1);
        // no card moves, in either direction, by the lines arriving
        for (const name of ['alpha', 'beta', 'delta'] as const) {
            expect(Math.abs(after[name].top - before[name].top)).toBeLessThan(0.5);
            expect(Math.abs(after[name].left - before[name].left)).toBeLessThan(0.5);
            expect(Math.abs(after[name].height - before[name].height)).toBeLessThan(0.5);
            expect(Math.abs(after[name].width - before[name].width)).toBeLessThan(0.5);
        }
    });

    test('a windowed group draws the lines over its row edges without remounting every card', async ({ page }) => {
        const ids = Array.from({ length: 40 }, (_, i) => `long-${String(i + 1).padStart(2, '0')}`);
        await openSingleFile(page, 'board-lines-long.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, [boardRow(ids, 3, 1)]);
        await expect(page.getByTestId('board-line-build')).toHaveCount(1);
        await expect(page.getByTestId('board-line-ship')).toHaveCount(1);
        const mounted = await page.locator('[data-column-card-id]').count();
        expect(mounted).toBeLessThan(40);
        const build_box = (await page.getByTestId('board-line-build').boundingBox())!;
        const third = (await page.locator('[data-column-card-id]').nth(2).boundingBox())!;
        const fourth = (await page.locator('[data-column-card-id]').nth(3).boundingBox())!;
        // between the third and fourth cards
        expect(build_box.y).toBeGreaterThan(third.y + third.height - 2);
        expect(build_box.y).toBeLessThan(fourth.y + 2);
    });

    // the title and first card boxes of a group, and every line drawn before that card
    async function topGap(page: Page, group: Locator, horizontal: boolean): Promise<{ title: DOMRect; card: DOMRect; lines: DOMRect[] }> {
        return group.evaluate((root, is_horizontal) => {
            const box = (el: Element | null): DOMRect => el!.getBoundingClientRect();
            const heading = root.querySelector('[role="columnheader"]');
            const card = root.querySelector('[data-column-card-id]');
            const lines = Array.from(root.querySelectorAll('[data-board-line]')).filter(line => {
                const stroke = box(line);
                const first = box(card);
                return is_horizontal ? stroke.right <= first.left + 1 : stroke.bottom <= first.top + 1;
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
        // stacked lines are separate strokes, not one on top of another
        if (count > 1) {
            const [one, two] = gap.lines;
            expect(horizontal ? two.left : two.top).toBeGreaterThan(horizontal ? one.right : one.bottom);
        }
    }

    test('the idle line sits in the gap between a group title and its first card without moving the card, alone and stacked with a ship line', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, []);
        const doing = page.locator('[data-flip-column-id="doing"]');
        const testing = page.locator('[data-flip-column-id="testing"]');
        const before = { doing: await topGap(page, doing, false), testing: await topGap(page, testing, false) };
        expect(before.doing.lines).toHaveLength(0);
        // nothing to build and no ship line: each group draws the idle line first, alone
        await postSnapshot(page, [boardRow(IDS, 0, 0)]);
        await expect(page.getByTestId('board-line-idle').first()).toBeVisible();
        await expect(page.getByTestId('board-line-idle').first()).toHaveCSS('border-top-style', 'solid');
        await expect(page.getByTestId('board-line-idle').first()).toHaveAttribute('aria-label', /no work set/);
        expect(await sequenceIn(doing)).toEqual(['lines:idle', 'Alpha', 'Beta']);
        expect(await sequenceIn(testing)).toEqual(['lines:idle', 'Delta']);
        const alone = { doing: await topGap(page, doing, false), testing: await topGap(page, testing, false) };
        expectInGap(alone.doing, 1, false);
        expectInGap(alone.testing, 1, false);
        expect(Math.abs(alone.doing.card.top - before.doing.card.top)).toBeLessThan(0.5);
        expect(Math.abs(alone.testing.card.top - before.testing.card.top)).toBeLessThan(0.5);
        // a ship line after the first story, nothing to build below it: the idle line sits under it
        await postSnapshot(page, [boardRow(IDS, 1, 1)]);
        await expect(page.getByTestId('board-line-ship').first()).toBeVisible();
        expect(await sequenceIn(doing)).toEqual(['Alpha', 'lines:ship+idle', 'Beta']);
        expect(await sequenceIn(testing)).toEqual(['lines:ship+idle', 'Delta']);
        const stacked = { doing: await topGap(page, doing, false), testing: await topGap(page, testing, false) };
        expectInGap(stacked.testing, 2, false);
        expect(Math.abs(stacked.doing.card.top - before.doing.card.top)).toBeLessThan(0.5);
        expect(Math.abs(stacked.testing.card.top - before.testing.card.top)).toBeLessThan(0.5);
        expect(Math.abs(stacked.doing.title.bottom - before.doing.title.bottom)).toBeLessThan(0.5);
        expect(Math.abs(stacked.testing.card.height - before.testing.card.height)).toBeLessThan(0.5);
    });

    test('the idle line in a windowed group sits in the gap above the first card and moves nothing', async ({ page }) => {
        const ids = Array.from({ length: 40 }, (_, i) => `long-${String(i + 1).padStart(2, '0')}`);
        await openSingleFile(page, 'board-lines-long.md', 'kanban', 'card');
        await demandSeen(page);
        await postSnapshot(page, []);
        const group = page.locator('[data-column-group]').first();
        const before = await topGap(page, group, false);
        await postSnapshot(page, [boardRow(ids, 0, 0)]);
        await expect(page.getByTestId('board-line-idle')).toHaveCount(1);
        expect(await page.locator('[data-column-card-id]').count()).toBeLessThan(40);
        const after = await topGap(page, group, false);
        expectInGap(after, 1, false);
        expect(Math.abs(after.card.top - before.card.top)).toBeLessThan(0.5);
        // stacked with a ship line that also falls before the first card, its two stories being on the board but not in view
        await postSnapshot(page, [boardRow(['earlier-1', 'earlier-2', ...ids], 2, 2)]);
        await expect(page.getByTestId('board-line-ship')).toHaveCount(1);
        const stacked = await topGap(page, group, false);
        expectInGap(stacked, 2, false);
        expect(Math.abs(stacked.card.top - before.card.top)).toBeLessThan(0.5);
    });

    test('a stacked-row board puts the idle line in the gap beside the first card, alone and stacked, without moving the card', async ({ page }) => {
        await openHarness(page);
        await page.evaluate(() => {
            const harness = window as unknown as { __nt_settings: { workspace: { views: Record<string, Record<string, unknown>> } }; __nt_publishSettings?: () => void };
            harness.__nt_settings.workspace.views.line = { ...harness.__nt_settings.workspace.views.line, orientation: 'rows' };
            harness.__nt_publishSettings?.();
        });
        await injectDocsFromFixture(page, 'board-lines.md', `${WORKSPACE_ROOT}/${DEMO_TODO}`, { workspace_root: WORKSPACE_ROOT, relative_path: DEMO_TODO });
        await page.waitForSelector('[data-seq]', { timeout: 5000 });
        await sendCommand(page, 'setViewType', { viewType: 'kanban' });
        await demandSeen(page);
        await expect(page.locator('[data-flip-root]')).toHaveAttribute('data-orientation', 'rows');
        const doing = page.locator('[data-flip-column-id="doing"]');
        const testing = page.locator('[data-flip-column-id="testing"]');
        await postSnapshot(page, []);
        const before = { doing: await topGap(page, doing, true), testing: await topGap(page, testing, true) };
        await postSnapshot(page, [boardRow(IDS, 0, 0)]);
        await expect(page.getByTestId('board-line-idle').first()).toBeVisible();
        const after = { doing: await topGap(page, doing, true), testing: await topGap(page, testing, true) };
        expectInGap(after.doing, 1, true);
        expectInGap(after.testing, 1, true);
        for (const line of [...after.doing.lines, ...after.testing.lines]) {
            expect(line.height).toBeGreaterThan(line.width * 4);
        }
        expect(Math.abs(after.doing.card.left - before.doing.card.left)).toBeLessThan(0.5);
        expect(Math.abs(after.doing.card.top - before.doing.card.top)).toBeLessThan(0.5);
        expect(Math.abs(after.testing.card.left - before.testing.card.left)).toBeLessThan(0.5);
        expect(Math.abs(after.testing.card.top - before.testing.card.top)).toBeLessThan(0.5);
        // a ship line after Alpha with nothing to build: the pair sits beside the first card of testing
        await postSnapshot(page, [boardRow(IDS, 1, 1)]);
        await expect(page.getByTestId('board-line-ship').first()).toBeVisible();
        const stacked = { doing: await topGap(page, doing, true), testing: await topGap(page, testing, true) };
        expectInGap(stacked.testing, 2, true);
        expect(Math.abs(stacked.testing.card.left - before.testing.card.left)).toBeLessThan(0.5);
        expect(Math.abs(stacked.doing.card.left - before.doing.card.left)).toBeLessThan(0.5);
    });

    test('the document view puts the idle line in the gap between the board title and its first story without moving it', async ({ page }) => {
        await openSingleFile(page, 'board-lines.md', 'document', 'card');
        await demandSeen(page);
        await postSnapshot(page, []);
        const read = async (): Promise<{ title_bottom: number; card_top: number; lines: Array<[number, number]> }> => page.evaluate(() => {
            const first = Array.from(document.querySelectorAll<HTMLElement>('[data-mdast-type="heading"]')).find(el => (el.textContent ?? '').trimStart().startsWith('Alpha story'))!;
            const title = Array.from(document.querySelectorAll<HTMLElement>('*')).find(el => el.children.length === 0 && (el.textContent ?? '').trim() === 'Todo')!;
            const lines = Array.from(document.querySelectorAll('[data-board-line]')).map((line): [number, number] => [line.getBoundingClientRect().top, line.getBoundingClientRect().bottom]);
            return { title_bottom: title.getBoundingClientRect().bottom, card_top: first.closest('[data-seq]')!.getBoundingClientRect().top, lines };
        });
        const before = await read();
        await postSnapshot(page, [boardRow(IDS, 0, 0)]);
        await expect(page.getByTestId('board-line-idle')).toHaveCount(1);
        const alone = await read();
        expect(alone.lines).toHaveLength(1);
        expect(alone.lines[0][0]).toBeGreaterThan(alone.title_bottom);
        expect(alone.lines[0][1]).toBeLessThan(alone.card_top);
        expect(Math.abs(alone.card_top - before.card_top)).toBeLessThan(0.5);
        // stacked with a ship line that also falls before the first story, its two stories being on the board but not in view
        await postSnapshot(page, [boardRow(['earlier-1', 'earlier-2', ...IDS], 2, 2)]);
        await expect(page.getByTestId('board-line-ship').first()).toBeVisible();
        const stacked = await read();
        expect(stacked.lines.slice(0, 2)).toHaveLength(2);
        expect(stacked.lines[0][0]).toBeGreaterThan(stacked.title_bottom);
        expect(stacked.lines[1][1]).toBeLessThan(stacked.card_top);
        expect(stacked.lines[1][0]).toBeGreaterThan(stacked.lines[0][1]);
        expect(Math.abs(stacked.card_top - before.card_top)).toBeLessThan(0.5);
    });

    test('a board opened as a folder draws the lines too, in the document and kanban views', async ({ page }) => {
        await openHarness(page);
        await injectMultipleDocsFromFixtures(page, [{ fixture: 'coordinator-todo.md', doc_path: `${WORKSPACE_ROOT}/${DEMO_TODO}`, relative_path: DEMO_TODO }], { workspace_root: WORKSPACE_ROOT });
        await selectFolderMode(page);
        await page.waitForSelector('[data-folder-mode="true"]');
        for (const view of ['document', 'kanban']) {
            await sendCommand(page, 'setViewType', { viewType: view });
            await demandSeen(page);
            await postSnapshot(page, [boardRow(['alpha', 'beta', 'gamma'], 2, 0)]);
            await expect(page.getByTestId('board-line-build').first()).toBeVisible();
            await expect(page.getByTestId('board-line-ship')).toHaveCount(0);
        }
    });
});


/*
 * The build line is draggable: a pointer drag or the arrow keys pick a gap between stories, a modal names
 * how many stories that builds, and only a confirmed move is sent to the host (which edits the board; its
 * edit is proved in the extension's Jest and on a real host in board-lines-real-host.spec.ts).
 */
test.describe('Moving the build line', () => {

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

    async function openKanban(page: Page, rows = false): Promise<{ doing: Locator; testing: Locator }> {
        if (rows) {
            await openHarness(page);
            await page.evaluate(() => {
                const harness = window as unknown as { __nt_settings: { workspace: { views: Record<string, Record<string, unknown>> } }; __nt_publishSettings?: () => void };
                harness.__nt_settings.workspace.views.line = { ...harness.__nt_settings.workspace.views.line, orientation: 'rows' };
                harness.__nt_publishSettings?.();
            });
            await injectDocsFromFixture(page, 'board-lines.md', `${WORKSPACE_ROOT}/${DEMO_TODO}`, { workspace_root: WORKSPACE_ROOT, relative_path: DEMO_TODO });
            await page.waitForSelector('[data-seq]', { timeout: 5000 });
            await sendCommand(page, 'setViewType', { viewType: 'kanban' });
        } else {
            await openSingleFile(page, 'board-lines.md', 'kanban', 'card');
        }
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
            // a ship line between Alpha and Beta, and the build line under it: both overlay the one gap
            await postSnapshot(page, [boardRow(IDS, 2, 1)]);
            await expect(page.getByTestId('board-line-ship').first()).toBeVisible();
            await expect(page.getByTestId('board-line-build').first()).toBeVisible();
            const mid = await measure();
            // lines at the group ends too, a build line after Delta
            await postSnapshot(page, [boardRow(IDS, 4, 1)]);
            await expect(page.getByTestId('board-line-build').first()).toBeVisible();
            const end = await measure();
            for (const after of [mid, end]) {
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
        await postSnapshot(page, [boardRow(ids, 5, 2)]);
        await expect(page.getByTestId('board-line-build')).toHaveCount(1);
        const lined = await windowed();
        expect(lined).toHaveLength(plain.length);
        lined.forEach((y, i) => expect(Math.abs(y - plain[i])).toBeLessThan(0.5));
    });

    test('a middle line sits in the gap between its two cards, centred in it, whichever the orientation', async ({ page }) => {
        for (const rows of [false, true]) {
            const { doing } = await openKanban(page, rows);
            await postSnapshot(page, [boardRow(IDS, 1, 0)]);
            const line = doing.getByTestId('board-line-build');
            await expect(line).toBeVisible();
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

    test('a pointer drag takes the build line to another gap, and nothing is sent until a modal names the count and is confirmed', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        const line = doing.getByTestId('board-line-build');
        await expect(line).toBeVisible();
        await clearCapturedMessages(page);
        const [, beta] = await cardBoxes(doing);
        await dragLine(page, line, { x: beta.x + beta.width / 2, y: beta.y + beta.height + 12 });
        const modal = page.getByTestId('confirm-modal');
        await expect(modal).toBeVisible();
        await expect(modal).toContainText('2 stories will be built.');
        expect(await moves(page)).toHaveLength(0);
        await page.getByTestId('confirm-modal-ok').click();
        await expect(modal).not.toBeVisible();
        expect(await moves(page)).toEqual([expect.objectContaining({ type: 'boardLineMove', doc_path: DEMO_TODO, after: 2 })]);
    });

    test('cancelling the modal sends nothing, and a ghost line shows where the drop would go while dragging', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        const line = doing.getByTestId('board-line-build');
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

    test('the line cannot be dragged above the ship line: a drop above it lands directly under it', async ({ page }) => {
        const { doing } = await openKanban(page);
        // the first story has passed the gate, so the ship line sits under it and the build line after the last story
        await postSnapshot(page, [boardRow(IDS, 4, 1)]);
        const line = doing.getByTestId('board-line-build');
        await expect(line).toBeVisible();
        await clearCapturedMessages(page);
        const [alpha] = await cardBoxes(doing);
        await dragLine(page, line, { x: alpha.x + alpha.width / 2, y: alpha.y - 6 });
        await expect(page.getByTestId('confirm-modal')).toBeVisible();
        await expect(page.getByTestId('confirm-modal')).toContainText('No story will be built.');
        await page.getByTestId('confirm-modal-ok').click();
        expect(await moves(page)).toEqual([expect.objectContaining({ after: 1 })]);
    });

    test('a story in flight holds the floor: the line cannot be dropped above it', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 4, 0, { floor_after: 2, story_states: ['flight', 'flight', 'unsent', 'unsent', 'unsent', 'unsent'] })]);
        const line = doing.getByTestId('board-line-build');
        await expect(line).toBeVisible();
        await clearCapturedMessages(page);
        const [alpha] = await cardBoxes(doing);
        await dragLine(page, line, { x: alpha.x + alpha.width / 2, y: alpha.y - 6 });
        await expect(page.getByTestId('confirm-modal')).toBeVisible();
        await page.getByTestId('confirm-modal-ok').click();
        expect(await moves(page)).toEqual([expect.objectContaining({ after: 2 })]);
    });

    test('the modal counts only the stories below the ship line and names a parked story it will not build', async ({ page }) => {
        const { doing } = await openKanban(page);
        // the first story has passed the gate; the second is parked on an open question
        await postSnapshot(page, [boardRow(IDS, 1, 1, { story_states: ['built', 'parked', 'unsent', 'unsent', 'unsent', 'unsent'], story_titles: ['Alpha', 'Beta story', 'Gamma', 'Delta', 'Epsilon', 'Zeta'] })]);
        const line = doing.getByTestId('board-line-idle');
        await expect(line).toBeVisible();
        await line.focus();
        await page.keyboard.press('End');
        await page.keyboard.press('Enter');
        const modal = page.getByTestId('confirm-modal');
        await expect(modal).toBeVisible();
        await expect(modal).toContainText('No story will be built.');
        await expect(modal).toContainText('Beta story');
        await page.getByTestId('confirm-modal-cancel').click();
        // two ready stories above the ship line and the drop one story below it builds one story
        await postSnapshot(page, [boardRow(IDS, 2, 2)]);
        const idle = page.locator('[data-flip-column-id="untagged"]').getByTestId('board-line-idle');
        await idle.focus();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(modal).toContainText('1 story will be built.');
    });

    test('the keyboard moves the line to the same outcome: arrows pick a gap, Enter asks, Escape drops it', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        const line = doing.getByTestId('board-line-build');
        await line.focus();
        await clearCapturedMessages(page);
        await page.keyboard.press('ArrowDown');
        await expect(line).toHaveAttribute('aria-valuetext', '2 stories will be built.');
        await page.keyboard.press('Escape');
        await expect(line).not.toHaveAttribute('aria-valuetext');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(page.getByTestId('confirm-modal')).toBeVisible();
        await page.getByTestId('confirm-modal-ok').click();
        expect(await moves(page)).toEqual([expect.objectContaining({ doc_path: DEMO_TODO, after: 2 })]);
    });

    test('a stacked-row board drags the build line along the row, and no card moves', async ({ page }) => {
        const { doing } = await openKanban(page, true);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        const line = doing.getByTestId('board-line-build');
        await expect(line).toBeVisible();
        await clearCapturedMessages(page);
        const [, beta] = await cardBoxes(doing);
        await dragLine(page, line, { x: beta.x + beta.width + 6, y: beta.y + beta.height / 2 });
        await expect(page.getByTestId('confirm-modal')).toBeVisible();
        await expect(page.getByTestId('confirm-modal')).toContainText('2 stories will be built.');
        await page.getByTestId('confirm-modal-ok').click();
        expect(await moves(page)).toEqual([expect.objectContaining({ after: 2 })]);
    });

    test('a failed move is told beside the line', async ({ page }) => {
        const { doing } = await openKanban(page);
        await postSnapshot(page, [boardRow(IDS, 1, 0)]);
        await expect(doing.getByTestId('board-line-build')).toBeVisible();
        await doing.getByTestId('board-line-build').focus();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await page.getByTestId('confirm-modal-ok').click();
        await page.evaluate(path => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'boardLineResult', doc_path: path, code: 'write_failed', ok: false } })); }, DEMO_TODO);
        await expect(doing.getByTestId('board-line-notice')).toContainText('could not be moved');
        await expect(page.getByTestId('board-line-notice')).toHaveCount(1);
    });
});
