import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
if (existsSync('.env')) {
  let existing = readFileSync('.env', 'utf8');
  let updated = false;
  if (!/^JWT_ACCESS_SECRET=/m.test(existing)) {
    const jwtSecret = randomBytes(32).toString('hex');
    const suffix = existing.endsWith('\n') ? '' : '\n';
    existing += `${suffix}JWT_ACCESS_SECRET=${jwtSecret}\nACCESS_TOKEN_TTL_SECONDS=900\nREFRESH_TOKEN_TTL_DAYS=30\n`;
    updated = true;
  }
  if (updated) {
    writeFileSync('.env', existing, { mode: 0o600 });
    console.info('Updated existing .env with missing Phase 2 auth settings.');
  } else {
    console.info('Existing .env preserved.');
  }
} else {
  const db = randomBytes(24).toString('hex');
  const redis = randomBytes(24).toString('hex');
  const storage = randomBytes(24).toString('hex');
  const jwt = randomBytes(32).toString('hex');
  const values = {
    POSTGRES_PASSWORD: db,
    DATABASE_URL: `postgresql://annaconnect:${db}@localhost:55432/annaconnect?schema=public&connection_limit=10&connect_timeout=3&socket_timeout=5`,
    REDIS_PASSWORD: redis,
    REDIS_URL: `redis://:${redis}@localhost:16379`,
    MINIO_ROOT_PASSWORD: storage,
    S3_SECRET_KEY: storage,
    JWT_ACCESS_SECRET: jwt,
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
