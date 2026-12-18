import Debug from "debug";
import * as path from 'path';
import * as vscode from 'vscode';

const debug = Debug("nodejs:notethink:pathops");

interface IsPathWithinOptions {
    requireExtension?: string;
}

/**
 * A target is within a root iff path.relative(root, target) is '' or a non-absolute relative path
 * that does not climb out via '..'; this rejects both '..' traversal and sibling-prefix escapes
 * (/ws-evil is NOT within /ws) that a naive startsWith would let through. Inputs are always POSIX
 * uri.path strings, so the math runs through path.posix regardless of the host OS.
 */
export function isPathWithin(
    target_path: string,
    root_paths: string[],
    options?: IsPathWithinOptions,
): boolean {
    // fail closed: empty/whitespace target or no roots is never containable
    if (!target_path || target_path.trim() === '') {
        debug('rejecting empty target path');
        return false;
    }
    if (!root_paths || root_paths.length === 0) {
        debug('rejecting empty root paths');
        return false;
    }
    const require_extension = options?.requireExtension;
    if (require_extension) {
        if (!target_path.toLowerCase().endsWith(require_extension.toLowerCase())) {
            debug('rejecting target without required extension %s', require_extension);
            return false;
        }
    }
    const resolved_target = path.posix.resolve(target_path);
    for (const root of root_paths) {
        // skip empty roots: path.posix.resolve('') would yield cwd and falsely contain the target
        if (!root || root.trim() === '') {
            continue;
        }
        const resolved_root = path.posix.resolve(root);
        const relative = path.posix.relative(resolved_root, resolved_target);
        const is_within = relative === ''
            || (!path.posix.isAbsolute(relative)
                && relative !== '..'
                && !relative.startsWith('..' + path.posix.sep));
        if (is_within) {
            return true;
        }
    }
    debug('target %s not within any root', target_path);
    return false;
}

/**
 * The POSIX path of `target_path` relative to the first root containing it, or undefined when no root
 * contains it or it is the root itself.
 */
export function relativePathUnderRoots(target_path: string, root_paths: string[]): string | undefined {
    const root = root_paths.find(candidate => isPathWithin(target_path, [candidate]));
    if (!root) { return undefined; }
    const relative = path.posix.relative(path.posix.resolve(root), path.posix.resolve(target_path));
    return relative === '' ? undefined : relative;
}

/**
 * Rebuilds a bare absolute path into a URI on the workspace's own file system: the folder containing the
 * path lends its scheme and authority, else the first folder does. In a remote window (Remote-SSH, say)
 * that is `vscode-remote://ssh-remote+host/...`, where `vscode.Uri.file` would name the local machine's
 * disk. Returns undefined when no folder is open, leaving the caller to choose its own fallback.
 */
export function workspaceUriForPath<U extends { path: string; with(change: { path: string }): U }>(
    target_path: string,
    folder_uris: U[],
): U | undefined {
    const folder = folder_uris.find(candidate => isPathWithin(target_path, [candidate.path])) ?? folder_uris[0];
    return folder?.with({ path: target_path });
}

/**
 * Live-workspace wrapper over the pure, testable isPathWithin. Roots use uri.path (POSIX,
 * scheme-agnostic) to match the uri.path targets callers pass; fsPath would be lossy on
 * non-file schemes and OS-separator-bound on Windows.
 */
export function isWithinWorkspace(target_path: string, options?: IsPathWithinOptions): boolean {
    const root_paths = (vscode.workspace.workspaceFolders ?? []).map(f => f.uri.path);
    return isPathWithin(target_path, root_paths, options);
}

/**
 * Whether a document's URI is the workspace's own copy of a file: the same scheme and authority as the
 * workspace's base URI. Another extension's read-only copy of the same path (the git extension's `git:`
 * HEAD document behind the quick diff, say) shares the path but not the scheme, so a match on path
 * alone would let it stand in for the file, with no workspace-relative path and the wrong text.
 * An `untitled:` buffer anchored inside a workspace folder (File > New File in an embedder) also counts,
 * when `root_paths` names the workspace folders and its path lies under one; outside every folder it
 * does not.
 */
export function isWorkspaceResource(
    uri: Pick<vscode.Uri, 'scheme' | 'authority'> & { path?: string },
    base_uri: Pick<vscode.Uri, 'scheme' | 'authority'>,
    root_paths?: string[],
): boolean {
    if (uri.authority !== base_uri.authority) { return false; }
    if (uri.scheme === base_uri.scheme) { return true; }
    return uri.scheme === 'untitled' && !!uri.path && isPathWithin(uri.path, root_paths ?? []);
}
