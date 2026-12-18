/**
 * Unit tests for the activate() command surface.
 *
 * activate() registers notethink.openViewer, whose guard decides between three outcomes:
 * open on the active .md file, open docless (the board aggregates the workspace root),
 * or warn because there is neither a file nor a folder to show. It also registers the panel serializer,
 * which restores a panel on the workspace's own copy of a file, never another scheme's copy of its path.
 */

import * as vscode from 'vscode';
import { Uri } from './__mocks__/vscode';
import { activate } from './extension';
import { NotethinkEditorProvider } from './vscode/notethinkEditor';

type WorkspaceMutable = {
	workspaceFolders: Array<{ uri: Uri; name: string; index: number }> | undefined;
};

type WindowMutable = {
	activeTextEditor: unknown;
};

function mockExtensionContext(): vscode.ExtensionContext {
	return {
		extensionUri: Uri.file('/mock/extension'),
		logUri: Uri.file('/mock/logs'),
		subscriptions: [],
		secrets: { get: jest.fn(async () => undefined), store: jest.fn(), delete: jest.fn(), onDidChange: jest.fn(() => ({ dispose: jest.fn() })) },
		globalState: { get: jest.fn((_key: string, fallback?: unknown) => fallback), update: jest.fn(async () => {}) },
		extension: { packageJSON: { version: '0.0.0-test' } },
	} as unknown as vscode.ExtensionContext;
}

// point the mocked workspace at the given roots, or at no folder at all when passed undefined
function setWorkspaceRoots(roots: string[] | undefined): void {
	(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = roots
		? roots.map((root, index) => ({ uri: Uri.file(root), name: root, index }))
		: undefined;
}

function setActiveEditorPath(doc_path: string | undefined): void {
	(vscode.window as unknown as WindowMutable).activeTextEditor = doc_path
		? { document: { uri: Uri.file(doc_path), getText: () => '# doc' } }
		: undefined;
}

// pull the callback activate() registered for a command name out of the registerCommand mock
function registeredCommand(command_name: string): () => Promise<void> {
	const call = (vscode.commands.registerCommand as jest.Mock).mock.calls.find(c => c[0] === command_name);
	return call[1] as () => Promise<void>;
}

describe('notethink.openViewer command', () => {
	let openViewer: () => Promise<void>;

	beforeEach(() => {
		jest.clearAllMocks();
		(vscode.window.createWebviewPanel as jest.Mock).mockReturnValue({
			active: true,
			webview: {
				options: {},
				html: '',
				postMessage: jest.fn(async () => true),
				onDidReceiveMessage: jest.fn(() => ({ dispose: jest.fn() })),
				asWebviewUri: jest.fn((uri: Uri) => uri),
				cspSource: 'https://test.csp.source',
			},
			onDidDispose: jest.fn(() => ({ dispose: jest.fn() })),
			onDidChangeViewState: jest.fn(() => ({ dispose: jest.fn() })),
		});
		activate(mockExtensionContext());
		openViewer = registeredCommand('notethink.openViewer');
	});

	afterEach(() => {
		setWorkspaceRoots(undefined);
		setActiveEditorPath(undefined);
	});

	it('opens the panel on the active .md file when one is active', async () => {
		setWorkspaceRoots(['/workspace']);
		setActiveEditorPath('/workspace/todo.md');

		await openViewer();

		expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
		expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);
	});

	// the docless open: nothing to render on, but the workspace root gives the board a folder to aggregate
	it('opens the panel with no document when no .md file is active but a workspace folder exists', async () => {
		setWorkspaceRoots(['/workspace']);
		setActiveEditorPath(undefined);

		await openViewer();

		expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
		expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);
	});

	// a non-markdown active editor is the same "no file to show" case as no editor at all
	it('opens the panel with no document when the active editor is not markdown', async () => {
		setWorkspaceRoots(['/workspace']);
		setActiveEditorPath('/workspace/notes.txt');

		await openViewer();

		expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
		expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);
	});

	it('warns and opens nothing when there is neither an active .md file nor a workspace folder', async () => {
		setWorkspaceRoots(undefined);
		setActiveEditorPath(undefined);

		await openViewer();

		expect(vscode.window.showWarningMessage).toHaveBeenCalledWith('NoteThink: open a .md file first');
		expect(vscode.window.createWebviewPanel).not.toHaveBeenCalled();
	});

	it('warns when a non-markdown editor is active and no workspace folder is open', async () => {
		setWorkspaceRoots(undefined);
		setActiveEditorPath('/elsewhere/notes.txt');

		await openViewer();

		expect(vscode.window.showWarningMessage).toHaveBeenCalledTimes(1);
		expect(vscode.window.createWebviewPanel).not.toHaveBeenCalled();
	});

	// a loose .md file opened with no folder still has something to show, so it must not warn
	it('does not warn for an active .md file in a folderless window', async () => {
		setWorkspaceRoots(undefined);
		setActiveEditorPath('/elsewhere/loose.md');

		await openViewer();

		expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
		expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);
	});
});

describe('panel serializer restore', () => {
	type Serializer = { deserializeWebviewPanel: (panel: unknown, state: unknown) => Promise<void> };
	const state = { docs: { a: { path: '/workspace/todo.md' } } };
	let serializer: Serializer;
	let provider_spy: jest.SpyInstance;
	let panel: { dispose: jest.Mock };

	beforeEach(() => {
		jest.clearAllMocks();
		activate(mockExtensionContext());
		serializer = (vscode.window.registerWebviewPanelSerializer as jest.Mock).mock.calls[0][1] as Serializer;
		provider_spy = jest.spyOn(NotethinkEditorProvider.prototype, 'myWebviewPanel').mockResolvedValue(undefined as never);
		(vscode.workspace.openTextDocument as jest.Mock).mockImplementation(async (uri: unknown) => ({ uri }));
		panel = { dispose: jest.fn() };
		setWorkspaceRoots(['/workspace']);
		// the mocked getWorkspaceFolder knows only the file scheme, as a real one knows only its own folder's scheme
		(vscode.workspace.getWorkspaceFolder as jest.Mock).mockImplementation((uri: Uri) => (uri.scheme === 'file' ? { uri: Uri.file('/workspace'), name: 'workspace', index: 0 } : undefined));
	});

	afterEach(() => {
		provider_spy.mockRestore();
		(vscode.workspace.getWorkspaceFolder as jest.Mock).mockImplementation(() => undefined);
		(vscode.workspace as unknown as { textDocuments: unknown }).textDocuments = undefined;
		setWorkspaceRoots(undefined);
	});

	it('restores on the workspace copy of the file, passing over the git extension\'s HEAD copy of the same path', async () => {
		const head_copy = { uri: Uri.parse('git:///workspace/todo.md') };
		const own_copy = { uri: Uri.file('/workspace/todo.md') };
		(vscode.workspace as unknown as { textDocuments: unknown }).textDocuments = [head_copy, own_copy];

		await serializer.deserializeWebviewPanel(panel, state);

		expect(vscode.workspace.openTextDocument).toHaveBeenCalledWith(own_copy.uri);
		expect(provider_spy).toHaveBeenCalledTimes(1);
		expect(panel.dispose).not.toHaveBeenCalled();
	});

	it('restores on the visible editor of the workspace copy when no document list entry matches', async () => {
		(vscode.workspace as unknown as { textDocuments: unknown }).textDocuments = [{ uri: Uri.parse('git:///workspace/todo.md') }];
		(vscode.window as unknown as { visibleTextEditors: unknown }).visibleTextEditors = [{ document: { uri: Uri.file('/workspace/todo.md') } }];

		await serializer.deserializeWebviewPanel(panel, state);

		expect(vscode.workspace.openTextDocument).toHaveBeenCalledWith(expect.objectContaining({ scheme: 'file', path: '/workspace/todo.md' }));
		(vscode.window as unknown as { visibleTextEditors: unknown }).visibleTextEditors = [];
	});

	it('takes a document of any scheme where no folder is open', async () => {
		setWorkspaceRoots(undefined);
		const virtual_copy = { uri: Uri.parse('notegit://repo/workspace/todo.md') };
		(vscode.workspace as unknown as { textDocuments: unknown }).textDocuments = [virtual_copy];

		await serializer.deserializeWebviewPanel(panel, state);

		expect(vscode.workspace.openTextDocument).toHaveBeenCalledWith(virtual_copy.uri);
	});

	describe('when no open editor matches the saved path in time', () => {
		beforeEach(() => {
			jest.useFakeTimers();
			(vscode.workspace as unknown as { textDocuments: unknown }).textDocuments = [];
			(vscode.window as unknown as { visibleTextEditors: unknown }).visibleTextEditors = [];
			(vscode.window as unknown as WindowMutable).activeTextEditor = undefined;
		});

		afterEach(() => {
			jest.useRealTimers();
		});

		async function restoreAfterWait(saved: unknown): Promise<void> {
			const restoring = serializer.deserializeWebviewPanel(panel, saved);
			await jest.advanceTimersByTimeAsync(3500);
			await restoring;
		}

		it('rebuilds the saved path on a remote folder\'s file system, never the local disk', async () => {
			(vscode.workspace as unknown as WorkspaceMutable).workspaceFolders = [{ uri: Uri.parse('vscode-remote://ssh-remote+devbox/workspace'), name: 'workspace', index: 0 }];

			await restoreAfterWait(state);

			expect(vscode.workspace.openTextDocument).toHaveBeenCalledWith(expect.objectContaining({ scheme: 'vscode-remote', authority: 'ssh-remote+devbox', path: '/workspace/todo.md' }));
			expect(provider_spy).toHaveBeenCalledTimes(1);
			expect(panel.dispose).not.toHaveBeenCalled();
		});

		it('falls back to the local file system only when no folder is open', async () => {
			setWorkspaceRoots(undefined);

			await restoreAfterWait(state);

			expect(vscode.workspace.openTextDocument).toHaveBeenCalledWith(expect.objectContaining({ scheme: 'file', path: '/workspace/todo.md' }));
		});

		it('restores the panel docless in folder mode when the saved file no longer opens', async () => {
			(vscode.workspace.openTextDocument as jest.Mock).mockRejectedValue(new Error('nonexistent file'));

			await restoreAfterWait(state);

			expect(provider_spy).toHaveBeenCalledWith(panel, undefined);
			expect(panel.dispose).not.toHaveBeenCalled();
		});

		it('disposes the panel when the saved file no longer opens and no folder is open', async () => {
			setWorkspaceRoots(undefined);
			(vscode.workspace.openTextDocument as jest.Mock).mockRejectedValue(new Error('nonexistent file'));

			await restoreAfterWait(state);

			expect(provider_spy).not.toHaveBeenCalled();
			expect(panel.dispose).toHaveBeenCalledTimes(1);
		});
	});
});
