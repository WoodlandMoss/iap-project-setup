const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/index.js');
const { createDb } = require('../src/db.js');
const { silentLogger } = require('../src/logger.js');

function startApp() {
  const app = createApp(createDb(':memory:'), { logger: silentLogger });
  const server = app.listen(0);
  const { port } = server.address();
  return { server, baseUrl: `http://localhost:${port}` };
}

async function create(baseUrl, title, course) {
  await fetch(`${baseUrl}/assignments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title, course, dueDate: '2026-12-08' }),
  });
}

async function list(baseUrl) {
  const rows = await (await fetch(`${baseUrl}/assignments`)).json();
  return Object.fromEntries(rows.map((r) => [r.title, r.course]));
}

test('renaming a class renames it on every assignment that uses it', async () => {
  const { server, baseUrl } = startApp();

  try {
    await create(baseUrl, 'Lab 1', 'EECE 3201');
    await create(baseUrl, 'Lab 2', 'EECE 3201');
    await create(baseUrl, 'Essay', 'ENGL 2201');

    const res = await fetch(`${baseUrl}/classes/${encodeURIComponent('EECE 3201')}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '  Circuits II ' }),
    });
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { name: 'Circuits II', assignments: 2 });
    assert.deepStrictEqual(await list(baseUrl), { 'Lab 1': 'Circuits II', 'Lab 2': 'Circuits II', Essay: 'ENGL 2201' });
  } finally {
    server.close();
  }
});

test('removing a class keeps its assignments with no class', async () => {
  const { server, baseUrl } = startApp();

  try {
    await create(baseUrl, 'Lab 1', 'EECE 3201');
    await create(baseUrl, 'Essay', 'ENGL 2201');

    const res = await fetch(`${baseUrl}/classes/${encodeURIComponent('EECE 3201')}`, { method: 'DELETE' });
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(await res.json(), { assignments: 1 });
    assert.deepStrictEqual(await list(baseUrl), { 'Lab 1': null, Essay: 'ENGL 2201' });
  } finally {
    server.close();
  }
});

test('a blank new name is rejected, and unknown classes return 404', async () => {
  const { server, baseUrl } = startApp();

  try {
    await create(baseUrl, 'Lab 1', 'EECE 3201');

    const blank = await fetch(`${baseUrl}/classes/EECE%203201`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '   ' }),
    });
    assert.strictEqual(blank.status, 400);
    assert.deepStrictEqual(await list(baseUrl), { 'Lab 1': 'EECE 3201' });

    const rename = await fetch(`${baseUrl}/classes/NOPE`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'X' }),
    });
    assert.strictEqual(rename.status, 404);
    assert.strictEqual((await fetch(`${baseUrl}/classes/NOPE`, { method: 'DELETE' })).status, 404);
  } finally {
    server.close();
  }
});
