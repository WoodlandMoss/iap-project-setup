const { DatabaseSync } = require('node:sqlite');

function createDb(path = process.env.DB_PATH || 'data.sqlite') {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS assignment (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      course TEXT,
      dueDate TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open'
    )
  `);

  // Upgrade older databases: record when each assignment was completed, so
  // the web page can stop listing it 24 hours later. Rows already completed
  // before this column existed are stamped with the upgrade time.
  const columns = db.prepare('PRAGMA table_info(assignment)').all().map((c) => c.name);
  if (!columns.includes('completedAt')) {
    db.exec('ALTER TABLE assignment ADD COLUMN completedAt TEXT');
    db.prepare("UPDATE assignment SET completedAt = ? WHERE status = 'completed'")
      .run(new Date().toISOString());
  }
  // Internal bookkeeping for reopening: if an assignment is reopened and
  // completed again within a few minutes, it keeps its original completedAt.
  for (const column of ['lastCompletedAt', 'reopenedAt']) {
    if (!columns.includes(column)) db.exec(`ALTER TABLE assignment ADD COLUMN ${column} TEXT`);
  }
  db.exec('CREATE TABLE IF NOT EXISTS app_setting (key TEXT PRIMARY KEY, value TEXT)');
  return db;
}

module.exports = { createDb };
