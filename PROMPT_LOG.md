# Prompt-and-Diff Log

This log records every AI-assisted change made to this project, organized by
milestone. Each entry documents the prompt supplied to the AI tool and the
resulting diff or commit, distinguishing AI-generated work from hand-written
work. Milestones with no AI involvement are marked as such rather than
listing prompts.

**Tool used:** Claude Code (Sonnet 5)

---

## Milestone 1: Repository and Toolchain Setup

**Prompt:**
> Assist with the "IAP 1 - Repository and Toolchain" assignment, covering
> repository creation, README content, toolchain verification, and AI tool
> verification.

**Response:** Outlined the assignment requirements, then scaffolded the
project from an empty directory: initialized git, configured `package.json`
and npm scripts, implemented a minimal Express application with a health
check route, added a `node --test` sanity suite, created `.gitignore` and
`README.md`, and published the repository to GitHub.

**Diff:** Added `package.json`, `src/index.js`, `test/sanity.test.js`,
`.gitignore`, and `README.md`. All generated code was reviewed before being
accepted.

**Commit:** `d11a836` — Initial project skeleton: Express + node:sqlite,
passing test

**Notes:** The project concept and technology stack were confirmed by the
author prior to being recorded in the README.

---

<!-- Additional milestones appended below as the project progresses. -->
## Milestone 2: Requirements and AI Elicitation Audit

[#milestone-2-requirements-and-ai-elicitation-audit](#milestone-2-requirements-and-ai-elicitation-audit)

**Prompt 1 (requirements drafting):**
> Act as an interviewer for the gathering of requirements for my IAP,
> per the IAP M2 spec: 6-8 user stories with acceptance criteria in a
> consistent format, plus 3 falsifiable non-functional requirements.

**Response:** Interviewed ideas for 8 user stories (create, list, mark complete, filter
by course, filter by status, edit, delete, overdue flagging) in
Given/When/Then format, and 3 NFRs with concrete, testable thresholds
(response time under load, data durability across restart, input
validation returning HTTP 400).

**Diff:** Added `REQUIREMENTS.md`. Reviewed and accepted with no scope
changes — the app description was already fixed by the M1 README.

---

**Prompt 2 (elicitation, separate/isolated):**
> I'm building an app called an assignment task manager for students to
> track coursework across multiple classes. Elicit requirements for me —
> what should this app do?

**Response:** Produced a broad, unscoped feature list (accounts/SSO,
push/email reminders, file attachments, calendar sync, recurring
assignments, collaboration, gamification, analytics dashboard, offline
sync, native mobile app) plus a non-functional section consisting of
unfalsifiable statements ("fast," "secure," "scalable").

**Diff:** Added `ai-elicitation-raw.md` (kept verbatim, unedited, as
evidence) and `ELICITATION_AUDIT.md` (human-written audit: omissions,
inventions, and correct insights, closing with a judgment that the
elicitation defaulted to startup-scale assumptions because it was never
asked what the project's actual constraints were).

**Commit:** `6fdd83f` — M2: elicitation raw output + audit

---

## Milestone 3: Domain Model and AI Critique

**Prompt 1 (AI's first draft, cold, requirements attached):**
> Here are the requirements for my app [`REQUIREMENTS.md` pasted in full].
> Draft a domain model for it as a Mermaid ER diagram.

**Response:** Produced a 6-entity model — `USER`, `COURSE`, `ASSIGNMENT`,
`TAG`, `REMINDER`, `SETTINGS` — with a `USER`-owns-`COURSE`-contains-
`ASSIGNMENT` hierarchy, a many-to-many `ASSIGNMENT`/`TAG` join, and extra
`ASSIGNMENT` fields (`description`, `priority`, `estimatedMinutes`) not
present in any user story.

**Diff:** Added `domain-model-raw.mmd` and `DOMAIN_MODEL_RAW.md` (kept
verbatim, unedited, as evidence).

---

**Prompt 2 (adopted model, separate pass):**
> Reduce that draft to only what `REQUIREMENTS.md`'s user stories actually
> require, tracing every entity and attribute back to a specific story or
> NFR.

**Response:** Collapsed the model to a single `ASSIGNMENT` entity (`id`,
`title`, `course`, `dueDate`, `status`), dropping `USER`, `COURSE`,
`SETTINGS`, `REMINDER`, and `TAG` as unsupported by any requirement, and
explicitly excluding `overdue` as a stored column since US-8 defines it as a
comparison made at read time, not a persisted fact.

**Diff:** Added `domain-model.mmd`, `DOMAIN_MODEL.md`, and
`DOMAIN_MODEL_CRITIQUE.md` (critique of the M3-Prompt-1 draft against the
adopted model — over-modelling, under-modelling, invented relationships, and
what it got right).

**Commit:** `de87c0d` — M3: domain model and AI critique

---

## Milestone 4: ADR-001

**Prompt:**
> Help with one real decision already made on this app — context,
> the decision, at least two genuine alternatives with why each was
> rejected, and consequences that name what's now harder, not only what's
> easier. Base it on the node:sqlite-vs-ORM decision defended in the design
> walkthrough.

**Response:** Provided ideas for a full ADR grounding the context in M1's fixed stack
and M3's fixed schema (one entity, no relationships), stating the decision
(hand-written SQL over `node:sqlite`, no ORM or query builder), two
alternatives considered (a full ORM; a query builder as a middle ground)
each with a specific reason it was rejected, and a consequences section
listing both what the decision buys (zero dependencies, transparency,
simpler synchronous handlers) and what it costs (no enforced query
parameterization, no migration tooling, a hand-rewrite required to change
database engines or add concurrency).

**Diff:** Added `docs/adr/ADR-001-node-sqlite-without-orm.md` and
`assignments/IAP M4 - ADR-001/README.md` (pointer to the ADR, since it lives
under `docs/adr/` rather than the milestone folder).

**Commit:** `9e57dae` — M4: ADR-001 for node:sqlite over an ORM

---

## Milestone 5: Walking Skeleton

**Prompt:**
> Implement one real, end-to-end thin slice — no mocks or stubs — plus CI
> that actually runs it. Build on ADR-001: create an assignment over real
> HTTP, have it actually land in node:sqlite, and read it back. Set up
> GitHub Actions to run the test suite on every push.

**Response:** Added `src/db.js` (opens the SQLite file, creates the
`assignment` table from `domain-model.mmd` if it doesn't exist) and wired
`POST /assignments` / `GET /assignments` into `src/index.js`, with NFR-3
validation (missing `title`/`dueDate`, or a non-ISO-8601 `dueDate`, returns
400). Added `test/assignments.test.js`, which drives the same path over real
HTTP against an in-memory `node:sqlite` database: create, then list, then a
rejected invalid create. Verified the slice manually too — started the real
server, created an assignment via `curl`, killed the process outright,
started a fresh one on the same port, and confirmed the assignment was still
there (proving real disk persistence, not in-process memory), captured as
`walking-skeleton-evidence.png`. Added `.github/workflows/ci.yml` running
`npm ci && npm test` on every push.

**Diff:** Added `src/db.js`, `test/assignments.test.js`,
`.github/workflows/ci.yml`, `assignments/IAP M5 - Walking Skeleton/README.md`
and `walking-skeleton-evidence.png`. Modified `src/index.js` (new routes),
`test/sanity.test.js` (updated to pass an in-memory db explicitly), and
`.gitignore` (excludes the runtime `*.sqlite` file).

**Commit:** `dcda3ed` — M5: walking skeleton -- real create+list slice with CI
**CI run:** https://github.com/WoodlandMoss/iap-project-setup/actions/runs/37020974393 (success)

---

## Milestone 6: Tests and Bug-Injection Demonstration

**Prompt 1 (test restructuring):**
> Write an acceptance test for the M5 thin slice and unit tests for the
> logic underneath it, plus a coverage report. Extract the inline
> validation out of the Express handler first so it's actually
> unit-testable.

**Response:** Added `src/validation.js` (`isValidDate`,
`validateAssignmentInput`), pulled out of the `POST /assignments` handler
so it's testable without HTTP or a database. Renamed
`test/assignments.test.js` to `test/acceptance.assignments.test.js` to make
explicit it's the acceptance layer. Added `test/unit.validation.test.js`
(12 cases: missing/empty title, missing/malformed `dueDate` in several
shapes, course optional). Added `npm run test:coverage` using Node's
built-in `--experimental-test-coverage` (no new dependency). Result: 16/16
passing, 97%+ line coverage.

**Diff:** Added `src/validation.js`, `test/unit.validation.test.js`.
Renamed `test/assignments.test.js` to `test/acceptance.assignments.test.js`.
Modified `src/index.js` (uses `validateAssignmentInput`), `package.json`
(`test:coverage` script).

**Commit:** `331a151` — M6: extract validation, split acceptance/unit tests, add coverage

---

**Prompt 2 (bug injection, chosen collaboratively):**
> Pick 2-3 candidate faults for the bug-injection demonstration and explain
> the tradeoffs; after discussion, inject the chosen one, run the suite,
> capture the failure, fix it, and capture the suite passing again.

**Response:** Proposed four candidates (sort-order flip, a weakened boolean
in validation, a dropped regex anchor, and an argument-order swap in the
insert call) with a prediction of which the existing suite would or
wouldn't catch. Selected, with the user: swapping the `course`/`dueDate`
arguments passed to `stmt.run(...)` in `POST /assignments` — realistic bug
class, immediately visible to a user, and (confirmed) invisible to the
existing suite, since the acceptance test only asserted `id`/`title` on the
`GET` response. Manually verified the corruption via direct requests before
touching tests. Added the missing `course`/`dueDate`/`status` assertions to
`test/acceptance.assignments.test.js`, confirmed the suite now fails
(15 pass, 1 fail) with the fault present, reverted the fault, confirmed
16/16 passing again. Also fixed a real bug found along the way: the
acceptance tests didn't close their HTTP server when an assertion threw,
which hung `node --test` instead of reporting a clean failure; wrapped both
acceptance tests and the sanity test in `try`/`finally`.

**Diff:** Modified `test/acceptance.assignments.test.js` (new assertions,
`try`/`finally` cleanup), `test/sanity.test.js` (`try`/`finally` cleanup).
Added `assignments/IAP M6 - Tests and Bug-Injection Demonstration/` with
`test-run-output.txt`, `coverage-report.txt`, and `bug-injection/`
(`1-fault-diff.patch`, `2-suite-failing.txt`, `3-suite-fixed.txt`,
`README.md` narrating the find-gap-close-gap story).

**Commit:** `f16beae` — M6: bug-injection demonstration -- swapped course/dueDate args

---

## Milestone 7: Documented Refactor

**Prompt:**
> Identify something in the codebase that's genuinely worse than it
> should be, name the smell, refactor it, run the same M6 test set before
> and after unchanged, and write a short note on what was wrong, what
> changed, and what's now easier.

**Response:** Considered five candidates before picking one: deduplicating
the repeated `course || null` normalization, deduplicating the repeated
validation error string, extracting a `createAssignment(db, input)`
service function (ruled out as speculative — nothing discovered motivates
it yet, the exact anti-pattern Session 9 warns against), deduplicating
test-setup boilerplate between `sanity.test.js` and
`acceptance.assignments.test.js`, and fixing `POST /assignments`'s
response to reflect the persisted row instead of echoing the request.
Picked the last one: it's the only candidate traceable to a real, already
proven failure mode — it's the structural root cause of the M6
bug-injection finding (a swapped-column corruption a correct-looking
`POST` response completely hid, because the response never actually
checked what was stored). Ran the existing 16-test suite before touching
anything (16/16 passing), refactored `POST /assignments` in `src/index.js`
to `INSERT` then re-select the created row by id and return it directly,
ran the same 16 tests again (16/16 passing, diffed byte-for-byte identical
test names/order against the before run), and manually confirmed via
direct HTTP requests that the real response now reflects the real
database row.

**Diff:** Modified `src/index.js` (`POST /assignments` now reads back the
inserted row instead of reconstructing a response from input). Added
`assignments/IAP M7 - Documented Refactor/` with
`1-test-output-before.txt`, `2-test-output-after.txt`,
`3-refactor-diff.patch`, `NOTE.md`, and `README.md`.

**Commit:** `4db9612` — M7: documented refactor -- POST reads back its own write

---

## Milestone 8: Structured Logging and Runbook Entry

**Tool:** Claude Code (cloud session). Commits are authored by Caleb Turris.
Claude's assistance is recorded here, in this log.

**Prompt:**
> Help with new iap assignment. (I attached the Canvas description of
> "IAP M8 — Structured Logging and Runbook Entry": add structured
> logging, include a correlating identifier so one operation can be
> traced, and write one runbook entry for a plausible failure, for
> someone who is not me.)

**Response:**
- **Logger.** Added a dependency-free JSON-lines logger
  (`src/logger.js`). Every line has `ts`, `level`, `event` and
  `requestId`, plus fields specific to the event. Child loggers bind
  context. Verbosity comes from `LOG_LEVEL`. A `silentLogger` keeps the
  test output clean.
- **Request IDs and log events.** Wired the logger into `src/index.js`
  through a request-ID middleware. It reuses a safe `X-Request-Id` or
  generates a UUID, echoes the ID in the response header, and logs
  `request.received` and `request.completed` (with status and duration).
  It also logs these domain events: `assignment.created`,
  `assignment.listed` and `assignment.validation_failed`.
- **Error handler.** Added an error handler that logs `request.failed`
  with the SQLite error code and message. The client gets back only
  `{"error":"internal error","requestId":…}`. The startup `console.log`
  became a `server.started` log line.
- **Choosing the runbook failure.** Picked a failure that could really
  happen to this app and that the logs can actually diagnose. Another
  process (a forgotten `sqlite3` shell, a backup script, a second app
  instance) holds a write lock on `data.sqlite`. Saves then fail with 500
  while reads keep working.
- **Reproducing it.** Reproduced the failure against the real server by
  holding `BEGIN IMMEDIATE` from a second process. Captured the
  unedited logs and the `lsof` output that the runbook tells the operator
  to run. Confirmed that the retry succeeds once the lock is released.
- **Runbook.** Wrote `docs/runbook/RB-001-saves-fail-database-locked.md`:
  symptom → confirm (health/read check, `jq` on `request.failed`,
  `lsof` to find the lock holder) → fix table by type of lock holder,
  plus a do-not list (don't delete the DB or journal, a restart doesn't
  help) → write-free verification → escalation.
- **Tests.** Added `test/logging.test.js` (4 tests: field structure,
  end-to-end tracing by `requestId`, a generated ID for a missing or
  invalid header, the locked-DB path). The existing acceptance and sanity
  tests now pass `silentLogger`, and their assertions are unchanged.
  20/20 passing.

**Diff:**
- **Added:**
  - `src/logger.js`
  - `test/logging.test.js`
  - `docs/runbook/RB-001-saves-fail-database-locked.md`
  - `assignments/IAP M8 - Structured Logging and Runbook Entry/`:
    `README.md`, `sample-logs.jsonl`, `traced-operation.txt`,
    `locked-db-reproduction.txt` and `test-run-output.txt`
- **Modified:**
  - `src/index.js` (request-ID middleware, structured log events, error
    handler)
  - `test/acceptance.assignments.test.js` and `test/sanity.test.js`
    (pass `silentLogger`)
  - `README.md` (logging/operations section, M8 link)

**Commits:** first merged as PR #9 (`32697f5`, `3c0f14c`), then reverted in
PR #10 because those commits showed as Unverified on GitHub. The same
content was re-submitted as PR #11 (`3def689`, `82a119d`) and merged with
a GitHub-signed merge commit (`e4ec9df`).

---

## After M8: Web page and completion status

**Tool:** Claude Code (cloud session). Commits are authored by Caleb Turris.

**Prompts:**
> it's not a website or anything?
> can you make it like how my group project was?
> i wanted it more like a calender with the assignemts on there. then left coulmn with the assignments in text. with a big plus sign on the more empty corners to add more assignments
> and make the color pallete disco elysium coded
> actually if you can replicate the UI of disco elysium in general that would be amazing
> ok lets remove the big plus since we can just click a day to add an assignment. also lets rename the different assignment states just NOW for due day of. Soon for a few days away and then something nutral for a week away [...] remove the artsy qoutes. i liked the UI of disco. i dont want you to copy it's wirting.
> also lets have the completed section remove any completed asignments after 24 hours. if it doesn't aready so we can savor completing it but dont have to remove it ourslefes
> and lets have a late section only show up above upcoming when there is something late. but not show up if there's nothing late you know?
> replcae yor memory with "Memory — "Good. The first step is admitting there's a problem...""
> and then instead of "write it down" do "Remember It."
> lets remove ", due Tuesday, Dec 8." since we have the amount of day remaining in the tital already.
> in general
> [...] the sub head for every assignment is upcoming [...] can we remove had to make it more minimal
> ok remove now and soon indicators the brackets for when it is or was due seems like enough.
> also remove "Every deadline has something to say" and "The desk is clear. [...]" i already asked no need for the text
> im sorry remove what you added: "Click a day to add an assignment / 2 to do" just make it empty or som
> can you make for the font of the brackets and waht's inside bigger. hard to read. also dont show the hours left for the completed assignemtns to clear.
> you know the effect that happens when you reopen ot complete somthing. can we move it so it doens'ty block the calender like between the app name and the month
> also can you add an option when making an assignment to have the class a drop down where you can choose to "Add New Class" that lets you type any class you want. or the rest of the drop down options would be classes you already added with the add new class option.
> in the drop down menu when slecting clases can there be little pencil to the right of the class name to rename it. and then an option to just remove it like and x to the far right of the option
> can you make it an option so when you click on the month on the top right you get a menu to selct any month and then for the year speratly and option to select a year from a drop down menu
> i guess both can be a drop down if it's the best solution
> is there a way to make it an app for my mac or som?
> is there a way to give notifications to me?
> (chose: Morning summary)
> lastly as an optiional option under the date can we have a section that shows clickable buttons that are teh days of the week abbeviated that shows when the assinment your adding should repeat with a nother date selection option that shows when it showuld end. like a simple version of whwat outlook does
> is there a way to make the window not trech the app when not full window?
> i do want the caender to take up as much space as it can
> also can we make it so that if we repopen an assignment but close it again within a few minutes id does NOT reseet the 24 hour timer to remove it from completed.
> i dont want all the commits to show
> can we make it so that when you complete an assignment it removes it form the calender and if we re open it it reads it. i also would like an option to edit an assignment when you click on it from either the left listing of it or it's listing on the calender
> can we make it so that every differnt class gets a diff color
> atleast up to 10 different colors
> can we make it so when we hover an assignment listing the left [...] it changes the color od the assignment name. also can the edit screen be the same one as the add assignment page just with the info added already
> can we make the area that changes the color of the assignment just the name of the assignment and the class it is. right now it changes the color when hovering the complete option which should be it's own thing
> [...] lets have the colors the days to the left of the assignmetn can be just yellow, red, green, and/or blue. lets have the colors the assignmetns can be in the calender it's own pool. make sure the assignments listing are the same as it's calender coding. and then the complete and reopen optiosn the orange it is already. make sure the pools of the different sections do not overlap
> yea we can have the compelted assignmetns be the green from dsco
> oh lets just make it green and not that purple
> ok i wanted the font of the assignmetn name and the class to be the same. so that when you hover it turns white. no underline
> also make the colors less bright member disco elysium
> and no dot
> it's ugly
> the completed assignmetns should also have a hover to turn white thing
> ok let me make it clear:  i want the name of assignment {ex "hw"} and the class anme ie circuits should be the same
> can we make the notification for no assigments just be a congragulations or som
> can we make the plus sign when hovering a date on the caldnder a bit more to the top right a alittle smaller

**Response:**
- **Web page.** Added a single page served by Express at `/`
  (`public/index.html`):
  - a month calendar with each assignment on its due date, colored by course;
  - a left column listing assignments in text (Upcoming and Completed);
  - a click on any day to add an assignment due that day.
- **Style.** An original interface inspired by Disco Elysium: a dark
  dialogue-style log, painterly colors, serif type and numbered options. No
  game assets or writing are used.
- **Revisions at the user's request.** A first version styled like the team
  project was replaced by this one. A floating **+** button and flavor-text
  lines were removed afterwards.
- **Completion status.** So the app can track "open versus completed" as its
  README describes, added `PATCH /assignments/:id` with `status` `open` or
  `completed`, validated by a new `validateStatus` function. The handler reads
  back the updated row and logs `assignment.status_changed`.
- **Completed list clears after 24 hours.** Added a `completedAt` column.
  `createDb` adds it to older databases and stamps rows that were already
  completed with the upgrade time. `PATCH` sets it the first time an
  assignment is completed and clears it on reopen. The page lists a
  completed assignment for 24 hours, then drops it from the list. It stays on the calendar and in the database.
- **Late section.** Past-due assignments are listed in their own Late
  section above Upcoming. The section is hidden when nothing is late.
- **Add box heading.** At the user's request, the add box opens with the
  user-supplied line: MEMORY — "Good. The first step is admitting there's a
  problem..." Its submit option reads "1. Remember It."
- **Shorter entries.** List entries no longer repeat the due date; the
  label shows the days remaining, and the calendar shows the date.
- **No word labels.** Entries no longer carry status words (the earlier
  Late/Now/Soon/Upcoming/Done labels). Each shows only a colored bracket:
  days late (red), due today (orange), 1–3 days (ochre) or 4+ days (teal),
  in larger bold type. Completed items show no bracket or countdown.
- **No helper text.** Removed the header subtitle, the "N to do" summary
  line and the empty-list messages; empty sections simply show nothing.
- **Notices in the header.** "Task complete", "Reopened" and "Added"
  notices now appear in the header between the title and the month, so
  they never cover the calendar. On phones they briefly replace the title.
- **Class dropdown.** The add box's Class field is a dropdown: "No class",
  every class already used by an assignment (alphabetical), and "+ Add new
  class", which shows a text box for a new class name. The last class used is
  preselected next time. Classes come from existing assignments; there is no
  separate class table.
- **Rename and remove classes.** Replaced the native dropdown with a custom
  list so each class can have a pencil (rename inline; Enter saves, Escape
  cancels) and an × at the far right (remove, after a "Remove X from N
  assignments?" confirmation). Added `PATCH /classes/:name` and
  `DELETE /classes/:name`, which rename or clear the class on every
  assignment that uses it. Removing a class never deletes assignments.
  `validateClassName` checks new names (1–100 characters). New tests are in
  `test/acceptance.classes.test.js`.
- **Month and year picker.** Clicking the month name in the header opens a
  menu: a Year dropdown (5 years either side of today, plus any year that
  has assignments) and a 3×4 grid of months. Changing the year updates the
  calendar right away; picking a month jumps there and closes the menu. A
  click outside the menu only closes it, so it can't accidentally open the
  add box. The months stay a one-click grid rather than a second dropdown.
- **Mac app.** Added an app icon (`public/icon-512.png`,
  `public/apple-touch-icon.png`) and a web app manifest, so Safari's "Add to
  Dock" (or Chrome's "Install page as app") gives it its own window and
  icon. Added `scripts/mac-app.sh` (`install`, `restart`, `status`,
  `uninstall`), which registers a per-user launchd agent so the server runs
  in the background and starts at login. The script was checked on Linux
  with stand-ins for the macOS commands (the generated plist parses
  correctly); it has not been run on a Mac by the assistant.
- **Morning summary notification.** Added `src/notifier.js`. On macOS the
  server posts one notification a day at 08:00 (`NOTIFY_TIME`), such as
  "1 late · 2 due today · 3 this week", followed by the names of the late
  and due-today assignments, or the next assignment if neither exists. It
  skips days with nothing within a week. The last date sent is stored in a
  new `app_setting` table, so it sends once a day even across restarts and
  catches up at login. It uses `osascript` with the text passed as
  arguments, never as script. `npm run notify:test` sends one immediately.
  Tests are in `test/unit.notifier.test.js`; the macOS notification itself
  was not run by the assistant.
- **Repeating assignments.** Under the due date, the add box has an
  optional Repeat row of weekday toggles (Sun–Sat). Selecting any shows an
  Ends date, which defaults to 4 weeks after the due date. Saving calls the
  new `POST /assignments/series`, which uses `validateRepeat` and
  `repeatDates` to create one assignment per selected weekday from the due
  date through the end date, in a single transaction. As in Outlook, the
  series starts on the first selected weekday on or after the due date. It
  is limited to a year and 200 assignments. Each occurrence is an ordinary
  assignment, completed or late on its own. Tests are in
  `test/acceptance.series.test.js`.
- **Calendar fills the window.** A short-lived cap on day height was removed
  at the user's request; the calendar always fills the available space.
  Rows have an 80px minimum, and the calendar area scrolls in very short
  windows.
- **Reopen grace period.** Reopening remembers the completion time (new
  internal columns `lastCompletedAt` and `reopenedAt`, added to older
  databases by `createDb` and never sent to clients). Completing again
  within 5 minutes restores the original `completedAt`, so the 24-hour
  Completed timer is not reset. After longer, completing starts a fresh
  timer. Two new tests are in `test/acceptance.status.test.js`.
- **Edit, and completed items off the calendar.** Clicking an assignment on
  the calendar or in the list opens the add box in edit mode ("Edit
  assignment", "Save changes."; the repeat row is hidden). Saving calls the
  new `PUT /assignments/:id`, which validates title, class and due date like
  creation. (Later changed to reuse the add box exactly.) Completed assignments no longer appear on the calendar;
  reopening puts them back.
- **Hover and one shared box.** Only an entry's name and class are the edit
  target: hovering them turns both orange (with a pointer), and clicking or
  pressing Enter on them opens the edit box. The day-count bracket and the
  complete/reopen option are separate and don't trigger it. Editing now uses the identical add box (same
  heading, "Remember It.", Repeat row), filled in with the assignment's
  details. Choosing repeat days while editing updates this assignment to the
  first matching date and adds the rest via `POST /assignments/series`.
- **Separate color pools.** Day-count brackets: red (late), yellow (due
  today or within 3 days), blue (4+ days), and completed assignments are
  fully green in the list (name and class name). Class colors:
  teal, violet, magenta, pink, brown, tan, lavender, wine, slate, rosewood,
  then generated purples and pinks, avoiding the status colors and orange.
  List entries show the assignment name and class name both in the class color, matching the
  calendar chip (the colored square and trailing period were removed). Actions and notices are orange. The MEMORY label uses the
  text color. The name and class use the same bold font, and hovering
  turns both white (no underline). All status, class and accent colors were
  muted (less saturated) to fit the Disco Elysium look.
- **A color per class.** Class colors are assigned in the order classes were
  first used (the oldest assignment in each), from 10 clearly different hues
  and then generated hues, so no two classes share a color. Adding a class
  doesn't change others' colors, and renaming keeps the color. Calendar chips
  show the color more strongly.
- **Single commit.** At the user's request the branch was squashed to one
  commit for the pull request.
- **Checking.** Checked the page in headless Chromium at desktop and phone
  widths: add, mark completed, and month view all worked, with no browser
  errors.

**Diff:**
- **Added:** `public/index.html`, `public/manifest.webmanifest`, the two
  icon PNGs, `scripts/mac-app.sh`, `src/notifier.js`,
  `test/unit.notifier.test.js`, `test/acceptance.series.test.js`,
  `test/acceptance.status.test.js`,
  `test/unit.db.test.js`, `test/acceptance.classes.test.js`
- **Modified:** `src/db.js` (`completedAt` column and upgrade),
  `src/index.js` (static page, assignment `PATCH`, class routes),
  `src/validation.js` (`validateStatus`, `validateClassName`), `test/unit.validation.test.js`
  (two status tests), `README.md` (web page section and `PATCH` route)

43/43 tests passing. This is beyond the M1–M8 milestones and was not
submitted for any of them.
