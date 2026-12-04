import { createApp } from './app';
import { parseEnv } from './config/env';
import { createDependencies } from './services/health';
const env = parseEnv(process.env);
const dependencies = createDependencies(env);
const app = createApp({ origin: env.WEB_ORIGIN, health: dependencies.health });
const server = app.listen(env.PORT, '0.0.0.0', () =>
  console.info(`AnnaConnect API listening on port ${env.PORT}`),
);
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  const timeout = setTimeout(() => process.exit(1), 10_000).unref();
  server.close(async () => {
    await dependencies.close();
    clearTimeout(timeout);
    process.exit(0);
  });
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
