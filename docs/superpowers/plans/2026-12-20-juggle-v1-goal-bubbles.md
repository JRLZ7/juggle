# Juggle v1 goal bubbles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fresh Expo app (iPhone + web) whose home screen shows goals as floating bubbles, filtered by a pill search bar, with goal creation (bottom panel on web, swipe-up sheet on iPhone) and rename/delete (long-press on iPhone, right-click on web), saved on device.

**Architecture:** One Expo Router screen (`src/app/index.tsx`) composed of small components. All goal rules (validation, deadlines, search matching, bubble size) and bubble placement are pure functions with unit tests; a `useGoals` hook wires them to AsyncStorage. Platform differences live in `.web.tsx` files.

**Tech Stack:** Expo SDK 58 (React Native 0.88, React 19.3), Expo Router, Reanimated 4 + Worklets, Gesture Handler 3, AsyncStorage 2.2, TypeScript 6 strict, pnpm, Biome, Jest 30 via jest-expo + React Native Testing Library 14, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-juggle-v1-goal-bubbles-design.md`. Visual references: `docs/brainstorm-notes.md` (2026-12-19 phone sketch, 2026-12-20 web bubbles layout).

## Global Constraints

- Always add Expo-ecosystem packages with `pnpm expo install <pkg>` (SDK-compatible versions), never `pnpm add`. Dev-only tools that Expo doesn't manage (Biome, Playwright) use `pnpm add -D`.
- Before touching an Expo/RN API, read the SDK 58 docs (`https://docs.expo.dev/versions/v58.0.0/`); APIs change every SDK.
- TypeScript `strict: true` plus `noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`.
- No libraries beyond: the Expo blank-typescript template's deps, `expo-router` and its documented peers (`react-native-safe-area-context`, `react-native-screens`, `expo-linking`, `expo-constants`, `react-native-web`, `react-dom`, `@expo/metro-runtime`), `react-native-reanimated`, `react-native-worklets`, `react-native-gesture-handler`, `@react-native-async-storage/async-storage`, and dev tools `jest-expo`, `jest`, `@types/jest`, `@testing-library/react-native`, `@biomejs/biome`, `@playwright/test`.
- package.json scripts exactly: `dev`, `test`, `typecheck`, `lint`, `e2e` (plus `web` and `ios` conveniences are allowed).
- Look: Arc-inspired, minimal outline icons, rounded, generous spacing, one obvious action per screen, color only for meaning, light and dark mode. No banners, no demo data.
- UI copy: sentence case, no "please", no "successfully", no exclamation marks.
- Never use the em dash character anywhere (code, copy, docs, commits). Commit messages have no AI co-author line.
- Never edit `LICENSE` (AGPL-3.0). Never copy the Expo template's MIT `LICENSE`.

## Review Focus

- Goal text at the length limit (one unbroken word too): bubble text must wrap/ellipsize inside the circle, never overflow it. The limit itself comes from a length test the owner judges. Test in Task 4.
- Corrupt or old saved data in storage: the app must open with an empty list, not crash. Test in Task 2.
- Many goals (25): only the most relevant fit on screen, the rest are reachable through "N more goals", and a search finds hidden ones too. Test in Tasks 2 and 4.
- Deadline already passed: bubble stays at max size with an "Overdue" label, no negative or NaN sizes. Test in Tasks 2 and 4.
- Deleting or renaming the currently highlighted or currently filtered goal: highlight clears, filter re-applies to the new name. Test in Task 6.

---

### Task 1: Clean slate and Expo scaffold with tooling

**Files:**

- Delete: everything from the old Next.js cycle at the repo root except `LICENSE`, `.git/`, `docs/`: that is `app/ components/ lib/ tests/ data/ public/ .next/ node_modules/ package.json package-lock.json tsconfig.json tsconfig.tsbuildinfo next-env.d.ts eslint.config.mjs .env.example PROJECT_CONTEXT.md AGENTS.md .gitignore .DS_Store`
- Create from the Expo `blank-typescript` template (generate it in a temp dir with `npx create-expo-app@latest tmp --template blank-typescript --no-install`, copy in everything except its `LICENSE`, `.git`, `.claude`, `App.tsx`, `index.ts`): `app.json`, `assets/`, `.gitignore`, `AGENTS.md` (the template's Expo agent guidance)
- Create: `package.json`, `.npmrc`, `tsconfig.json`, `biome.json`, `jest.setup.ts`, `playwright.config.ts`, `src/app/_layout.tsx`, `src/app/index.tsx`, `__tests__/home-screen-test.tsx`, `e2e/home.spec.ts`

**Interfaces:**

- Produces: a running app with route `/` rendering `HomeScreen` (default export of `src/app/index.tsx`); `@/*` path alias to `./src/*`; `jest.setup.ts` where later tasks add mocks.

- [ ] **Step 1:** Delete the old-cycle files listed above. Confirm with `ls -A` that only `.git docs LICENSE` remain.
- [ ] **Step 2:** Enable pnpm via `corepack enable pnpm` and set `"packageManager": "pnpm@10.30.1"` (use the version `pnpm -v` reports after enabling, if newer). Add `.npmrc` with `node-linker=hoisted` (React Native's Metro and native autolinking are most reliable with a flat node_modules).
- [ ] **Step 3:** Copy in the template files as listed. In `app.json` set `name` "Juggle", `slug` "juggle", `scheme` "juggle", `userInterfaceStyle` "automatic", `plugins: ["expo-router"]`, `web.output` "single", `experiments.typedRoutes` true. package.json: `"name": "juggle"`, `"main": "expo-router/entry"`, `"private": true`, `"license": "AGPL-3.0-only"`, the repository/bugs/homepage URLs for `github.com/JRLZ7/juggle`.
- [ ] **Step 4:** `pnpm install`, then `pnpm expo install expo-router react-native-safe-area-context react-native-screens expo-linking expo-constants expo-status-bar react-native-web react-dom @expo/metro-runtime react-native-reanimated react-native-worklets react-native-gesture-handler @react-native-async-storage/async-storage`.
- [ ] **Step 5:** `tsconfig.json`: extend `expo/tsconfig.base`, the strict flags from Global Constraints, `"types": ["jest"]`, `paths` `@/*` to `./src/*`, include `**/*.ts`, `**/*.tsx`, `.expo/types/**/*.ts`, `expo-env.d.ts`.
- [ ] **Step 6:** `src/app/_layout.tsx`: root `Stack` with header hidden, wrapped in `GestureHandlerRootView` (flex 1) and `SafeAreaProvider`. `src/app/index.tsx`: placeholder `HomeScreen` rendering the text "Juggle".
- [ ] **Step 7: Write the failing test** `__tests__/home-screen-test.tsx`: renders `HomeScreen`, `expect(screen.getByText('Juggle')).toBeOnTheScreen()`.
- [ ] **Step 8:** Install `pnpm expo install jest-expo jest @types/jest @testing-library/react-native -- --dev`. package.json `jest`: `preset: "jest-expo"`, `"setupFilesAfterEnv": ["<rootDir>/jest.setup.ts"]`, `testPathIgnorePatterns` for `/e2e/`, and the pnpm `transformIgnorePatterns` from Expo's unit-testing docs (the one containing `.pnpm|`). `jest.setup.ts` mocks AsyncStorage with the package's official jest mock and sets up Reanimated's official test setup (read Software Mansion docs for v4).
- [ ] **Step 9:** Run `pnpm test`. Expected: 1 passed.
- [ ] **Step 10:** `pnpm add -D @biomejs/biome@2.6.11 @playwright/test@1.66.1`; `pnpm biome init`, then enable VCS integration (`useIgnoreFile: true`), formatter + linter on, ignore `dist`, `.expo`, `playwright-report`, `test-results`. Add `playwright-report/`, `test-results/`, `blob-report/` to `.gitignore`.
- [ ] **Step 11:** `playwright.config.ts`: Chromium only, `testDir: "e2e"`, `baseURL: "http://localhost:8081"`, `webServer: { command: "pnpm expo start --web --port 8081", url: "http://localhost:8081", reuseExistingServer: true, timeout: 180_000, env: { CI: "1" } }`. `e2e/home.spec.ts`: opens `/`, expects text "Juggle" visible. Run `pnpm exec playwright install chromium`.
- [ ] **Step 12:** Scripts: `"dev": "expo start"`, `"web": "expo start --web"`, `"ios": "expo start --ios"`, `"test": "jest"`, `"typecheck": "tsc --noEmit"`, `"lint": "biome check ."`, `"e2e": "playwright test"`.
- [ ] **Step 13:** Run `pnpm typecheck && pnpm lint && pnpm test && pnpm e2e && pnpm expo-doctor`. Expected: all pass with no warnings; fix any doctor findings.
- [ ] **Step 14: Commit** `git add -A && git commit -m "Start fresh: Expo app with pnpm, Biome, Jest and Playwright"`

### Task 2: Goal rules and on-device storage

**Files:**

- Create: `src/goals/goals.ts`, `src/goals/storage.ts`, `src/goals/use-goals.ts`
- Test: `__tests__/goals-test.ts`, `__tests__/storage-test.ts`, `__tests__/use-goals-test.tsx`

**Interfaces:**

- Produces (from `src/goals/goals.ts`):
  - `type TintName = 'purple' | 'teal' | 'coral' | 'pink' | 'blue' | 'amber'`; `const TINT_ORDER: readonly TintName[]` in that order
  - `type DeadlinePreset = 'none' | '1w' | '1m' | '3m'`
  - `interface Goal { id: string; text: string; createdAt: string; deadline: string | null; tint: TintName }` (ISO strings)
  - `const MAX_GOAL_LENGTH = 60` (provisional; Task 4's length test may change it, and every test and error message reads the constant, never a literal)
  - `isOverdue(goal: Goal, now: Date): boolean` (deadline set and before now)
  - `rankGoals(goals: readonly Goal[], now: Date): Goal[]` (overdue first, then soonest deadline, then no deadline newest first; stable)
  - `validateGoalText(raw: string): { ok: true; text: string } | { ok: false; reason: 'empty' | 'too-long' }` (trims; collapses internal whitespace runs to one space)
  - `deadlineFromPreset(preset: DeadlinePreset, now: Date): Date | null` (1w = +7 calendar days, 1m = +1 calendar month, 3m = +3 calendar months, clamped to month end, local time)
  - `createGoal(text: string, preset: DeadlinePreset, existing: readonly Goal[], now: Date, id: string): Goal` (tint = `TINT_ORDER[existing.length % 6]`; text already validated)
  - `renameGoal(goals: readonly Goal[], id: string, text: string): Goal[]`; `deleteGoal(goals: readonly Goal[], id: string): Goal[]`
  - `matchesQuery(goal: Goal, query: string): boolean` (case-insensitive; every whitespace-separated word must be a substring; blank query matches all)
  - `bubbleDiameter(goal: Goal, now: Date): number`: no deadline gives 84; days left <= 0 gives 128; else linear from 128 at 0 days to 80 at >= 90 days, rounded to an integer
  - `newGoalId(): string` (time base-36 + random suffix; no library)
- Produces (from `src/goals/storage.ts`): `interface GoalStore { load(): Promise<Goal[]>; save(goals: readonly Goal[]): Promise<void> }` (the seam a cloud database replaces later); `STORAGE_KEY = 'juggle.goals.v1'`; `localGoalStore: GoalStore` backed by AsyncStorage (missing, unparsable or wrong-shaped data loads `[]`, dropping only invalid entries)
- Produces (from `src/goals/use-goals.ts`): `useGoals(store: GoalStore = localGoalStore): { goals: Goal[]; ready: boolean; add(text: string, preset: DeadlinePreset): Goal; rename(id: string, text: string): void; remove(id: string): void }` (loads once, saves after every change; callers validate first)

- [ ] **Step 1: Write failing tests** in `__tests__/goals-test.ts`:
  - `validateGoalText('   ')` gives `{ ok: false, reason: 'empty' }`; `'a'.repeat(MAX_GOAL_LENGTH + 1)` gives `too-long`; `'  Learn   CUDA '` gives `{ ok: true, text: 'Learn CUDA' }`; exactly `MAX_GOAL_LENGTH` chars is ok
  - `rankGoals` orders: overdue, due in 2 days, due in 30 days, no deadline created today, no deadline created last week; `isOverdue` false for no deadline
  - `deadlineFromPreset('1m', new Date(2026, 0, 31))` is Feb 28 2026; `'1w'` from Dec 28 2026 is Jan 4 2027; `'none'` is null
  - `createGoal` on 7 existing goals gets tint `'teal'` (index 1)
  - `matchesQuery({text:'Learn CUDA basics'}, 'cuda  LEARN')` true; `'cuda go'` false; `'  '` true
  - `bubbleDiameter`: no deadline 84; deadline yesterday 128; today+90 days 80; today+45 days 104; never NaN for an invalid date string (treat as no deadline, 84)
  - `renameGoal`/`deleteGoal` don't mutate input and ignore unknown ids
- [ ] **Step 2:** `pnpm test goals-test`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `src/goals/goals.ts` per Interfaces.
- [ ] **Step 4:** `pnpm test goals-test`. Expected: PASS.
- [ ] **Step 5: Write failing tests** `__tests__/storage-test.ts`: save then load round-trips; stored `"not json"` loads `[]`; stored `{"a":1}` loads `[]`; an array with one valid and one invalid goal loads only the valid one. `__tests__/use-goals-test.tsx` (`renderHook`): `ready` becomes true; `add` then a fresh hook instance sees the goal; `remove` persists.
- [ ] **Step 6:** Run, expect FAIL. Implement `storage.ts` and `use-goals.ts`. Run, expect PASS.
- [ ] **Step 7:** `pnpm typecheck && pnpm lint`. Commit: `git commit -m "Add goal rules and on-device storage"`

### Task 3: Bubble layout

**Files:**

- Create: `src/bubbles/layout.ts`
- Test: `__tests__/layout-test.ts`

**Interfaces:**

- Consumes: nothing (pure).
- Produces: `interface BubbleInput { id: string; diameter: number }`; `interface PlacedBubble { id: string; x: number; y: number; diameter: number }` (x, y are centers); `layoutBubbles(items: readonly BubbleInput[], width: number, height: number): { bubbles: PlacedBubble[]; contentHeight: number }`

Algorithm (the tests don't determine it): place items in input order (oldest first). For each, try candidate centers along a golden-angle spiral from the field center (radius step 6px, angle step 137.5 degrees), take the first fully inside the field with at least 12px gap to every placed bubble. If any item can't be placed, scale all diameters by 0.9 and retry, down to a minimum scale of 0.6; past that, keep scale 0.6 and let the field grow downward (`contentHeight > height`). Same input always gives the same output.

- [ ] **Step 1: Write failing tests:** empty input gives `{ bubbles: [], contentHeight: height }`; 6 bubbles in 680x290 don't overlap (distance between centers >= sum of radii + 12) and lie fully inside; identical calls give identical output; 25 bubbles of 110px in 360x420 don't overlap, every diameter >= 66 (0.6 scale), and `contentHeight >= 420`; first bubble alone sits at the field center.
- [ ] **Step 2:** Run, expect FAIL. **Step 3:** implement. **Step 4:** run, expect PASS.
- [ ] **Step 5:** Commit: `git commit -m "Add non-overlapping bubble layout"`

### Task 4: Home screen: theme, search bar, bubble field, web create panel

**Files:**

- Create: `src/theme/tokens.ts`, `src/components/search-bar.tsx`, `src/components/bubble.tsx`, `src/components/bubble-field.tsx`, `src/components/create-form.tsx`, `src/components/create-host.web.tsx`, `src/components/create-host.tsx` (temporary: same as web until Task 5)
- Modify: `src/app/index.tsx`
- Test: `__tests__/home-screen-test.tsx` (replace placeholder test)

**Interfaces:**

- Consumes: `useGoals`, `matchesQuery`, `bubbleDiameter`, `validateGoalText`, `DeadlinePreset` (Task 2); `layoutBubbles` (Task 3).
- Produces:
  - `src/theme/tokens.ts`: `useTheme(): Theme` from `useColorScheme()`; `Theme` has `background, surface, surfaceMuted, textPrimary, textSecondary, textMuted, border, primaryFill, onPrimary, danger` and `tints: Record<TintName, { fill: string; text: string }>`. Light tints (fill/text): purple `#EEEDFE`/`#3C3489`, teal `#E1F5EE`/`#085041`, coral `#FAECE7`/`#712B13`, pink `#FBEAF0`/`#72243E`, blue `#E6F1FB`/`#0C447C`, amber `#FAEEDA`/`#633806`. Dark tints: fill = the ramp's 800 stop, text = its 100 stop (purple `#3C3489`/`#CECBF6`, teal `#085041`/`#9FE1CB`, coral `#712B13`/`#F5C4B3`, pink `#72243E`/`#F4C0D1`, blue `#0C447C`/`#B5D4F4`, amber `#633806`/`#FAC775`).
  - `SearchBar({ value, onChange }: { value: string; onChange(v: string): void })`: pill (height 52, radius 26, hairline border), search icon left, clear button (`accessibilityLabel="Clear search"`) only when non-empty; input `testID="search-input"`, placeholder "Search your goals".
  - `CreateForm({ onCreate }: { onCreate(text: string, preset: DeadlinePreset): void })`: label "New goal", input `testID="create-input"` placeholder "Learn CUDA within 2 weeks", round submit `testID="create-submit"` `accessibilityLabel="Add goal"` (also submits on Enter), chips `testID="chip-none|chip-1w|chip-1m|chip-3m"` labeled "No deadline", "1 week", "1 month", "3 months" (default "No deadline", resets after create), error `testID="create-error"`: "Type a goal first" / "Keep it under {MAX_GOAL_LENGTH} characters", cleared on edit. The input caps typing at `MAX_GOAL_LENGTH` and shows a quiet "n left" counter in the last 10 characters.
  - `VISIBLE_BUBBLES = { native: 8, web: 12 }`. `HomeScreen` passes `BubbleField` the first N of `rankGoals` when the query is blank, or every goal that matches when it isn't (hidden goals included). Below the field, a quiet pill `testID="more-goals"` reads "{n} more goals" (hidden when n is 0); tapping it toggles a simple list of the hidden goals (text and deadline, tap selects, long-press/right-click opens the menu).
  - Overdue bubbles render at full size with a small "Overdue" label under the text.
  - `CreateHost({ onCreate, emptyState }: { onCreate(text: string, preset: DeadlinePreset): void; emptyState: boolean })`: web version renders `CreateForm` in a card in the bottom half, max width 520, centered; when `emptyState`, shows heading "What do you want to pursue?" above it.
  - `BubbleField({ goals, query, selectedId, onSelect, onOpenMenu })` with `onSelect(id: string): void` and `onOpenMenu(id: string): void` (menu wiring lands in Task 6; accept and ignore for now). Each bubble `testID={"bubble-" + id}`, `accessibilityRole="button"`, label = goal text. Non-matching bubbles animate to opacity 0.08 over 350ms, get `accessibilityState={{ disabled: true }}` and ignore touches. Selected bubble shows a 2px ring in its tint text color, 4px offset. Bubbles drift +/-7px vertically over 6s, phase offset per index, via Reanimated; with `useReducedMotion()` true, no drift and fades are instant. Text: 13px, weight 500, centered, max 3 lines with ellipsis, padding 10.
  - `HomeScreen`: column layout: `SearchBar` top (max width 520, centered), `BubbleField` fills the middle (measures itself with `onLayout`), `CreateHost` bottom. Holds `query` and `selectedId` state. Renders nothing but a blank background until `ready`.
- [ ] **Step 1: Write failing tests** in `__tests__/home-screen-test.tsx`:
  - empty storage shows "What do you want to pursue?" and no `bubble-` testIDs
  - typing "Learn CUDA" into `create-input` and pressing `create-submit` shows a bubble labeled "Learn CUDA"; input clears
  - pressing `create-submit` with blank input shows "Type a goal first" and adds nothing
  - with goals "Learn CUDA basics" and "Run a half marathon", typing "cuda" in `search-input` gives the marathon bubble `accessibilityState.disabled === true` and the CUDA bubble not disabled; pressing "Clear search" re-enables both
  - a `MAX_GOAL_LENGTH`-char single-word goal renders with `numberOfLines` 3
  - with 14 goals on web, 12 bubbles render and `more-goals` reads "2 more goals"; searching for the lowest-ranked goal's text shows its bubble
  - an overdue goal shows "Overdue"
- [ ] **Step 2:** Run, expect FAIL. **Step 3:** implement. **Step 4:** run, expect PASS.
- [ ] **Step 4b: Length test.** Seed goals with realistic names at 20, 30, 40, 50, 60 and 80 characters (plus a 40-char single word) and screenshot them at the smallest and largest bubble size, on web at 1280x800 and at phone width. Save the screenshots in `docs/design/length-test/`, note where text starts truncating or crowding, and recommend a limit. Stop and show the owner; set `MAX_GOAL_LENGTH` to their pick before going on.
- [ ] **Step 5:** Visual check on web: `pnpm web`, open in the browser pane at 1280x800 and at 375x812, light and dark. Compare against the 2026-12-20 web mockup in the brainstorm notes: centered pill bar, calm floating bubbles, create card in the bottom half. Fix anything misaligned, clipped, or cramped.
- [ ] **Step 6:** `pnpm typecheck && pnpm lint && pnpm test`. Commit: `git commit -m "Add home screen with search, floating bubbles and create panel"`

### Task 5: iPhone swipe-up create sheet with panel-to-bubble animation

**Files:**

- Create: `src/components/create-sheet.tsx`
- Modify: `src/components/create-host.tsx` (native version)
- Test: `__tests__/create-sheet-test.tsx`

**Interfaces:**

- Consumes: `CreateForm` (Task 4); same `CreateHost` props as the web file.
- Produces: native `CreateHost` renders `CreateSheet`. `CreateSheet({ onCreate, emptyState })`: collapsed state is a handle bar at the bottom with text "New goal" and an up-chevron, `testID="sheet-handle"`, `accessibilityRole="button"`, `accessibilityHint="Swipe up or double tap to add a goal"`. Swiping up (Gesture Handler pan, release past 25% of travel or upward velocity > 500) or tapping the handle opens it with a spring; it holds `CreateForm` and stays above the keyboard. Swipe down or tapping outside closes it. When `emptyState`, the sheet starts open with the heading "What do you want to pursue?".

On submit: the sheet's card scales and moves toward the bubble field center while its corners round into a circle and fade (about 450ms), then the sheet collapses and `onCreate` runs at the end of the animation so the new bubble appears where the card vanished. With reduced motion: no fly-up; the sheet fades closed and `onCreate` runs at once.

- [ ] **Step 1: Write failing tests:** pressing `sheet-handle` reveals `create-input`; submitting "Ship Juggle v1" calls `onCreate('Ship Juggle v1', 'none')` (use `jest.useFakeTimers` and advance past the animation); blank submit shows "Type a goal first" and doesn't call `onCreate`; `emptyState` renders the input without pressing the handle.
- [ ] **Step 2:** Run, expect FAIL. **Step 3:** implement. **Step 4:** run, expect PASS.
- [ ] **Step 5:** Simulator check: attach the iOS simulator, `pnpm ios`, swipe up from the handle, add a goal, watch the card fly up into a bubble; check dark mode and that the keyboard never covers the input. Fix anything that looks off.
- [ ] **Step 6:** `pnpm typecheck && pnpm lint && pnpm test`. Commit: `git commit -m "Add iPhone swipe-up create sheet"`

### Task 6: Rename and delete (long-press on iPhone, right-click on web)

**Files:**

- Create: `src/components/goal-menu.tsx`
- Modify: `src/components/bubble.tsx`, `src/components/bubble-field.tsx`, `src/app/index.tsx`
- Test: `__tests__/goal-menu-test.tsx`, extend `__tests__/home-screen-test.tsx`

**Interfaces:**

- Consumes: `useGoals().rename/remove`, `validateGoalText` (Task 2); `BubbleField.onOpenMenu` (Task 4).
- Produces: `GoalMenu({ goal, onRename, onDelete, onClose }: { goal: Goal | null; onRename(id: string, text: string): void; onDelete(id: string): void; onClose(): void })`. A small centered card over a dimmed backdrop (React Native `Modal`, transparent) with the goal text and two actions: "Rename" (`testID="goal-menu-rename"`) swaps to an input prefilled with the text, `testID="rename-input"`, plus "Save" (`testID="rename-save"`) and the same validation errors as create; "Delete" (`testID="goal-menu-delete"`) swaps to "Delete this goal?" with "Delete" (`testID="confirm-delete"`, danger color) and "Cancel". Backdrop press or Escape (web) closes.
- Triggers: native, long-press a bubble for 450ms (with a light haptic if available in the existing deps, otherwise none); web, right-click (`onContextMenu`, preventing the browser menu) and also long-press for touch browsers. Check how react-native-web 0.21 exposes `onContextMenu` on a `Pressable`/`View`; if it doesn't pass through, attach the listener to the underlying DOM node in `bubble.web.tsx`.
- After rename or delete: if the goal was selected and is deleted, clear `selectedId`; search filtering re-applies to renamed text automatically.

- [ ] **Step 1: Write failing tests:** `goal-menu-test`: rename to "Learn CUDA deeply" calls `onRename(id, 'Learn CUDA deeply')`; rename to blank shows "Type a goal first"; delete then `confirm-delete` calls `onDelete(id)`; Cancel calls nothing. `home-screen-test`: long-press (`fireEvent(bubble, 'longPress')`) on a bubble opens the menu; deleting the selected goal removes its bubble and nothing stays selected; renaming "Learn CUDA" to "Run" while the query is "cuda" makes that bubble disabled.
- [ ] **Step 2:** Run, expect FAIL. **Step 3:** implement. **Step 4:** run, expect PASS.
- [ ] **Step 5:** Manual checks: web right-click opens our menu (not the browser's), iPhone simulator long-press opens it.
- [ ] **Step 6:** `pnpm typecheck && pnpm lint && pnpm test`. Commit: `git commit -m "Add rename and delete for goals"`

### Task 7: End-to-end tests, README, and final verification

**Files:**

- Modify: `e2e/home.spec.ts`, `README.md`

**Interfaces:**

- Consumes: the testIDs from Tasks 4 to 6 (Playwright: `page.getByTestId`; react-native-web renders `testID` as `data-testid`).

- [ ] **Step 1: Replace the placeholder e2e test** with: (a) create "Learn CUDA basics" and "Run a half marathon", type "cuda" in search, expect the marathon bubble's computed opacity < 0.2 and the CUDA one 1; (b) reload the page and both goals are still there; (c) right-click the CUDA bubble, Delete, confirm, bubble gone and still gone after reload. Clear localStorage in `beforeEach`.
- [ ] **Step 2:** `pnpm e2e`. Expected: all pass.
- [ ] **Step 3:** Rewrite `README.md`: one-paragraph intro (what Juggle is and why), what v1 does, requirements (Node 22.13+, pnpm via corepack, Expo Go app on iPhone), how to run (`pnpm install`, `pnpm dev` then scan the QR code with the iPhone camera; `pnpm web` for the browser), the five check commands, license AGPL-3.0. No em dashes.
- [ ] **Step 4:** Full verification: `pnpm typecheck && pnpm lint && pnpm test && pnpm e2e && pnpm expo-doctor`, all green, no warnings. Then one final look on web (desktop and phone widths, light and dark) and in the iOS simulator.
- [ ] **Step 5:** Commit: `git commit -m "Add end-to-end tests and README"`. Do not push; the owner approves the push.
