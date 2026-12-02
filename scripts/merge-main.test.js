const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', 'sh', 'git', 'merge-main.sh');

// every tool the release would call is a fake that records its name and fails, placed first on PATH
let fake_dir;
let call_log;
let status_file;

beforeEach(() => {
    fake_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'merge-main-test-'));
    call_log = path.join(fake_dir, 'calls.log');
    status_file = path.join(fake_dir, 'status.txt');
    fs.writeFileSync(status_file, '');
    for (const tool of ['git', 'pnpm', 'node', 'vsce', 'ovsx']) {
        const fake = path.join(fake_dir, tool);
        // fake git answers the working tree status from status.txt, and every other call fails
        const answer_status = tool === 'git' ? `case "$*" in *"status --porcelain"*) cat "${status_file}"; exit 0;; esac\n` : '';
        fs.writeFileSync(fake, `#!/bin/sh\necho "${tool} $*" >> "${call_log}"\n${answer_status}exit 1\n`);
        fs.chmodSync(fake, 0o755);
    }
});

afterEach(() => {
    fs.rmSync(fake_dir, { recursive: true, force: true });
});

function runScript(args) {
    return spawnSync('/usr/bin/env', ['bash', SCRIPT, ...args], {
        env: { PATH: `${fake_dir}:/usr/bin:/bin`, HOME: fake_dir },
        encoding: 'utf8',
    });
}

function recordedCalls() {
    return fs.existsSync(call_log) ? fs.readFileSync(call_log, 'utf8') : '';
}

describe('merge-main.sh argument handling', () => {
    it.each(['--help', '-h'])('%s prints usage, exits 0 and reaches no git, pnpm or publish call', (flag) => {
        const result = runScript([flag]);
        expect(result.status).toBe(0);
        expect(result.stdout).toContain('usage: merge-main.sh');
        expect(recordedCalls()).toBe('');
    });

    it.each([['--hlep'], ['staging'], ['--dry-run'], ['-x']])('unknown argument %s is refused before any git, pnpm or publish call', (arg) => {
        const result = runScript([arg]);
        expect(result.status).not.toBe(0);
        expect(result.stderr).toContain(`unknown argument: ${arg}`);
        expect(recordedCalls()).toBe('');
    });

    it('--help ahead of an unknown argument prints usage and exits 0 without a release', () => {
        const result = runScript(['--help', '--bogus']);
        expect(result.status).toBe(0);
        expect(recordedCalls()).toBe('');
    });

    it('a known option after an unknown one does not rescue it', () => {
        const result = runScript(['--bogus', '--help']);
        expect(result.status).not.toBe(0);
        expect(recordedCalls()).toBe('');
    });

    it('no arguments on a clean tree starts the release at the package check, which the fake fails before any fetch', () => {
        const result = runScript([]);
        expect(result.status).not.toBe(0);
        const calls = recordedCalls();
        expect(calls).toContain('pnpm');
        expect(calls).not.toContain('fetch');
        expect(calls).not.toContain('push');
        expect(calls).not.toContain('publish');
    });
});

describe('merge-main.sh working tree check', () => {
    it('refuses a tree with uncommitted changes, names the files and reaches no package check, fetch or publish', () => {
        fs.writeFileSync(status_file, ' M README.md\n?? notes.txt\n');
        const result = runScript([]);
        expect(result.status).not.toBe(0);
        expect(result.stderr).toContain('uncommitted changes');
        expect(result.stderr).toContain(' M README.md');
        expect(result.stderr).toContain('?? notes.txt');
        const calls = recordedCalls();
        expect(calls).toContain('status --porcelain');
        expect(calls).not.toContain('pnpm');
        expect(calls).not.toContain('fetch');
        expect(calls).not.toContain('push');
        expect(calls).not.toContain('publish');
    });

    it('refuses before main moves when only an untracked file is present', () => {
        fs.writeFileSync(status_file, '?? stray.txt\n');
        const result = runScript([]);
        expect(result.status).not.toBe(0);
        expect(result.stderr).toContain('?? stray.txt');
        expect(recordedCalls()).not.toContain('fetch');
    });

    it('a clean tree passes the check and proceeds to the package check', () => {
        const result = runScript([]);
        expect(result.status).not.toBe(0);
        expect(result.stderr).not.toContain('uncommitted changes');
        const calls = recordedCalls();
        expect(calls.indexOf('status --porcelain')).toBeGreaterThanOrEqual(0);
        expect(calls).toContain('pnpm');
    });

    it('--help still exits 0 without reading the tree', () => {
        fs.writeFileSync(status_file, ' M README.md\n');
        const result = runScript(['--help']);
        expect(result.status).toBe(0);
        expect(recordedCalls()).toBe('');
    });
});
