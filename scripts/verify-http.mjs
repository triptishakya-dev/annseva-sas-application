import assert from 'node:assert/strict';

const web = process.env.VERIFY_WEB_URL || 'http://localhost:3200';
const api = process.env.VERIFY_API_URL || 'http://localhost:4200';

async function get(url) {
  return fetch(url, { signal: AbortSignal.timeout(12_000) });
}

const home = await get(web);
assert.equal(home.status, 200, 'Home page must respond');
const html = await home.text();
assert.ok(
  html.includes('AnnaConnect'),
  'Home page must render the application',
);

const stylesheet = html.match(/href="([^\"]+\.css[^\"]*)"/);
assert.ok(stylesheet, 'Home page must load styles');
assert.equal(
  (await get(new URL(stylesheet[1].replaceAll('&amp;', '&'), web))).status,
  200,
  'Stylesheet must load',
);

for (const route of ['/discover', '/login', '/register']) {
  assert.equal(
    (await get(`${web}${route}`)).status,
    200,
    `Public page ${route} must respond`,
  );
}

for (const url of [`${web}/health`, `${api}/api/v1/health/live`]) {
  assert.equal((await get(url)).status, 200, 'Liveness must pass');
}

for (const url of [`${api}/api/v1/health/ready`, `${web}/api/health`]) {
  const response = await get(url);
  const body = await response.json();
  assert.equal(response.status, 200, 'All infrastructure must be ready');
  assert.deepEqual(body.data.checks, {
    database: true,
    redis: true,
    storage: true,
  });
}

assert.equal(
  (await get(`${api}/api/v1/events/categories`)).status,
  200,
  'Categories endpoint must respond',
);
assert.equal(
  (await get(`${api}/api/v1/events`)).status,
  200,
  'Public discovery endpoint must respond',
);

for (const protectedUrl of [
  `${api}/api/v1/admin/users`,
  `${api}/api/v1/dashboard/organiser`,
  `${api}/api/v1/notifications`,
]) {
  assert.equal(
    (await get(protectedUrl)).status,
    401,
    `Protected route ${protectedUrl} must reject anonymous access`,
  );
}

console.info(
  'HTTP verification passed: web routes, stylesheet, liveness/readiness, public discovery/categories, and protected auth boundaries.',
);
