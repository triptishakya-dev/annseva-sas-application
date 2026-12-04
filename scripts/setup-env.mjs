import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
if (existsSync('.env')) {
  console.info('Existing .env preserved.');
} else {
  const db = randomBytes(24).toString('hex');
  const redis = randomBytes(24).toString('hex');
  const storage = randomBytes(24).toString('hex');
  const values = {
    POSTGRES_PASSWORD: db,
    DATABASE_URL: `postgresql://annaconnect:${db}@localhost:55432/annaconnect?schema=public&connection_limit=10&connect_timeout=3&socket_timeout=5`,
    REDIS_PASSWORD: redis,
    REDIS_URL: `redis://:${redis}@localhost:16379`,
    MINIO_ROOT_PASSWORD: storage,
    S3_SECRET_KEY: storage,
  };
  let template = readFileSync('.env.example', 'utf8');
  for (const [key, value] of Object.entries(values))
    template = template.replace(
      new RegExp(`^${key}=.*$`, 'm'),
      `${key}=${value}`,
    );
  writeFileSync('.env', template, { flag: 'wx', mode: 0o600 });
  console.info('Created .env with random local credentials. Do not commit it.');
}
