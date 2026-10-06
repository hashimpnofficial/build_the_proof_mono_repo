import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { relative, resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'dist');
if (relative(root, output) !== 'dist') throw new Error('Invalid build output directory');
// Old compiler layouts can make tsc-alias resolve imports to stale dist/src files.
rmSync(output, { recursive: true, force: true });
