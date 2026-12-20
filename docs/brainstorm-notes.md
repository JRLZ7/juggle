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

## Open

- AI likely means a pay-per-use API key, not a Claude subscription. Confirm details.
- Next question: 2-3 apps whose look and feel I love, one I dislike, and what about each.
