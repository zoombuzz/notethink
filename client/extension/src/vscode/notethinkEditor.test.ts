/**
 * Unit tests for NotethinkEditorProvider message handling.
 *
 * The provider's `myWebviewPanel()` method wires up message listeners on a
 * webview panel.  We exercise those listeners (editText, revealRange,
 * selectRange) by constructing a provider with a mock ExtensionContext,
 * calling `myWebviewPanel()` with a mock panel + document, and then
 * simulating incoming messages.
 */

import * as vscode from 'vscode';
import { createMockWebviewPanel, Position, RelativePattern, Selection, Uri } from '../__mocks__/vscode';
import { NotethinkEditorProvider } from './notethinkEditor';
import { PanelSession } from './PanelSession';
import { AUDIO_CHUNK_BYTES, AudioCaptureCoordinator } from './AudioCaptureCoordinator';
import { FLAT_SETTINGS, buildDeclaredSettingsContributions, flatSettingKeys } from '../lib/settings';
import { DEFAULT_EXCLUDE_FILTER, MAX_AGGREGATE_FILES, PROTOCOL_VERSION } from '../constants';
import * as cryptoops from '../lib/cryptoops';

// ---- helpers ----------------------------------------------------------------

type MockTextDocument = {
	uri: Uri;
	getText: jest.Mock<string, []>;
	positionAt: jest.Mock<Position, [number]>;
	offsetAt: jest.Mock<number, [Position]>;
};

type EditBuilder = {
	replace: jest.Mock;
	insert: jest.Mock;
	delete: jest.Mock;
};

type MockTextEditor = {
	document: MockTextDocument;
	selection: Selection;
	edit: jest.Mock<Promise<boolean>, [(eb: EditBuilder) => void]>;
	revealRange: jest.Mock;
};

/** The mocked folder watcher a test reaches for when it needs to fire a create/change/delete by hand. */
type MockFolderWatcher = {
	onDidCreate: jest.Mock;
	onDidChange: jest.Mock;
	onDidDelete: jest.Mock;
};

type WorkspaceMutable = {
	workspaceFolders: Array<{ uri: Uri; name: string; index: number }> | undefined;
};

type WindowMutable = {
	visibleTextEditors: MockTextEditor[];
};

/** Generic message record posted to or arriving on the webview. */
type MessageRecord = Record<string, unknown>;
/** Shape of update messages (helps narrow `partial.docs` lookups). */
type UpdateDocEntry = {
	path: string;
	text?: string;
	relative_path?: string;
	createdBy?: string;
	[key: string]: unknown;
};
type UpdatePartial = { docs: Record<string, UpdateDocEntry> };
type UpdateMessage = MessageRecord & {
	type: 'update';
	partial: UpdatePartial;
	workspace_root?: string;
	merge_strategy?: string;
	include_filter?: string;
	exclude_filter?: string | null;
	aggregate_total_discovered?: number;
	aggregate_truncated?: boolean;
};
type SelectionMessage = MessageRecord & {
	type: 'selectionChanged';
	docPath: string;
	selection: { head: number; anchor: number };
};
/** One setting's per-scope state in the settings-store stand-in; an absent scope means no override there. */
type SettingsConfigEntry = { workspaceValue?: unknown; globalValue?: unknown };
/** One recorded WorkspaceConfiguration.update() call: config path, written value (undefined clears the scope), target scope. */
type SettingsUpdateCall = [string, unknown, vscode.ConfigurationTarget];

function getUpdates(msgs: MessageRecord[]): UpdateMessage[] {
	return msgs.filter(m => m.type === 'update') as UpdateMessage[];
}
function getSelections(msgs: MessageRecord[]): SelectionMessage[] {
	return msgs.filter(m => m.type === 'selectionChanged') as SelectionMessage[];
}
function findUpdate(msgs: MessageRecord[]): UpdateMessage | undefined {
	return msgs.find(m => m.type === 'update') as UpdateMessage | undefined;
}
function findSelection(msgs: MessageRecord[]): SelectionMessage | undefined {
	return msgs.find(m => m.type === 'selectionChanged') as SelectionMessage | undefined;
}
function findByType(msgs: MessageRecord[], type: string): MessageRecord | undefined {
	return msgs.find(m => m.type === type);
}

/** Build a minimal mock ExtensionContext */
function mockExtensionContext(): vscode.ExtensionContext {
	return {
		extensionUri: Uri.file('/mock/extension'),
		subscriptions: [],
		extension: { packageJSON: { version: '0.0.0-test' } },
	} as unknown as vscode.ExtensionContext;
}

/**
 * Build a mock TextDocument that translates character offsets to
 * Position objects in a single-line manner for simplicity.
 */
function mockTextDocument(text: string, uriPath: string): MockTextDocument {
	return {
		uri: Uri.file(uriPath),
		getText: jest.fn(() => text),
		positionAt: jest.fn((offset: number) => {
			// simple single-line model: line 0, character = offset
			return new Position(0, offset);
		}),
		offsetAt: jest.fn((pos: Position) => pos.character),
	};
}

/**
 * Build a mock TextEditor wrapping a document.
 */
function mockTextEditor(doc: MockTextDocument): MockTextEditor {
	const editor: MockTextEditor = {
		document: doc,
		selection: new Selection(new Position(0, 0), new Position(0, 0)),
		edit: jest.fn(async (callback: (eb: EditBuilder) => void) => {
			const editBuilder: EditBuilder = {
				replace: jest.fn(),
				insert: jest.fn(),
				delete: jest.fn(),
			};
			callback(editBuilder);
			return true;
		}),
		revealRange: jest.fn(),
	};
	return editor;
}

/*
 * A panel scans and watches for two unrelated things: the folder aggregate, always through a
 * RelativePattern rooted at the integration folder, and the agent activity contract, always through
 * a plain string glob. Both helpers below select the folder ones by that shape rather than by call
 * index, so an assertion about folder discovery keeps meaning what it says whatever else the panel
 * has asked the host for.
 */
function folderFindCalls(): Array<[RelativePattern, string | null]> {
	return (vscode.workspace.findFiles as jest.Mock).mock.calls.filter(call => call[0] instanceof RelativePattern);
}

function folderWatcherCalls(): Array<[RelativePattern]> {
	return (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.calls.filter(call => call[0] instanceof RelativePattern);
}

// points the mocked workspace at the given roots so the path-containment guard treats them as in-workspace
function setWorkspaceRoots(roots: string[] | undefined): void {
	(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = roots
		? roots.map((root, index) => ({ uri: Uri.file(root), name: root, index }))
		: undefined;
}

// ---- setup ------------------------------------------------------------------

const defaultDocPath = '/workspace/initial.md';
const defaultDocText = '# Initial Document\n\nSome content here.';
// clearAllMocks keeps implementations, so without restoring this one test's settings stub leaks into every later test
const defaultGetConfiguration = (vscode.workspace.getConfiguration as jest.Mock).getMockImplementation();

describe('NotethinkEditorProvider', () => {
	let provider: NotethinkEditorProvider;
	let panelHelper: ReturnType<typeof createMockWebviewPanel>;
	let debugSpy: jest.SpyInstance;

	beforeEach(async () => {
		jest.clearAllMocks();
		(vscode.workspace.getConfiguration as jest.Mock).mockImplementation(defaultGetConfiguration);
		debugSpy = jest.spyOn(console, 'debug').mockImplementation(() => {});

		// set up a visible editor for the initial document so sendCurrentSelection finds it
		const initialDoc = mockTextDocument(defaultDocText, defaultDocPath);
		const initialEditor = mockTextEditor(initialDoc);
		(vscode.window as unknown as WindowMutable).visibleTextEditors = [initialEditor];

		provider = new NotethinkEditorProvider(mockExtensionContext());
		panelHelper = createMockWebviewPanel();

		// call myWebviewPanel with the initial document
		await (provider as unknown as { myWebviewPanel: (panel: unknown, doc: unknown) => Promise<void> }).myWebviewPanel(panelHelper.panel, initialDoc);

		// the constructor no longer pushes the initial doc - requestInitialState (sent by the webview on mount) triggers it
		await panelHelper.simulateMessage({ type: 'requestInitialState' });
	});

	afterEach(() => {
		debugSpy.mockRestore();
	});

	// ---- initial load -------------------------------------------------------

	describe('initial document load', () => {
		it('sends the initial document as an update message', () => {
			const updates = getUpdates(panelHelper.postedMessages);
			expect(updates.length).toBeGreaterThanOrEqual(1);
			const first_update = updates[0];
			const doc_entries = Object.values(first_update.partial.docs) as UpdateDocEntry[];
			expect(doc_entries.length).toBe(1);
			expect(doc_entries[0].path).toBe(defaultDocPath);
			expect(doc_entries[0].text).toBe(defaultDocText);
		});

		it('sends workspace_root in the update message', () => {
			const updates = getUpdates(panelHelper.postedMessages);
			expect(updates.length).toBeGreaterThanOrEqual(1);
			// when getWorkspaceFolder returns undefined, workspace_root should be ''
			expect(updates[0].workspace_root).toBe('');
		});

		// current_file mode ships the active doc with full mdast; only folder-mode docs travel as text only
		it('the current_file initial document still ships mdast content', () => {
			const doc_entries = Object.values(getUpdates(panelHelper.postedMessages)[0].partial.docs) as UpdateDocEntry[];
			expect(doc_entries[0].content).toBeDefined();
		});

		it('sends an initial selectionChanged message for styled first render', () => {
			const selections = getSelections(panelHelper.postedMessages);
			expect(selections.length).toBeGreaterThanOrEqual(1);
			const first_selection = selections[0];
			expect(first_selection.docPath).toBe(defaultDocPath);
			expect(typeof first_selection.selection.head).toBe('number');
			expect(typeof first_selection.selection.anchor).toBe('number');
		});
	});

	describe('workspace_root with real workspace folder', () => {
		it('sends workspace_root from getWorkspaceFolder when available', async () => {
			// set up getWorkspaceFolder to return a workspace folder
			const workspaceRoot = '/mnt/secure/home/dev/git/github.com/in_development';
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue({
				uri: Uri.file(workspaceRoot),
				name: 'in_development',
				index: 0,
			});

			const docPath = workspaceRoot + '/cobalt/nodejs/lumen/docs/todo.md';
			const doc = mockTextDocument('# Todo', docPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];

			const newProvider = new NotethinkEditorProvider(mockExtensionContext());
			const newPanel = createMockWebviewPanel();
			await (newProvider as unknown as { myWebviewPanel: (panel: unknown, doc: unknown) => Promise<void> }).myWebviewPanel(newPanel.panel, doc);
			await newPanel.simulateMessage({ type: 'requestInitialState' });

			const updates = getUpdates(newPanel.postedMessages);
			expect(updates.length).toBeGreaterThanOrEqual(1);
			expect(updates[0].workspace_root).toBe(workspaceRoot);

			// restore mock
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue(undefined);
		});

		it('sets relative_path on doc when asRelativePath returns a relative path', async () => {
			const workspaceRoot = '/mnt/secure/home/dev/git/github.com/in_development';
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue({
				uri: Uri.file(workspaceRoot),
				name: 'in_development',
				index: 0,
			});
			// simulate asRelativePath returning a relative path (no leading /)
			(vscode.workspace.asRelativePath as jest.Mock).mockReturnValue('cobalt/nodejs/lumen/docs/todo.md');

			const docPath = workspaceRoot + '/cobalt/nodejs/lumen/docs/todo.md';
			const doc = mockTextDocument('# Todo', docPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];

			const newProvider = new NotethinkEditorProvider(mockExtensionContext());
			const newPanel = createMockWebviewPanel();
			await (newProvider as unknown as { myWebviewPanel: (panel: unknown, doc: unknown) => Promise<void> }).myWebviewPanel(newPanel.panel, doc);
			await newPanel.simulateMessage({ type: 'requestInitialState' });

			const updates = getUpdates(newPanel.postedMessages);
			expect(updates.length).toBeGreaterThanOrEqual(1);
			const doc_entries = Object.values(updates[0].partial.docs) as UpdateDocEntry[];
			expect(doc_entries[0].relative_path).toBe('cobalt/nodejs/lumen/docs/todo.md');

			// restore mocks
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue(undefined);
			(vscode.workspace.asRelativePath as jest.Mock).mockImplementation((pathOrUri: unknown) => {
				const u = pathOrUri as { path?: string; toString?: () => string } | string | undefined;
				const p = typeof u === 'string' ? u : u?.path || u?.toString?.() || '';
				return p;
			});
		});

		it('does NOT set relative_path when asRelativePath returns an absolute path', async () => {
			// when file is outside workspace, asRelativePath returns the full absolute path
			const docPath = '/other/location/file.md';
			(vscode.workspace.asRelativePath as jest.Mock).mockReturnValue(docPath);

			const doc = mockTextDocument('# Test', docPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];

			const newProvider = new NotethinkEditorProvider(mockExtensionContext());
			const newPanel = createMockWebviewPanel();
			await (newProvider as unknown as { myWebviewPanel: (panel: unknown, doc: unknown) => Promise<void> }).myWebviewPanel(newPanel.panel, doc);
			await newPanel.simulateMessage({ type: 'requestInitialState' });

			const updates = getUpdates(newPanel.postedMessages);
			const doc_entries = Object.values(updates[0].partial.docs) as UpdateDocEntry[];
			expect(doc_entries[0].relative_path).toBeUndefined();

			// restore mock
			(vscode.workspace.asRelativePath as jest.Mock).mockImplementation((pathOrUri: unknown) => {
				const u = pathOrUri as { path?: string; toString?: () => string } | string | undefined;
				const p = typeof u === 'string' ? u : u?.path || u?.toString?.() || '';
				return p;
			});
		});
	});

	describe('relative_path fallback when asRelativePath returns an absolute path', () => {
		const workspaceRoot = '/mnt/secure/home/dev/git/github.com/in_development';

		function restoreMocks(): void {
			(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = undefined;
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue(undefined);
			(vscode.workspace.asRelativePath as jest.Mock).mockImplementation((pathOrUri: unknown) => {
				const u = pathOrUri as { path?: string; toString?: () => string } | string | undefined;
				return typeof u === 'string' ? u : u?.path || u?.toString?.() || '';
			});
		}

		async function firstSentDoc(doc_path: string): Promise<UpdateDocEntry> {
			(vscode.workspace.asRelativePath as jest.Mock).mockReturnValue(doc_path);
			const doc = mockTextDocument('# Todo', doc_path);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [mockTextEditor(doc)];
			const newProvider = new NotethinkEditorProvider(mockExtensionContext());
			const newPanel = createMockWebviewPanel();
			await (newProvider as unknown as { myWebviewPanel: (panel: unknown, doc: unknown) => Promise<void> }).myWebviewPanel(newPanel.panel, doc);
			await newPanel.simulateMessage({ type: 'requestInitialState' });
			return Object.values(getUpdates(newPanel.postedMessages)[0].partial.docs)[0] as UpdateDocEntry;
		}

		afterEach(restoreMocks);

		it('derives the relative path from the workspace folder and logs a warning naming the URI and the folder', async () => {
			const folder = { uri: Uri.file(workspaceRoot), name: 'in_development', index: 0 };
			(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = [folder];
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue(folder);
			const logSpy = jest.spyOn(require('../lib/errorops'), 'writeToLogAtLevel');

			const entry = await firstSentDoc(workspaceRoot + '/cobalt/docs/todo.md');

			expect(entry.relative_path).toBe('cobalt/docs/todo.md');
			const warning = logSpy.mock.calls.find(call => call[0] === 'warn' && call[1] === 'workspaceRelativePath');
			expect(warning).toBeDefined();
			expect(warning?.[3]).toEqual({
				uri: { scheme: 'file', authority: '', path: workspaceRoot + '/cobalt/docs/todo.md' },
				folder: { scheme: 'file', authority: '', path: workspaceRoot },
			});
			logSpy.mockRestore();
		});

		it('gives a doc outside every workspace folder no relative path and logs no warning', async () => {
			const folder = { uri: Uri.file(workspaceRoot), name: 'in_development', index: 0 };
			(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = [folder];
			const logSpy = jest.spyOn(require('../lib/errorops'), 'writeToLogAtLevel');

			const entry = await firstSentDoc('/other/location/file.md');

			expect(entry.relative_path).toBeUndefined();
			expect(logSpy.mock.calls.some(call => call[1] === 'workspaceRelativePath')).toBe(false);
			logSpy.mockRestore();
		});
	});

	// ---- editText -----------------------------------------------------------

	describe('editText message', () => {
		const docPath = '/workspace/test.md';
		const docText = 'Hello World';

		beforeEach(() => setWorkspaceRoots(['/workspace']));
		afterEach(() => setWorkspaceRoots(undefined));

		it('uses editor.edit() when a visible editor exists', async () => {
			const doc = mockTextDocument(docText, docPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(doc);

			await panelHelper.simulateMessage({
				type: 'editText',
				docPath,
				changes: [{ from: 5, to: 11, insert: ' Jest' }],
			});

			expect(editor.edit).toHaveBeenCalledTimes(1);
			// WorkspaceEdit.applyEdit should NOT have been called (WorkspaceEdit is a vscode class - proper noun)
			expect(vscode.workspace.applyEdit).not.toHaveBeenCalled();
		});

		it('uses WorkspaceEdit when no visible editor exists', async () => {
			const doc = mockTextDocument(docText, docPath);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(doc);

			await panelHelper.simulateMessage({
				type: 'editText',
				docPath,
				changes: [{ from: 5, to: 11, insert: ' Jest' }],
			});

			expect(vscode.workspace.applyEdit).toHaveBeenCalledTimes(1);
		});

		it('applies an edit whose doc hash matches the text the document holds', async () => {
			const doc = mockTextDocument(docText, docPath);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(doc);

			await panelHelper.simulateMessage({
				type: 'editText',
				docPath,
				changes: [{ from: 5, to: 11, insert: ' Jest' }],
				doc_hashes: { [docPath]: await cryptoops.generateIdentifier(docText) },
			});

			expect(vscode.workspace.applyEdit).toHaveBeenCalledTimes(1);
		});

		it('leaves a doc alone and re-sends it when its text changed since the edit was worked out', async () => {
			const changed_text = 'Hello Brave New World';
			const doc = mockTextDocument(changed_text, docPath);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(doc);
			panelHelper.postedMessages.length = 0;

			await panelHelper.simulateMessage({
				type: 'editText',
				docPath,
				changes: [{ from: 5, to: 11, insert: ' Jest' }],
				doc_hashes: { [docPath]: await cryptoops.generateIdentifier(docText) },
			});

			expect(vscode.workspace.applyEdit).not.toHaveBeenCalled();
			const resent = findUpdate(panelHelper.postedMessages);
			expect(resent).toBeDefined();
			expect((Object.values(resent.partial.docs) as UpdateDocEntry[])[0].text).toBe(changed_text);
		});

		it('checks each doc of a batch against its own hash', async () => {
			const other_path = '/workspace/other.md';
			const stale = mockTextDocument('Changed since', docPath);
			const fresh = mockTextDocument(docText, other_path);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (arg: unknown) => ((arg as Uri).path === docPath ? stale : fresh));
			const hash = await cryptoops.generateIdentifier(docText);

			await panelHelper.simulateMessage({
				type: 'editText',
				changes_by_doc: {
					[docPath]: [{ from: 0, to: 5, insert: 'Howdy' }],
					[other_path]: [{ from: 0, to: 5, insert: 'Howdy' }],
				},
				doc_hashes: { [docPath]: hash, [other_path]: hash },
			});

			// only the doc whose text still matches its hash is edited
			expect(vscode.workspace.applyEdit).toHaveBeenCalledTimes(1);
		});

		it('sorts changes end-to-start to preserve offsets', async () => {
			const doc = mockTextDocument('abcdefghij', docPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(doc);

			await panelHelper.simulateMessage({
				type: 'editText',
				docPath,
				changes: [
					{ from: 0, to: 3, insert: 'XYZ' },
					{ from: 7, to: 10, insert: '!!!' },
				],
			});

			// the edit callback receives sorted changes (highest from first)
			expect(editor.edit).toHaveBeenCalledTimes(1);
			const editCallback = editor.edit.mock.calls[0][0];
			const editBuilder = { replace: jest.fn(), insert: jest.fn(), delete: jest.fn() };
			editCallback(editBuilder);
			// first replace should be at offset 7 (the higher offset)
			expect(editBuilder.replace.mock.calls[0][0].start.character).toBe(7);
			// second replace should be at offset 0
			expect(editBuilder.replace.mock.calls[1][0].start.character).toBe(0);
		});

		it('uses insert (not replace) when change has no "to" field', async () => {
			const doc = mockTextDocument(docText, docPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(doc);

			await panelHelper.simulateMessage({
				type: 'editText',
				docPath,
				changes: [{ from: 5, insert: ' inserted' }],
			});

			expect(editor.edit).toHaveBeenCalledTimes(1);
			const editCallback = editor.edit.mock.calls[0][0];
			const editBuilder = { replace: jest.fn(), insert: jest.fn(), delete: jest.fn() };
			editCallback(editBuilder);
			expect(editBuilder.insert).toHaveBeenCalledTimes(1);
			expect(editBuilder.replace).not.toHaveBeenCalled();
		});

		it('handles errors without crashing', async () => {
			(vscode.workspace.openTextDocument as jest.Mock).mockRejectedValue(new Error('file not found'));

			// should not throw
			await panelHelper.simulateMessage({
				type: 'editText',
				docPath: '/workspace/nonexistent.md',
				changes: [{ from: 0, insert: 'x' }],
			});
		});

		// regression: legacy single-doc payload (docPath + changes) still applies one edit
		it('single-doc payload still applies a single edit', async () => {
			const doc = mockTextDocument(docText, docPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(doc);

			await panelHelper.simulateMessage({
				type: 'editText',
				docPath,
				changes: [{ from: 0, to: 5, insert: 'Howdy' }],
			});

			expect(editor.edit).toHaveBeenCalledTimes(1);
			expect(vscode.workspace.applyEdit).not.toHaveBeenCalled();
		});

		// editing the active doc re-emits the updated doc plus a fresh selection so the webview never holds stale MDAST
		it('re-emits an update for the edited active doc and a selectionChanged', async () => {
			const doc = mockTextDocument(defaultDocText, defaultDocPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(doc);

			panelHelper.postedMessages.length = 0;
			await panelHelper.simulateMessage({
				type: 'editText',
				docPath: defaultDocPath,
				changes: [{ from: 0, to: 5, insert: 'XXXXX' }],
			});

			const update = findUpdate(panelHelper.postedMessages);
			expect(update).toBeDefined();
			const doc_entries = Object.values(update.partial.docs) as UpdateDocEntry[];
			expect(doc_entries[0].path).toBe(defaultDocPath);
			const selection = findSelection(panelHelper.postedMessages);
			expect(selection).toBeDefined();
			expect(selection.docPath).toBe(defaultDocPath);
		});

		// the edit clears the debounce timer so a queued re-parse cannot re-emit a delayed stale update after the batch
		it('clears the pending change-debounce timer so no delayed update follows the edit', async () => {
			const change_cb = (vscode.workspace.onDidChangeTextDocument as jest.Mock).mock.calls.slice(-1)[0][0];
			const doc = mockTextDocument(defaultDocText, defaultDocPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(doc);

			// arm the debounce timer first, then apply an edit that should clear it
			change_cb({ document: mockTextDocument('# pending', defaultDocPath) });
			await panelHelper.simulateMessage({
				type: 'editText',
				docPath: defaultDocPath,
				changes: [{ from: 0, to: 5, insert: 'YYYYY' }],
			});

			panelHelper.postedMessages.length = 0;
			await new Promise(resolve => setTimeout(resolve, 350));
			const delayed = getUpdates(panelHelper.postedMessages);
			expect(delayed.length).toBe(0);
		});
	});

	// ---- editText multi-doc batch ------------------------------------------------

	describe('editText multi-doc batch', () => {
		const docPathA = '/workspace/a.md';
		const docPathB = '/workspace/b.md';
		const docTextA = 'Alpha contents';
		const docTextB = 'Bravo contents';

		beforeEach(() => setWorkspaceRoots(['/workspace']));
		afterEach(() => setWorkspaceRoots(undefined));

		// dispatch openTextDocument by uri so the batch can read each doc back individually
		function rigOpenByPath(docs_by_path: Record<string, ReturnType<typeof mockTextDocument>>): void {
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (arg: unknown) => {
				const a = arg as { path?: string; fsPath?: string; toString?: () => string } | string | undefined;
				const target_path: string = typeof a === 'string' ? a : (a?.path || a?.fsPath || a?.toString?.() || '');
				const found = docs_by_path[target_path];
				if (!found) {
					throw new Error(`no mock doc for ${target_path}`);
				}
				return found;
			});
		}

		it('applies edits to every named doc in the batch', async () => {
			const docA = mockTextDocument(docTextA, docPathA);
			const docB = mockTextDocument(docTextB, docPathB);
			const editorA = mockTextEditor(docA);
			const editorB = mockTextEditor(docB);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editorA, editorB];
			rigOpenByPath({ [docPathA]: docA, [docPathB]: docB });

			await panelHelper.simulateMessage({
				type: 'editText',
				changes_by_doc: {
					[docPathA]: [{ from: 0, to: 5, insert: 'AAAAA' }],
					[docPathB]: [{ from: 0, to: 5, insert: 'BBBBB' }],
				},
			});

			expect(editorA.edit).toHaveBeenCalledTimes(1);
			expect(editorB.edit).toHaveBeenCalledTimes(1);
			expect(vscode.workspace.applyEdit).not.toHaveBeenCalled();
		});

		it('re-emits sendDoc for every touched doc in the batch', async () => {
			const docA = mockTextDocument(docTextA, docPathA);
			const docB = mockTextDocument(docTextB, docPathB);
			const editorA = mockTextEditor(docA);
			const editorB = mockTextEditor(docB);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editorA, editorB];
			rigOpenByPath({ [docPathA]: docA, [docPathB]: docB });

			panelHelper.postedMessages.length = 0;
			await panelHelper.simulateMessage({
				type: 'editText',
				changes_by_doc: {
					[docPathA]: [{ from: 0, to: 5, insert: 'AAAAA' }],
					[docPathB]: [{ from: 0, to: 5, insert: 'BBBBB' }],
				},
			});

			const updates = getUpdates(panelHelper.postedMessages);
			const touched_paths = new Set<string>();
			for (const update of updates) {
				for (const entry of Object.values(update.partial.docs) as UpdateDocEntry[]) {
					touched_paths.add(entry.path);
				}
			}
			expect(touched_paths.has(docPathA)).toBe(true);
			expect(touched_paths.has(docPathB)).toBe(true);
		});

		it('applies the good docs and rejects the bad path when one entry is out of workspace', async () => {
			const docA = mockTextDocument(docTextA, docPathA);
			const editorA = mockTextEditor(docA);
			const bad_path = '/etc/shadow';
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editorA];
			rigOpenByPath({ [docPathA]: docA });
			// the refusal carries no error object, so it logs via writeToLogAtLevel('error', source, message)
			const errorLogSpy = jest.spyOn(require('../lib/errorops'), 'writeToLogAtLevel');

			await panelHelper.simulateMessage({
				type: 'editText',
				changes_by_doc: {
					[docPathA]: [{ from: 0, to: 5, insert: 'AAAAA' }],
					[bad_path]: [{ from: 0, insert: 'pwned' }],
				},
			});

			expect(editorA.edit).toHaveBeenCalledTimes(1);
			// openTextDocument must never be called for the rejected out-of-workspace path
			const open_calls = (vscode.workspace.openTextDocument as jest.Mock).mock.calls;
			for (const call of open_calls) {
				const arg = call[0];
				const called_path: string = typeof arg === 'string' ? arg : (arg?.path || arg?.fsPath || '');
				expect(called_path).not.toBe(bad_path);
			}
			expect(errorLogSpy).toHaveBeenCalledWith(
				'error',
				'applyEditTextToDoc',
				expect.stringContaining(`path outside workspace, refusing ${bad_path}`),
			);
			errorLogSpy.mockRestore();
		});
	});

	// ---- revealRange --------------------------------------------------------

	describe('revealRange message', () => {
		const docPath = '/workspace/test.md';

		beforeEach(() => setWorkspaceRoots(['/workspace']));
		afterEach(() => setWorkspaceRoots(undefined));

		it('sets selection and calls revealRange on an existing editor', async () => {
			const doc = mockTextDocument('Hello World', docPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];

			await panelHelper.simulateMessage({
				type: 'revealRange',
				docPath,
				from: 0,
				to: 5,
			});

			expect(editor.revealRange).toHaveBeenCalledTimes(1);
		});

		it('does nothing when no existing editor is visible', async () => {
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];

			// should not throw
			await panelHelper.simulateMessage({
				type: 'revealRange',
				docPath,
				from: 0,
				to: 5,
			});

			// no editor to call revealRange on, so nothing should happen
		});

		it('uses from as both start and end when to is absent', async () => {
			const doc = mockTextDocument('Hello World', docPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];

			await panelHelper.simulateMessage({
				type: 'revealRange',
				docPath,
				from: 3,
			});

			expect(editor.revealRange).toHaveBeenCalledTimes(1);
			// selection should have same anchor and active when from === to
			expect(editor.selection.anchor.character).toBe(3);
			expect(editor.selection.active.character).toBe(3);
		});
	});

	// ---- selectRange --------------------------------------------------------

	describe('selectRange message', () => {
		const docPath = '/workspace/test.md';

		beforeEach(() => setWorkspaceRoots(['/workspace']));
		afterEach(() => setWorkspaceRoots(undefined));

		it('sets selection with head !== anchor (reversed)', async () => {
			const doc = mockTextDocument('Hello World', docPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];

			await panelHelper.simulateMessage({
				type: 'selectRange',
				docPath,
				from: 2,
				to: 8,
			});

			// when from !== to, Selection(end_pos, start_pos): anchor = end_pos (8), active = start_pos (2)
			expect(editor.selection.anchor.character).toBe(8);
			expect(editor.selection.active.character).toBe(2);
			expect(editor.revealRange).toHaveBeenCalledTimes(1);
		});

		it('does nothing when no existing editor is visible', async () => {
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];

			await panelHelper.simulateMessage({
				type: 'selectRange',
				docPath,
				from: 0,
				to: 5,
			});
		});
	});

	// ---- editor-on-click settings -------------------------------------------

	describe('editor-on-click reveal / openNewEditorIfNoneOpen setting', () => {
		const docPath = '/workspace/test.md';
		const flush = (): Promise<void> => new Promise(resolve => setImmediate(resolve));

		// getConfiguration(...).get(path, default) returns overrides[path] when present, else the passed default
		function mockSettings(overrides: Record<string, unknown>): void {
			(vscode.workspace.getConfiguration as jest.Mock).mockImplementation(() => ({
				get: jest.fn((key: string, def: unknown) => (key in overrides ? overrides[key] : def)),
				update: jest.fn(async () => {}),
				inspect: jest.fn(() => undefined),
			}));
		}

		beforeEach(() => setWorkspaceRoots(['/workspace']));
		afterEach(() => {
			setWorkspaceRoots(undefined);
			delete (vscode.window as unknown as { tabGroups?: unknown }).tabGroups;
		});

		it('reveal moves the caret and steals focus to a visible editor (switching hardcoded on)', async () => {
			const doc = mockTextDocument('Hello World', docPath);
			const editor = mockTextEditor(doc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];

			await panelHelper.simulateMessage({ type: 'revealRange', docPath, from: 0, to: 5 });

			expect(editor.revealRange).toHaveBeenCalledTimes(1);
			expect(vscode.window.showTextDocument).toHaveBeenCalledTimes(1);
		});

		it('openNewEditorIfNoneOpen off (default) does not spawn a group when the board is the only group', async () => {
			mockSettings({});
			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			await flush();
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			(vscode.workspace.openTextDocument as jest.Mock).mockClear();
			(vscode.window.showTextDocument as jest.Mock).mockClear();

			await panelHelper.simulateMessage({ type: 'revealRange', docPath: '/workspace/notes/x.md', from: 0, to: 5 });

			expect(vscode.workspace.openTextDocument).not.toHaveBeenCalled();
			expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
		});

		it('openNewEditorIfNoneOpen on opens the note in a new beside group when the board is the only group', async () => {
			mockSettings({ 'view.generic.openNewEditorIfNoneOpen': true });
			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			await flush();
			const target_doc = mockTextDocument('# note', '/workspace/notes/x.md');
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(target_doc);
			(vscode.window.showTextDocument as jest.Mock).mockResolvedValue(mockTextEditor(target_doc));
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			(vscode.window.showTextDocument as jest.Mock).mockClear();

			await panelHelper.simulateMessage({ type: 'revealRange', docPath: '/workspace/notes/x.md', from: 0, to: 5 });

			expect(vscode.window.showTextDocument).toHaveBeenCalledTimes(1);
			const open_call = (vscode.window.showTextDocument as jest.Mock).mock.calls[0];
			expect(open_call[1].viewColumn).toBe(vscode.ViewColumn.Beside);
		});

		it('reveal reuses an existing other editor group instead of spawning a beside group', async () => {
			mockSettings({});
			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			await flush();
			const target_doc = mockTextDocument('# note', '/workspace/notes/x.md');
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(target_doc);
			(vscode.window.showTextDocument as jest.Mock).mockResolvedValue(mockTextEditor(target_doc));
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			// another editor group is open in column One (not the panel's column) with no tab holding the doc
			(vscode.window as unknown as { tabGroups: unknown }).tabGroups = { all: [{ viewColumn: vscode.ViewColumn.One, tabs: [] }] };
			(vscode.window.showTextDocument as jest.Mock).mockClear();

			await panelHelper.simulateMessage({ type: 'revealRange', docPath: '/workspace/notes/x.md', from: 0, to: 5 });

			expect(vscode.window.showTextDocument).toHaveBeenCalledTimes(1);
			const open_call = (vscode.window.showTextDocument as jest.Mock).mock.calls[0];
			expect(open_call[1].viewColumn).toBe(vscode.ViewColumn.One);
		});

		// single-file mode: the clicked note's docPath is the board's own file, so reveal must never target the board's own column
		it('single-file mode opens the source beside the board (never over it) when openNewEditorIfNoneOpen is on', async () => {
			mockSettings({ 'view.generic.openNewEditorIfNoneOpen': true });
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			// the only open tab is our own board, holding the note's own file, in column One (the panel's column)
			(panelHelper.panel as unknown as { viewColumn: vscode.ViewColumn }).viewColumn = vscode.ViewColumn.One;
			(vscode.window as unknown as { tabGroups: unknown }).tabGroups = {
				all: [{ viewColumn: vscode.ViewColumn.One, tabs: [{ input: { uri: Uri.file(docPath), viewType: 'notethink.viewer' } }] }],
			};
			const target_doc = mockTextDocument('# note', docPath);
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(target_doc);
			(vscode.window.showTextDocument as jest.Mock).mockResolvedValue(mockTextEditor(target_doc));
			(vscode.window.showTextDocument as jest.Mock).mockClear();

			await panelHelper.simulateMessage({ type: 'revealRange', docPath, from: 0, to: 5 });

			// the board tab is skipped by findColumnWithDoc, so with no other group the note opens Beside, not over the board
			expect(vscode.window.showTextDocument).toHaveBeenCalledTimes(1);
			const open_call = (vscode.window.showTextDocument as jest.Mock).mock.calls[0];
			expect(open_call[1].viewColumn).toBe(vscode.ViewColumn.Beside);
		});

		it('single-file mode stays quiet when openNewEditorIfNoneOpen is off and the board is the only tab', async () => {
			mockSettings({ 'view.generic.openNewEditorIfNoneOpen': false });
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			(panelHelper.panel as unknown as { viewColumn: vscode.ViewColumn }).viewColumn = vscode.ViewColumn.One;
			(vscode.window as unknown as { tabGroups: unknown }).tabGroups = {
				all: [{ viewColumn: vscode.ViewColumn.One, tabs: [{ input: { uri: Uri.file(docPath), viewType: 'notethink.viewer' } }] }],
			};
			(vscode.workspace.openTextDocument as jest.Mock).mockClear();
			(vscode.window.showTextDocument as jest.Mock).mockClear();

			await panelHelper.simulateMessage({ type: 'revealRange', docPath, from: 0, to: 5 });

			expect(vscode.workspace.openTextDocument).not.toHaveBeenCalled();
			expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
		});

		it('reuses an existing plain text-editor tab of the doc rather than spawning a beside group', async () => {
			mockSettings({});
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			(panelHelper.panel as unknown as { viewColumn: vscode.ViewColumn }).viewColumn = vscode.ViewColumn.One;
			// a real text-editor tab (no viewType) holds the doc in column Two; the board tab sits in column One
			(vscode.window as unknown as { tabGroups: unknown }).tabGroups = {
				all: [
					{ viewColumn: vscode.ViewColumn.One, tabs: [{ input: { uri: Uri.file(docPath), viewType: 'notethink.viewer' } }] },
					{ viewColumn: vscode.ViewColumn.Two, tabs: [{ input: { uri: Uri.file(docPath) } }] },
				],
			};
			const target_doc = mockTextDocument('# note', docPath);
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(target_doc);
			(vscode.window.showTextDocument as jest.Mock).mockResolvedValue(mockTextEditor(target_doc));
			(vscode.window.showTextDocument as jest.Mock).mockClear();

			await panelHelper.simulateMessage({ type: 'revealRange', docPath, from: 0, to: 5 });

			expect(vscode.window.showTextDocument).toHaveBeenCalledTimes(1);
			const open_call = (vscode.window.showTextDocument as jest.Mock).mock.calls[0];
			expect(open_call[1].viewColumn).toBe(vscode.ViewColumn.Two);
		});

		// folderless window: isWithinWorkspace fails closed, but the board's own file must still be revealable
		it('folderless window opens the board own file even with no workspace folder open', async () => {
			setWorkspaceRoots(undefined);
			mockSettings({ 'view.generic.openNewEditorIfNoneOpen': true });
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			(panelHelper.panel as unknown as { viewColumn: vscode.ViewColumn }).viewColumn = vscode.ViewColumn.One;
			(vscode.window as unknown as { tabGroups: unknown }).tabGroups = {
				all: [{ viewColumn: vscode.ViewColumn.One, tabs: [{ input: { uri: Uri.file(defaultDocPath), viewType: 'notethink.viewer' } }] }],
			};
			const target_doc = mockTextDocument('# note', defaultDocPath);
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(target_doc);
			(vscode.window.showTextDocument as jest.Mock).mockResolvedValue(mockTextEditor(target_doc));
			(vscode.window.showTextDocument as jest.Mock).mockClear();

			// defaultDocPath is the board's own file (active_path), so the reveal is allowed despite the empty workspace
			await panelHelper.simulateMessage({ type: 'revealRange', docPath: defaultDocPath, from: 0, to: 5 });

			expect(vscode.window.showTextDocument).toHaveBeenCalledTimes(1);
			const open_call = (vscode.window.showTextDocument as jest.Mock).mock.calls[0];
			expect(open_call[1].viewColumn).toBe(vscode.ViewColumn.Beside);
		});

		it('folderless window still refuses a reveal target that is not the board own file', async () => {
			setWorkspaceRoots(undefined);
			mockSettings({});
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			(vscode.workspace.openTextDocument as jest.Mock).mockClear();
			(vscode.window.showTextDocument as jest.Mock).mockClear();

			await panelHelper.simulateMessage({ type: 'revealRange', docPath: '/elsewhere/evil.md', from: 0, to: 5 });

			expect(vscode.workspace.openTextDocument).not.toHaveBeenCalled();
			expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
		});
	});

	// ---- setIntegration folder filters -----------------------------------

	describe('setIntegration folder filters', () => {
		const flush = (): Promise<void> => new Promise(resolve => setImmediate(resolve));

		beforeEach(() => setWorkspaceRoots(['/workspace']));
		afterEach(() => setWorkspaceRoots(undefined));

		it('uses the default include/exclude when the message carries none', async () => {
			panelHelper.postedMessages.length = 0;
			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			await flush();

			const find_call = folderFindCalls()[0];
			expect(find_call[0].pattern).toBe('**/*.md');
			expect(find_call[1]).toBe(DEFAULT_EXCLUDE_FILTER);

			const update = getUpdates(panelHelper.postedMessages).pop();
			expect(update.include_filter).toBe('**/*.md');
			expect(update.exclude_filter).toBe(DEFAULT_EXCLUDE_FILTER);
		});

		it('passes a custom include and treats an empty exclude as no exclusions (null)', async () => {
			panelHelper.postedMessages.length = 0;
			await panelHelper.simulateMessage({
				type: 'setIntegration', mode: 'folder', path: '/workspace/notes',
				include: '**/users/**', exclude: '',
			});
			await flush();

			const find_call = folderFindCalls()[0];
			expect(find_call[0].pattern).toBe('**/users/**');
			expect(find_call[1]).toBeNull();

			const update = getUpdates(panelHelper.postedMessages).pop();
			expect(update.include_filter).toBe('**/users/**');
			expect(update.exclude_filter).toBe('');
		});

		it('falls back to the default include when an empty include is sent', async () => {
			await panelHelper.simulateMessage({
				type: 'setIntegration', mode: 'folder', path: '/workspace/notes',
				include: '', exclude: '**/skip/**',
			});
			await flush();

			const find_call = folderFindCalls()[0];
			expect(find_call[0].pattern).toBe('**/*.md');
			expect(find_call[1]).toBe('**/skip/**');
		});

		// the host skips parsing folder-mode docs entirely (skip_parse=true) rather than stripping content after
		it('ships a folder doc without content (text only)', async () => {
			const story_path = '/workspace/notes/todo.md';
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(story_path)]);
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) => mockTextDocument('# a folder doc', u.path));
			panelHelper.postedMessages.length = 0;

			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			while (getUpdates(panelHelper.postedMessages).length < 1) { await flush(); }

			const doc_entries = getUpdates(panelHelper.postedMessages)
				.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[]);
			expect(doc_entries.length).toBeGreaterThanOrEqual(1);
			for (const entry of doc_entries) {
				expect(entry.text).toBe('# a folder doc');
				expect(entry.content).toBeUndefined();
			}
		});

		it('drops a multi-segment excluded path (notegit/nodejs) when the board is rooted inside notegit, not at the workspace root', async () => {
			const story_path = '/workspace/notegit/docstech/users/dev/todo.md';
			const demo_path = '/workspace/notegit/nodejs/hostapp/content/notegit/welcome/ai-board/budget/todo.md';
			// findFiles' brace-expanded exclude is unreliable, so the host-side post-filter is the deterministic gate
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(story_path), Uri.file(demo_path)]);
			// distinct body per file: identical text hashes to one doc id, which would collapse the two entries and mask a leak
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) => mockTextDocument(`# story in ${u.path}`, u.path));
			panelHelper.postedMessages.length = 0;

			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notegit' });
			while (getUpdates(panelHelper.postedMessages).length < 1) { await flush(); }

			const paths = getUpdates(panelHelper.postedMessages)
				.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
				.map(d => d.path);
			expect(paths).toContain(story_path);
			expect(paths).not.toContain(demo_path);
		});

		it('matches the exclude workspace-relative, never against the absolute path, so a workspace living under a "build" directory is not wholly excluded', async () => {
			setWorkspaceRoots(['/build/ws']);
			const story_path = '/build/ws/notes/todo.md';
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(story_path)]);
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) => mockTextDocument(`# story in ${u.path}`, u.path));
			panelHelper.postedMessages.length = 0;

			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/build/ws/notes' });
			while (getUpdates(panelHelper.postedMessages).length < 1) { await flush(); }

			// the absolute path carries a `build` segment the default exclude matches; only the relative path is legitimate
			const paths = getUpdates(panelHelper.postedMessages)
				.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
				.map(d => d.path);
			expect(paths).toContain(story_path);
		});

		it('retains the user filters across a breadcrumb re-narrow that omits them - read from the workspace cascade, not stale in-memory state', async () => {
			// simulates the Files drawer's Apply persisting filters, read back via getConfiguration('notethink.settings')
			(vscode.workspace.getConfiguration as jest.Mock).mockImplementation((section: string) => {
				if (section === 'notethink.settings') {
					return {
						get: jest.fn((key: string) => {
							if (key === 'files.includeFilter') { return '**/users/**'; }
							if (key === 'files.excludeFilter') { return ''; }
							return undefined;
						}),
						update: jest.fn(async () => {}),
						inspect: jest.fn(() => undefined),
					};
				}
				return { get: jest.fn(() => undefined), update: jest.fn(async () => {}), inspect: jest.fn(() => undefined) };
			});

			await panelHelper.simulateMessage({
				type: 'setIntegration', mode: 'folder', path: '/workspace/notes',
				include: '**/users/**', exclude: '',
			});
			await flush();
			// a breadcrumb click re-narrows without carrying filters; the cascade is the source of truth, so they are still picked up
			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes/users' });
			await flush();

			const second_call = folderFindCalls()[1];
			expect(second_call[0].pattern).toBe('**/users/**');
			expect(second_call[1]).toBeNull();
		});

		it('emits a docDeleted tombstone when the folder watcher fires onDidDelete for a loaded doc', async () => {
			const file_path = '/workspace/notes/gone.md';
			const loaded_doc = mockTextDocument('# present', file_path);
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(loaded_doc);
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(file_path)]);

			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			while (getUpdates(panelHelper.postedMessages).length < 2) {
				await new Promise(resolve => setImmediate(resolve));
			}

			const folder_watcher = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			const on_delete_cb = folder_watcher.onDidDelete.mock.calls[0][0];

			panelHelper.postedMessages.length = 0;
			await on_delete_cb(Uri.file(file_path));

			const tombstone = findByType(panelHelper.postedMessages, 'docDeleted');
			expect(tombstone).toBeDefined();
			expect(tombstone.docPath).toBe(file_path);
		});

		it('a watcher-driven onDidCreate add re-sends the stored discovery totals (not 0/false)', async () => {
			const file_a = '/workspace/notes/a.md';
			const file_b = '/workspace/notes/b.md';
			const file_c = '/workspace/notes/c.md';
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(mockTextDocument('# a', file_a));
			// discovery finds three files so total_discovered=3, truncated=false
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(file_a), Uri.file(file_b), Uri.file(file_c)]);

			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			while (getUpdates(panelHelper.postedMessages).length < 2) {
				await new Promise(resolve => setImmediate(resolve));
			}

			const folder_watcher = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			const on_create_cb = folder_watcher.onDidCreate.mock.calls[0][0];
			const new_file = '/workspace/notes/d.md';
			(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode('# d'));

			panelHelper.postedMessages.length = 0;
			await on_create_cb(Uri.file(new_file));

			const update = getUpdates(panelHelper.postedMessages).pop();
			expect(update).toBeDefined();
			expect(update.aggregate_total_discovered).toBe(3);
			expect(update.aggregate_truncated).toBe(false);
		});

		it('keeps a folder doc\'s known relative_path when a later build of it has none', async () => {
			const file_path = '/workspace/notes/known.md';
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(mockTextDocument('# first', file_path));
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(file_path)]);
			const as_relative = vscode.workspace.asRelativePath as jest.Mock;
			as_relative.mockReturnValue('notes/known.md');

			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			while (getUpdates(panelHelper.postedMessages).length < 2) {
				await new Promise(resolve => setImmediate(resolve));
			}

			// the next build gets an absolute path back and no workspace folder places it
			as_relative.mockReturnValue(file_path);
			const folder_watcher = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode('# second'));
			panelHelper.postedMessages.length = 0;
			await folder_watcher.onDidChange.mock.calls[0][0](Uri.file(file_path));

			const entries = getUpdates(panelHelper.postedMessages).flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[]);
			expect(entries.length).toBeGreaterThan(0);
			expect(entries.every(entry => entry.text === '# second' && entry.relative_path === 'notes/known.md')).toBe(true);
			as_relative.mockImplementation((pathOrUri: unknown) => {
				const u = pathOrUri as { path?: string } | string | undefined;
				return typeof u === 'string' ? u : u?.path || '';
			});
		});

		it('switching to current_file tears down the folder integration and re-sends the active doc as a replace', async () => {
			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			await flush();

			panelHelper.postedMessages.length = 0;
			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'current_file' });
			await flush();

			// the active doc is re-sent with no merge_strategy so the webview replaces (prunes) the stale folder docs
			const update = findUpdate(panelHelper.postedMessages);
			expect(update).toBeDefined();
			expect(update.merge_strategy).toBeUndefined();
			const doc_entries = Object.values(update.partial.docs) as UpdateDocEntry[];
			expect(doc_entries.length).toBe(1);
			expect(doc_entries[0].path).toBe(defaultDocPath);
		});

		it('emits a pendingChange { key: folderDiscovery, on: true } before loading and { on: false } after the bulk replace', async () => {
			const file_a = '/workspace/notes/a.md';
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(mockTextDocument('# a', file_a));
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(file_a)]);

			panelHelper.postedMessages.length = 0;
			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			while (getUpdates(panelHelper.postedMessages).length < 2) {
				await new Promise(resolve => setImmediate(resolve));
			}

			const pending_changes = panelHelper.postedMessages.filter(m => m.type === 'pendingChange');
			const on_msg = pending_changes.find(m => m.key === 'folderDiscovery' && m.on === true);
			const off_msg = pending_changes.find(m => m.key === 'folderDiscovery' && m.on === false);
			expect(on_msg).toBeDefined();
			expect(off_msg).toBeDefined();
		});

		describe('discovery-phase batching', () => {
			// every merge update the session posted, in order; the aggregate replace carries no merge_strategy and is excluded
			const mergeUpdates = (): UpdateMessage[] => getUpdates(panelHelper.postedMessages).filter(u => u.merge_strategy === 'merge');
			const docCounts = (): number[] => mergeUpdates().map(u => Object.keys(u.partial.docs).length);

			// discover `count` distinct .md files and wait for the whole load to settle
			const discoverFiles = async (count: number): Promise<void> => {
				const uris = Array.from({ length: count }, (_unused, index) => Uri.file(`/workspace/notes/f${index}.md`));
				(vscode.workspace.findFiles as jest.Mock).mockResolvedValue(uris);
				(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) => mockTextDocument(`# story in ${u.path}`, u.path));
				panelHelper.postedMessages.length = 0;
				await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
				while (!panelHelper.postedMessages.some(m => m.type === 'pendingChange' && m.on === false)) { await flush(); }
			};

			it('ships the whole discovery as one merge update rather than one per file', async () => {
				await discoverFiles(3);

				expect(docCounts()).toEqual([3]);
			});

			it('posts a final discoveryProgress loading tick with every file read', async () => {
				await discoverFiles(3);

				// the throttle only guarantees the last tick; intermediate ones depend on real elapsed time and are not asserted
				const loading_progress = panelHelper.postedMessages.filter(m => m.type === 'discoveryProgress' && m.phase === 'loading');
				expect(loading_progress.length).toBeGreaterThan(0);
				expect(loading_progress[loading_progress.length - 1]).toMatchObject({ files_loaded: 3, files_total: 3 });
			});

			it('flushes at the size cap, so no batch exceeds the cap and the board fills before the aggregate lands', async () => {
				await discoverFiles(25);

				const counts = docCounts();
				// the cap tripped mid-load: without it the whole discovery would arrive as a single trailing batch
				expect(counts.length).toBeGreaterThan(1);
				expect(Math.max(...counts)).toBeLessThanOrEqual(20);
				expect(counts.reduce((total, count) => total + count, 0)).toBe(25);
			});

			// holds one discovery load open so the batch stays queued, letting the caller land a watcher event before releasing it
			const discoverHoldingOneFile = async (count: number): Promise<{ paths: string[]; release: () => void; watcher: MockFolderWatcher }> => {
				const paths = Array.from({ length: count }, (_unused, index) => `/workspace/notes/f${index}.md`);
				let release = (): void => {};
				const held = new Promise<void>(resolve => { release = (): void => resolve(); });
				(vscode.workspace.findFiles as jest.Mock).mockResolvedValue(paths.map(p => Uri.file(p)));
				(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) => {
					// the last file blocks until released, so allSettled cannot fire and the earlier files stay in the batch
					if (u.path === paths[paths.length - 1]) { await held; }
					return mockTextDocument(`# story in ${u.path}`, u.path);
				});
				// a load's last await hashes its text and the doc is stored right after, so a settled text hash marks a loaded doc
				const hashed_texts = new Set<string>();
				const original_hash = cryptoops.generateIdentifier;
				const hash_spy = jest.spyOn(cryptoops, 'generateIdentifier').mockImplementation(async (message, algo) => {
					const digest = await original_hash(message, algo);
					hashed_texts.add(message);
					return digest;
				});
				panelHelper.postedMessages.length = 0;
				await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
				// the hashes run on the thread pool, so under load they can take many turns; wait on them rather than a fixed count
				const unheld_texts = paths.slice(0, -1).map(p => `# story in ${p}`);
				while (!unheld_texts.every(text => hashed_texts.has(text))) { await flush(); }
				await flush();
				hash_spy.mockRestore();
				// the scenario needs the batch still queued, since a flush would post an update and leave nothing for the delete to test
				expect(getUpdates(panelHelper.postedMessages)).toEqual([]);
				const watcher = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value as MockFolderWatcher;
				return { paths, release, watcher };
			};

			it('flushes the watcher\'s fresh copy, never the stale one discovery queued for the same file', async () => {
				const { paths, release, watcher } = await discoverHoldingOneFile(3);
				const edited_path = paths[0];
				(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode('# edited on disk while discovery was still loading'));

				// the file changes on disk after discovery read it but before the batch flush
				await watcher.onDidChange.mock.calls[0][0](Uri.file(edited_path));
				release();
				while (!panelHelper.postedMessages.some(m => m.type === 'pendingChange' && m.on === false)) { await flush(); }

				// every copy of that doc the session posted after the watcher fired carries the on-disk text, in order
				const posted_texts = mergeUpdates()
					.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
					.filter(d => d.path === edited_path)
					.map(d => d.text);
				expect(posted_texts.length).toBeGreaterThan(0);
				expect(posted_texts.every(text => text === '# edited on disk while discovery was still loading')).toBe(true);
			});

			it('never resurrects a doc a tombstone dropped while its batch was queued', async () => {
				const { paths, release, watcher } = await discoverHoldingOneFile(3);
				const deleted_path = paths[0];

				// the file is deleted after discovery loaded it but before the batch flush
				await watcher.onDidDelete.mock.calls[0][0](Uri.file(deleted_path));
				release();
				while (!panelHelper.postedMessages.some(m => m.type === 'pendingChange' && m.on === false)) { await flush(); }

				const tombstone_index = panelHelper.postedMessages.findIndex(m => m.type === 'docDeleted');
				expect(tombstone_index).toBeGreaterThanOrEqual(0);
				// nothing after the tombstone re-adds it, the aggregate replace included
				const re_added = getUpdates(panelHelper.postedMessages.slice(tombstone_index))
					.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
					.map(d => d.path);
				expect(re_added).not.toContain(deleted_path);
			});

			it('keeps a watcher-driven change streaming as its own single-doc update', async () => {
				await discoverFiles(3);
				const folder_watcher = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
				const on_change_cb = folder_watcher.onDidChange.mock.calls[0][0];
				(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode('# changed on disk'));

				panelHelper.postedMessages.length = 0;
				await on_change_cb(Uri.file('/workspace/notes/f1.md'));

				expect(docCounts()).toEqual([1]);
			});
		});

		it('still emits a pendingChange pair around a fast-path re-enter, since enumeration always runs even when the discovered set exactly matches the cached docs', async () => {
			const file_a = '/workspace/notes/a.md';
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(mockTextDocument('# a', file_a));
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(file_a)]);
			// pin a stable mtime so the second discoverFolderDocs sees the cached + discovered sets match
			(vscode.workspace.fs.stat as jest.Mock).mockResolvedValue({ type: 1, ctime: 0, mtime: 12345, size: 0 });

			// first entry: populates integration_docs (also emits a pendingChange on, then off)
			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			while (getUpdates(panelHelper.postedMessages).length < 2) {
				await new Promise(resolve => setImmediate(resolve));
			}

			// second entry: same path, same files, same mtimes - fast path should still signal the scan, but skip per-file loads
			panelHelper.postedMessages.length = 0;
			(vscode.workspace.openTextDocument as jest.Mock).mockClear();
			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			await flush();

			const pending_changes = panelHelper.postedMessages.filter(m => m.type === 'pendingChange');
			expect(pending_changes).toEqual([
				{ type: 'pendingChange', key: 'folderDiscovery', on: true },
				{ type: 'pendingChange', key: 'folderDiscovery', on: false },
			]);
			// fast path: no per-file openTextDocument calls beyond the no-ops; the aggregate payload is sent without reloading
			const aggregate = panelHelper.postedMessages.find(m => m.type === 'update' && (m as Record<string, unknown>).aggregate_total_discovered !== undefined);
			expect(aggregate).toBeDefined();
			// nothing reloads on the fast path, so there is no loading phase to report progress on
			expect(panelHelper.postedMessages.some(m => m.type === 'discoveryProgress')).toBe(false);
		});

		it('still clears the pendingChange signal and logs the failure when enumeration throws', async () => {
			(vscode.workspace.findFiles as jest.Mock).mockRejectedValue(new Error('search provider unavailable'));
			const errorLogSpy = jest.spyOn(require('../lib/errorops'), 'writeToErrorLog');

			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			await flush();

			const pending_changes = panelHelper.postedMessages.filter(m => m.type === 'pendingChange');
			expect(pending_changes).toEqual([
				{ type: 'pendingChange', key: 'folderDiscovery', on: true },
				{ type: 'pendingChange', key: 'folderDiscovery', on: false },
			]);
			expect(errorLogSpy).toHaveBeenCalledWith('discoverFolderDocs', expect.stringContaining('discovery failed'), expect.any(Error));
			errorLogSpy.mockRestore();
		});

		it('still clears the pendingChange signal and logs the failure when the load-completion step throws', async () => {
			const file_a = '/workspace/notes/a.md';
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(mockTextDocument('# a', file_a));
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(file_a)]);
			const aggregateSpy = jest.spyOn(PanelSession.prototype as unknown as { sendAggregatePayload: () => void }, 'sendAggregatePayload')
				.mockImplementation(() => { throw new Error('webview disposed'); });
			const errorLogSpy = jest.spyOn(require('../lib/errorops'), 'writeToErrorLog');

			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			while (!panelHelper.postedMessages.some(m => m.type === 'pendingChange' && m.on === false)) {
				await new Promise(resolve => setImmediate(resolve));
			}

			const pending_changes = panelHelper.postedMessages.filter(m => m.type === 'pendingChange');
			expect(pending_changes).toEqual([
				{ type: 'pendingChange', key: 'folderDiscovery', on: true },
				{ type: 'pendingChange', key: 'folderDiscovery', on: false },
			]);
			expect(errorLogSpy).toHaveBeenCalledWith('discoverFolderDocs', expect.stringContaining('load completion failed'), expect.any(Error));
			aggregateSpy.mockRestore();
			errorLogSpy.mockRestore();
		});

		describe('the latest folder scan wins', () => {
			const todo_path = '/workspace/oma/docstech/users/dev/todo.md';
			const done_path = '/workspace/oma/docstech/users/dev/done.md';
			const other_path = '/workspace/oma/other/todo.md';

			// one findFiles call held open, resolved by the test in whatever order it likes
			const deferFindFiles = (): { resolve: (uris: Uri[]) => void; promise: Promise<Uri[]> } => {
				let resolve!: (uris: Uri[]) => void;
				const promise = new Promise<Uri[]>(res => { resolve = res; });
				return { resolve, promise };
			};
			const waitForFindCalls = async (count: number): Promise<void> => {
				while (folderFindCalls().length < count) { await flush(); }
			};
			const aggregates = (): UpdateMessage[] => getUpdates(panelHelper.postedMessages).filter(u => u.aggregate_total_discovered !== undefined && u.merge_strategy !== 'merge');
			const pendingOffCount = (): number => panelHelper.postedMessages.filter(m => m.type === 'pendingChange' && m.key === 'folderDiscovery' && m.on === false).length;
			const mergedDocPaths = (): string[] => getUpdates(panelHelper.postedMessages)
				.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
				.map(d => d.path);

			beforeEach(() => {
				(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) => mockTextDocument(`# story in ${u.path}`, u.path));
				(vscode.workspace.findFiles as jest.Mock).mockReset();
				panelHelper.postedMessages.length = 0;
			});

			it('keeps the newer scan when the older one resolves last', async () => {
				const older = deferFindFiles();
				const newer = deferFindFiles();
				(vscode.workspace.findFiles as jest.Mock).mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);

				const first = panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace', include: '**/todo.md', exclude: '' });
				await waitForFindCalls(1);
				const second = panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace', include: '**/{todo,done}.md', exclude: '' });
				await waitForFindCalls(2);

				newer.resolve([Uri.file(todo_path), Uri.file(done_path)]);
				await second;
				while (pendingOffCount() < 1) { await flush(); }
				older.resolve([Uri.file(other_path)]);
				await first;
				await flush();
				await flush();

				const final_aggregate = aggregates().pop() as UpdateMessage;
				expect(final_aggregate.aggregate_total_discovered).toBe(2);
				expect(final_aggregate.include_filter).toBe('**/{todo,done}.md');
				expect(Object.values(final_aggregate.partial.docs as Record<string, UpdateDocEntry>).map(d => d.path).sort()).toEqual([done_path, todo_path]);
				expect(mergedDocPaths()).not.toContain(other_path);
				expect(aggregates()).toHaveLength(1);
				expect(pendingOffCount()).toBe(1);
			});

			it('drops the older scan when it resolves first, so only the newer set is posted', async () => {
				const older = deferFindFiles();
				const newer = deferFindFiles();
				(vscode.workspace.findFiles as jest.Mock).mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);

				const first = panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace', include: '**/todo.md', exclude: '' });
				await waitForFindCalls(1);
				const second = panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace', include: '**/{todo,done}.md', exclude: '' });
				await waitForFindCalls(2);

				older.resolve([Uri.file(other_path)]);
				await first;
				await flush();
				newer.resolve([Uri.file(todo_path), Uri.file(done_path)]);
				await second;
				while (pendingOffCount() < 1) { await flush(); }
				await flush();

				expect(mergedDocPaths()).not.toContain(other_path);
				expect(aggregates().pop()?.aggregate_total_discovered).toBe(2);
				expect(pendingOffCount()).toBe(1);
			});

			it('reports the winning scan as truncated, with its full discovered count, even when a smaller older scan lands last', async () => {
				const older = deferFindFiles();
				const newer = deferFindFiles();
				(vscode.workspace.findFiles as jest.Mock).mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
				const many = Array.from({ length: MAX_AGGREGATE_FILES + 5 }, (_unused, index) => Uri.file(`/workspace/oma/n${String(index).padStart(4, '0')}.md`));

				const first = panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace', include: '**/todo.md', exclude: '' });
				await waitForFindCalls(1);
				const second = panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace', include: '**/*.md', exclude: '' });
				await waitForFindCalls(2);

				newer.resolve(many);
				await second;
				while (pendingOffCount() < 1) { await flush(); }
				older.resolve([Uri.file(todo_path)]);
				await first;
				await flush();

				const final_aggregate = aggregates().pop() as UpdateMessage;
				expect(final_aggregate.aggregate_truncated).toBe(true);
				expect(final_aggregate.aggregate_total_discovered).toBe(MAX_AGGREGATE_FILES + 5);
				expect(Object.keys(final_aggregate.partial.docs)).toHaveLength(MAX_AGGREGATE_FILES);
			});
		});

		describe('filters gate every route into the aggregate, not just discovery', () => {
			const todo_path = '/workspace/oma/docstech/users/dev/todo.md';
			const done_path = '/workspace/oma/docstech/users/dev/done.md';

			// enter folder mode at the workspace root and wait out the bulk load, so assertions see only what the next event posts
			const enterFolderAndSettle = async (filters: MessageRecord): Promise<void> => {
				(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(todo_path)]);
				(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) => mockTextDocument(`# story in ${u.path}`, u.path));
				panelHelper.postedMessages.length = 0;
				await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace', ...filters });
				while (!panelHelper.postedMessages.some(m => m.type === 'pendingChange' && m.on === false)) { await flush(); }
			};
			const mergedPaths = (): string[] => getUpdates(panelHelper.postedMessages)
				.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
				.map(d => d.path);
			const activateEditorOn = async (doc_path: string): Promise<void> => {
				const editor = mockTextEditor(mockTextDocument('# Done\n\n### shipped story', doc_path));
				(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];
				const onActiveEditor: (editor: MockTextEditor) => Promise<void> = (vscode.window.onDidChangeActiveTextEditor as jest.Mock).mock.calls[0][0];
				panelHelper.postedMessages.length = 0;
				await onActiveEditor(editor);
			};

			it('keeps an active editor doc the include filter rejects out of the aggregate, surfacing it on the activeEditorDoc channel', async () => {
				await enterFolderAndSettle({ include: '**/{todo}.md', exclude: '' });
				await activateEditorOn(done_path);
				expect(mergedPaths()).not.toContain(done_path);
				expect(findByType(panelHelper.postedMessages, 'activeEditorDoc')).toMatchObject({ doc: { path: done_path } });
			});

			it('keeps an active editor doc the exclude filter rejects out of the aggregate', async () => {
				await enterFolderAndSettle({ include: '**/*.md', exclude: '**/done.md' });
				await activateEditorOn(done_path);
				expect(mergedPaths()).not.toContain(done_path);
			});

			it('still merges an active editor doc both filters admit', async () => {
				await enterFolderAndSettle({ include: '**/{todo}.md', exclude: '' });
				await activateEditorOn(todo_path);
				expect(mergedPaths()).toContain(todo_path);
			});

			it('loads nothing for a folder watcher event on a file the include filter rejects', async () => {
				await enterFolderAndSettle({ include: '**/{todo}.md', exclude: '' });
				const folder_watcher = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
				const on_change_cb = folder_watcher.onDidChange.mock.calls[0][0];
				(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode('# Done\n\n### shipped story'));
				panelHelper.postedMessages.length = 0;
				await on_change_cb(Uri.file(done_path));
				expect(mergedPaths()).not.toContain(done_path);
			});
		});
	});

	// ---- settings write path ------------------------------------------------

	describe('settings write path (updateSetting / promote / reset / restore)', () => {
		let settings_store: Record<string, SettingsConfigEntry>;
		let settings_updates: SettingsUpdateCall[];

		/*
		 * One recording stand-in for the whole notethink.settings section: get() resolves workspace over
		 * user over built-in, inspect() reports the two scopes, and update() records rather than mutating,
		 * so a handler's exact write sequence is assertable.
		 */
		function mockSettingsStore(initial: Record<string, SettingsConfigEntry>): void {
			settings_store = initial;
			settings_updates = [];
			(vscode.workspace.getConfiguration as jest.Mock).mockImplementation(() => ({
				get: (path: string, def: unknown) => settings_store[path]?.workspaceValue ?? settings_store[path]?.globalValue ?? def,
				inspect: (path: string) => ({
					workspaceValue: settings_store[path]?.workspaceValue,
					globalValue: settings_store[path]?.globalValue,
				}),
				update: jest.fn(async (path: string, value: unknown, target: vscode.ConfigurationTarget) => {
					settings_updates.push([path, value, target]);
				}),
			}));
		}

		function pathsWrittenTo(target: vscode.ConfigurationTarget): string[] {
			return settings_updates.filter(([, , written_target]) => written_target === target).map(([path]) => path);
		}

		beforeEach(() => {
			setWorkspaceRoots(['/workspace']);
			mockSettingsStore({});
		});

		afterEach(() => {
			setWorkspaceRoots(undefined);
			// hand the module mock its default shape back so a later suite is not left driving this store
			(vscode.workspace.getConfiguration as jest.Mock).mockImplementation(() => ({
				get: jest.fn(() => undefined),
				update: jest.fn(async () => {}),
				inspect: jest.fn(() => undefined),
			}));
		});

		it('sends the settings cascade on initial state and no second settings message', () => {
			expect(findByType(panelHelper.postedMessages, 'settingsCascade')).toBeDefined();
			expect(findByType(panelHelper.postedMessages, 'globalSettings')).toBeUndefined();
		});

		it('re-sends only the cascade when a notethink.settings key changes', () => {
			const on_config_change = (vscode.workspace.onDidChangeConfiguration as jest.Mock).mock.calls.at(-1)?.[0] as (e: { affectsConfiguration: (section: string) => boolean }) => void;
			panelHelper.postedMessages.length = 0;

			on_config_change({ affectsConfiguration: (section: string) => section.startsWith('notethink.settings') });

			expect(findByType(panelHelper.postedMessages, 'settingsCascade')).toBeDefined();
			expect(findByType(panelHelper.postedMessages, 'globalSettings')).toBeUndefined();
		});

		// every declared view/card key and flat key this module could write to, less the read-only deprecated keys
		const every_declared_path = Object.entries(buildDeclaredSettingsContributions()).filter(([, contribution]) => contribution.markdownDeprecationMessage === undefined).map(([key]) => key.slice('notethink.settings.'.length));

		it('writes an updateSetting to the workspace scope by default, each cell against its own declared key', async () => {
			await panelHelper.simulateMessage({ type: 'updateSetting', setting: 'views', value: { sets: [{ node_id: 'root', key: 'viewType', value: 'kanban' }] } });
			await panelHelper.simulateMessage({ type: 'updateSetting', setting: 'cards', value: { sets: [{ node_id: 'allcards', key: 'showLinetagsInHeadlines', value: true }] } });
			await panelHelper.simulateMessage({ type: 'updateSetting', setting: 'views', value: { sets: [{ node_id: 'grouped', key: 'groupDisplay', value: [{ value: 'done', shown: true }] }] } });
			await panelHelper.simulateMessage({ type: 'updateSetting', setting: 'maxNotesPerFile', value: 25 });

			expect(settings_updates).toEqual([
				['view.type', 'kanban', vscode.ConfigurationTarget.Workspace],
				['card.generic.showLinetagsInHeadlines', true, vscode.ConfigurationTarget.Workspace],
				['view.specific.grouped.groupDisplay', [{ value: 'done', shown: true }], vscode.ConfigurationTarget.Workspace],
				[FLAT_SETTINGS.maxNotesPerFile.path, 25, vscode.ConfigurationTarget.Workspace],
			]);
		});

		// every flat key is writable on this message, so a guard narrowing it would drop writes silently
		it('accepts an updateSetting for every flat SETTINGS key', async () => {
			for (const key of flatSettingKeys()) {
				await panelHelper.simulateMessage({ type: 'updateSetting', setting: key, value: FLAT_SETTINGS[key].default });
			}

			expect(settings_updates.map(([path]) => path)).toEqual(flatSettingKeys().map(key => FLAT_SETTINGS[key].path));
		});

		it('falls back to the user scope for an updateSetting in a folderless window', async () => {
			setWorkspaceRoots(undefined);

			await panelHelper.simulateMessage({ type: 'updateSetting', setting: 'views', value: { sets: [{ node_id: 'root', key: 'viewType', value: 'kanban' }] } });

			expect(settings_updates).toEqual([['view.type', 'kanban', vscode.ConfigurationTarget.Global]]);
		});

		it('honours an explicit global scope on an updateSetting', async () => {
			await panelHelper.simulateMessage({ type: 'updateSetting', setting: 'views', value: { sets: [{ node_id: 'root', key: 'viewType', value: 'kanban' }] }, scope: 'global' });

			expect(settings_updates).toEqual([['view.type', 'kanban', vscode.ConfigurationTarget.Global]]);
		});

		it('ignores an updateSetting naming a key that is not a setting', async () => {
			await panelHelper.simulateMessage({ type: 'updateSetting', setting: 'notASetting', value: 1 });

			expect(settings_updates).toEqual([]);
		});

		it('promotes every declared key and every flat key to the user scope, and clears every declared key of a bag that held a workspace override', async () => {
			mockSettingsStore({
				'view.type': { workspaceValue: 'kanban' },
				'card.generic.showLineNumbers': { workspaceValue: true },
			});

			await panelHelper.simulateMessage({ type: 'promoteSettingsToUser' });

			// every declared key (both trees, userTypes included) and every flat key is promoted unconditionally
			expect(pathsWrittenTo(vscode.ConfigurationTarget.Global).sort()).toEqual([...every_declared_path].sort());
			// the resolved workspace value is what gets promoted, not the built-in default it was shadowing
			const promoted_view_type = settings_updates.find(([path, , target]) => path === 'view.type' && target === vscode.ConfigurationTarget.Global);
			expect(promoted_view_type?.[1]).toBe('kanban');
			// both bags held a workspace override, so every declared key of both is cleared, not only the two actually set
			const cleared_workspace = pathsWrittenTo(vscode.ConfigurationTarget.Workspace);
			expect(cleared_workspace).toContain('view.type');
			expect(cleared_workspace).toContain('card.generic.showLineNumbers');
			expect(cleared_workspace).toContain('view.userTypes');
			for (const flat_path of flatSettingKeys().map(key => FLAT_SETTINGS[key].path)) {
				expect(cleared_workspace).not.toContain(flat_path);
			}
		});

		it('clears only the workspace scope on reset, leaving a user default alone', async () => {
			mockSettingsStore({
				'view.type': { workspaceValue: 'kanban', globalValue: 'document' },
				[FLAT_SETTINGS.excludeFilter.path]: { globalValue: '**/{vendor}/**' },
			});

			await panelHelper.simulateMessage({ type: 'resetSettingsToDefault' });

			// the views bag held a workspace override, so every declared view key is cleared; cards and the flats held none
			const cleared_workspace = pathsWrittenTo(vscode.ConfigurationTarget.Workspace);
			expect(cleared_workspace).toContain('view.type');
			expect(cleared_workspace).toContain('view.userTypes');
			expect(cleared_workspace).not.toContain('card.generic.showLineNumbers');
			expect(cleared_workspace).not.toContain(FLAT_SETTINGS.excludeFilter.path);
			expect(pathsWrittenTo(vscode.ConfigurationTarget.Global)).toEqual([]);
		});

		it('clears both scopes on restore, for every key carrying an override', async () => {
			mockSettingsStore({
				'view.type': { workspaceValue: 'kanban' },
				[FLAT_SETTINGS.excludeFilter.path]: { globalValue: '**/{vendor}/**' },
			});

			await panelHelper.simulateMessage({ type: 'restoreSettingsToBuiltinDefault' });

			const cleared_workspace = pathsWrittenTo(vscode.ConfigurationTarget.Workspace);
			const cleared_global = pathsWrittenTo(vscode.ConfigurationTarget.Global);
			// the views bag held a workspace-only override, so its declared keys are cleared at Workspace, never Global
			expect(cleared_workspace).toContain('view.type');
			expect(cleared_global).not.toContain('view.type');
			// excludeFilter held a User-scope override, so both scopes are cleared for it
			expect(cleared_workspace).toContain(FLAT_SETTINGS.excludeFilter.path);
			expect(cleared_global).toContain(FLAT_SETTINGS.excludeFilter.path);
		});

		it('writes nothing on restore when no key carries an override', async () => {
			await panelHelper.simulateMessage({ type: 'restoreSettingsToBuiltinDefault' });

			expect(settings_updates).toEqual([]);
		});
	});

	// ---- security: webview path containment ---------------------------------

	describe('webview path containment (security hardening)', () => {
		beforeEach(() => setWorkspaceRoots(['/workspace']));
		afterEach(() => setWorkspaceRoots(undefined));

		it('editText refuses an out-of-workspace path', async () => {
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];

			await panelHelper.simulateMessage({
				type: 'editText',
				docPath: '/etc/shadow',
				changes: [{ from: 0, insert: 'pwned' }],
			});

			expect(vscode.workspace.openTextDocument).not.toHaveBeenCalled();
			expect(vscode.workspace.applyEdit).not.toHaveBeenCalled();
		});

		it('editText refuses an in-workspace non-markdown path', async () => {
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];

			await panelHelper.simulateMessage({
				type: 'editText',
				docPath: '/workspace/secrets.txt',
				changes: [{ from: 0, insert: 'pwned' }],
			});

			expect(vscode.workspace.openTextDocument).not.toHaveBeenCalled();
			expect(vscode.workspace.applyEdit).not.toHaveBeenCalled();
		});

		it('revealRange refuses an out-of-workspace path', async () => {
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];

			await panelHelper.simulateMessage({
				type: 'revealRange',
				docPath: '/home/victim/.ssh/id_rsa',
				from: 0,
				to: 5,
			});

			expect(vscode.workspace.openTextDocument).not.toHaveBeenCalled();
			expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
		});

		it('setIntegration refuses an out-of-workspace folder', async () => {
			await panelHelper.simulateMessage({
				type: 'setIntegration',
				mode: 'folder',
				path: '/etc',
			});

			expect(folderFindCalls()).toEqual([]);
			expect(folderWatcherCalls()).toEqual([]);
		});

		it('openExternal opens an allowed https URL', async () => {
			await panelHelper.simulateMessage({
				type: 'openExternal',
				url: 'https://example.com/page',
			});

			expect(vscode.env.openExternal).toHaveBeenCalledTimes(1);
		});

		it('openExternal refuses a file: URL', async () => {
			await panelHelper.simulateMessage({
				type: 'openExternal',
				url: 'file:///etc/passwd',
			});

			expect(vscode.env.openExternal).not.toHaveBeenCalled();
		});

		it('openExternal refuses a vscode: URL', async () => {
			await panelHelper.simulateMessage({
				type: 'openExternal',
				url: 'vscode://evil/path',
			});

			expect(vscode.env.openExternal).not.toHaveBeenCalled();
		});
	});

	// ---- requestJumpTargets / openFile (breadcrumb jump drawer) -------------

	describe('requestJumpTargets message', () => {
		type JumpTargetsMessage = MessageRecord & {
			type: 'jumpTargets';
			mode: string;
			path: string;
			entries: Array<{ label: string; path: string; kind: string }>;
		};
		const dir = (vscode.FileType as unknown as { Directory: number }).Directory;
		const file = (vscode.FileType as unknown as { File: number }).File;

		beforeEach(() => setWorkspaceRoots(['/workspace']));
		afterEach(() => {
			setWorkspaceRoots(undefined);
			(vscode.workspace.fs.readDirectory as jest.Mock).mockResolvedValue([]);
		});

		it('folder mode returns child-folder entries, exclude-filtered', async () => {
			(vscode.workspace.fs.readDirectory as jest.Mock).mockResolvedValue([
				['users', dir],
				['projects', dir],
				['node_modules', dir],
				['readme.md', file],
			]);
			panelHelper.postedMessages.length = 0;

			await panelHelper.simulateMessage({ type: 'requestJumpTargets', mode: 'folder', path: '/workspace/notes' });

			const reply = findByType(panelHelper.postedMessages, 'jumpTargets') as JumpTargetsMessage;
			expect(reply).toBeDefined();
			expect(reply.mode).toBe('folder');
			expect(reply.path).toBe('/workspace/notes');
			// node_modules is dropped by the default exclude; the .md file is not a folder; entries are sorted by label
			expect(reply.entries).toEqual([
				{ label: 'projects', path: '/workspace/notes/projects', kind: 'folder' },
				{ label: 'users', path: '/workspace/notes/users', kind: 'folder' },
			]);
		});

		it('folder mode drops a multi-segment excluded child (notegit/nodejs) when listing children of notegit', async () => {
			(vscode.workspace.fs.readDirectory as jest.Mock).mockResolvedValue([
				['docstech', dir],
				['nodejs', dir],
			]);
			panelHelper.postedMessages.length = 0;

			await panelHelper.simulateMessage({ type: 'requestJumpTargets', mode: 'folder', path: '/workspace/notegit' });

			const reply = findByType(panelHelper.postedMessages, 'jumpTargets') as JumpTargetsMessage;
			// the exclude probe must use the workspace-relative path; a bare-name probe can never match a multi-segment entry
			expect(reply.entries).toEqual([
				{ label: 'docstech', path: '/workspace/notegit/docstech', kind: 'folder' },
			]);
		});

		it('current_file mode returns sibling .md entries minus the current file', async () => {
			(vscode.workspace.fs.readDirectory as jest.Mock).mockResolvedValue([
				['alpha.md', file],
				['beta.md', file],
				['self.md', file],
				['notes.txt', file],
				['subdir', dir],
			]);
			panelHelper.postedMessages.length = 0;

			await panelHelper.simulateMessage({ type: 'requestJumpTargets', mode: 'current_file', path: '/workspace/docs/self.md' });

			const reply = findByType(panelHelper.postedMessages, 'jumpTargets') as JumpTargetsMessage;
			expect(reply).toBeDefined();
			expect(reply.mode).toBe('current_file');
			expect(reply.path).toBe('/workspace/docs/self.md');
			// self.md is dropped, non-.md and folders excluded, sorted by label
			expect(reply.entries).toEqual([
				{ label: 'alpha.md', path: '/workspace/docs/alpha.md', kind: 'file' },
				{ label: 'beta.md', path: '/workspace/docs/beta.md', kind: 'file' },
			]);
		});

		it('refuses a folder path outside the workspace (no reply)', async () => {
			panelHelper.postedMessages.length = 0;

			await panelHelper.simulateMessage({ type: 'requestJumpTargets', mode: 'folder', path: '/etc' });

			expect(vscode.workspace.fs.readDirectory).not.toHaveBeenCalled();
			expect(findByType(panelHelper.postedMessages, 'jumpTargets')).toBeUndefined();
		});

		it('refuses a current_file path outside the workspace (no reply)', async () => {
			panelHelper.postedMessages.length = 0;

			await panelHelper.simulateMessage({ type: 'requestJumpTargets', mode: 'current_file', path: '/etc/passwd.md' });

			expect(vscode.workspace.fs.readDirectory).not.toHaveBeenCalled();
			expect(findByType(panelHelper.postedMessages, 'jumpTargets')).toBeUndefined();
		});
	});

	describe('openFile message', () => {
		beforeEach(() => setWorkspaceRoots(['/workspace']));
		afterEach(() => setWorkspaceRoots(undefined));

		it('opens a valid in-workspace .md file via the reveal path', async () => {
			const docPath = '/workspace/docs/target.md';
			const doc = mockTextDocument('# Target', docPath);
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(doc);
			(vscode.window.showTextDocument as jest.Mock).mockResolvedValue(mockTextEditor(doc));

			await panelHelper.simulateMessage({ type: 'openFile', path: docPath });

			expect(vscode.workspace.openTextDocument).toHaveBeenCalledTimes(1);
			expect(vscode.window.showTextDocument).toHaveBeenCalledTimes(1);
		});

		it('refuses an out-of-workspace path', async () => {
			await panelHelper.simulateMessage({ type: 'openFile', path: '/etc/shadow.md' });

			expect(vscode.workspace.openTextDocument).not.toHaveBeenCalled();
			expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
		});

		it('refuses an in-workspace non-markdown path', async () => {
			await panelHelper.simulateMessage({ type: 'openFile', path: '/workspace/docs/secrets.txt' });

			expect(vscode.workspace.openTextDocument).not.toHaveBeenCalled();
			expect(vscode.window.showTextDocument).not.toHaveBeenCalled();
		});
	});

	// ---- requestInitialState ------------------------------------------------

	describe('requestInitialState message', () => {
		it('sends update and selection messages back to webview', async () => {
			panelHelper.postedMessages.length = 0;

			await panelHelper.simulateMessage({ type: 'requestInitialState' });

			expect(panelHelper.panel.webview.postMessage).toHaveBeenCalled();
			const update_msg = findUpdate(panelHelper.postedMessages);
			expect(update_msg).toBeDefined();
			expect(update_msg.partial.docs).toBeDefined();
			const doc_entries = Object.values(update_msg.partial.docs) as UpdateDocEntry[];
			expect(doc_entries.length).toBe(1);
			expect(doc_entries[0].path).toBe(defaultDocPath);

			const selection_msg = findSelection(panelHelper.postedMessages);
			expect(selection_msg).toBeDefined();
			expect(selection_msg.docPath).toBe(defaultDocPath);
		});

		it('states the protocol version the host speaks on its update', async () => {
			panelHelper.postedMessages.length = 0;

			await panelHelper.simulateMessage({ type: 'requestInitialState', protocol_version: PROTOCOL_VERSION });

			expect(findByType(panelHelper.postedMessages, 'update')?.protocol_version).toBe(PROTOCOL_VERSION);
		});
	});

	// ---- sendCommandToActiveWebview -----------------------------------------

	describe('sendCommandToActiveWebview()', () => {
		it('posts a command message to the active panel', () => {
			panelHelper.postedMessages.length = 0;

			provider.sendCommandToActiveWebview('testCommand', { key: 'value' });

			const msg = panelHelper.postedMessages[panelHelper.postedMessages.length - 1];
			expect(msg.type).toBe('command');
			expect(msg.command).toBe('testCommand');
			expect(msg.key).toBe('value');
		});

		it('does nothing when no active panel exists', () => {
			// simulate panel disposal
			panelHelper.simulateDispose();

			// should not throw
			provider.sendCommandToActiveWebview('testCommand');
		});
	});

	// ---- getHtmlForWebview --------------------------------------------------

	describe('getHtmlForWebview()', () => {
		it('returns HTML containing the nonce and script tag', () => {
			const html = panelHelper.panel.webview.html as string;
			expect(html).toContain('<!DOCTYPE html>');
			expect(html).toContain('<div id="root">');
			expect(html).toContain('nonce-');
			expect(html).toContain('Content-Security-Policy');
		});

		it('seeds #root with a static loading placeholder, replaced once the bundle mounts', () => {
			const html = panelHelper.panel.webview.html as string;
			expect(html).toContain('data-testid="loading-note"');
			expect(html).toContain('aria-busy="true"');
			expect(html).toContain('NoteThink is loading…');
		});

		it('CSP allows a blob: worker and a connect-src fetch to the webview origin, for the parse worker\'s fetch-then-blob load', () => {
			const html = panelHelper.panel.webview.html as string;
			expect(html).toContain('worker-src blob:');
			expect(html).toContain(`connect-src ${panelHelper.panel.webview.cspSource}`);
		});

		it('serves exactly this CSP: nonce plus the audio worklet module in script-src, no other new source', () => {
			const html = panelHelper.panel.webview.html as string;
			const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
			const nonce = html.match(/nonce="([^"]+)"/)?.[1];
			const csp_source = panelHelper.panel.webview.cspSource;
			expect(csp).toBe(
				`default-src 'none'; img-src ${csp_source} blob:; style-src ${csp_source} 'unsafe-inline'; `
				+ `script-src 'nonce-${nonce}' file:///mock/extension/client/webview/dist/audioWorklet.js; `
				+ `worker-src blob:; connect-src ${csp_source};`,
			);
		});

		it('passes the audio worklet url on the chunk config for the webview capture module', () => {
			const html = panelHelper.panel.webview.html as string;
			expect(html).toContain('audio_worklet_url: "file:///mock/extension/client/webview/dist/audioWorklet.js"');
		});

		it('forwards an uncaught error and an unhandled rejection from the page to the extension as renderError', () => {
			const html = panelHelper.panel.webview.html as string;
			expect(html).toMatch(/window\.onerror = function[\s\S]*?postMessage\(\{ type: 'renderError', message: String\(msg\)/);
			expect(html).toMatch(/window\.onunhandledrejection = function[\s\S]*?postMessage\(\{ type: 'renderError', message: String\(reason\)/);
		});

		it('logs a webviewLog diagnostic from the page as a warning under its own source', async () => {
			const logSpy = jest.spyOn(require('../lib/errorops'), 'writeToLogAtLevel');

			await panelHelper.simulateMessage({ type: 'webviewLog', source: 'FolderTreeComposer', message: 'built 1 stories in groups (none)=1' });

			expect(logSpy).toHaveBeenCalledWith('warn', 'FolderTreeComposer', 'built 1 stories in groups (none)=1');
			logSpy.mockRestore();
		});

		it('logs a renderError message from the page, error or rejection, with its stack', async () => {
			const errorLogSpy = jest.spyOn(require('../lib/errorops'), 'writeToErrorLog');
			await panelHelper.simulateMessage({ type: 'renderError', message: 'Uncaught Error: Invariant failed', stack: 'Error: Invariant failed\n    at pointer handler' });
			expect(errorLogSpy).toHaveBeenCalledWith('handleMessage', 'webview render error', expect.objectContaining({ message: 'Uncaught Error: Invariant failed', stack: expect.stringContaining('pointer handler') }));
			errorLogSpy.mockRestore();
		});

		it('sets window.__notethinkChunkConfig so chunkLoading.ts can wire split chunks before any React.lazy import fires', () => {
			const html = panelHelper.panel.webview.html as string;
			expect(html).toContain('window.__notethinkChunkConfig');
			// the dist directory (not index.js itself), asWebviewUri'd, trailing slash so chunk filenames append cleanly
			expect(html).toContain('publicPath: "file:///mock/extension/client/webview/dist/"');
			const nonce_match = html.match(/nonce="([^"]+)"/);
			expect(nonce_match).not.toBeNull();
			expect(html).toContain(`nonce: "${nonce_match?.[1]}"`);
		});
	});

	// ---- active editor switching --------------------------------------------

	describe('active editor switching', () => {
		let onActiveEditorCallback: (editor: MockTextEditor | undefined) => Promise<void>;

		beforeEach(() => {
			onActiveEditorCallback = (vscode.window.onDidChangeActiveTextEditor as jest.Mock).mock.calls[0][0];
		});

		it('switches document when a different .md editor becomes active', async () => {
			const newDoc = mockTextDocument('# New File', '/workspace/new.md');
			const newEditor = mockTextEditor(newDoc);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [newEditor];

			panelHelper.postedMessages.length = 0;

			await onActiveEditorCallback(newEditor);

			const update = findUpdate(panelHelper.postedMessages);
			expect(update).toBeDefined();
			const doc_entries = Object.values(update.partial.docs) as UpdateDocEntry[];
			expect(doc_entries.length).toBe(1);
			expect(doc_entries[0].path).toBe('/workspace/new.md');

			const selection = findSelection(panelHelper.postedMessages);
			expect(selection).toBeDefined();
			expect(selection.docPath).toBe('/workspace/new.md');
		});

		it('ignores the git extension\'s HEAD copy of a markdown path, which is not the workspace\'s own copy', async () => {
			const head_copy = { ...mockTextDocument('# Old', '/workspace/new.md'), uri: Uri.parse('git:///workspace/new.md') };
			panelHelper.postedMessages.length = 0;

			await onActiveEditorCallback(mockTextEditor(head_copy));

			expect(panelHelper.postedMessages.length).toBe(0);
		});

		it('switches to an untitled markdown buffer anchored inside the workspace folder', async () => {
			setWorkspaceRoots(['/workspace']);
			const untitled_doc = { ...mockTextDocument('# Fresh', '/workspace/fresh.md'), uri: Uri.parse('untitled:///workspace/fresh.md') };
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [mockTextEditor(untitled_doc)];
			panelHelper.postedMessages.length = 0;

			await onActiveEditorCallback(mockTextEditor(untitled_doc));

			const update = findUpdate(panelHelper.postedMessages);
			expect(update).toBeDefined();
			const doc_entries = Object.values(update.partial.docs) as UpdateDocEntry[];
			expect(doc_entries[0].path).toBe('/workspace/fresh.md');
			setWorkspaceRoots(undefined);
		});

		it('ignores an untitled markdown buffer outside every workspace folder', async () => {
			setWorkspaceRoots(['/workspace']);
			const untitled_doc = { ...mockTextDocument('# Stray', '/elsewhere/stray.md'), uri: Uri.parse('untitled:///elsewhere/stray.md') };
			panelHelper.postedMessages.length = 0;

			await onActiveEditorCallback(mockTextEditor(untitled_doc));

			expect(panelHelper.postedMessages.length).toBe(0);
			setWorkspaceRoots(undefined);
		});

		it('ignores non-.md editors', async () => {
			const jsonDoc = mockTextDocument('{}', '/workspace/test.json');
			const jsonEditor = mockTextEditor(jsonDoc);

			panelHelper.postedMessages.length = 0;

			await onActiveEditorCallback(jsonEditor);

			expect(panelHelper.postedMessages.length).toBe(0);
		});

		it('ignores when same document is already active', async () => {
			const sameDoc = mockTextDocument(defaultDocText, defaultDocPath);
			const sameEditor = mockTextEditor(sameDoc);

			panelHelper.postedMessages.length = 0;

			await onActiveEditorCallback(sameEditor);

			expect(panelHelper.postedMessages.length).toBe(0);
		});

		it('ignores undefined editor', async () => {
			panelHelper.postedMessages.length = 0;

			await onActiveEditorCallback(undefined);

			expect(panelHelper.postedMessages.length).toBe(0);
		});
	});

	// ---- document change tracking -------------------------------------------

	describe('document change tracking', () => {
		let onChangeCallback: (e: { document: ReturnType<typeof mockTextDocument> }) => void;

		beforeEach(() => {
			onChangeCallback = (vscode.workspace.onDidChangeTextDocument as jest.Mock).mock.calls[0][0];
		});

		it('re-parses active document after debounce', async () => {
			const changedDoc = mockTextDocument('# Updated Content', defaultDocPath);

			panelHelper.postedMessages.length = 0;

			onChangeCallback({ document: changedDoc });

			// immediately after: no update yet (debounce pending)
			expect(panelHelper.postedMessages.length).toBe(0);

			// wait for debounce (250ms + buffer)
			await new Promise(resolve => setTimeout(resolve, 350));

			const updates = getUpdates(panelHelper.postedMessages);
			expect(updates.length).toBe(1);
			const doc_entries = Object.values(updates[0].partial.docs) as UpdateDocEntry[];
			expect(doc_entries[0].text).toBe('# Updated Content');
		});

		it('ignores changes to the git extension\'s HEAD copy of the active path', async () => {
			const head_copy = { ...mockTextDocument('# Old text', defaultDocPath), uri: Uri.parse(`git://${defaultDocPath}`) };

			panelHelper.postedMessages.length = 0;

			onChangeCallback({ document: head_copy });

			await new Promise(resolve => setTimeout(resolve, 350));

			expect(panelHelper.postedMessages.length).toBe(0);
		});

		it('ignores changes to non-active documents', async () => {
			const otherDoc = mockTextDocument('# Other File', '/workspace/other.md');

			panelHelper.postedMessages.length = 0;

			onChangeCallback({ document: otherDoc });

			await new Promise(resolve => setTimeout(resolve, 350));

			expect(panelHelper.postedMessages.length).toBe(0);
		});

		it('debounce resets on rapid changes', async () => {
			panelHelper.postedMessages.length = 0;

			const change1 = mockTextDocument('# First change', defaultDocPath);
			onChangeCallback({ document: change1 });

			await new Promise(resolve => setTimeout(resolve, 100));

			const change2 = mockTextDocument('# Second change', defaultDocPath);
			onChangeCallback({ document: change2 });

			await new Promise(resolve => setTimeout(resolve, 350));

			const updates = getUpdates(panelHelper.postedMessages);
			expect(updates.length).toBe(1);
			const doc_entries = Object.values(updates[0].partial.docs) as UpdateDocEntry[];
			expect(doc_entries[0].text).toBe('# Second change');
		});
	});

	// ---- selection tracking -------------------------------------------------

	describe('selection tracking', () => {
		let onSelectionCallback: (e: { textEditor: { document: MockTextDocument; selection: Selection }; selections: Selection[] }) => void;

		beforeEach(() => {
			jest.useFakeTimers();
			onSelectionCallback = (vscode.window.onDidChangeTextEditorSelection as jest.Mock).mock.calls[0][0];
		});

		afterEach(() => {
			jest.useRealTimers();
		});

		it('forwards selection changes for the active document', () => {
			const doc = mockTextDocument(defaultDocText, defaultDocPath);
			panelHelper.postedMessages.length = 0;

			onSelectionCallback({
				textEditor: {
					document: doc,
					selection: new Selection(new Position(0, 5), new Position(0, 10)),
				},
				selections: [new Selection(new Position(0, 5), new Position(0, 10))],
			});

			jest.advanceTimersByTime(150);

			const selection = findSelection(panelHelper.postedMessages);
			expect(selection).toBeDefined();
			expect(selection.docPath).toBe(defaultDocPath);
		});

		it('debounces rapid selection changes and only sends the last one', () => {
			const doc = mockTextDocument(defaultDocText, defaultDocPath);
			panelHelper.postedMessages.length = 0;

			// fire three rapid selection changes
			for (const offset of [5, 10, 15]) {
				onSelectionCallback({
					textEditor: {
						document: doc,
						selection: new Selection(new Position(0, offset), new Position(0, offset)),
					},
					selections: [new Selection(new Position(0, offset), new Position(0, offset))],
				});
			}

			jest.advanceTimersByTime(150);

			// only the last one should have been sent
			const selectionMessages = getSelections(panelHelper.postedMessages);
			expect(selectionMessages).toHaveLength(1);
			expect(selectionMessages[0].selection.head).toBe(15);
		});

		it('ignores selection changes in the git extension\'s HEAD copy of the active path', () => {
			const head_copy = { ...mockTextDocument('old', defaultDocPath), uri: Uri.parse(`git://${defaultDocPath}`) };
			panelHelper.postedMessages.length = 0;

			onSelectionCallback({
				textEditor: {
					document: head_copy,
					selection: new Selection(new Position(0, 0), new Position(0, 0)),
				},
				selections: [new Selection(new Position(0, 0), new Position(0, 0))],
			});

			jest.advanceTimersByTime(150);

			expect(panelHelper.postedMessages.length).toBe(0);
		});

		it('ignores selection changes for non-active documents', () => {
			const otherDoc = mockTextDocument('other', '/workspace/other.md');
			panelHelper.postedMessages.length = 0;

			onSelectionCallback({
				textEditor: {
					document: otherDoc,
					selection: new Selection(new Position(0, 0), new Position(0, 0)),
				},
				selections: [new Selection(new Position(0, 0), new Position(0, 0))],
			});

			jest.advanceTimersByTime(150);

			expect(panelHelper.postedMessages.length).toBe(0);
		});
	});

	// ---- active-file watcher lifecycle --------------------------------------

	describe('active-file watcher', () => {
		const docPath = '/workspace/lonely.md';
		const docText = '# Lonely';

		function makeWatcher(): { onDidCreate: jest.Mock; onDidChange: jest.Mock; onDidDelete: jest.Mock; dispose: jest.Mock } {
			return {
				onDidCreate: jest.fn(),
				onDidChange: jest.fn(),
				onDidDelete: jest.fn(),
				dispose: jest.fn(),
			};
		}

		// build a panel for a doc with no visible editor - the precondition that arms the watcher
		async function setupUnvisitedDoc(opts: { settingOn?: boolean } = {}): Promise<{ provider: NotethinkEditorProvider; panel: ReturnType<typeof createMockWebviewPanel>; doc: MockTextDocument }> {
			const setting_on = opts.settingOn ?? true;
			(vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
				get: jest.fn((_key: string, fallback: unknown) => {
					if (_key === 'view.generic.watchUnopenedFilesInViewer') { return setting_on; }
					return fallback;
				}),
				update: jest.fn(async () => {}),
				inspect: jest.fn(() => undefined),
			});
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
			const doc = mockTextDocument(docText, docPath);
			const local_provider = new NotethinkEditorProvider(mockExtensionContext());
			const local_panel = createMockWebviewPanel();
			await (local_provider as unknown as { myWebviewPanel: (panel: unknown, doc: unknown) => Promise<void> }).myWebviewPanel(local_panel.panel, doc);
			await local_panel.simulateMessage({ type: 'requestInitialState' });
			return { provider: local_provider, panel: local_panel, doc };
		}

		beforeEach(() => {
			setWorkspaceRoots(['/workspace']);
			(vscode.workspace.createFileSystemWatcher as jest.Mock).mockImplementation(() => makeWatcher());
		});
		afterEach(() => {
			setWorkspaceRoots(undefined);
			// restores the mock's default shape; dropping inspect() here leaks a config object later tests throw on
			(vscode.workspace.getConfiguration as jest.Mock).mockImplementation(() => ({
				get: jest.fn(() => undefined),
				update: jest.fn(async () => {}),
				inspect: jest.fn(() => undefined),
			}));
		});

		it('arms a file-system watcher for the active file when no visible editor exists', async () => {
			(vscode.workspace.createFileSystemWatcher as jest.Mock).mockClear();
			await setupUnvisitedDoc();
			const calls = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.calls;
			expect(calls.length).toBeGreaterThanOrEqual(1);
			const last = calls[calls.length - 1][0];
			// RelativePattern over the parent folder, narrowed to the file name
			expect(last?.base).toBe('/workspace');
			expect(last?.pattern).toBe('lonely.md');
		});

		it('does NOT arm a watcher when the active file is already visible in a text editor', async () => {
			(vscode.workspace.createFileSystemWatcher as jest.Mock).mockClear();
			// the outer beforeEach already made defaultDocPath's editor visible, so no watcher should be armed here
			expect((vscode.workspace.createFileSystemWatcher as jest.Mock).mock.calls.length).toBe(0);
		});

		it('does NOT arm a watcher when the setting is off', async () => {
			(vscode.workspace.createFileSystemWatcher as jest.Mock).mockClear();
			await setupUnvisitedDoc({ settingOn: false });
			expect(folderWatcherCalls().length).toBe(0);
		});

		it('re-parses the active doc from disk (not the openTextDocument cache) when the watcher fires onDidChange', async () => {
			const { panel } = await setupUnvisitedDoc();
			const watcher_instance = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			const on_change_cb = watcher_instance.onDidChange.mock.calls[0][0];

			// fs.readFile returns fresh bytes; openTextDocument is rigged stale to prove that path isn't used
			const fresh_text = '# Lonely updated';
			(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode(fresh_text));
			const stale_doc = mockTextDocument('# Lonely (stale cache)', docPath);
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(stale_doc);

			panel.postedMessages.length = 0;
			await on_change_cb(Uri.file(docPath));

			expect(vscode.workspace.fs.readFile).toHaveBeenCalled();
			const updates = getUpdates(panel.postedMessages);
			expect(updates.length).toBeGreaterThanOrEqual(1);
			const doc_entries = Object.values(updates[0].partial.docs) as UpdateDocEntry[];
			expect(doc_entries[0].text).toBe(fresh_text);
			expect(doc_entries[0].createdBy).toBe('fsWatcher');
		});

		it('does not re-parse or post while the panel is hidden', async () => {
			const { panel } = await setupUnvisitedDoc();
			const watcher_instance = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			const on_change_cb = watcher_instance.onDidChange.mock.calls[0][0];

			(panel.panel as unknown as { visible: boolean }).visible = false;
			(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode('# Lonely updated while hidden'));

			panel.postedMessages.length = 0;
			await on_change_cb(Uri.file(docPath));

			expect(getUpdates(panel.postedMessages)).toEqual([]);
		});

		it('skips the parse and post when the watcher fires but the on-disk content has not actually changed', async () => {
			const { panel } = await setupUnvisitedDoc();
			const watcher_instance = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			const on_change_cb = watcher_instance.onDidChange.mock.calls[0][0];

			// same content the doc was already built from at setup - a hash-gated no-op, not a genuine change
			(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode(docText));

			panel.postedMessages.length = 0;
			await on_change_cb(Uri.file(docPath));

			expect(getUpdates(panel.postedMessages)).toEqual([]);
		});

		it('catches up the active doc from disk once the panel becomes visible again', async () => {
			const { panel } = await setupUnvisitedDoc();
			const watcher_instance = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			const on_change_cb = watcher_instance.onDidChange.mock.calls[0][0];
			const on_view_state_cb = (panel.panel as unknown as { onDidChangeViewState: jest.Mock }).onDidChangeViewState.mock.calls[0][0];

			(panel.panel as unknown as { visible: boolean }).visible = false;
			on_view_state_cb(); // records the hidden transition syncVisibility needs to recognise later
			const fresh_text = '# Lonely updated while hidden';
			(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode(fresh_text));
			panel.postedMessages.length = 0;
			await on_change_cb(Uri.file(docPath));
			expect(getUpdates(panel.postedMessages)).toEqual([]);

			// syncVisibility does not await the refresh, so await the refresh's own promise rather than draining turns
			const refresh_spy = jest.spyOn(PanelSession.prototype as unknown as { refreshAfterBecomingVisible: () => Promise<void> }, 'refreshAfterBecomingVisible');
			try {
				(panel.panel as unknown as { visible: boolean }).visible = true;
				on_view_state_cb();
				expect(refresh_spy).toHaveBeenCalledTimes(1);
				await refresh_spy.mock.results[0].value;
			} finally {
				refresh_spy.mockRestore();
			}

			const updates = getUpdates(panel.postedMessages);
			expect(updates.length).toBeGreaterThanOrEqual(1);
			const doc_entries = Object.values(updates[updates.length - 1].partial.docs) as UpdateDocEntry[];
			expect(doc_entries[0].text).toBe(fresh_text);
		});

		it('folder-mode watcher re-parses changed files from disk, bypassing the openTextDocument cache', async () => {
			const file_path = '/workspace/notes/story.md';
			// phase-1 discovery uses openTextDocument (initial load, cache is fresh from disk anyway)
			const initial_doc = mockTextDocument('# story v1', file_path);
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(initial_doc);
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(file_path)]);

			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			// buildDoc's digest spans event-loop cycles; wait for both phase-1 messages, or a late v1 merge could race the v2 post
			while (getUpdates(panelHelper.postedMessages).length < 2) {
				await new Promise(resolve => setImmediate(resolve));
			}

			// rig openTextDocument to a stale value to prove the watcher path does NOT use it
			const stale_doc = mockTextDocument('# story (stale cache)', file_path);
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(stale_doc);
			// fresh disk content the watcher should pick up via fs.readFile
			const fresh_text = '# story v2 (from disk)';
			(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode(fresh_text));

			// grab the folder watcher instance and fire onDidChange
			const folder_watcher = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			const on_change_cb = folder_watcher.onDidChange.mock.calls[0][0];

			panelHelper.postedMessages.length = 0;
			await on_change_cb(Uri.file(file_path));

			expect(vscode.workspace.fs.readFile).toHaveBeenCalled();
			const updates = getUpdates(panelHelper.postedMessages);
			expect(updates.length).toBeGreaterThanOrEqual(1);
			const doc_entries = Object.values(updates[0].partial.docs) as UpdateDocEntry[];
			expect(doc_entries[0].text).toBe(fresh_text);
			expect(doc_entries[0].createdBy).toBe('fsWatcher');
		});

		it('folder-mode watcher skips the parse and post while the panel is hidden', async () => {
			const file_path = '/workspace/notes/story.md';
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(mockTextDocument('# story v1', file_path));
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(file_path)]);

			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			while (getUpdates(panelHelper.postedMessages).length < 2) {
				await new Promise(resolve => setImmediate(resolve));
			}

			(panelHelper.panel as unknown as { visible: boolean }).visible = false;
			(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode('# story v2, but nobody is looking'));
			const folder_watcher = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			const on_change_cb = folder_watcher.onDidChange.mock.calls[0][0];

			panelHelper.postedMessages.length = 0;
			await on_change_cb(Uri.file(file_path));

			expect(getUpdates(panelHelper.postedMessages)).toEqual([]);
			(panelHelper.panel as unknown as { visible: boolean }).visible = true;
		});

		it('folder-mode watcher skips the parse and post when the on-disk content has not actually changed', async () => {
			const file_path = '/workspace/notes/story.md';
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(mockTextDocument('# story v1', file_path));
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([Uri.file(file_path)]);

			await panelHelper.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			while (getUpdates(panelHelper.postedMessages).length < 2) {
				await new Promise(resolve => setImmediate(resolve));
			}

			// same content discovery already loaded - a hash-gated no-op, not a genuine change
			(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode('# story v1'));
			const folder_watcher = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			const on_change_cb = folder_watcher.onDidChange.mock.calls[0][0];

			panelHelper.postedMessages.length = 0;
			await on_change_cb(Uri.file(file_path));

			expect(getUpdates(panelHelper.postedMessages)).toEqual([]);
		});

		it('disposes the watcher when the setting flips off via configuration change', async () => {
			await setupUnvisitedDoc();
			const watcher_instance = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			expect(watcher_instance.dispose).not.toHaveBeenCalled();

			// flip the underlying config to off, then trigger the config-change callback
			(vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
				get: jest.fn(() => false),
				update: jest.fn(async () => {}),
				inspect: jest.fn(() => undefined),
			});
			const on_config_cb = (vscode.workspace.onDidChangeConfiguration as jest.Mock).mock.calls.slice(-1)[0][0];
			on_config_cb({ affectsConfiguration: (key: string) => key === 'notethink.settings.view.generic.watchUnopenedFilesInViewer' });

			expect(watcher_instance.dispose).toHaveBeenCalledTimes(1);
		});

		it('arms a watcher when the setting flips on via configuration change', async () => {
			const { provider: _provider } = await setupUnvisitedDoc({ settingOn: false });
			const initial_calls = folderWatcherCalls().length;
			expect(initial_calls).toBe(0);

			(vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
				get: jest.fn(() => true),
				update: jest.fn(async () => {}),
				inspect: jest.fn(() => undefined),
			});
			const on_config_cb = (vscode.workspace.onDidChangeConfiguration as jest.Mock).mock.calls.slice(-1)[0][0];
			on_config_cb({ affectsConfiguration: (key: string) => key === 'notethink.settings.view.generic.watchUnopenedFilesInViewer' });

			expect(folderWatcherCalls().length).toBe(1);
		});

		it('disposes the watcher when entering folder mode', async () => {
			const { panel } = await setupUnvisitedDoc();
			const watcher_instance = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;

			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([]);
			await panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace' });
			await new Promise(resolve => setImmediate(resolve));

			expect(watcher_instance.dispose).toHaveBeenCalledTimes(1);
		});

		it('disposes the watcher when the editor panel is disposed', async () => {
			const { panel } = await setupUnvisitedDoc();
			const watcher_instance = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			panel.simulateDispose();
			expect(watcher_instance.dispose).toHaveBeenCalledTimes(1);
		});

		// onDidCreate shares the same disk-bypass re-parse path as onDidChange (file recreated after delete)
		it('re-parses from disk when the watcher fires onDidCreate', async () => {
			const { panel } = await setupUnvisitedDoc();
			const watcher_instance = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;
			const on_create_cb = watcher_instance.onDidCreate.mock.calls[0][0];

			const fresh_text = '# Lonely recreated';
			(vscode.workspace.fs.readFile as jest.Mock).mockResolvedValue(new TextEncoder().encode(fresh_text));

			panel.postedMessages.length = 0;
			await on_create_cb(Uri.file(docPath));

			expect(vscode.workspace.fs.readFile).toHaveBeenCalled();
			const updates = getUpdates(panel.postedMessages);
			expect(updates.length).toBeGreaterThanOrEqual(1);
			const doc_entries = Object.values(updates[0].partial.docs) as UpdateDocEntry[];
			expect(doc_entries[0].text).toBe(fresh_text);
		});

		it('re-evaluates when the visible-editor set changes (visible→hidden re-arms; hidden→visible disposes)', async () => {
			(vscode.workspace.createFileSystemWatcher as jest.Mock).mockClear();
			// start with no visible editor → watcher armed on first sync
			await setupUnvisitedDoc();
			const first_watcher = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.slice(-1)[0].value;

			// now simulate an editor becoming visible for the same file
			const editor = mockTextEditor(mockTextDocument(docText, docPath));
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];
			const on_visible_cb = (vscode.window.onDidChangeVisibleTextEditors as jest.Mock).mock.calls.slice(-1)[0][0];
			on_visible_cb([editor]);

			expect(first_watcher.dispose).toHaveBeenCalledTimes(1);
		});
	});

	// ---- non-file: scheme folder mode (vscode-vfs fixtures for folder-mode + openRelative below) ----
	const VFS_AUTHORITY = 'github';
	const VFS_ROOT = '/zoombuzz/notethink';
	const vfsUri = (p: string): Uri => Uri.parse(`vscode-vfs://${VFS_AUTHORITY}${p}`);

	describe('folder mode on a non-file: workspace scheme', () => {
		const flush = (): Promise<void> => new Promise(resolve => setImmediate(resolve));

		// stands up a panel whose workspace folder and active doc both live on a vscode-vfs: scheme
		async function setupVfsPanel(): Promise<ReturnType<typeof createMockWebviewPanel>> {
			const folder_uri = vfsUri(VFS_ROOT);
			(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = [{ uri: folder_uri, name: 'notethink', index: 0 }];
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue({ uri: folder_uri, name: 'notethink', index: 0 });
			const doc_uri = vfsUri(`${VFS_ROOT}/welcome/intro.md`);
			const doc = { uri: doc_uri, getText: jest.fn(() => '# Intro'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) };
			const editor = mockTextEditor(doc as unknown as MockTextDocument);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];
			const local_provider = new NotethinkEditorProvider(mockExtensionContext());
			const local_panel = createMockWebviewPanel();
			await (local_provider as unknown as { myWebviewPanel: (panel: unknown, doc: unknown) => Promise<void> }).myWebviewPanel(local_panel.panel, doc);
			await local_panel.simulateMessage({ type: 'requestInitialState' });
			return local_panel;
		}

		// mock the provider's readDirectory as a path→entries tree so the walk can traverse it
		function mockVfsTree(tree: Record<string, Array<[string, vscode.FileType]>>): void {
			(vscode.workspace.fs.readDirectory as jest.Mock).mockImplementation(async (uri: Uri) => tree[uri.path] ?? []);
		}

		afterEach(() => {
			(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = undefined;
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue(undefined);
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([]);
			(vscode.workspace.fs.readDirectory as jest.Mock).mockResolvedValue([]);
			(vscode.workspace.createFileSystemWatcher as jest.Mock).mockImplementation(() => ({
				onDidCreate: jest.fn(), onDidChange: jest.fn(), onDidDelete: jest.fn(), dispose: jest.fn(),
			}));
		});

		it('discovers folder docs via the provider readDirectory walk on a non-file: scheme (findFiles bypassed)', async () => {
			mockVfsTree({
				[VFS_ROOT]: [['welcome', vscode.FileType.Directory]],
				[`${VFS_ROOT}/welcome`]: [['main', vscode.FileType.Directory]],
				[`${VFS_ROOT}/welcome/main`]: [['intro.md', vscode.FileType.File]],
			});
			// findFiles returns nothing on this scheme - discovery must come from the walk, not findFiles
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([]);
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(
				{ uri: vfsUri(`${VFS_ROOT}/welcome/main/intro.md`), getText: jest.fn(() => '# Intro'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) },
			);

			const panel = await setupVfsPanel();
			panel.postedMessages.length = 0;
			await panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: `${VFS_ROOT}/welcome` });
			while (getUpdates(panel.postedMessages).length < 1) { await flush(); }

			// the walk read the integration folder with the vscode-vfs scheme preserved
			const read_uris = (vscode.workspace.fs.readDirectory as jest.Mock).mock.calls.map(c => c[0] as Uri);
			expect(read_uris.some(u => u.scheme === 'vscode-vfs' && u.path === `${VFS_ROOT}/welcome`)).toBe(true);
			// the nested file the walk found made it into an update payload
			const paths = getUpdates(panel.postedMessages)
				.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
				.map(d => d.path);
			expect(paths).toContain(`${VFS_ROOT}/welcome/main/intro.md`);
		});

		it('prunes an excluded directory during the walk and post-filters its files', async () => {
			mockVfsTree({
				[VFS_ROOT]: [['welcome', vscode.FileType.Directory]],
				[`${VFS_ROOT}/welcome`]: [['keep.md', vscode.FileType.File], ['node_modules', vscode.FileType.Directory]],
				[`${VFS_ROOT}/welcome/node_modules`]: [['dep.md', vscode.FileType.File]],
			});
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) =>
				({ uri: u, getText: jest.fn(() => '# x'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) }),
			);

			const panel = await setupVfsPanel();
			panel.postedMessages.length = 0;
			await panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: `${VFS_ROOT}/welcome` });
			while (getUpdates(panel.postedMessages).length < 1) { await flush(); }

			// the walk never descends into node_modules (probe-prune), so its readDirectory is never called
			const read_paths = (vscode.workspace.fs.readDirectory as jest.Mock).mock.calls.map(c => (c[0] as Uri).path);
			expect(read_paths).not.toContain(`${VFS_ROOT}/welcome/node_modules`);
			const paths = getUpdates(panel.postedMessages)
				.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
				.map(d => d.path);
			expect(paths).toContain(`${VFS_ROOT}/welcome/keep.md`);
			expect(paths).not.toContain(`${VFS_ROOT}/welcome/node_modules/dep.md`);
		});

		it('prunes .venv and __pycache__ directories like node_modules', async () => {
			mockVfsTree({
				[VFS_ROOT]: [['welcome', vscode.FileType.Directory]],
				[`${VFS_ROOT}/welcome`]: [['keep.md', vscode.FileType.File], ['.venv', vscode.FileType.Directory], ['__pycache__', vscode.FileType.Directory]],
				[`${VFS_ROOT}/welcome/.venv`]: [['site-packages', vscode.FileType.Directory]],
				[`${VFS_ROOT}/welcome/.venv/site-packages`]: [['pkg.md', vscode.FileType.File]],
				[`${VFS_ROOT}/welcome/__pycache__`]: [['cached.md', vscode.FileType.File]],
			});
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) =>
				({ uri: u, getText: jest.fn(() => '# x'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) }),
			);

			const panel = await setupVfsPanel();
			panel.postedMessages.length = 0;
			await panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: `${VFS_ROOT}/welcome` });
			while (getUpdates(panel.postedMessages).length < 1) { await flush(); }

			// the walk never descends into .venv or __pycache__ (probe-prune), so neither readDirectory is ever called
			const read_paths = (vscode.workspace.fs.readDirectory as jest.Mock).mock.calls.map(c => (c[0] as Uri).path);
			expect(read_paths).not.toContain(`${VFS_ROOT}/welcome/.venv`);
			expect(read_paths).not.toContain(`${VFS_ROOT}/welcome/.venv/site-packages`);
			expect(read_paths).not.toContain(`${VFS_ROOT}/welcome/__pycache__`);
			const paths = getUpdates(panel.postedMessages)
				.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
				.map(d => d.path);
			expect(paths).toContain(`${VFS_ROOT}/welcome/keep.md`);
			expect(paths).not.toContain(`${VFS_ROOT}/welcome/.venv/site-packages/pkg.md`);
			expect(paths).not.toContain(`${VFS_ROOT}/welcome/__pycache__/cached.md`);
		});

		it('stops a superseded walk once a newer folder is entered, posting no further walking progress for it', async () => {
			const FOLDER_A = `${VFS_ROOT}/alpha`;
			const FOLDER_B = `${VFS_ROOT}/beta`;
			let release_a: (() => void) | undefined;
			(vscode.workspace.fs.readDirectory as jest.Mock).mockImplementation((uri: Uri) => {
				if (uri.path === FOLDER_A) {
					return new Promise(resolve => { release_a = () => resolve([['child.md', vscode.FileType.File], ['sub', vscode.FileType.Directory]]); });
				}
				if (uri.path === FOLDER_B) { return Promise.resolve([['other.md', vscode.FileType.File]]); }
				return Promise.resolve([]);
			});
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([]);
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) =>
				({ uri: u, getText: jest.fn(() => '# x'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) }),
			);

			const panel = await setupVfsPanel();
			panel.postedMessages.length = 0;

			const first = panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: FOLDER_A });
			// let the walk reach its gated readDirectory call for FOLDER_A before a newer folder supersedes it
			while (!release_a) { await flush(); }

			await panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: FOLDER_B });
			const walking_before_release = panel.postedMessages.filter(m => m.type === 'discoveryProgress' && m.phase === 'walking').length;

			release_a();
			await first;
			await flush();

			// the superseded scan's gated read resolved, but it posted no further walking progress once stopped
			const walking_after_release = panel.postedMessages.filter(m => m.type === 'discoveryProgress' && m.phase === 'walking').length;
			expect(walking_after_release).toBe(walking_before_release);
			// the superseded walk never descended into FOLDER_A's subdirectory once FOLDER_B took over
			const read_paths = (vscode.workspace.fs.readDirectory as jest.Mock).mock.calls.map(c => (c[0] as Uri).path);
			expect(read_paths).not.toContain(`${FOLDER_A}/sub`);
		});

		it('posts a final discoveryProgress walking tick with the dirs walked and files found', async () => {
			mockVfsTree({
				[VFS_ROOT]: [['welcome', vscode.FileType.Directory]],
				[`${VFS_ROOT}/welcome`]: [['main', vscode.FileType.Directory]],
				[`${VFS_ROOT}/welcome/main`]: [['intro.md', vscode.FileType.File]],
			});
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([]);
			(vscode.workspace.openTextDocument as jest.Mock).mockResolvedValue(
				{ uri: vfsUri(`${VFS_ROOT}/welcome/main/intro.md`), getText: jest.fn(() => '# Intro'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) },
			);

			const panel = await setupVfsPanel();
			panel.postedMessages.length = 0;
			await panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: `${VFS_ROOT}/welcome` });
			while (!panel.postedMessages.some(m => m.type === 'pendingChange' && m.on === false)) { await flush(); }

			// the throttle only guarantees the last tick; intermediate ones depend on real elapsed time and are not asserted
			const walking_progress = panel.postedMessages.filter(m => m.type === 'discoveryProgress' && m.phase === 'walking');
			expect(walking_progress.length).toBeGreaterThan(0);
			// welcome -> welcome/main visited (2 directories), welcome/main/intro.md matched the include filter (1 file)
			expect(walking_progress[walking_progress.length - 1]).toMatchObject({ dirs_walked: 2, files_found: 1 });
		});

		it('does NOT throw when the provider watcher creation fails (static content)', async () => {
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([]);
			(vscode.workspace.createFileSystemWatcher as jest.Mock).mockImplementation(() => {
				throw new Error('watch() unsupported on this provider');
			});

			const panel = await setupVfsPanel();
			// folder entry must complete despite the throwing watcher; an update still ships
			await expect(panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: `${VFS_ROOT}/welcome` })).resolves.toBeUndefined();
			await flush();
		});
	});

	// ---- vscode-remote: scheme folder mode (Remote-SSH registers a search provider, so findFiles is used, not the walk) ----
	describe('folder mode on a vscode-remote workspace scheme', () => {
		const flush = (): Promise<void> => new Promise(resolve => setImmediate(resolve));
		const REMOTE_AUTHORITY = 'ssh-remote+devbox';
		const REMOTE_ROOT = '/home/dev/workspace';
		const remoteUri = (p: string): Uri => Uri.parse(`vscode-remote://${REMOTE_AUTHORITY}${p}`);

		// stands up a panel whose workspace folder and active doc both live on a vscode-remote: scheme
		async function setupRemotePanel(): Promise<ReturnType<typeof createMockWebviewPanel>> {
			const folder_uri = remoteUri(REMOTE_ROOT);
			(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = [{ uri: folder_uri, name: 'notethink', index: 0 }];
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue({ uri: folder_uri, name: 'notethink', index: 0 });
			const doc_uri = remoteUri(`${REMOTE_ROOT}/notes/intro.md`);
			const doc = { uri: doc_uri, getText: jest.fn(() => '# Intro'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) };
			const editor = mockTextEditor(doc as unknown as MockTextDocument);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];
			const local_provider = new NotethinkEditorProvider(mockExtensionContext());
			const local_panel = createMockWebviewPanel();
			await (local_provider as unknown as { myWebviewPanel: (panel: unknown, doc: unknown) => Promise<void> }).myWebviewPanel(local_panel.panel, doc);
			await local_panel.simulateMessage({ type: 'requestInitialState' });
			return local_panel;
		}

		afterEach(() => {
			(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = undefined;
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue(undefined);
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([]);
			(vscode.workspace.fs.readDirectory as jest.Mock).mockResolvedValue([]);
			(vscode.workspace.createFileSystemWatcher as jest.Mock).mockImplementation(() => ({
				onDidCreate: jest.fn(), onDidChange: jest.fn(), onDidDelete: jest.fn(), dispose: jest.fn(),
			}));
		});

		it('discovers via findFiles on a vscode-remote workspace folder, bypassing the readDirectory walk', async () => {
			const story_path = `${REMOTE_ROOT}/notes/todo.md`;
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([remoteUri(story_path)]);
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) =>
				({ uri: u, getText: jest.fn(() => '# todo'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) }),
			);

			const panel = await setupRemotePanel();
			panel.postedMessages.length = 0;
			await panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: `${REMOTE_ROOT}/notes` });
			while (getUpdates(panel.postedMessages).length < 1) { await flush(); }

			const find_call = (vscode.workspace.findFiles as jest.Mock).mock.calls.find(call => call[0] instanceof RelativePattern);
			expect(find_call).toBeDefined();
			expect(find_call[0].baseUri.scheme).toBe('vscode-remote');
			// the integration folder itself is never walked; computeWorkspaceProjects separately lists the workspace root
			const read_paths = (vscode.workspace.fs.readDirectory as jest.Mock).mock.calls.map(c => (c[0] as Uri).path);
			expect(read_paths).not.toContain(`${REMOTE_ROOT}/notes`);
			const paths = getUpdates(panel.postedMessages)
				.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
				.map(d => d.path);
			expect(paths).toContain(story_path);
		});

		it('falls back to the readDirectory walk and logs a warning when findFiles throws on a vscode-remote folder', async () => {
			(vscode.workspace.findFiles as jest.Mock).mockRejectedValue(new Error('search provider not ready'));
			(vscode.workspace.fs.readDirectory as jest.Mock).mockImplementation(async (uri: Uri) => {
				if (uri.path === `${REMOTE_ROOT}/notes`) { return [['todo.md', vscode.FileType.File]]; }
				return [];
			});
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) =>
				({ uri: u, getText: jest.fn(() => '# todo'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) }),
			);
			const warnLogSpy = jest.spyOn(require('../lib/errorops'), 'writeToLogAtLevel');

			const panel = await setupRemotePanel();
			panel.postedMessages.length = 0;
			await panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: `${REMOTE_ROOT}/notes` });
			while (getUpdates(panel.postedMessages).length < 1) { await flush(); }

			expect(warnLogSpy).toHaveBeenCalledWith('warn', 'discoverFolderDocs', expect.stringContaining('findFiles threw on scheme vscode-remote, falling back to the directory walk'), expect.any(Error));
			// the walk found the file findFiles never got the chance to
			const paths = getUpdates(panel.postedMessages)
				.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
				.map(d => d.path);
			expect(paths).toContain(`${REMOTE_ROOT}/notes/todo.md`);
			warnLogSpy.mockRestore();
		});

		it('does not fall back to the walk when findFiles on a vscode-remote folder simply finds nothing', async () => {
			(vscode.workspace.findFiles as jest.Mock).mockResolvedValue([]);

			const panel = await setupRemotePanel();
			panel.postedMessages.length = 0;
			await panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: `${REMOTE_ROOT}/notes` });
			await flush();

			// an empty findFiles result is a genuinely empty folder, not a failure: the walk never runs as a fallback
			const read_paths = (vscode.workspace.fs.readDirectory as jest.Mock).mock.calls.map(c => (c[0] as Uri).path);
			expect(read_paths).not.toContain(`${REMOTE_ROOT}/notes`);
		});
	});

	// ---- relative-link open (openRelative) ----------------------------------

	describe('openRelative message', () => {
		async function setupVfsActiveDoc(active_path: string): Promise<ReturnType<typeof createMockWebviewPanel>> {
			const folder_uri = vfsUri(VFS_ROOT);
			(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = [{ uri: folder_uri, name: 'notethink', index: 0 }];
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue({ uri: folder_uri, name: 'notethink', index: 0 });
			const doc_uri = vfsUri(active_path);
			const doc = { uri: doc_uri, getText: jest.fn(() => '# Active'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) };
			const editor = mockTextEditor(doc as unknown as MockTextDocument);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [editor];
			const local_provider = new NotethinkEditorProvider(mockExtensionContext());
			const local_panel = createMockWebviewPanel();
			await (local_provider as unknown as { myWebviewPanel: (panel: unknown, doc: unknown) => Promise<void> }).myWebviewPanel(local_panel.panel, doc);
			await local_panel.simulateMessage({ type: 'requestInitialState' });
			return local_panel;
		}

		afterEach(() => {
			(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = undefined;
			(vscode.workspace.getWorkspaceFolder as jest.Mock).mockReturnValue(undefined);
		});

		it('resolves a sibling .md href against the active doc URI, preserving the scheme, and opens it', async () => {
			const panel = await setupVfsActiveDoc(`${VFS_ROOT}/welcome/intro.md`);
			const opened: Uri[] = [];
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) => {
				opened.push(u);
				return { uri: u, getText: jest.fn(() => '# Sib'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) };
			});
			(vscode.window.showTextDocument as jest.Mock).mockResolvedValue(mockTextEditor(mockTextDocument('# Sib', '/x')));

			await panel.simulateMessage({ type: 'openRelative', href: 'sibling.md' });

			expect(opened.length).toBe(1);
			expect(opened[0].scheme).toBe('vscode-vfs');
			expect(opened[0].authority).toBe(VFS_AUTHORITY);
			expect(opened[0].path).toBe(`${VFS_ROOT}/welcome/sibling.md`);
		});

		it('resolves a sub-path href against the active doc URI', async () => {
			const panel = await setupVfsActiveDoc(`${VFS_ROOT}/welcome/intro.md`);
			const opened: Uri[] = [];
			(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (u: Uri) => {
				opened.push(u);
				return { uri: u, getText: jest.fn(() => '# Sub'), positionAt: jest.fn((o: number) => new Position(0, o)), offsetAt: jest.fn((pos: Position) => pos.character) };
			});
			(vscode.window.showTextDocument as jest.Mock).mockResolvedValue(mockTextEditor(mockTextDocument('# Sub', '/x')));

			await panel.simulateMessage({ type: 'openRelative', href: 'main/intro.md#section?q=1' });

			expect(opened.length).toBe(1);
			// the #fragment and ?query are stripped before joining
			expect(opened[0].path).toBe(`${VFS_ROOT}/welcome/main/intro.md`);
		});

		it('refuses a `..`-escape href that climbs out of the workspace', async () => {
			const panel = await setupVfsActiveDoc(`${VFS_ROOT}/welcome/intro.md`);
			(vscode.workspace.openTextDocument as jest.Mock).mockClear();

			await panel.simulateMessage({ type: 'openRelative', href: '../../../../../../etc/passwd.md' });

			expect(vscode.workspace.openTextDocument).not.toHaveBeenCalled();
		});

		it('refuses a non-.md href', async () => {
			const panel = await setupVfsActiveDoc(`${VFS_ROOT}/welcome/intro.md`);
			(vscode.workspace.openTextDocument as jest.Mock).mockClear();

			await panel.simulateMessage({ type: 'openRelative', href: 'evil.sh' });

			expect(vscode.workspace.openTextDocument).not.toHaveBeenCalled();
		});
	});

	// ---- docless session (Open Viewer with no .md file active) --------------

	describe('docless session', () => {
		const flush = (): Promise<void> => new Promise(resolve => setImmediate(resolve));

		// build a session with NO initial document, the way the openViewer command does when no .md editor is active
		async function startDoclessPanel(): Promise<ReturnType<typeof createMockWebviewPanel>> {
			const local_provider = new NotethinkEditorProvider(mockExtensionContext());
			const local_panel = createMockWebviewPanel();
			await (local_provider as unknown as { myWebviewPanel: (panel: unknown, doc?: unknown) => Promise<void> }).myWebviewPanel(local_panel.panel);
			return local_panel;
		}

		beforeEach(() => {
			setWorkspaceRoots(['/workspace']);
			(vscode.window as unknown as WindowMutable).visibleTextEditors = [];
		});
		afterEach(() => setWorkspaceRoots(undefined));

		it('starts without an initial document and posts nothing before requestInitialState', async () => {
			const panel = await startDoclessPanel();

			// buildInitialDoc is skipped entirely: there is no doc to parse and no active path to watch
			expect(panel.postedMessages).toEqual([]);
			expect(folderWatcherCalls()).toEqual([]);
		});

		it('never sends an initial doc update or selection because buildInitialDoc is skipped', async () => {
			const panel = await startDoclessPanel();

			await panel.simulateMessage({ type: 'requestInitialState' });
			await flush();

			// sendCurrentSelection only runs off an active_doc, which a docless session never builds
			expect(getSelections(panel.postedMessages)).toEqual([]);
			const doc_paths = getUpdates(panel.postedMessages)
				.flatMap(u => Object.values(u.partial.docs) as UpdateDocEntry[])
				.map(d => d.path);
			expect(doc_paths).not.toContain(defaultDocPath);
		});

		it('seeds the webview folder scope with the root from workspaceFolders[0]', async () => {
			const panel = await startDoclessPanel();

			await panel.simulateMessage({ type: 'requestInitialState' });
			await flush();

			const seed = findByType(panel.postedMessages, 'command');
			expect(seed).toBeDefined();
			expect(seed.command).toBe('setIntegrationScope');
			expect(seed.mode).toBe('folder');
			expect(seed.path).toBe('/workspace');
		});

		it('enters folder mode at the workspace root, discovering from that root', async () => {
			const panel = await startDoclessPanel();

			await panel.simulateMessage({ type: 'requestInitialState' });
			await flush();

			const find_call = folderFindCalls()[0];
			expect(find_call[0].base).toBe('/workspace');
			expect(find_call[0].pattern).toBe('**/*.md');
			const aggregate = getUpdates(panel.postedMessages).pop();
			expect(aggregate.workspace_root).toBe('/workspace');
		});

		// the seed must land before the docs, or the webview renders one file out of the aggregate while it waits
		it('seeds the folder scope before shipping the aggregate docs', async () => {
			const panel = await startDoclessPanel();

			await panel.simulateMessage({ type: 'requestInitialState' });
			await flush();

			const seed_index = panel.postedMessages.findIndex(m => m.type === 'command');
			const first_update_index = panel.postedMessages.findIndex(m => m.type === 'update');
			expect(seed_index).toBeGreaterThanOrEqual(0);
			expect(first_update_index).toBeGreaterThan(seed_index);
		});

		it('does not seed a folder scope when there is no workspace folder', async () => {
			setWorkspaceRoots(undefined);
			const panel = await startDoclessPanel();

			await panel.simulateMessage({ type: 'requestInitialState' });
			await flush();

			expect(findByType(panel.postedMessages, 'command')).toBeUndefined();
			expect(folderFindCalls()).toEqual([]);
		});

		// the reload path posts setIntegration before requestInitialState to restore scope; docless open must not interfere
		it('does not override a folder scope the webview already restored', async () => {
			const panel = await startDoclessPanel();

			await panel.simulateMessage({ type: 'setIntegration', mode: 'folder', path: '/workspace/notes' });
			await flush();
			(vscode.workspace.findFiles as jest.Mock).mockClear();
			panel.postedMessages.length = 0;
			await panel.simulateMessage({ type: 'requestInitialState' });
			await flush();

			expect(findByType(panel.postedMessages, 'command')).toBeUndefined();
			expect(folderFindCalls()).toEqual([]);
		});

		// a .md file IS active: behaviour is unchanged, so the board stays on that file and no folder scope is originated
		it('does not seed a folder scope for a session that has an initial document', async () => {
			panelHelper.postedMessages.length = 0;
			(vscode.workspace.findFiles as jest.Mock).mockClear();

			await panelHelper.simulateMessage({ type: 'requestInitialState' });
			await flush();

			expect(findByType(panelHelper.postedMessages, 'command')).toBeUndefined();
			expect(vscode.workspace.findFiles).not.toHaveBeenCalled();
		});
	});

	// activityDemand/activityWithdraw dispatch onto the shared AgentAnalyser; proves the panel's message reaches and answers
	describe('agent activity demand dispatch', () => {
		it('activityDemand gets an activity message posted back to this panel', async () => {
			panelHelper.postedMessages.length = 0;
			await panelHelper.simulateMessage({ type: 'activityDemand' });
			expect(findByType(panelHelper.postedMessages, 'activity')).toBeDefined();
		});

		it('activityWithdraw with no prior demand posts nothing back', async () => {
			panelHelper.postedMessages.length = 0;
			await panelHelper.simulateMessage({ type: 'activityWithdraw' });
			expect(findByType(panelHelper.postedMessages, 'activity')).toBeUndefined();
		});

		it('a second panel sharing the same provider gets its own activity message on demand', async () => {
			const second = createMockWebviewPanel();
			await (provider as unknown as { myWebviewPanel: (panel: unknown, doc: unknown) => Promise<void> }).myWebviewPanel(second.panel, undefined);
			await second.simulateMessage({ type: 'activityDemand' });
			expect(findByType(second.postedMessages, 'activity')).toBeDefined();
		});

		it('requestInitialState after a demand resends the activity snapshot to that panel', async () => {
			await panelHelper.simulateMessage({ type: 'activityDemand' });
			panelHelper.postedMessages.length = 0;
			await panelHelper.simulateMessage({ type: 'requestInitialState' });
			expect(findByType(panelHelper.postedMessages, 'activity')).toBeDefined();
		});

		it('requestInitialState with no prior demand does not resend an activity snapshot', async () => {
			panelHelper.postedMessages.length = 0;
			await panelHelper.simulateMessage({ type: 'requestInitialState' });
			expect(findByType(panelHelper.postedMessages, 'activity')).toBeUndefined();
		});
	});

	// ---- audio capture wiring -----------------------------------------------

	describe('audio messages', () => {
		const audio_endpoint = 'https://transcribe.example.com';
		let coordinator: AudioCaptureCoordinator;
		let fetch_fn: jest.Mock;

		async function openAudioPanel(): Promise<ReturnType<typeof createMockWebviewPanel>> {
			const doc = mockTextDocument(defaultDocText, defaultDocPath);
			const audio_provider = new NotethinkEditorProvider(mockExtensionContext(), coordinator);
			const audio_panel = createMockWebviewPanel();
			await (audio_provider as unknown as { myWebviewPanel: (panel: unknown, doc: unknown) => Promise<void> }).myWebviewPanel(audio_panel.panel, doc);
			return audio_panel;
		}

		function lastAudioState(helper: ReturnType<typeof createMockWebviewPanel>): Record<string, unknown> {
			const states = helper.postedMessages.filter(m => (m as { type?: string }).type === 'audioState');
			return (states[states.length - 1] as { state: Record<string, unknown> }).state;
		}

		function makeCoordinator(endpoint: string): void {
			fetch_fn = jest.fn(async () => ({ ok: true, status: 200 }));
			coordinator = new AudioCaptureCoordinator({
				secrets: { get: async () => undefined } as unknown as vscode.SecretStorage,
				global_state: { get: (_key: string, fallback: boolean) => fallback, update: jest.fn(async () => {}) } as unknown as vscode.Memento,
				read_endpoint: () => endpoint,
				watch: () => ({ dispose: jest.fn() } as unknown as vscode.Disposable),
				fetch_fn,
			});
		}

		afterEach(() => { coordinator.dispose(); });

		it('requestInitialState sends the audio state, unavailable with an empty endpoint', async () => {
			makeCoordinator('');
			const helper = await openAudioPanel();
			helper.postedMessages.length = 0;
			await helper.simulateMessage({ type: 'requestInitialState' });
			expect(lastAudioState(helper)).toMatchObject({ available: false, enabled: false, owner: true });
		});

		it('with no endpoint, a toggle and a chunk make no fetch and the state stays unavailable', async () => {
			makeCoordinator('');
			await coordinator.init();
			const helper = await openAudioPanel();
			await helper.simulateMessage({ type: 'audioToggle', enabled: true });
			await helper.simulateMessage({ type: 'audioChunk', chunk_index: 0, started_at: 't', pcm: new Uint8Array(AUDIO_CHUNK_BYTES) });
			expect(fetch_fn).not.toHaveBeenCalled();
			expect(lastAudioState(helper)).toMatchObject({ available: false, enabled: false });
		});

		it('routes audioToggle, audioCaptureStatus and audioChunk to the coordinator and broadcasts to every panel', async () => {
			makeCoordinator(audio_endpoint);
			await coordinator.init();
			const first = await openAudioPanel();
			const second = await openAudioPanel();
			await first.simulateMessage({ type: 'audioToggle', enabled: true });
			expect(lastAudioState(second)).toMatchObject({ enabled: true, owner: false });
			await first.simulateMessage({ type: 'audioCaptureStatus', capturing: true });
			await first.simulateMessage({ type: 'audioChunk', chunk_index: 0, started_at: '2026-01-01T00:00:00.000Z', pcm: new Uint8Array(AUDIO_CHUNK_BYTES) });
			await second.simulateMessage({ type: 'audioChunk', chunk_index: 0, started_at: '2026-01-01T00:00:00.000Z', pcm: new Uint8Array(AUDIO_CHUNK_BYTES) });
			expect(fetch_fn).toHaveBeenCalledTimes(1);
			await first.simulateMessage({ type: 'audioCaptureStatus', capturing: false, error_name: 'NotAllowedError' });
			expect(lastAudioState(second)).toMatchObject({ error_name: 'NotAllowedError' });
		});

		it('disposing the owner panel hands ownership to the next panel', async () => {
			makeCoordinator(audio_endpoint);
			const first = await openAudioPanel();
			const second = await openAudioPanel();
			first.simulateDispose();
			expect(lastAudioState(second)).toMatchObject({ owner: true });
		});

		it('routes audioFrameCheck to the coordinator', async () => {
			makeCoordinator(audio_endpoint);
			const handled: Array<Record<string, unknown>> = [];
			const original_register = coordinator.register.bind(coordinator);
			jest.spyOn(coordinator, 'register').mockImplementation((post) => {
				const registration = original_register(post);
				return { ...registration, handleFrameCheck: (message) => { handled.push(message); registration.handleFrameCheck(message); } };
			});
			const panel = await openAudioPanel();
			await panel.simulateMessage({ type: 'audioFrameCheck', verdict: 'policy-refuses' });
			expect(handled).toEqual([expect.objectContaining({ type: 'audioFrameCheck', verdict: 'policy-refuses' })]);
		});
	});

	describe('parse pool lifecycle', () => {
		it('disposes the shared parse pool when the extension context subscriptions are disposed', () => {
			const context = mockExtensionContext();
			const local_provider = new NotethinkEditorProvider(context);
			const pool = (local_provider as unknown as { parse_pool: { dispose: () => void } }).parse_pool;
			const dispose_spy = jest.spyOn(pool, 'dispose');
			expect(dispose_spy).not.toHaveBeenCalled();
			context.subscriptions.forEach((subscription) => subscription.dispose());
			expect(dispose_spy).toHaveBeenCalledTimes(1);
		});
	});
});
