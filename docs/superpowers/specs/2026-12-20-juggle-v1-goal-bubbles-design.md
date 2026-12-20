# Juggle v1: goal bubbles - design

Status: approved by the owner, 2026-12-20.

## Intent

Juggle cuts the friction between having an idea and working on it. You throw in ideas or goals, and plans and progress come out. It's for the owner first, then open source so others can run their own copy.

This first version builds the foundation everything else sits on: a calm home screen where goals float as bubbles, a fast way to find one, and an effortless way to add one. It runs on iPhone and on the web from one codebase.

## Goals (v1)

- Home screen, on both iPhone and web: goals float as soft, colored bubbles in the center of the screen, drifting gently.
- Search bar at the top, smooth and pill-shaped like ChatGPT's message bar. As you type, bubbles that don't match every typed word fade out. Clearing the search brings them back.
- Create a goal:
  - Web: a create panel in the bottom half of the screen with one text field and an add button.
  - iPhone: swipe up from the bottom to pull up the create panel. When you submit, the whole panel floats up and shrinks into the new bubble among the others.
- Optional deadline on creation via quick chips: no deadline, 1 week, 1 month, 3 months.
- Goals are saved on the device and survive closing the app or reloading the page.
- Tapping a bubble highlights it. The details view comes in a later version.
- Rename and delete a goal: long-press a bubble on iPhone, right-click on web.
- Goal names have a character limit, picked by testing which lengths still look good inside a bubble (smallest and largest bubble, phone and web). The owner picks the final limit from screenshots.
- Only the most relevant goals float on screen. The rest sit in a "N more goals" spot below the bubbles. Searching looks through all goals, hidden ones included. (Owner will revisit this.)
- Look and feel: Arc-inspired. Clear, minimal, rounded, generous spacing, few lines, minimal outline icons, one obvious action per screen, color used for meaning (each goal has its own tint). Reference mockups are in the 2026-12-19 and 2026-12-20 entries of docs/brainstorm-notes.md.

## Non-goals (later versions)

- AI-generated goals, milestones and plans (needs an API key setup, decided later).
- Google Calendar sync.
- Goal details view, work sessions, timer, checklist, "I'm stuck".
- Accounts and a real database with cloud save, for redundancy and syncing between devices. The owner wants this soon, so v1 keeps saving behind one small storage interface that a cloud database can replace without touching the screens.
- Missed deadlines: the bubble bursts, the user remakes it with a new deadline, maybe followed by a short reflection. The goal is to make clear that missing deadlines isn't OK. Needs research into the psychology of following through on goals first.
- The "press Open and everything's ready" tool bundle.
- App Store release.

## Anti-goals

- Becoming a nagging to-do list where bursts of ideas go to die.
- Looking or feeling like every other productivity app (ClickUp is the example to avoid: many navigation layers, banners, empty boxes asking you to set things up).
- Any screen with more than one thing competing to be the main action.

## Constraints and decided how

- Expo (React Native) with TypeScript in strict mode, one codebase for iPhone and web. Decided by the owner.
- pnpm as the package manager.
- Biome for lint and format.
- Unit tests with Jest (Expo's standard, via jest-expo) and React Native Testing Library. This replaces the Vitest from the original request, because Vitest doesn't run React Native code well.
- Playwright for end-to-end tests of the web version, starting with one placeholder test that loads home and sees the search bar.
- package.json scripts: dev, test, typecheck, lint, e2e.
- No other libraries beyond what Expo needs, except where named in "Left to the builder".
- Delete everything from the previous (Next.js) cycle when building starts; keep LICENSE.

## Approaches considered

- A. Website first (Vite + React, the original request). Fastest to a demo and easy to host, but not a real iPhone app; going iPhone-first later means a rebuild.
- B. Expo, one codebase for a real iPhone app plus a website. Picked: matches "iPhone mainly, web too", built once, try it on the phone at once with Expo Go. Tradeoffs: a bit more setup; the web version is slightly less polished than a pure website.
- C. Native Swift iPhone app plus a separate website. Best iPhone feel, but two apps to build and keep in sync forever; poor fit for a solo open source project.

## My calls (owner can change)

- Bubble size reflects deadline closeness: sooner deadline, bigger bubble; no deadline, a medium-small size.
- Bubble color: each goal gets a tint from a small fixed palette, assigned in order when created and stored with the goal so it never changes.
- Search matches goal text, case-insensitive, every typed word must appear. Faded bubbles can't be tapped.
- The typed goal text is saved exactly as written. Phrase parsing ("within 2 weeks") is left for later; the chips set the deadline.
- Empty home (no goals yet): the create panel is the focus, with an inviting line like "What do you want to pursue?" and no demo goals.
- Most relevant = overdue first, then soonest deadline, then goals with no deadline, newest first. Up to 8 bubbles on iPhone and 12 on web; bubbles never overlap and scale down together to fit.
- "N more goals" is a quiet pill below the bubbles; tapping it opens a simple list of the rest.
- Until the burst-and-reflect feature exists, an overdue bubble stays at full size and shows a small "Overdue" label.
- Provisional name limit is 60 characters until the owner picks from the length test.
- Respect the system's reduce-motion setting: no drifting, and simple fades instead of the float-up animation.
- Dark mode supported from the start.

## Left to the builder

- Bubble placement method (any approach that is stable between visits, non-overlapping, and calm).
- Animation library choice: Expo's standard Reanimated and Gesture Handler are acceptable for the drift, the swipe up and the panel-to-bubble animation.
- On-device storage choice (for example AsyncStorage, which also works on web).
- Project folder layout.

## Owner answers (2026-12-20)

1. Shipping: the GitHub repo is public. No hosting for now; the website runs locally. A custom domain may come later.
2. Editing: v1 includes rename and delete. iPhone: long-press a bubble. Web: right-click a bubble. Both open the same small menu (Rename, Delete); delete asks for confirmation.
3. README: replace the old README with a short new one about this version.
