const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const { createDb } = require('./db');
const { validateAssignmentInput, validateStatus, validateClassName, validateRepeat } = require('./validation');
const { createLogger } = require('./logger');

const REQUEST_ID_RE = /^[A-Za-z0-9._-]{1,64}$/;

// Reopening and completing again within this window keeps the original
// completedAt, so the 24-hour Completed list timer is not reset.
const REOPEN_GRACE_MS = 5 * 60 * 1000;

// Rows sent to clients omit the internal reopen bookkeeping columns.
function publicAssignment(row) {
  if (!row) return row;
  const { lastCompletedAt, reopenedAt, ...rest } = row; // eslint-disable-line no-unused-vars
  return rest;
}

function createApp(db = createDb(), { logger = createLogger() } = {}) {
  const app = express();
  app.use(express.json());

  // Correlation: every request gets a requestId (reused from the caller's
  // X-Request-Id if it's sane, otherwise generated). Every log line for the
  // request carries it, and it's echoed back in the X-Request-Id response
  // header so a user-visible error can be matched to its log lines.
  app.use((req, res, next) => {
    const incoming = req.get('x-request-id');
    req.id = incoming && REQUEST_ID_RE.test(incoming) ? incoming : crypto.randomUUID();
    req.log = logger.child({ requestId: req.id });
    res.set('X-Request-Id', req.id);

    const start = process.hrtime.bigint();
    req.log.info('request.received', { method: req.method, path: req.path });
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      req.log[res.statusCode >= 500 ? 'error' : 'info']('request.completed', {
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
      });
    });
    next();
  });

  // The web page (public/index.html) is a client of the same JSON API.
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/assignments', (req, res) => {
    const { title, course, dueDate } = req.body || {};
    const validation = validateAssignmentInput({ title, dueDate });
    if (!validation.ok) {
      req.log.warn('assignment.validation_failed', { reason: validation.error });
      return res.status(400).json({ error: validation.error });
    }

    const insertStmt = db.prepare(
      'INSERT INTO assignment (title, course, dueDate, status) VALUES (?, ?, ?, ?)'
    );
    const { lastInsertRowid } = insertStmt.run(title, course || null, dueDate, 'open');

    const created = db
      .prepare('SELECT * FROM assignment WHERE id = ?')
      .get(lastInsertRowid);

    req.log.info('assignment.created', { assignmentId: created.id, dueDate: created.dueDate });
    res.status(201).json(publicAssignment(created));
  });

  // Repeating assignments: one row per selected weekday from dueDate through
  // repeat.until, created all-or-nothing in one transaction.
  app.post('/assignments/series', (req, res) => {
    const { title, course, dueDate, repeat } = req.body || {};
    const base = validateAssignmentInput({ title, dueDate });
    const series = base.ok ? validateRepeat(dueDate, repeat) : base;
    if (!series.ok) {
      req.log.warn('assignment.validation_failed', { reason: series.error });
      return res.status(400).json({ error: series.error });
    }

    const insert = db.prepare(
      'INSERT INTO assignment (title, course, dueDate, status) VALUES (?, ?, ?, ?)'
    );
    const ids = [];
    db.exec('BEGIN');
    try {
      for (const date of series.dates) {
        ids.push(insert.run(title, course || null, date, 'open').lastInsertRowid);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const select = db.prepare('SELECT * FROM assignment WHERE id = ?');
    const created = ids.map((id) => publicAssignment(select.get(id)));
    req.log.info('assignment.series_created', { count: created.length, from: series.dates[0], until: repeat.until });
    res.status(201).json({ count: created.length, assignments: created });
  });

  // Edit an assignment's title, class and due date.
  app.put('/assignments/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(404).json({ error: 'assignment not found' });
    }
    const { title, course, dueDate } = req.body || {};
    let validation = validateAssignmentInput({ title, dueDate });
    if (validation.ok && course != null && (typeof course !== 'string' || course.length > 100)) {
      validation = { ok: false, error: 'course must be text of at most 100 characters' };
    }
    if (!validation.ok) {
      req.log.warn('assignment.validation_failed', { reason: validation.error });
      return res.status(400).json({ error: validation.error });
    }
    const { changes } = db
      .prepare('UPDATE assignment SET title = ?, course = ?, dueDate = ? WHERE id = ?')
      .run(title, course || null, dueDate, id);
    if (changes === 0) {
      return res.status(404).json({ error: 'assignment not found' });
    }
    const updated = db.prepare('SELECT * FROM assignment WHERE id = ?').get(id);
    req.log.info('assignment.updated', { assignmentId: id, dueDate });
    res.json(publicAssignment(updated));
  });

  app.get('/assignments', (req, res) => {
    const rows = db.prepare('SELECT * FROM assignment ORDER BY dueDate ASC').all();
    req.log.info('assignment.listed', { count: rows.length });
    res.json(rows.map(publicAssignment));
  });

  app.patch('/assignments/:id', (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body || {};
    const validation = validateStatus(status);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(404).json({ error: 'assignment not found' });
    }
    if (!validation.ok) {
      req.log.warn('assignment.validation_failed', { reason: validation.error });
      return res.status(400).json({ error: validation.error });
    }

    // Completing sets completedAt (kept if already completed). Reopening
    // clears it but remembers it, so completing again within
    // REOPEN_GRACE_MS restores the original time instead of restarting the
    // 24-hour Completed timer.
    const now = new Date();
    const nowIso = now.toISOString();
    const graceStart = new Date(now.getTime() - REOPEN_GRACE_MS).toISOString();
    const statement = status === 'completed'
      ? db.prepare(
        `UPDATE assignment
         SET status = 'completed',
             completedAt = CASE
               WHEN status = 'completed' AND completedAt IS NOT NULL THEN completedAt
               WHEN lastCompletedAt IS NOT NULL AND reopenedAt >= ? THEN lastCompletedAt
               ELSE ? END,
             lastCompletedAt = NULL,
             reopenedAt = NULL
         WHERE id = ?`
      )
      : db.prepare(
        `UPDATE assignment
         SET lastCompletedAt = CASE WHEN status = 'completed' THEN completedAt ELSE lastCompletedAt END,
             reopenedAt = CASE WHEN status = 'completed' THEN ? ELSE reopenedAt END,
             status = 'open',
             completedAt = NULL
         WHERE id = ?`
      );
    const { changes } = status === 'completed'
      ? statement.run(graceStart, nowIso, id)
      : statement.run(nowIso, id);
    if (changes === 0) {
      return res.status(404).json({ error: 'assignment not found' });
    }

    const updated = db.prepare('SELECT * FROM assignment WHERE id = ?').get(id);
    req.log.info('assignment.status_changed', { assignmentId: id, status });
    res.json(publicAssignment(updated));
  });

  // Classes are the distinct `course` values on assignments; there is no
  // separate class table. Renaming or removing a class updates every
  // assignment that uses it. Removing never deletes an assignment.
  app.patch('/classes/:name', (req, res) => {
    const from = req.params.name;
    const { name } = req.body || {};
    const validation = validateClassName(name);
    if (!validation.ok) {
      req.log.warn('class.validation_failed', { reason: validation.error });
      return res.status(400).json({ error: validation.error });
    }
    const to = name.trim();
    const { changes } = db.prepare('UPDATE assignment SET course = ? WHERE course = ?').run(to, from);
    if (changes === 0) {
      return res.status(404).json({ error: 'class not found' });
    }
    req.log.info('class.renamed', { from, to, assignments: changes });
    res.json({ name: to, assignments: changes });
  });

  app.delete('/classes/:name', (req, res) => {
    const name = req.params.name;
    const { changes } = db.prepare('UPDATE assignment SET course = NULL WHERE course = ?').run(name);
    if (changes === 0) {
      return res.status(404).json({ error: 'class not found' });
    }
    req.log.info('class.removed', { name, assignments: changes });
    res.json({ assignments: changes });
  });

  // Unhandled errors (e.g. SQLite failures) are logged with the requestId and
  // the SQLite error details; the client gets the requestId, not a stack trace.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    (req.log || logger).error('request.failed', {
      method: req.method,
      path: req.path,
      errorCode: err.code,
      sqliteErrcode: err.errcode,
      errorMessage: err.message,
    });
    res.status(500).json({ error: 'internal error', requestId: req.id });
  });

  return app;
}

if (require.main === module) {
  const logger = createLogger();
  const db = createDb();
  const app = createApp(db, { logger });
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    logger.info('server.started', { port: Number(port), dbPath: process.env.DB_PATH || 'data.sqlite' });
  });
  // Morning summary notifications (macOS only). NOTIFY=off disables them;
  // NOTIFY_TIME sets the time (24-hour HH:MM, default 08:00).
  if (process.platform === 'darwin' && process.env.NOTIFY !== 'off') {
    const { startMorningSummary } = require('./notifier');
    startMorningSummary({ db, logger, time: process.env.NOTIFY_TIME || '08:00' });
  }
}

module.exports = { createApp };
