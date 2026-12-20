# Goal name length test

Owner picked 30 characters (2026-12-20).

Seven goals with realistic names at 20, 30, 40, 50, 60 and 80 characters, plus one
40-character single word, shown at the smallest bubble size (no close deadline, 80 px)
and the largest (overdue, 128 px). Taken on web at 1280x800 and at phone width 375x812.
Bubble text is 13 px, at most 3 lines, then cut with "...".

| Screenshot               | What it shows                                                            |
| ------------------------ | ------------------------------------------------------------------------ |
| `smallest-web-1280.png`  | Smallest bubbles, desktop                                                |
| `smallest-phone-375.png` | Smallest bubbles, phone width                                            |
| `largest-web-1280.png`   | Largest bubbles, desktop                                                 |
| `largest-phone-375.png`  | Largest bubbles, phone width (scaled down a little to fit 7 big bubbles) |

Names used:

- 20: Learn CUDA in a week
- 30: Run a half marathon by October
- 40: Ship the Juggle beta to ten good friends
- 50: Read twelve books this year and write notes on all
- 60: Learn conversational Japanese before our Osaka trip this May
- 80: Build a home server for my photos, backups and media streaming that runs quietly
- 40, one word: Supercalifragilisticexpialidociousnessly

## What I saw

- Smallest bubble: 20 characters fit in full. From about 25 to 30 characters the last
  word gets cut ("Run a half marathon by ..."). Everything longer reads as a fragment.
- Largest bubble: up to 40 characters fit in full ("Ship the Juggle beta to ten good
  friends"). 50 and up get cut on the third line.
- Long words: a word wider than the bubble breaks mid-word ("conversati / onal",
  "Supercalif / ragilisticex"). It never spills outside the circle, but it looks rough.
- Nothing ever overflows the circle at any length; the limit is about readability, not
  breakage.

## Recommendation

**30 characters.** Every name then reads in full in a large bubble and almost in full in
the smallest one, which keeps the bubbles calm and scannable. It also nudges people to
name a goal briefly ("Run a half marathon by October") and leave detail for the goal's
page later.

If longer names matter more than always seeing them whole, 40 is the most I would go:
it fits large bubbles exactly but gets cut in small ones. 60 (the current provisional
limit) cuts most names in every bubble size.
