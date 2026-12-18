import * as vscode from 'vscode';
import { isPathWithin, isWorkspaceResource, relativePathUnderRoots, workspaceUriForPath } from './pathops';

describe('pathops', () => {
	describe('isPathWithin()', () => {
		it('returns true for a path inside a root', () => {
			expect(isPathWithin('/home/user/ws/notes/todo.md', ['/home/user/ws'])).toBe(true);
		});

		it('returns true when the target equals the root', () => {
			expect(isPathWithin('/home/user/ws', ['/home/user/ws'])).toBe(true);
		});

		it('rejects a sibling-prefix escape (/ws-evil is not within /ws)', () => {
			expect(isPathWithin('/home/user/ws-evil/file.md', ['/home/user/ws'])).toBe(false);
		});

		it('rejects .. traversal that resolves outside the root', () => {
			expect(isPathWithin('/home/user/ws/../secret.md', ['/home/user/ws'])).toBe(false);
		});

		it('rejects a path that is the parent of the root', () => {
			expect(isPathWithin('/home/user', ['/home/user/ws'])).toBe(false);
		});

		it('accepts when requireExtension matches (case-insensitive)', () => {
			expect(isPathWithin('/home/user/ws/A.MD', ['/home/user/ws'], { requireExtension: '.md' })).toBe(true);
		});

		it('rejects when requireExtension does not match', () => {
			expect(isPathWithin('/home/user/ws/note.txt', ['/home/user/ws'], { requireExtension: '.md' })).toBe(false);
		});

		it('returns true when within any of multiple roots', () => {
			expect(isPathWithin('/b/x.md', ['/a', '/b', '/c'])).toBe(true);
		});

		it('returns false when within none of multiple roots', () => {
			expect(isPathWithin('/d/x.md', ['/a', '/b', '/c'])).toBe(false);
		});

		it('fails closed on empty roots array', () => {
			expect(isPathWithin('/a/x.md', [])).toBe(false);
		});

		it('fails closed on an empty target path', () => {
			expect(isPathWithin('', ['/a'])).toBe(false);
		});

		it('fails closed on a whitespace-only target path', () => {
			expect(isPathWithin('   ', ['/a'])).toBe(false);
		});

		it('skips empty/garbage root entries instead of treating them as cwd', () => {
			expect(isPathWithin('/a/x.md', ['', '   '])).toBe(false);
		});
	});

	describe('isWorkspaceResource()', () => {
		const remote_base = vscode.Uri.parse('vscode-remote://ssh-remote+host/ws');

		it('takes a document of the workspace scheme and authority as the file itself', () => {
			expect(isWorkspaceResource(vscode.Uri.parse('vscode-remote://ssh-remote+host/ws/oma/todo.md'), remote_base)).toBe(true);
			expect(isWorkspaceResource(vscode.Uri.file('/ws/oma/todo.md'), vscode.Uri.file('/ws'))).toBe(true);
		});

		it('refuses the git extension\'s HEAD copy of the same path', () => {
			const head_copy = vscode.Uri.parse('git://ssh-remote+host/ws/oma/todo.md');
			expect(head_copy.path).toBe('/ws/oma/todo.md');
			expect(isWorkspaceResource(head_copy, remote_base)).toBe(false);
		});

		it('takes an untitled buffer whose path lies under a workspace folder', () => {
			const untitled = vscode.Uri.parse('untitled:///ws/oma/new.md');
			expect(isWorkspaceResource(untitled, vscode.Uri.file('/ws'), ['/ws'])).toBe(true);
		});

		it('refuses an untitled buffer outside every workspace folder, or with no folders given', () => {
			const outside = vscode.Uri.parse('untitled:///elsewhere/new.md');
			expect(isWorkspaceResource(outside, vscode.Uri.file('/ws'), ['/ws'])).toBe(false);
			expect(isWorkspaceResource(vscode.Uri.parse('untitled:///ws/new.md'), vscode.Uri.file('/ws'))).toBe(false);
		});

		it('still refuses the git HEAD copy when workspace folders are given', () => {
			const head_copy = vscode.Uri.parse('git:///ws/oma/todo.md');
			expect(isWorkspaceResource(head_copy, vscode.Uri.file('/ws'), ['/ws'])).toBe(false);
		});

		it('refuses the same path on another remote', () => {
			expect(isWorkspaceResource(vscode.Uri.parse('vscode-remote://ssh-remote+other/ws/oma/todo.md'), remote_base)).toBe(false);
		});
	});

    describe('relativePathUnderRoots', () => {
        it('returns the path under the root that contains the target', () => {
            expect(relativePathUnderRoots('/ws/proj/todo.md', ['/other', '/ws'])).toBe('proj/todo.md');
        });

        it('returns undefined for a target outside every root, a sibling-prefix root, or the root itself', () => {
            expect(relativePathUnderRoots('/elsewhere/todo.md', ['/ws'])).toBeUndefined();
            expect(relativePathUnderRoots('/ws-evil/todo.md', ['/ws'])).toBeUndefined();
            expect(relativePathUnderRoots('/ws', ['/ws'])).toBeUndefined();
            expect(relativePathUnderRoots('/ws/todo.md', [])).toBeUndefined();
        });
    });

    describe('workspaceUriForPath', () => {
        const remote_root = vscode.Uri.parse('vscode-remote://ssh-remote+devbox/ws');

        it('rebuilds the path on a remote folder\'s scheme and authority, never the local file system', () => {
            const uri = workspaceUriForPath('/ws/calfam/todo.md', [remote_root]);
            expect(uri).toEqual(expect.objectContaining({ scheme: 'vscode-remote', authority: 'ssh-remote+devbox', path: '/ws/calfam/todo.md' }));
        });

        it('takes the folder that contains the path in a multi-root workspace', () => {
            const virtual_root = vscode.Uri.parse('notegit://repo/notes');
            const uri = workspaceUriForPath('/notes/todo.md', [remote_root, virtual_root]);
            expect(uri).toEqual(expect.objectContaining({ scheme: 'notegit', authority: 'repo', path: '/notes/todo.md' }));
        });

        it('falls back to the first folder for a path outside every folder', () => {
            const uri = workspaceUriForPath('/elsewhere/todo.md', [remote_root]);
            expect(uri).toEqual(expect.objectContaining({ scheme: 'vscode-remote', path: '/elsewhere/todo.md' }));
        });

        it('returns undefined when no folder is open', () => {
            expect(workspaceUriForPath('/ws/todo.md', [])).toBeUndefined();
        });
    });
});
