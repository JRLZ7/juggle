# Juggle brainstorm notes (2026-12-18, in progress)

## Decisions so far

- Fresh build of the same Juggle idea. Delete the previous (Codex) cycle when building starts; keep LICENSE.
- For me first, later open source so others can self-host.
- Core job: remove friction between idea and work. Throw ideas/tasks in, get plans and progress meters out.
- Success: tasks completed, things learned, milestones suggested by the app and confirmed by me.
- Anti-goals: a nagging to-do list where bursts of ideas die; becoming like every other productivity app.
- First version: task list, generate goals and milestones, later Google Calendar sync.
- Later: "press Open and everything is ready" - AI picks tools (docs, Notability) and bundles them.
- Platform: mainly iPhone, maybe a web/laptop version.
- Last time's UI was a mess; this time define the look with references before building.
- Look and feel: Arc (clear, almost intuitive, simple clear buttons). Anti-reference: ClickUp (too many things to figure out = friction).
  - Rules drawn from that: one obvious action per screen; one capture bar instead of many buttons; color only for meaning (each ambition has its own tint); hide everything not needed right now; no banners, no empty boxes asking you to set things up.
  - First sketch (2026-12-19): Home = "Today" with capture bar, top ambition expanded with a Resume button, others as tinted cards with progress bars. Session = big timer, +/- time, short checklist, "Ready for you" resources, I'm stuck / Finish.

- Platform decided (2026-12-20): Expo, one codebase for the iPhone app and the website. User already knows Expo.
- Website design (2026-12-20), more radical than the phone sketch:
  - No sidebar. Goals float as bubbles in the center of the screen.
  - Search bar at the top, smooth and curvy like ChatGPT's message bar. Bubbles that don't match the typed keywords fade out.
  - Clicking a bubble expands it to show details (design that later).
  - Creating a goal lives in the bottom half of the screen. Build this layout first.
  - Keep the icons and minimalism of the first sketch.

- Idea (2026-12-20), candidate for v2: a Juggle connector (MCP) plus a plugin with skills, so users plan goals with their own Claude or ChatGPT instead of an API key we'd pay for. A "concrete milestones" skill researches the field and writes back real milestones and obstacles (databases, skills to learn, experts to contact). Example: ML search over Calabi-Yau manifolds. Requires cloud save and sign-in first, since the AI can't reach on-device data.
- Decided (2026-12-20): v2 = cloud save + the AI connector. Principles from the owner:
  - Juggle is the day-to-day app (add updates, check progress); AI is a (re)evaluation tool, roughly once a month or when refining a goal.
  - Keep AI interactions rare (once or twice per goal) and the switch to and from the AI as seamless as possible.
  - Flow: user connects their AI once; a goal offers "Refine with AI"; a preset skill prompts the AI precisely; the AI returns the result into Juggle so the user continues there.
  - Juggle keeps the visual advantage over a chat window.
- Research follow-up (docs/research/goal-follow-through.md section 6): suggests a soft cap of about 3 active goals, the rest parked in a "someday" spot, and asking for the biggest obstacle when an idea becomes a goal. Conflicts with v1's 8/12 visible bubbles; revisit after the demo.

## v2 goal details (decided 2026-12-21)

- Audience: busy, ambitious high school and college students with too many ideas and projects and not enough time to organize them.
- Why projects die (owner): ambiguity and uncertainty make the first step intimidating and make time feel possibly wasted; too many projects at once means losing track of what's next; starting is harder than following through. Juggle's job is clarity.
- Tap a bubble and it grows in place into the details card (spike on branch spike/v2-goal-details).
- Deadline: one text box with an autocorrect-style guess ("Fri Jan 2, in 12 days", ranges like "2-3 weeks" keep both ends) that the user taps to accept; an example template shows when empty; chips for 1 week, 1 month, 3 months.
- No fixed "when" or "obstacle" rows: one free Notes area with context-aware placeholder prompts, plan chips detected on-device from the notes text, and at most one gentle nudge per kind.
- Optional "Why" for each goal: guides intentionality, feeds the AI refine step and the user's own reflection.
- Steps: milestones are headings that group steps (like chapters), with progress per milestone. Steps scroll vertically; "See all" (notebook-and-pen icon) opens the editable page, where Edit enables drag-to-reorder by priority.
- History: horizontal strip of day cards, newest on the right, scroll right-to-left into the past, empty days skipped; its "See all" page lists every day (including empty ones) so steps can be logged in hindsight.
- Each step carries info: resources (docs, links), created and finished times. Holding a step for about 1s opens a small panel with its resources; edit and delete live there too (proposed). On laptop: right-click or Cmd+click.
- Resources are links only (Google Docs, Notability, papers, sites). Juggle never stores files. Placeholder resources: a named slot like "Meeting notes" added before the doc exists, filled with a link later.
- Right-click and Cmd+click on a bubble open rename/delete on laptop.
- Idea to revisit: show each goal's top next step on the home screen without opening it.

## v2 home screen and later (decided 2026-12-21)

- Taskboard of today's tasks. Desktop: a panel on the right of the bubble field. iPhone: a separate layer. A folded page corner in the top right; hold and swipe down to reveal the taskboard. On the taskboard the corner is bottom left; hold and swipe up to go back. A small page indicator panel at the bottom shows which page you're on.
- Bubble field like the Apple Watch app grid: higher priority goals are bigger and centered, lower priority ones smaller toward the edges; pan around and bubbles grow and shrink with position exactly like the Watch (fisheye).
- Priority (drives bubble size and centering): focused goals first, then goals with steps left for today (missed ones too), then the rest; within each, the soonest deadline first. A goal finished for today moves back out by its deadline. Still tied: the latest worked on, then the oldest. A plain tap on the page corner also flips the page, so the hidden gesture is never the only way.
- Taskboard content: automatic, the top open step of each active goal, in priority order.
- Missed deadline: the bubble bursts, then the bubbles reshuffle; a notification screen leads into the remake flow (see research doc).
- Calendar (school deadlines next to projects): agreed, later.
- Sign-in: Google and Microsoft, details to decide.
- AI connector: probably v3.

## Feedback on the combined spike (2026-12-23)

- Decided: history is a horizontal strip with one tile per finished step; a plain click opens an entry; every check-off shows a short Undo popup; bubbles no longer fill up; the new-goal form uses the typed deadline with a guess; the why line looks editable from the start; the progress bar always shows (empty and neutral at first) with a red line for time passed between creation and deadline.
- Decided: select several goals (Select button top right, or shift+click), then Focus or Delete; more actions later.
- Next version: keyboard shortcuts for common commands.
- Bubbles are white (dark gray in dark mode) with a colored outline that fills in as today's steps are finished, and starts over each day (overall progress went backward whenever a step was added); the glossy, glass and bold ones felt too messy. Nothing planned today looks empty, like not started: a full one is earned, and a separate thin outline looked messy. A gray "1/2" under the name counts today's steps, after "Overdue" or "Focus" if there is one. The middle bubble is 1.75 times the ones around it and each ring out is smaller, with less space between bubbles further out; a release always settles on a bubble.
- Searching centers the best match. With several, "1 of 3" and arrows under the search bar go through them in priority order and wrap around; Enter goes to the next, Shift+Enter back, and the up and down arrow keys work too. Cmd+Enter (or Ctrl+Enter) opens the match in the middle, or picks it in select mode.
- Open: steps need a time, since not every step is for today. Proposal: type it in the step ("call mentor fri"), no time means Later.
- Open: new layout for steps, history and notes. Options shown: A plan grouped by time with tabs for History and Notes, B one timeline, C next step first. Claude suggested A with C's big step on top, and milestones as a small label under each step.
- Decided: layout A (Plan, History and Notes tabs; the plan grouped into Today, This week, Later) with option C's big step on top. One focus step across all of Juggle: tap any Today step to make it the focus; with none chosen, the most urgent step is shown big.
- Trying (Claude's call, owner to confirm): "If you have time" on Today. Was open: whether Today suggests a step for goals with nothing set for today ("If you have time").
- Open: what happens when a goal's last step is finished (there is no way to complete a goal yet).

## Deadline and history (2026-12-23)

- Decided: the bar on the goal card shows only days passed, one day at a time, with "12 days left" under it. Steps finished no longer fill it, since progress is not proportional to time and not every step gets done. No red line. This replaces the bar described above.
- Decided: an overdue goal grays the bar out ("3 days over"). A goal without a deadline has no bar.
- Decided: History has Day (the strip), Week, Month and Year views for every goal. A block is a day, a row of seven is a week, and rows add up to months and years, darker with more finished. Views run from the goal's first year to the year of its last day (the deadline, today once overdue, or the day it was marked as done).
- Claude's call: weeks start on Sunday; days ahead are outlined; tapping a day lists its steps and tapping a month in Year opens it.
- Decided: a step finished by mistake can be taken back at any time: open it in History and tap Not done. It returns to its day, milestone and place in the plan, with its note and links.
- Decided: history blocks are green on every goal, gray when nothing was finished: one green for 1 to 4 steps, a darker one for 5 to 9, and gold from 10. The greens are the same in light and dark. Choosing the color may come later.
- Decided: each timeframe of the plan lists 3 steps, then "See more".
- Decided: "Mark goal as done" is a circle beside the goal's name, like the circles on steps.
- Decided: on Today, "If you have time" folds like "goals done", and both rest at the bottom. Both show their count after the title. On wide windows a round arrow halfway down the edge of Today hides it and brings it back. Its title counts today's steps, "Today (5)", and while hidden a button with the same name shows it again.

## Open

- AI likely means a pay-per-use API key, not a Claude subscription. Confirm details.
- Next question: 2-3 apps whose look and feel I love, one I dislike, and what about each.

## Status and next steps (2026-12-21)

- Spike branches (throwaway, for feel; not merged, not pushed):
  - spike/v2-goal-details (main checkout): bubble grows into the details card; steps, history strip, See all pages, notes chips, typed deadlines (rounds 1-2 done). Round 3 in progress: milestones as headings, optional Why, step resource panel (links, placeholders, Create doc), rough-edge fixes.
  - spike/v2-home-screen (worktree at ../juggle-home-spike): Watch-style pannable fisheye field, priority score with focus pin, taskboard (right panel on desktop, page-corner layer on iPhone), missed-deadline burst and notice. In progress.
- Next: when both finish, merge home-screen into goal-details on the spike branch, verify (typecheck, lint, test, e2e), owner tries it on phone. Then write the real v2 spec from these notes and the spikes, plan it, and build it properly with reviews (like v1).
- Open question for the owner: which browser showed the right-click bug (Safari untested).
- Sign-in research: docs/research/signin-cloud-save.md (pick Supabase; owner decisions listed there).

## Built: plan by day and the focus step (2026-12-23)

Choices made while building, open to change once tested:

- A plain tap on a step opens its panel. "When" and "Focus" live there.
- Today shows a quieter "If you have time" list: the next step of goals with nothing planned for today.
- That list starts folded and is split into: needs a next step, tomorrow, this week, next week, later. It says that these are suggestions, so it does not list every step due. An empty day shows a tumbleweed, "Nothing planned for today"; a day with everything finished shows a green check, "All done for today"; it never shows another day's step big unless the person focuses it.
- Focusing a step plans it for today. Clearing the focus leaves it there. Moving a step off today removes its focus.
- Undoing a finished focus step makes it the focus again.

Known rough edges: History and Notes leave empty space at the bottom of the card. "Refine with AI" is hidden until it does something.

Decided and built (2026-12-23):

- Finishing a goal's last step asks "What's next, or is it done?". "Mark goal as done" is always in the plan. It left the right-click and long-press menu in v4, which now ends with Cancel, because Delete was easy to hit by accident.
- A done goal leaves the bubbles and Today's steps. It waits in a folded "goals done" list at the end of Today, where it can be opened again.
- "If you have time" stays.

## v3: sign-in and cloud save (started 2026-12-25)

- Decided: Google sign-in first; Microsoft and Apple later (Apple needs a paid account, and the App Store will ask for it).
- Signing in is optional. "Sync your goals" rests at the end of Today and then shows "Synced", "Syncing" or "Waiting to sync".
- Goals stay on the device first. The newest change to each goal wins, goal by goal. The first sign-in combines both sides.
- Changes are sent 1.5 seconds after an edit. Others are looked for when the app opens or comes back, and once a minute.
- Signing out takes the goals off the device, once they are all saved online. Deleting the account keeps them on the device.
- Later: keyboard shortcuts, then the AI connector.

## v4: keyboard shortcuts, then a terminal (started 2026-12-26)

- Order: shortcuts first, then list everything a person can do in the app, then choose the terminal's commands from that list together. Commands would look like `/add`.
- Shortcuts cover the common actions, on the web only. They are single keys, since browsers keep many Cmd shortcuts for themselves, and they are off while typing (Esc leaves a field).
- The actions live in one list, `src/shortcuts/actions.ts`, for the terminal to share.
- Deleting and marking a goal as done have no key, so a stray press cannot do them. "Finish the next step" names the step and can be undone.
- Settings opens from the end of Today or with `,`. A key belongs to one action; taking a used one offers a swap. Keys are saved per device, not synced.
- Enter finishes and returns to the calmer state; Esc goes back one level. Leaving a text field only counts as a level if something is typed in it. Search is the exception: one Esc leaves and clears it, and closing a goal clears it too.
- Adding a goal leaves its field. Adding a step stays, since steps come in batches: Enter on the empty field leaves it, Esc closes the goal.
- `/` cannot be a shortcut: it is kept for the terminal.
- Open: whether the keyboard should also move through the steps of a goal.
- Dragging the bubbles works with either mouse button. The right-click menu therefore opens when the button is let go, and not at all after a drag.
- Commands (`src/commands/commands.ts`) read "/verb what @ goal": the thing and its day come before the @, and a goal always comes after it. That settles names with spaces without quotes. An @ inside a word, or in a new goal's name, is only text.
- The list: add goal, step, milestone, note and why; log; done; due; focus; rename; delete. Links, reordering and editing history stay by hand.
- A command never guesses. It says what Enter will do, asks when two things fit, and refuses a goal that is not there. Finishing or deleting a whole goal needs an @, even with that goal open.
- The bar opens with `/` on the web and stays for the next command. A phone version waits until this one feels right.

## v5: AI apps (started 2026-12-27)

- Decided: an AI may always read goals, steps, notes and history. It adds, finishes, moves and renames only when asked in the chat, and only if the person allows changes. It never deletes.
- Two kinds of limits. "Only when asked" is an instruction the AI follows, not a lock. No deleting, read-only and disconnecting are locks, held by the database (`ai_access`, by the `client_id` in the AI's sign-in).
- "Let it make changes" starts off, for each app, on the page that lets it in and under Synced > AI apps.
- The service (`server/`) reuses the app's own goal code, so an AI's edits follow the same rules. Days are read in the person's time zone, saved when they connect.
- It tells the AI how to plan: ask what done looks like, show the plan first, small steps that start with a verb, detail only for the next week or two.
- Later: "Refine with AI" on a goal, help with setting up a first goal, and hosting the website so that connecting works from any device.
- An AI's edit only counts if everything that was in the goal is still there (`ai_keeps_goals`). It may still overwrite a name, a why, a deadline or a step's day, and mark things as done, because those are what it is asked to change.

## v6: undo, then planning with AI (started 2026-12-28)

- Order: undo for AI changes, then "Refine with AI" with a first set-up of about 5 goals, then "Plan with AI" for new goals. After that visuals and animations, then putting the website online.
- The set-up asks questions that settle deadlines and reasonable steps, and plans steps towards each deadline.
- The database keeps a goal as it was before an AI changed it, for 30 days (`ai_changes`). An AI cannot see or clear that. Edits within 10 minutes count as one change, unless the person edited the goal in between.
- Undo takes back only what the AI did; what the person did since stays. A goal the AI added is only undone while untouched, because undoing it deletes it.
- A message with Undo shows when changes by an AI come in. Older ones are under Synced > AI apps > Recent changes.
- Planned with "Refine with AI": an `/ai` command that opens the person's AI with a ready message, like `/ai @ run` or `/ai plan my week`.
- Decided: standard ways of helping live in the connector as playbooks (`/setup`, `/refine`, `/plan`, `/check-in`), not as skill files, so every AI app gets them and one upload updates them all. They guide the AI; the locks stay in the database.
- An AI still cannot reword or delete a step, so `/refine` adds better steps and names the old ones for the person to delete.
- AI apps keep `/` for themselves, so the playbooks answer to plain words there. In Juggle, "Plan with AI" (end of Today), "Refine with AI" (in a goal) and `/setup`, `/refine`, `/plan` and `/check-in` open the person's AI with those words ready. They press send themselves.
- Which AI is asked once and kept per device. Claude's desktop app documents such links; on iPhone and for ChatGPT they still have to be tried by hand, so the message can also be copied (web only for now).
- Open: offering the set-up on the iPhone's empty screen, and connecting an AI from the phone, which needs the website online.
- Changed: an AI may delete whole goals, if the person turns on "Let it delete goals" for it. It is off by default, needs "Let it make changes", and can be undone for 30 days like any other change. An AI still cannot take steps, notes or history out of a goal.
- ChatGPT finds Juggle from the plain words too, without picking it with an @ first (tried by hand on 2026-12-29).
- Later, together in one update (each new tool means reconnecting the AI app): let an AI reword or delete single steps, which `/refine` misses most, and tune the four playbooks after using them for a while.
- Still to try by hand: deleting through an AI after reconnecting it, and whether "Refine with AI" fills in the message in Claude on the iPhone.

## v9: widget and morning nudge (started 2026-12-30)

- iPhone only. The widget shows one step at a time; adding from it was tried and dropped, because widgets cannot take typing.
- Widgets cannot be swiped either, only tapped, so an arrow goes through today's steps. An alternative is a wide widget that lists a few of them.
- A tick is kept in the widget until Juggle opens, which then finishes the step at the time it was ticked. Until then, other devices do not see it.
- One notification a day, in the morning, planned on the phone itself up to 7 days ahead. No evening one and no deadline warnings.
