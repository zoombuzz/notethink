import * as vscode from 'vscode';
import { initLogDir, writeToErrorLog, writeToLog } from './lib/errorops';
import { workspaceUriForPath } from './lib/pathops';
import { applyBagDelta, CASCADE_KEY_DEFAULTS, editTarget, readBagCell } from './lib/settings';
import { registerAudioEndpointTokenCommand } from './vscode/audioSettings';
import { AudioCaptureCoordinator } from './vscode/AudioCaptureCoordinator';
import { NotethinkEditorProvider } from './vscode/notethinkEditor';

const PANEL_VIEWTYPE = 'notethink';

/**
 * On reload a panel can deserialize before its source editor finishes restoring; the persisted state
 * carries only a bare path, so a plain file:// reconstruction fails for virtual-FS docs (notegit:, etc.)
 * and in a remote window, where file:// names the local machine's disk rather than the remote one.
 * Polls briefly for an open/visible/active .md editor matching the path and reuses its full uri instead.
 * With a folder open only a document inside it matches, so another extension's read-only copy of the
 * same path (a `git:` HEAD document) is never restored in the file's place. When nothing matches in
 * time, the path is rebuilt on the workspace folder's scheme and authority, and on file:// only when
 * no folder is open.
 */
async function waitForRestorableMdUri(preferred_path?: string): Promise<vscode.Uri | undefined> {
	const in_workspace = (uri: vscode.Uri): boolean => !vscode.workspace.workspaceFolders?.length || vscode.workspace.getWorkspaceFolder(uri) !== undefined;
	const matches = (uri: vscode.Uri): boolean => uri.path.endsWith('.md') && (!preferred_path || uri.path === preferred_path) && in_workspace(uri);
	for (let attempt = 0; attempt < 30; attempt++) {
		const open_doc = vscode.workspace.textDocuments.find((doc) => matches(doc.uri));
		if (open_doc) { return open_doc.uri; }
		const active = vscode.window.activeTextEditor;
		if (active && matches(active.document.uri)) { return active.document.uri; }
		const visible = vscode.window.visibleTextEditors.find((editor) => matches(editor.document.uri));
		if (visible) { return visible.document.uri; }
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
	if (!preferred_path) { return undefined; }
	// nothing matched in time, so rebuild the saved path on the workspace's own file system
	return workspaceUriForPath(preferred_path, (vscode.workspace.workspaceFolders ?? []).map(folder => folder.uri)) ?? vscode.Uri.file(preferred_path);
}

export function activate(context: vscode.ExtensionContext): void {

	// write the file log to the extension's standard VS Code log dir (context.logUri), never the user's open workspace folder
	initLogDir(context.logUri);
	// the happy path logs nothing else at info or above, so this tells a quiet session from a broken build
	const build_kind = (typeof NOTETHINK_DEV !== 'undefined' && NOTETHINK_DEV) ? 'dev' : 'production';
	writeToLog('activate', `NoteThink ${context.extension.packageJSON.version as string} activated (${build_kind} build)`);
	// one coordinator per window: it owns the microphone, the upload session and the remembered on or off choice
	const audio_coordinator = new AudioCaptureCoordinator({ secrets: context.secrets, global_state: context.globalState });
	context.subscriptions.push({ dispose: () => audio_coordinator.dispose() });
	audio_coordinator.init().catch((err: unknown) => writeToErrorLog('activate', 'audio coordinator init failed', err));
	// register our custom editor for "Open With..." right-click
	const provider = new NotethinkEditorProvider(context, audio_coordinator);
	const provider_registration = vscode.window.registerCustomEditorProvider(NotethinkEditorProvider.viewType, provider);
	context.subscriptions.push(provider_registration);
	// register serializer to restore panels after window reload
	context.subscriptions.push(vscode.window.registerWebviewPanelSerializer(PANEL_VIEWTYPE, {
		async deserializeWebviewPanel(panel: vscode.WebviewPanel, state: unknown) {
			// state stores only `.path`, so reuse a restoring editor's full uri rather than a dead file:// reconstruction
			const saved = state as { docs?: Record<string, { path?: string }> } | undefined;
			const first_doc = saved?.docs ? Object.values(saved.docs)[0] : undefined;
			const uri = await waitForRestorableMdUri(first_doc?.path);
			if (!uri) { panel.dispose(); return; }
			let document: vscode.TextDocument | undefined;
			try {
				document = await vscode.workspace.openTextDocument(uri);
			} catch (err) {
				// document may have been deleted or moved since last session
				writeToErrorLog('deserializeWebviewPanel', `failed to restore doc ${uri.toString()}`, err);
				// with a folder open the panel still restores, docless in folder mode as Open Viewer would open it
				if (!vscode.workspace.workspaceFolders?.length) { panel.dispose(); return; }
			}
			try {
				await provider.myWebviewPanel(panel, document);
			} catch (err) {
				writeToErrorLog('deserializeWebviewPanel', `failed to restore panel on ${uri.toString()}`, err);
				panel.dispose();
			}
		}
	}));
	// register command defined in package.json
	const open_viewer_command = vscode.commands.registerCommand('notethink.openViewer', async () => {
		const active_editor = vscode.window.activeTextEditor;
		const active_md_document = active_editor?.document.uri.path.endsWith('.md') ? active_editor.document : undefined;
		// with no .md file to open on, the panel goes docless in folder mode; warn only if there's no folder either
		if (!active_md_document && !vscode.workspace.workspaceFolders?.[0]) {
			vscode.window.showWarningMessage(vscode.l10n.t('NoteThink: open a .md file first'));
			return;
		}
		// createWebviewPanel skips the breadcrumb bar; the serializer above handles restoring after window reload
		const panel = vscode.window.createWebviewPanel(
			PANEL_VIEWTYPE,
			'NoteThink',
			// column One is the viewer; the source opens in column Two. Read-only viewer can't focus, so preserveFocus
			{ viewColumn: vscode.ViewColumn.One, preserveFocus: true },
			{ enableScripts: true, retainContextWhenHidden: true },
		);
		await provider.myWebviewPanel(panel, active_md_document);
	});
	context.subscriptions.push(open_viewer_command);
	// view type switching commands
	for (const viewType of ['auto', 'document', 'kanban'] as const) {
		const command_name = `notethink.setView${viewType.charAt(0).toUpperCase() + viewType.slice(1)}`;
		context.subscriptions.push(vscode.commands.registerCommand(command_name, () => {
			provider.sendCommandToActiveWebview('setViewType', { viewType });
		}));
	}
	// line numbers: one write path, so onDidChangeConfiguration pushes the change to every open board
	context.subscriptions.push(vscode.commands.registerCommand('notethink.toggleLineNumbers', async () => {
		const current = (readBagCell('cards', 'allcards', 'showLineNumbers') ?? CASCADE_KEY_DEFAULTS.showLineNumbers) as boolean;
		await applyBagDelta('cards', [{ node_id: 'allcards', key: 'showLineNumbers', value: !current }], editTarget());
	}));
	// the optional bearer token for the audio endpoint lives in secret storage, set only through this command
	context.subscriptions.push(registerAudioEndpointTokenCommand(context.secrets));
	// navigation commands
	for (const direction of ['up', 'down', 'drillIn', 'drillOut', 'clearFocus'] as const) {
		const command_map: Record<string, string> = {
			up: 'notethink.navigateUp',
			down: 'notethink.navigateDown',
			drillIn: 'notethink.drillIn',
			drillOut: 'notethink.drillOut',
			clearFocus: 'notethink.clearFocus',
		};
		context.subscriptions.push(vscode.commands.registerCommand(command_map[direction], () => {
			provider.sendCommandToActiveWebview('navigate', { direction });
		}));
	}
}

export function deactivate(): void {}
