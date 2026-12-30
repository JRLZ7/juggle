# Juggle

Juggle keeps the goals you are pursuing in view as floating bubbles, so none of them quietly drop out of sight. The closer to the middle, the bigger the bubble, and each outline fills in as you finish today's steps.

## What it does

- Shows each goal as a floating bubble. Goals with steps left for today sit in the center, soonest deadline first.
- Opens a goal into a card with its plan, history and notes. Plans can have milestones, and steps can hold links.
- Reads dates as you type: "call mentor fri" plans a step for Friday.
- Keeps one focus step, shown big, so there is always one clear thing to do next.
- Collects the steps planned for today on a Today page, with a few more for when you have time.
- Asks "What's next, or is it done?" after a goal's last step. Done goals wait at the end of Today and can be opened again.
- Offers undo after finishing or deleting, and selects several goals at once.
- Saves everything on the device, and works offline. Signing in with Google is optional: it keeps your goals the same on every device.

Juggle is still being built, so expect changes.

## Requirements

- Node 22.13 or newer
- pnpm, through corepack (`corepack enable`)
- The Expo Go app on your iPhone

## Run it

```bash
pnpm install
pnpm dev
```

Install Expo Go from the App Store first, then scan the QR code with the iPhone camera to open the app. Your phone and computer need to be on the same Wi-Fi.

If the phone says it can't connect to the server (common on school, work or public Wi-Fi), stop the server and run `pnpm dev --tunnel` instead. The tunnel needs you to be logged in to a free Expo account (`npx expo login`).

For the browser, run `pnpm web`.

## Widget and morning nudge (iPhone)

The home screen widget needs Juggle as its own app, not Expo Go. On a Mac with Xcode, connect the iPhone with a cable and run:

```bash
pnpm exec expo run:ios --configuration Release --device
```

A free Apple account works, but the app has to be installed again every 7 days. Someone else's copy also needs its own `ios.bundleIdentifier` in `app.json`.

- The widget shows the next step for today. The arrow goes to the one after, the circle finishes it, and a tap anywhere else opens its goal.
- The morning nudge is off until you turn it on at the end of Today. It comes at the time you pick, on days with something planned.

Both know what Juggle knew when it was last open on the phone, so open it now and then to pick up changes from elsewhere. After a week without opening it, the nudges stop.

## Keyboard shortcuts

On the web, press `?` to see them all, or `,` to change them. They are off while you type; `Esc` leaves the field.

## Commands

On the web, press `/` and type what you want. The goal goes after an `@`, and part of its name is enough:

```
/add goal Run a half marathon by june 3
/add step buy running shoes fri @ marathon
/done running shoes
```

The list shows every command, and nothing happens until `Enter`.

## Sync (optional)

Without this, goals simply stay on the device.

1. Create a free project on [Supabase](https://supabase.com) and run `supabase/migrations/20261225000000_goals.sql` in its SQL Editor.
2. Turn on Google under Authentication > Sign In / Providers. Under URL Configuration, set the Site URL to `http://localhost:8081` and allow `http://localhost:8081/**` and `juggle://**`.
3. Copy `.env.example` to `.env.local`, fill it in and reload the app.

## AI apps (optional)

Claude, ChatGPT and other apps that take custom connectors can read your goals and, if you allow it, change them when you ask. They can delete whole goals only if you turn that on too, and never take steps, notes or history out of one: the database refuses it. What they change or delete can be undone for 30 days, under Synced > AI apps > Recent changes. This builds on Sync.

1. Run `supabase/migrations/20261227000000_ai_access.sql`, then `20261227010000_ai_keeps_goals.sql`, then `20261228000000_ai_changes.sql`, then `20261229000000_ai_deletes.sql`, then `20261230000000_limits.sql` in the SQL Editor.
2. Under Authentication > OAuth Server, turn on the OAuth server and dynamic client registration, with `/oauth/consent` as the authorization path.
3. Build the service and put it online:

   ```bash
   pnpm build:server
   pnpm dlx supabase login
   pnpm dlx supabase functions deploy mcp --use-api --remote=<your-project-ref>
   ```

4. In Juggle, open Synced > AI apps, copy the address and add it to your AI app as a custom connector named Juggle.

In your AI app, `/setup` plans about 5 goals with you, `/refine` improves one, `/plan` fills your week and `/check-in` looks back at it. Many apps keep `/` for themselves, so asking in your own words is the surest way. Juggle does that for you: "Plan with AI" at the end of Today, "Refine with AI" in a goal, and the same names as commands all open your AI app with the message ready to send. How each one goes is written in `server/playbooks.ts`; put the service online again after changing it.

The page that lets an app in is part of the website, at the Site URL. With `http://localhost:8081`, connecting works on the computer that runs `pnpm web`; once connected, the AI app works anywhere.

Do not run `supabase config push`: it would replace your project's sign-in settings.

## Put it online (optional)

`vercel.ts` has everything Vercel needs to know. AI apps then connect to the website's own address, which is also the name they show.

1. With the Vercel CLI signed in, run `vercel project create <name>`, then `vercel link`.
2. Give the project the settings in `.env.example` with `vercel env add <setting> production`. `EXPO_PUBLIC_SITE_URL` is the website's address, such as `https://your-name.vercel.app`.
3. Put it online, now and after every change:

   ```bash
   vercel deploy --prod
   ```

4. In Supabase, set the Site URL to that address and add `https://your-name.vercel.app/**` to the redirect URLs.
5. In Google Cloud, add `https://your-name.vercel.app/oauth/google` to the redirect addresses of your sign-in client, keep the Supabase one, and publish the app under Audience so that anyone can sign in.
6. Tell the AI service its new address, then put it online again as above:

   ```bash
   pnpm dlx supabase secrets set JUGGLE_SITE_URL=https://your-name.vercel.app --remote=<your-project-ref>
   ```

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
