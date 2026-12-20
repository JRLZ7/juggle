# Juggle

Juggle keeps the goals you are pursuing in view as floating bubbles, so none of them quietly drop out of sight. The closer a deadline, the bigger its bubble.

## What v1 does

- Shows each goal as a floating bubble, sized by how soon it is due.
- Filters the bubbles with a search bar; goals that do not match fade out.
- Creates a goal with an optional deadline: a card at the bottom on the web, a swipe-up sheet on iPhone.
- Renames or deletes a goal: long-press on iPhone, right-click on the web.
- Saves everything on the device. There is no account and no server.

## Requirements

- Node 22.13 or newer
- pnpm, through corepack (`corepack enable`)
- The Expo Go app on your iPhone

## Run it

```bash
pnpm install
pnpm dev
```

Scan the QR code with the iPhone camera to open the app in Expo Go. For the browser, run `pnpm web`.

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm e2e
npx expo-doctor
```

## License

AGPL-3.0. See `LICENSE`.
