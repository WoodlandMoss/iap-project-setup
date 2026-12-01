const test = require('node:test');
const assert = require('node:assert');
const { buildSummary, isDue, parseTime, sendSummary } = require('../src/notifier.js');
const { createDb } = require('../src/db.js');
const { silentLogger } = require('../src/logger.js');

const row = (title, dueDate, status = 'open') => ({ title, dueDate, status });

test('summary counts late, due today and this week, and names the urgent ones', () => {
  const s = buildSummary([
    row('Problem set 11', '2026-11-28'),
    row('Lab 9', '2026-12-01'),
    row('Reading response', '2026-12-01'),
    row('Final exam review', '2026-12-08'),
    row('Poster', '2026-12-20'),
    row('Done thing', '2026-11-30', 'completed'),
  ], '2026-12-01');
  assert.strictEqual(s.subtitle, '1 late · 2 due today · 1 this week');
  assert.strictEqual(s.body, 'Problem set 11, Lab 9, Reading response');
});

test('summary names the next assignment when nothing is late or due today', () => {
  const s = buildSummary([row('Final exam review', '2026-12-08')], '2026-12-01');
  assert.strictEqual(s.subtitle, '1 this week');
  assert.strictEqual(s.body, 'Next: Final exam review in 7 days');
});

test('congratulations when nothing is late or due within a week', () => {
  const s = buildSummary([row('Poster', '2026-12-20'), row('Old', '2026-11-01', 'completed')], '2026-12-01');
  assert.strictEqual(s.subtitle, 'All caught up!');
  assert.match(s.body, /Congratulations/);
});

test('sends once a day, at or after the chosen time', () => {
  const time = parseTime('08:00');
  assert.strictEqual(isDue(new Date(2026, 11, 1, 7, 59), null, time), false);
  assert.strictEqual(isDue(new Date(2026, 11, 1, 8, 0), null, time), true);
  assert.strictEqual(isDue(new Date(2026, 11, 1, 14, 0), '2026-11-30', time), true);
  assert.strictEqual(isDue(new Date(2026, 11, 1, 14, 0), '2026-12-01', time), false);
  assert.deepStrictEqual(parseTime('nonsense'), { hour: 8, minute: 0 });
  assert.deepStrictEqual(parseTime('7:30'), { hour: 7, minute: 30 });
});

test('sendSummary reads the database and hands the summary to the sender', async () => {
  const db = createDb(':memory:');
  db.prepare("INSERT INTO assignment (title, dueDate, status) VALUES ('Lab 9', '2026-12-01', 'open')").run();
  const sent = [];
  const summary = await sendSummary({ db, logger: silentLogger, send: async (s) => sent.push(s), now: new Date(2026, 11, 1, 9, 0) });
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(summary.subtitle, '1 due today');
  assert.strictEqual(summary.body, 'Lab 9');
});
