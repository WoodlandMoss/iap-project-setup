const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createDb } = require('../src/db.js');

test('an older database gains completedAt, stamped on already-completed rows', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iap-db-'));
  const file = path.join(dir, 'old.sqlite');
  try {
    const old = new DatabaseSync(file);
    old.exec(`CREATE TABLE assignment (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, course TEXT,
      dueDate TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open')`);
    old.exec("INSERT INTO assignment (title, dueDate, status) VALUES ('a', '2026-12-01', 'open'), ('b', '2026-12-02', 'completed')");
    old.close();

    const db = createDb(file);
    const rows = db.prepare('SELECT title, completedAt FROM assignment ORDER BY id').all();
    db.close();

    assert.strictEqual(rows[0].completedAt, null);
    assert.ok(!Number.isNaN(Date.parse(rows[1].completedAt)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
