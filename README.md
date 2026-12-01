# IAP Project Setup

My IAP project is an assignment task manager. It lets a user create
assignments with a course, title, and due date, then track which ones are
still open versus completed, so coursework across multiple classes lives in
one place instead of scattered across syllabi.

## Stack

- **Language:** JavaScript (Node.js)
- **Framework:** Express
- **Database:** SQLite (via Node's built-in `node:sqlite` module)
- **Test runner:** Node's built-in test runner (`node --test`)

## Getting started

```bash
npm install
npm test
npm run test:coverage
npm start
```

## Web page

Run `npm start` and open http://localhost:3000. The page is a month calendar
with each assignment on its due date; click any day to add an assignment due
that day. Click any assignment, on the calendar or in the list, to edit it in
the same box used for adding, filled in with its current details (picking
repeat days while editing makes it the first of a new series). Completed assignments leave the calendar (reopening
puts them back). Colors come from separate pools that never overlap: day counts use
red (late), yellow (due within 3 days) and blue (4+ days), and completed
assignments are fully green in the list (name and class); each class has its
own color (10 distinct colors avoiding red, yellow, green, blue and orange,
then generated ones, all muted in the Disco Elysium style), shown on its calendar chip and on the assignment name and class name in the list. The name and class share one bold font and color and both turn white on hover; actions such as "Mark it completed." are orange. Click the month name in the header to jump to any month, with
the year chosen from its own dropdown. The add box has a Class dropdown listing every class already
used, plus "+ Add new class" to type a new one. Each class has a pencil to
rename it and an × to remove it; both apply to every assignment in that
class, and removing a class never deletes assignments. Under the due date, an
optional **Repeat** row of weekday buttons (Sun–Sat) makes the assignment
repeat; choose an **Ends** date and one assignment is created for each
selected weekday from the due date through the end date (like Outlook, the
series starts on the first selected weekday on or after the due date). A column on the left lists every assignment in text, split into
Late, Upcoming and Completed, with an option to mark it completed or reopen
it. The Late section appears only when something is past due.
Completed assignments stay in the Completed list for 24 hours, then drop off
the list automatically; they remain on the calendar and in the database. Reopening something and
completing it again within 5 minutes keeps the original 24-hour timer. Each
open entry shows a colored bracket with the days remaining or days late. The visual style is inspired by Disco Elysium's interface (dark dialogue-style
log, painterly colors, serif type, numbered options); no game assets or
writing are used. The page uses the same JSON API below.

## Use it as a Mac app

1. Run `scripts/mac-app.sh install` once. The app then runs in the background
   at http://localhost:3000 and starts at every login, so `npm start` is no
   longer needed. After `git pull`, run `scripts/mac-app.sh restart`.
   `status` and `uninstall` are also available. Logs go to
   `~/Library/Logs/assignment-tracker.log`.
2. In Safari (macOS Sonoma or newer), open http://localhost:3000 and choose
   **File → Add to Dock**. It opens in its own window with its own icon. In
   Chrome, use **⋮ → Cast, Save, and Share → Install page as app**.

The data stays in `data.sqlite` in this folder; uninstalling never deletes it.

## Morning summary notification (macOS)

While the app is running on a Mac, it posts one notification each morning at
8:00, such as **"1 late · 2 due today · 3 this week"** followed by the names of
the late and due-today assignments. If the Mac was off at 8:00, the summary
is sent at the next start that day. Days with nothing late or due within a
week get a congratulations instead ("All caught up!"). Run `npm run notify:test` to send today's summary
immediately; the first time, macOS may ask you to allow notifications (they
appear as coming from Script Editor). Set `NOTIFY_TIME=07:30` to change the
time or `NOTIFY=off` to turn it off.

## API

- `GET /health` — liveness check
- `POST /assignments` — create an assignment (`title`, `dueDate` required; `course` optional)
- `GET /assignments` — list all assignments, soonest due date first
- `PATCH /assignments/:id` — change `status` to `open` or `completed`; completing
  records `completedAt` (kept if already set), reopening clears it; completing
  again within 5 minutes of reopening restores the original `completedAt`
- `PUT /assignments/:id` — edit `title`, `course` and `dueDate`
- `POST /assignments/series` — create a repeating assignment: `title`, `course`,
  `dueDate`, and `repeat: { days: [0–6, Sunday = 0], until }`; up to 200
  assignments within a year, created all-or-nothing
- `PATCH /classes/:name` — rename a class (`name`) on every assignment that uses it
- `DELETE /classes/:name` — remove a class from every assignment that uses it
  (the assignments are kept, with no class)

Every response carries an `X-Request-Id` header (the caller's own, if it
sent a valid one). 500 responses also include it in the body.

## Logging and operations

The app logs one JSON object per line to stdout. Every line has `ts`,
`level`, `event` and `requestId`; set `LOG_LEVEL` (`debug`, `info`,
`warn`, `error`) to change verbosity. To trace one request:
`jq -c 'select(.requestId=="<id>")' app.log`.

Runbook entries live in [`docs/runbook/`](docs/runbook/).

## Assignments

Deliverables are organized by assignment under [`assignments/`](assignments/),
one folder per milestone, named after its Canvas title:

- [IAP M1 - Repository and Toolchain Setup](<assignments/IAP M1 - Repository and Toolchain Setup>)
- [IAP M2 - Requirements and AI Elicitation Audit](<assignments/IAP M2 - Requirements and AI Elicitation Audit>)
- [IAP M3 - Domain Model and AI Critique](<assignments/IAP M3 - Domain Model and AI Critique>)
- [IAP M4 - ADR-001](<assignments/IAP M4 - ADR-001>)
- [IAP M5 - Walking Skeleton](<assignments/IAP M5 - Walking Skeleton>)
- [IAP M6 - Tests and Bug-Injection Demonstration](<assignments/IAP M6 - Tests and Bug-Injection Demonstration>)
- [IAP M7 - Documented Refactor](<assignments/IAP M7 - Documented Refactor>)
- [IAP M8 - Structured Logging and Runbook Entry](<assignments/IAP M8 - Structured Logging and Runbook Entry>)

The cumulative [`PROMPT_LOG.md`](PROMPT_LOG.md) records every AI-assisted
change across all milestones. Architecture decision records live in
[`docs/adr/`](docs/adr/), and runbook entries in
[`docs/runbook/`](docs/runbook/).
