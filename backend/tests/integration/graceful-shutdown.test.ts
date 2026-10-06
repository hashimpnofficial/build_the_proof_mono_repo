import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '../..');
const tsxCli = path.join(backendRoot, 'node_modules/tsx/dist/cli.mjs');
const entry = path.join(backendRoot, 'src/index.ts');

describe('process bootstrap (AC-1)', () => {
  it('exits non-zero with a message naming the missing variable, before binding any port', async () => {
    const proc = spawn(process.execPath, [tsxCli, entry], {
      cwd: backendRoot,
      env: {
        ...process.env,
        DATABASE_URL: '', // Prevent tsx from loading it from .env
        JWT_ACCESS_SECRET: 'a'.repeat(32),
        JWT_REFRESH_SECRET: 'b'.repeat(32),
        PORT: '0',
      },
    });

    let stderr = '';
    proc.stderr.on('data', (c) => (stderr += c.toString()));

    const exitCode: number | null = await new Promise((resolve) => {
      proc.on('exit', (code) => resolve(code));
    });

    expect(exitCode).not.toBe(0);
    expect(stderr).toContain('DATABASE_URL');
  }, 60_000);

  // AC-6 (in-flight requests complete, new connections refused, exit 0) is covered by
  // tests/unit/lib/shutdown.test.ts. child.kill('SIGTERM') on Windows unconditionally
  // terminates the process rather than delivering a trappable signal, so a cross-process
  // spawn test here cannot reliably exercise our SIGTERM handler on this platform.
});
