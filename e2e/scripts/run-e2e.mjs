import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const backendDir = path.join(rootDir, 'backend', 'java');
const webDir = path.join(rootDir, 'apps', 'web');

const API_URL = process.env.E2E_API_URL || 'http://127.0.0.1:8001';
const WEB_URL = process.env.E2E_WEB_URL || 'http://127.0.0.1:5173';
const mode = process.argv[2] || 'all'; // all | api | web | security | security-extended | mobile | performance | report

function assertSafeEnv() {
  for (const blocked of ['yasrah-glass.com', 'neon.tech']) {
    if (API_URL.includes(blocked) || WEB_URL.includes(blocked)) {
      console.error(`ABORT: Refusing to run E2E against production host ${blocked}`);
      process.exit(1);
    }
  }
}

async function isReachable(url) {
  try {
    const res = await fetch(url);
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForUrl(url, label, timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isReachable(url)) {
      console.log(`[E2E] ${label} ready at ${url}`);
      return;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`Timed out waiting for ${label} at ${url}`);
}

function startProcess(cmd, args, cwd, env = {}) {
  const child = spawn(cmd, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });
  child.stdout?.on('data', (d) => {
    const line = d.toString().trim();
    if (line) console.log(`[${path.basename(cwd)}] ${line}`);
  });
  child.stderr?.on('data', (d) => {
    const line = d.toString().trim();
    if (line) console.error(`[${path.basename(cwd)}:err] ${line}`);
  });
  return child;
}

function killTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(child.pid), '/f', '/t'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // ignore cleanup error
  }
}

async function main() {
  assertSafeEnv();

  if (mode === 'report') {
    const pwBin = path.join(rootDir, 'node_modules', '.bin', process.platform === 'win32' ? 'playwright.cmd' : 'playwright');
    const rep = spawn(pwBin, ['show-report', path.join(rootDir, 'e2e', 'reports-output', 'html')], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    rep.on('exit', (code) => process.exit(code ?? 0));
    return;
  }

  let backendProc = null;
  let webProc = null;

  try {
    const backendUp = await isReachable(`${API_URL}/health`);
    if (!backendUp) {
      console.log('[E2E] Starting isolated E2E backend on port 8001...');
      const mvnw = process.platform === 'win32' ? 'mvnw.cmd' : './mvnw';
      backendProc = startProcess(
        mvnw,
        ['spring-boot:test-run', '-Dspring-boot.run.profiles=e2e', '-Dspring-boot.run.arguments=--server.port=8001'],
        backendDir,
        {
          SPRING_PROFILES_ACTIVE: 'e2e',
          E2E_BACKEND_PORT: '8001',
        }
      );
      // Initial Maven compilation can exceed 150 seconds on a clean runner.
      await waitForUrl(`${API_URL}/health`, 'E2E Backend', 360_000);
      // Wait for E2eDataSeeder to commit before starting tests
      const seedStart = Date.now();
      while (Date.now() - seedStart < 30_000) {
        try {
          const r = await fetch(`${API_URL}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'superadmin', password: 'password123' }),
          });
          if (r.ok) {
            console.log('[E2E] E2E seed data verified ready');
            break;
          }
        } catch {
          // retry
        }
        await new Promise((r) => setTimeout(r, 500));
      }
    } else {
      console.log(`[E2E] Reusing running backend at ${API_URL}`);
    }

    const needsWeb = mode === 'all' || mode === 'web';
    if (needsWeb && !(await isReachable(WEB_URL))) {
      console.log('[E2E] Starting Vite web server on port 5173...');
      const viteBin = path.join(webDir, 'node_modules', '.bin', process.platform === 'win32' ? 'vite.cmd' : 'vite');
      webProc = startProcess(
        viteBin,
        ['--port', '5173', '--host', '127.0.0.1'],
        webDir,
        {
          VITE_API_URL: API_URL,
        }
      );
      await waitForUrl(WEB_URL, 'E2E Web UI', 60_000);
    }

    const pwBin = path.join(rootDir, 'node_modules', '.bin', process.platform === 'win32' ? 'playwright.cmd' : 'playwright');
    const pwArgs = ['test', '-c', path.join(rootDir, 'e2e', 'playwright.config.ts')];
    if (mode === 'api') pwArgs.push('--project=api');
    if (mode === 'web') pwArgs.push('--project=web');
    if (mode === 'security') pwArgs.push('--project=security');
    if (mode === 'security-extended') pwArgs.push('--grep', 'Extended Security');

    console.log(`[E2E] Running Playwright (${mode})...`);
    const exitCode = await new Promise((resolve) => {
      const pw = spawn(pwBin, pwArgs, {
        cwd: rootDir,
        env: { ...process.env, E2E_API_URL: API_URL, E2E_WEB_URL: WEB_URL },
        stdio: 'inherit',
        shell: process.platform === 'win32',
      });
      pw.on('exit', (code) => resolve(code ?? 1));
    });

    process.exitCode = exitCode;
  } finally {
    killTree(webProc);
    killTree(backendProc);
  }
}

main().catch((err) => {
  console.error('[E2E] Fatal error:', err);
  process.exit(1);
});
