import { cpSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../apps/web');
const standalone = path.join(root, '.next/standalone/apps/web');
if (!existsSync(path.join(standalone, 'server.js')))
  throw new Error('Build the web application before starting it.');
cpSync(path.join(root, '.next/static'), path.join(standalone, '.next/static'), {
  recursive: true,
});
cpSync(path.join(root, 'public'), path.join(standalone, 'public'), {
  recursive: true,
});
const child = spawn(process.execPath, [path.join(standalone, 'server.js')], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: process.env.PORT || '3200',
    HOSTNAME: process.env.HOSTNAME || '127.0.0.1',
  },
});
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => child.kill(signal));
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
