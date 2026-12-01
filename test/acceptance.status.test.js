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

async function create(baseUrl) {
  const res = await fetch(`${baseUrl}/assignments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Lab 6', course: 'EECE 4081', dueDate: '2026-12-08' }),
  });
  return res.json();
}

function patch(baseUrl, id, body) {
  return fetch(`${baseUrl}/assignments/${id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('marking an assignment completed persists, and it can be reopened', async () => {
  const { server, baseUrl } = startApp();

  try {
    const created = await create(baseUrl);

    const doneRes = await patch(baseUrl, created.id, { status: 'completed' });
    assert.strictEqual(doneRes.status, 200);
    assert.strictEqual((await doneRes.json()).status, 'completed');

    const listed = await (await fetch(`${baseUrl}/assignments`)).json();
    assert.strictEqual(listed[0].status, 'completed');
    assert.strictEqual(listed[0].title, 'Lab 6');

    const reopenRes = await patch(baseUrl, created.id, { status: 'open' });
    assert.strictEqual(reopenRes.status, 200);
    assert.strictEqual((await reopenRes.json()).status, 'open');
  } finally {
    server.close();
  }
});

test('an invalid status is rejected and the assignment is unchanged', async () => {
  const { server, baseUrl } = startApp();

  try {
    const created = await create(baseUrl);

    for (const body of [{ status: 'done' }, { status: '' }, {}]) {
      const res = await patch(baseUrl, created.id, body);
      assert.strictEqual(res.status, 400);
    }

    const listed = await (await fetch(`${baseUrl}/assignments`)).json();
    assert.strictEqual(listed[0].status, 'open');
  } finally {
    server.close();
  }
});

test('updating a missing assignment returns 404', async () => {
  const { server, baseUrl } = startApp();

  try {
    assert.strictEqual((await patch(baseUrl, 999, { status: 'completed' })).status, 404);
    assert.strictEqual((await patch(baseUrl, 'abc', { status: 'completed' })).status, 404);
  } finally {
    server.close();
  }
});

test('the web page is served at /', async () => {
  const { server, baseUrl } = startApp();

  try {
    const res = await fetch(`${baseUrl}/`);
    assert.strictEqual(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.match(await res.text(), /<title>Assignment Tracker<\/title>/);
  } finally {
    server.close();
  }
});

test('completing records completedAt, and reopening clears it', async () => {
  const { server, baseUrl } = startApp();

  try {
    const created = await create(baseUrl);
    assert.strictEqual(created.completedAt, null);

    const before = Date.now();
    const done = await (await patch(baseUrl, created.id, { status: 'completed' })).json();
    const stamped = Date.parse(done.completedAt);
    assert.ok(stamped >= before - 1000 && stamped <= Date.now() + 1000);

    const again = await (await patch(baseUrl, created.id, { status: 'completed' })).json();
    assert.strictEqual(again.completedAt, done.completedAt);

    const reopened = await (await patch(baseUrl, created.id, { status: 'open' })).json();
    assert.strictEqual(reopened.completedAt, null);
  } finally {
    server.close();
  }
});

test('reopening and completing again within 5 minutes keeps the original completedAt', async () => {
  const db = createDb(':memory:');
  const app = createApp(db, { logger: silentLogger });
  const server = app.listen(0);
  const baseUrl = `http://localhost:${server.address().port}`;

  try {
    const created = await create(baseUrl);
    const first = await (await patch(baseUrl, created.id, { status: 'completed' })).json();

    // Pretend it was completed 3 hours ago, then reopen and complete again right away.
    const threeHoursAgo = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
    db.prepare('UPDATE assignment SET completedAt = ? WHERE id = ?').run(threeHoursAgo, created.id);
    const reopened = await (await patch(baseUrl, created.id, { status: 'open' })).json();
    assert.strictEqual(reopened.completedAt, null);
    assert.ok(!('lastCompletedAt' in reopened) && !('reopenedAt' in reopened));

    const again = await (await patch(baseUrl, created.id, { status: 'completed' })).json();
    assert.strictEqual(again.completedAt, threeHoursAgo);
    assert.notStrictEqual(again.completedAt, first.completedAt);
  } finally {
    server.close();
  }
});

test('completing again after more than 5 minutes reopened starts a fresh timer', async () => {
  const db = createDb(':memory:');
  const app = createApp(db, { logger: silentLogger });
  const server = app.listen(0);
  const baseUrl = `http://localhost:${server.address().port}`;

  try {
    const created = await create(baseUrl);
    await patch(baseUrl, created.id, { status: 'completed' });
    const threeHoursAgo = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
    db.prepare('UPDATE assignment SET completedAt = ? WHERE id = ?').run(threeHoursAgo, created.id);
    await patch(baseUrl, created.id, { status: 'open' });

    // Reopened 10 minutes ago.
    db.prepare('UPDATE assignment SET reopenedAt = ? WHERE id = ?')
      .run(new Date(Date.now() - 10 * 60 * 1000).toISOString(), created.id);
    const before = Date.now();
    const again = await (await patch(baseUrl, created.id, { status: 'completed' })).json();
    assert.ok(Date.parse(again.completedAt) >= before - 1000);
  } finally {
    server.close();
  }
});

test('editing an assignment updates its title, class and due date', async () => {
  const { server, baseUrl } = startApp();

  try {
    const created = await create(baseUrl);
    const put = (id, body) => fetch(`${baseUrl}/assignments/${id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

    const res = await put(created.id, { title: 'Lab 6 (revised)', course: null, dueDate: '2026-12-11' });
    assert.strictEqual(res.status, 200);
    const updated = await res.json();
    assert.deepStrictEqual(
      [updated.title, updated.course, updated.dueDate, updated.status],
      ['Lab 6 (revised)', null, '2026-12-11', 'open']
    );

    assert.strictEqual((await put(created.id, { title: '', dueDate: '2026-12-11' })).status, 400);
    assert.strictEqual((await put(created.id, { title: 'X', dueDate: '12/11/2026' })).status, 400);
    assert.strictEqual((await put(999, { title: 'X', dueDate: '2026-12-11' })).status, 404);

    const [row] = await (await fetch(`${baseUrl}/assignments`)).json();
    assert.strictEqual(row.title, 'Lab 6 (revised)');
  } finally {
    server.close();
  }
});
