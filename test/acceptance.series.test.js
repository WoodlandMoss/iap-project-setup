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

function postSeries(baseUrl, body) {
  return fetch(`${baseUrl}/assignments/series`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('a repeating assignment creates one assignment per selected weekday', async () => {
  const { server, baseUrl } = startApp();

  try {
    // Mon Dec 7 2026, repeating Monday (1) and Wednesday (3) through Fri Dec 18.
    const res = await postSeries(baseUrl, {
      title: 'Reading quiz', course: 'PHIL 1101', dueDate: '2026-12-07',
      repeat: { days: [1, 3], until: '2026-12-18' },
    });
    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.strictEqual(body.count, 4);
    assert.deepStrictEqual(body.assignments.map((a) => a.dueDate), ['2026-12-07', '2026-12-09', '2026-12-14', '2026-12-16']);
    assert.ok(body.assignments.every((a) => a.title === 'Reading quiz' && a.course === 'PHIL 1101' && a.status === 'open'));

    const list = await (await fetch(`${baseUrl}/assignments`)).json();
    assert.strictEqual(list.length, 4);
  } finally {
    server.close();
  }
});

test('like Outlook, the series starts on the first selected weekday on or after the due date', async () => {
  const { server, baseUrl } = startApp();

  try {
    // Tue Dec 8 2026, repeating Fridays only: first one is Fri Dec 11.
    const res = await postSeries(baseUrl, {
      title: 'Lab report', dueDate: '2026-12-08', repeat: { days: [5], until: '2026-12-25' },
    });
    const body = await res.json();
    assert.deepStrictEqual(body.assignments.map((a) => a.dueDate), ['2026-12-11', '2026-12-18', '2026-12-25']);
  } finally {
    server.close();
  }
});

test('invalid repeats are rejected and nothing is saved', async () => {
  const { server, baseUrl } = startApp();

  try {
    const bad = [
      { days: [], until: '2026-12-20' },
      { days: [7], until: '2026-12-20' },
      { days: [1, 1], until: '2026-12-20' },
      { days: [1], until: '12/20/2026' },
      { days: [1], until: '2026-12-01' },
      { days: [1], until: '2028-01-01' },
      { days: [6], until: '2026-12-09' },
    ];
    for (const repeat of bad) {
      const res = await postSeries(baseUrl, { title: 'X', dueDate: '2026-12-07', repeat });
      assert.strictEqual(res.status, 400, JSON.stringify(repeat));
    }
    assert.strictEqual((await postSeries(baseUrl, { dueDate: '2026-12-07', repeat: { days: [1], until: '2026-12-20' } })).status, 400);
    assert.deepStrictEqual(await (await fetch(`${baseUrl}/assignments`)).json(), []);
  } finally {
    server.close();
  }
});
