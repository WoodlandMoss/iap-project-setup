// Morning summary notification: once a day, at or after NOTIFY_TIME (default
// 08:00, local time), post a macOS notification such as
// "1 late · 2 due today · 3 this week". Nothing is sent on days with nothing
// late or due within a week. The last date sent is stored in the database,
// so a Mac that was off at 8:00 still gets that day's summary at login.
const { execFile } = require('node:child_process');

const DAY_MS = 24 * 60 * 60 * 1000;

function localIsoDate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / DAY_MS);
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// rows: assignments sorted by dueDate. Returns null when there is nothing to report.
function buildSummary(rows, todayIso) {
  const late = [];
  const today = [];
  const week = [];
  for (const row of rows) {
    if (row.status === 'completed') continue;
    const n = daysBetween(todayIso, row.dueDate);
    if (n < 0) late.push(row);
    else if (n === 0) today.push(row);
    else if (n <= 7) week.push({ ...row, days: n });
  }
  if (!late.length && !today.length && !week.length) return null;

  const counts = [];
  if (late.length) counts.push(`${late.length} late`);
  if (today.length) counts.push(`${today.length} due today`);
  if (week.length) counts.push(`${week.length} this week`);

  const urgent = [...late, ...today].map((row) => row.title);
  let body;
  if (urgent.length) {
    body = urgent.slice(0, 3).join(', ') + (urgent.length > 3 ? `, +${urgent.length - 3} more` : '');
  } else {
    body = `Next: ${week[0].title} in ${plural(week[0].days, 'day')}`;
  }
  return { title: 'Assignment Tracker', subtitle: counts.join(' · '), body };
}

function parseTime(text) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text || '');
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return { hour: 8, minute: 0 };
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

function isDue(now, lastSentIso, time) {
  if (lastSentIso === localIsoDate(now)) return false;
  return now.getHours() * 60 + now.getMinutes() >= time.hour * 60 + time.minute;
}

// Arguments are passed separately to osascript, so assignment titles are
// never interpreted as AppleScript.
function macNotify({ title, subtitle, body }) {
  return new Promise((resolve, reject) => {
    execFile(
      'osascript',
      [
        '-e', 'on run argv',
        '-e', 'display notification (item 3 of argv) with title (item 1 of argv) subtitle (item 2 of argv)',
        '-e', 'end run',
        title, subtitle, body,
      ],
      (err) => (err ? reject(err) : resolve())
    );
  });
}

function readLastSent(db) {
  const row = db.prepare("SELECT value FROM app_setting WHERE key = 'lastSummaryDate'").get();
  return row ? row.value : null;
}

function writeLastSent(db, iso) {
  db.prepare(
    "INSERT INTO app_setting (key, value) VALUES ('lastSummaryDate', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(iso);
}

async function sendSummary({ db, logger, send, now = new Date() }) {
  const rows = db.prepare('SELECT * FROM assignment ORDER BY dueDate ASC').all();
  const summary = buildSummary(rows, localIsoDate(now));
  if (!summary) {
    logger.info('notification.skipped', { reason: 'nothing due within a week' });
    return null;
  }
  await send(summary);
  logger.info('notification.sent', { subtitle: summary.subtitle });
  return summary;
}

function startMorningSummary({ db, logger, time = '08:00', send = macNotify, intervalMs = 60 * 1000 }) {
  const at = parseTime(time);
  const check = async () => {
    const now = new Date();
    if (!isDue(now, readLastSent(db), at)) return;
    writeLastSent(db, localIsoDate(now));
    try {
      await sendSummary({ db, logger, send, now });
    } catch (err) {
      logger.error('notification.failed', { errorMessage: err.message });
    }
  };
  check();
  return setInterval(check, intervalMs);
}

module.exports = { buildSummary, isDue, parseTime, localIsoDate, sendSummary, startMorningSummary, macNotify };

// `npm run notify:test` sends today's summary immediately, to check that
// notifications are allowed on this Mac.
if (require.main === module) {
  const { createDb } = require('./db');
  const { createLogger } = require('./logger');
  const logger = createLogger();
  sendSummary({ db: createDb(), logger, send: macNotify }).then((summary) => {
    if (!summary) console.log('Nothing late or due within a week, so there is nothing to notify about.');
  }).catch((err) => {
    console.error('Could not send the notification:', err.message);
    process.exitCode = 1;
  });
}
