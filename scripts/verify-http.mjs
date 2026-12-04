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
  (await get(`${api}/api/v1/admin/users`)).status,
  404,
  'Unimplemented privileged routes must not expose data',
);
console.info(
  'HTTP verification passed: rendered web, stylesheet, web/API liveness, all dependencies, health proxy, and unavailable domain routes.',
);
