# Juggle: sign-in and cloud save options (researched 2026-12-21)

Sources are official docs fetched today unless marked "unverified". Juggle: Expo SDK ~58.1, AsyncStorage behind `GoalStore { load(); save(goals) }`, key juggle.goals.v2.

## Facts that apply to every option

- **Apple rule 4.8** (developer.apple.com/app-store/review/guidelines): apps that use Google Sign-In or similar to set up the primary account must also offer an equivalent login that limits data to name and email, lets users hide their email, and does not track for ads. Sign in with Apple is the standard answer. The education exemption covers only apps that REQUIRE an existing school account; Juggle accepts personal accounts, so it does not qualify. Plan on Google + Microsoft + Apple. The page shows no revision date.
- **Google in Expo** (docs.expo.dev/guides/google-authentication): the native libraries (@react-native-google-signin/google-signin, react-native-nitro-google-signin) cannot run in Expo Go. Expo's own auth-session page marks its Google provider config deprecated. So native Google needs a development build (EAS or `expo run:ios`). The browser-redirect route (expo-web-browser + the backend's OAuth redirect) is the only one that can work in Expo Go (my inference; confirm in a spike).
- **Microsoft**: no vendor ships a native Expo module. Everyone uses a browser flow (Entra ID app registration, "common" tenant = personal + school accounts).
- **Minors**: none of these vendors offers a COPPA/FERPA-specific product. COPPA and FERPA duties fall on Juggle as the operator. Safest framing: require 13+ (state it in terms), collect only name, email and goals, no ads, no analytics on children, offer delete-my-data. FERPA binds schools, so it matters only if a school adopts Juggle. Vendor DPAs exist (Supabase publishes one, dated 2026-06; Firebase and Convex have equivalents, unverified). Get a lawyer's read before marketing to under-13s.

## Comparison

|                                | Supabase                                                                                                                                    | Firebase                                                                 | Convex                                                           | Clerk + DB                                                 | InstantDB                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------- |
| Google                         | native module + signInWithIdToken (documented), or browser OAuth                                                                            | native module needed on RN; web SDK popup flow not for RN                | Convex Auth lists Google, Apple (beta)                           | yes                                                        | yes (RN documented)             |
| Microsoft                      | Azure provider, browser flow, documented (no RN guide)                                                                                      | web docs only; RN needs custom token workaround                          | not listed                                                       | yes                                                        | **not listed**                  |
| Apple                          | yes                                                                                                                                         | yes                                                                      | yes                                                              | yes                                                        | yes                             |
| Sync                           | no built-in offline sync; you write cache + push/pull                                                                                       | Firestore has offline cache and listeners built in (best out of the box) | live queries, offline is weak                                    | depends on DB                                              | built-in offline, but see below |
| Free tier                      | 50k MAU, 500 MB DB, 5 GB egress; free projects pause after 1 week idle                                                                      | Auth 50k MAU free; Firestore 1 GiB, 20k writes/day; no card on Spark     | hard caps: 1M calls/mo, 0.5 GB DB                                | 50k MRU free, 3 social providers max, plus a DB cost       | n/a                             |
| Self-host                      | yes, open source (Postgres)                                                                                                                 | no                                                                       | yes, FSL license (becomes Apache after 2 yrs), community support | no                                                         | yes                             |
| Acts as OAuth provider for MCP | **yes**: OAuth 2.1 + OIDC server, PKCE, dynamic client registration, RLS applies to the token (docs page does not say beta or GA, so check) | no (would need a separate service)                                       | no                                                               | partly; MCP guide exists, page does not say OAuth provider | no                              |
| Lock-in                        | low (plain Postgres)                                                                                                                        | high (Firestore)                                                         | medium-high                                                      | auth portable, DB separate                                 | **cloud shuts down 2027-08-31** |

**InstantDB is out**: its pricing and auth pages state signups are closed and Instant Cloud shuts down on 2027-08-31 (migrate to self-hosting). Also no Microsoft login.

**Cost at your sizes** (a student's goal list is a few KB; 10,000 users is roughly tens of MB to a few hundred MB):

- 100 and 1,000 students: all options are $0 (Supabase free works but pauses when idle; fine for beta, not for launch).
- 10,000 students: Supabase Pro $25/mo covers it (100k MAU included, 8 GB). Firebase stays free unless writes exceed 20k/day (batch saves keeps you under). Convex likely needs Pro, $25 per developer/mo. Clerk free for auth, plus a database bill.

## Offline-first and conflicts (single user, phone + laptop)

Keep AsyncStorage as the source of truth on the device and sync in the background. Simplest robust rule for one person: each goal (and step) has `updatedAt` and a `deleted` tombstone; on sync, newest `updatedAt` per item wins. Goals are items, not one big blob, so editing different goals on two devices never collides. Firestore gives you this cache for free but locks you in. With Supabase you write about 150 lines of sync code behind the `GoalStore` interface (load = local, plus a `sync()` that pushes and pulls changed rows). Realtime updates between phone and laptop are available in Supabase and optional.

## Migration of juggle.goals.v2

First sign-in: if the cloud account has no goals, upload local goals as-is (ids are already strings, so they become primary keys). If both sides have goals, merge by id and `updatedAt`, never overwrite silently. Keep a local backup copy of the old key until sync succeeds once. The current Goal shape needs added `updatedAt` and `deleted` fields (a small storage migration).

## MCP later

A Claude or ChatGPT connector needs a hosted MCP server that accepts OAuth tokens and reads that user's goals. Supabase can issue those tokens itself, and row level security then limits what the AI sees to that user's rows, so the MCP server can be a small stateless service (Supabase Edge Function or a tiny Node host). With Firebase or Convex you add a separate OAuth layer, which is real extra work.

## Recommendation

**Pick: Supabase.** Reasons in plain language: it is the only option that covers all of what you asked for. Google and Microsoft and Apple logins are supported. The same account can later act as the "log in" step for the AI connector, with no second system. The data is ordinary Postgres, so you are never trapped. It is open source, so people who self-host Juggle can run their own. Cost stays at $0 for beta and $25/month at 10,000 students. Costs: you write the sync code yourself, and Microsoft sign-in has no React Native guide (browser flow, so expect an afternoon of setup).

**Runner-up: Firebase** (Auth + Firestore). Easiest offline sync and generous free tier, but Microsoft on React Native is awkward, the MCP OAuth piece must be built separately, and it cannot be self-hosted.

## Decisions only you can make

1. Minimum age (13+ vs allowing younger) and whether you sign a DPA / get legal review.
2. Whether to move off Expo Go to a development build now (needed for native Google; Apple Sign in also needs a dev build for the native button). Browser-only login could delay this.
3. Apple Developer account ($99/yr) and Google/Microsoft developer-console accounts under whose name (consent screen shows this).
4. Where user data lives (US vs EU region) and who hosts: Supabase cloud vs "bring your own" for self-hosters.
5. Whether to accept school (Entra) accounts only, or personal accounts too (personal means Apple login is mandatory).
6. Paid plan timing: Supabase Pro before public launch to avoid idle pausing.

## Build outline (in order)

1. Add `updatedAt` and `deleted` to Goal; migrate local storage; keep tests green.
2. Create Supabase project; goals table (id, user_id, json body, updated_at, deleted); row level security so `user_id = auth.uid()`.
3. Add a `SupabaseGoalStore` behind `GoalStore` plus a sync function; local store stays the cache.
4. Sign-in screen: Apple, Google, Microsoft via browser OAuth (expo-web-browser), works on web and in Expo Go; then switch iPhone Google/Apple to native in a development build.
5. First-login migration of juggle.goals.v2 and a "delete my account and data" button.
6. Terms, privacy policy, 13+ gate, App Store privacy labels.
7. Later: hosted MCP server using Supabase's OAuth server, read goals + propose milestones (write-back needs a confirm step in the app).
