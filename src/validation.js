const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(dueDate) {
  return typeof dueDate === 'string' && DATE_RE.test(dueDate);
}

function validateAssignmentInput({ title, dueDate } = {}) {
  if (!title) {
    return { ok: false, error: 'title and a valid dueDate (YYYY-MM-DD) are required' };
  }
  if (!dueDate || !isValidDate(dueDate)) {
    return { ok: false, error: 'title and a valid dueDate (YYYY-MM-DD) are required' };
  }
  return { ok: true };
}

const STATUSES = ['open', 'completed'];

function validateStatus(status) {
  if (!STATUSES.includes(status)) {
    return { ok: false, error: 'status must be "open" or "completed"' };
  }
  return { ok: true };
}

function validateClassName(name) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
    return { ok: false, error: 'class name must be 1 to 100 characters' };
  }
  return { ok: true };
}

const MAX_REPEAT_DAYS = 366;
const MAX_OCCURRENCES = 200;

// Dates (YYYY-MM-DD) from dueDate through until, inclusive, whose weekday
// (0 = Sunday ... 6 = Saturday) is in days. Like Outlook, the series starts
// on the first selected weekday on or after dueDate.
function repeatDates(dueDate, days, until) {
  const dates = [];
  const end = Date.parse(until + 'T00:00:00Z');
  for (let t = Date.parse(dueDate + 'T00:00:00Z'); t <= end; t += 86400000) {
    const d = new Date(t);
    if (days.includes(d.getUTCDay())) dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

function validateRepeat(dueDate, repeat) {
  const fail = (error) => ({ ok: false, error });
  if (!repeat || typeof repeat !== 'object') return fail('repeat must have days and until');
  const { days, until } = repeat;
  if (!Array.isArray(days) || days.length === 0
    || !days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    || new Set(days).size !== days.length) {
    return fail('repeat days must be distinct weekdays from 0 (Sunday) to 6 (Saturday)');
  }
  if (!isValidDate(until)) return fail('repeat until must be a date (YYYY-MM-DD)');
  const span = (Date.parse(until) - Date.parse(dueDate)) / 86400000;
  if (span < 0) return fail('repeat until must be on or after the due date');
  if (span > MAX_REPEAT_DAYS) return fail('repeat until must be within a year of the due date');
  const dates = repeatDates(dueDate, days, until);
  if (dates.length === 0) return fail('no selected weekday falls between the due date and repeat until');
  if (dates.length > MAX_OCCURRENCES) return fail(`a series can have at most ${MAX_OCCURRENCES} assignments`);
  return { ok: true, dates };
}

module.exports = {
  isValidDate,
  validateAssignmentInput,
  validateStatus,
  validateClassName,
  validateRepeat,
  repeatDates,
  STATUSES,
};
