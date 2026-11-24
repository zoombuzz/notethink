import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REPO_ROOT = resolve(__dirname, '../..');
const WARM_TIMEOUT_MS = 180_000;

function freePort(): Promise<number> {
    return new Promise((resolve_port, reject) => {
        const server = createServer();
        server.once('error', reject);
        server.listen(0, () => {
            const { port } = server.address() as { port: number };
            server.close(() => resolve_port(port));
        });
    });
}

/**
 * Playwright global setup: starts the real-host web server once, before any spec, so its first-run download of the
 * VS Code web build into .vscode-test-web is done by one process. Without it every real-host spec starts a server at
 * the same moment on a cold cache and they contend for the download and the CPU, which under load took 25 to 40 s per
 * start against the specs' 60 s wait. With a warm cache a start takes about 1 s even on a saturated machine.
 */
export default async function globalSetup(): Promise<void> {
    const workspace = mkdtempSync(join(tmpdir(), 'notethink-warm-'));
    const port = await freePort();
    const server = spawn('pnpm', ['-C', REPO_ROOT, 'exec', 'vscode-test-web', '--browser=none', `--port=${port}`, `--extensionDevelopmentPath=${REPO_ROOT}`, workspace], { detached: true, stdio: 'ignore' });
    try {
        const deadline = Date.now() + WARM_TIMEOUT_MS;
        while (Date.now() < deadline) {
            if (server.exitCode !== null) { return; }
            try {
                if ((await fetch(`http://localhost:${port}/`)).ok) { return; }
            } catch { /* not listening yet */ }
            await new Promise((done) => setTimeout(done, 250));
        }
    } finally {
        if (server.pid) { try { process.kill(-server.pid); } catch { /* already gone */ } }
        rmSync(workspace, { recursive: true, force: true });
    }
}
