# Following through on goals: what the research says, and what it means for Juggle

Research notes, 2026-12-20. Written for the planned "missed deadline" feature (bubble bursts, goal is remade with a new deadline, short reflection).

## Summary (read this if nothing else)

- **The best-proven tool is the "if-then plan".** Deciding _when and where_ you will do the first step ("If it's Saturday 9am, then I open the outline") roughly doubles follow-through in many studies. It is cheap and fits a 10-second prompt.
- **Small, near-term steps beat one big distant goal.** Specific goals and close-up milestones keep people going; a far-off deadline alone does little.
- **People always underestimate how long things take.** So the first deadline someone picks will often be missed for honest reasons. The app should treat the first miss as a planning lesson, not a moral failure.
- **The famous "self-imposed deadlines" study is gone.** Ariely and Wertenbroch (2002) failed to replicate in 2026 and was then retracted over data concerns. Deadlines still help (other evidence shows that), but do not build on that paper.
- **After a miss, shame makes people avoid the goal; kindness plus a concrete next step makes them return.** Self-compassion and self-forgiveness are linked to more effort afterwards, not less. The real danger is the "I already blew it, so why bother" spiral.
- **Returning after a miss is the moment that matters most.** In a 61,000-person gym study, the single best intervention rewarded people for coming back right after a missed workout.
- **Broken streaks make people quit.** Do not count or display unbroken runs, and never notify someone that they broke one.
- **Recommendation for Juggle:** the burst should say "this deadline passed, the goal is still yours." Remake comes first (one tap, with a suggested deadline). Then one or two optional reflection prompts. After the second miss on the same goal, suggest shrinking it; after the third, suggest shrinking, pausing or letting it go, without judgment.
- **Several goals at once (section 6):** excitement about a new idea drains energy rather than building it, and planning many goals at once can lower commitment. Capture every idea freely, but keep only a few (about 3) active, and ask "what could get in the way?" before an idea becomes a real goal.

---

## 1. What makes people start and keep working on goals they set themselves?

| Technique                                     | What it is                                                                        | Strength of evidence                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **If-then plans** (implementation intentions) | "If situation X, then I do Y." Ties the first action to a specific moment or cue. | **Strong.** Meta-analysis of 94 tests: medium-to-large effect, d = 0.65 (Gollwitzer & Sheeran 2006). Updated review of 642 tests (Sheeran et al. 2024): effects d = 0.27 to 0.66 depending on outcome. Works best when the plan is truly if-then shaped, the person cares about the goal, and the plan is repeated. Narrower reviews (for example exercise) find smaller effects, around d = 0.3. |
| **Specific, challenging goals**               | "Write 500 words a day" instead of "work on the book."                            | **Strong, but mostly from work and lab settings.** Locke and Latham report effects of about d = 0.4 to 0.8 versus "do your best." A 2017 behavior-change meta-analysis found a smaller but real effect, d = 0.34. Too-hard goals can backfire when people lack the skills.                                                                                                                        |
| **Milestones / near-term subgoals**           | Break the goal into steps that are each close in time.                            | **Good, older evidence.** Bandura and Schunk (1981): children with close subgoals learned faster and grew more interested; a distant goal alone did nothing. Fits the broader finding that a far-off target barely motivates.                                                                                                                                                                     |
| **Progress monitoring**                       | Regularly checking and recording how far you are.                                 | **Strong.** Meta-analysis of 138 experiments, ~20,000 people (Harkin et al. 2016): d = 0.40. Bigger effects when progress is physically recorded or shared.                                                                                                                                                                                                                                       |
| **Fresh start effect**                        | People start goals more often after "landmarks": a new week, month, birthday.     | **Moderate.** Real-world data (Dai, Milkman & Riis 2014, 2015), not experiments, and not independently replicated as far as I found. Caveat from Dai (2018): resetting the slate _demotivates_ people who were doing well; it mainly helps people who were doing badly.                                                                                                                           |
| **Temptation bundling**                       | Only allowing yourself a treat (an audiobook) while doing the hard thing.         | **Weak to modest.** Small original study; a large follow-up (6,792 people) found a 10-14% boost, mostly from simply giving people the audiobook.                                                                                                                                                                                                                                                  |
| **Commitment devices**                        | Locking yourself in, for example putting money at stake you lose if you fail.     | **Works for the minority who choose it.** Smokers who signed a money-at-stake contract quit more (Giné, Karlan & Zinman 2010), but most people decline such contracts. Softer versions (a public promise) rely on mild social cost.                                                                                                                                                               |

**What this means for Juggle:** the cheapest, best-evidenced thing to add is a single "When will you do the first step?" prompt. Progress you can see (bubbles, meters) is itself a proven tool. Fresh starts are useful framing for someone who is behind, not for someone who is on track.

## 2. Deadlines: do self-set deadlines help, and how should they be spaced?

- **The classic study is no longer usable.** Ariely and Wertenbroch (2002) reported that students who set their own deadlines did better than those with one final deadline, and that evenly spaced deadlines from a teacher worked best. A careful 2026 replication of its key study found that changing the deadlines made almost no difference. Shortly after, data sleuths (Data Colada) flagged signs of tampering, and the journal retracted the paper in September 2026. A separate economics study also found that regular deadlines on a long task did not reduce procrastination.
- **What still stands:** close-up subgoals and if-then plans (section 1) do the job people hoped spaced deadlines would do. A deadline is useful mainly because it turns a vague wish into a specific, dated commitment and gives a natural checkpoint.
- **People pick deadlines that are too early (the planning fallacy).** In the classic study (Buehler, Griffin & Ross 1994), only about 30% of students finished their thesis by the date they predicted, and the average took far longer than their guess. People base estimates on the best case and forget past delays. Thinking about how long _similar past tasks_ actually took, or listing the steps, helps.

**What this means for Juggle:** expect first deadlines to be missed often, for honest reasons. When the user remakes a goal, the app can quietly help: suggest a new deadline that is longer than the original (for example 1.5x the original span), and once Juggle has history, show "your goals usually take about X longer than planned." Milestones with their own small deadlines are better than one big one.

## 3. When a deadline is missed, what response helps?

| Response                                                                                     | Effect on follow-through                                                                                                                                                                                                                                                   | Evidence                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shame** ("I'm useless")                                                                    | **Backfires.** Shame is about the whole self, and pushes people to hide and avoid. Procrastination is largely avoiding bad feelings, so shame feeds it.                                                                                                                    | Tangney's research on shame vs guilt; small studies link shame (not guilt) to procrastination. A meta-analysis adds that shame leads to avoidance mostly when the damage feels unfixable.                 |
| **Guilt** ("I didn't do the thing")                                                          | **Can help** if there is a clear way to make it right. Guilt is about a specific action and motivates repair.                                                                                                                                                              | Same body of work. The key is that a fix is visible and easy.                                                                                                                                             |
| **Self-compassion / self-forgiveness**                                                       | **Helps.** People who were kind to themselves after a failure studied longer and were more willing to improve (Breines & Chen 2012, four experiments). Students who forgave themselves for procrastinating on one exam procrastinated less on the next (Wohl et al. 2010). | Good but not independently replicated; the forgiveness study is correlational. Important nuance: kindness is not letting yourself off the hook, it lowers the bad feeling so you can face the goal again. |
| **Structured reflection: WOOP / mental contrasting**                                         | **Helps, modestly.** WOOP = Wish, Outcome, Obstacle, Plan. Picture the goal, then the real obstacle, then an if-then plan for it.                                                                                                                                          | Meta-analysis of 21 studies, ~16,000 people: g = 0.34, maybe smaller after accounting for unpublished null results (Wang et al. 2021). Stronger with a guide, weaker as a form to fill in.                |
| **After-action review** ("What was supposed to happen, what happened, why, what next time?") | **Helps.** Short structured debriefs improve later performance by roughly 20-25% in teams.                                                                                                                                                                                 | Tannenbaum & Cerasoli 2013 meta-analysis. Mostly team and work settings, but the logic transfers.                                                                                                         |
| **Re-planning with a new deadline**                                                          | **Helps, especially when done right away.** The gym megastudy's top intervention (Milkman et al. 2021) rewarded getting back on track at the very next planned visit: +27% visits.                                                                                         | Strong, large field experiment.                                                                                                                                                                           |

**What backfires:**

- **The "what-the-hell" effect.** After one slip, dieters often abandon the diet entirely (Polivy & Herman). A 2023 study across eating, exercise and saving confirmed that one setback raises the chance of further failure, mainly by lowering people's belief that they can do it. Helping people see a miss as caused by circumstances or a bad plan (not by who they are) protected against this.
- **Never letting go.** Research by Wrosch shows that stepping back from truly unreachable goals, and putting the energy into a new one, is linked to better well-being. Endlessly re-deadlining a dead goal is its own failure mode.

## 4. Making a miss matter without becoming a nagging to-do list

- **Loss aversion is real but sharp.** Losing something feels about twice as bad as gaining it. That is why a burst bubble will land. Use it once, at the moment of the miss, not as an ongoing threat.
- **Streaks have a dark side.** Streaks motivate while they last, but once broken, people are measurably less likely to continue the behavior (Silverman & Barasch 2023). The authors specifically advise apps _not_ to send "you broke your streak" alerts. Streaks also pull attention from the goal to the counter.
- **Duolingo-style pressure vs gentle accountability.** Guilt-trip notifications and countdowns grow engagement with the _app_, but they work by making people feel bad, and Juggle's anti-goal is exactly that feeling. Being told what to do also triggers pushback ("reactance"). The gym megastudy points to the gentler alternative: make _coming back_ rewarding, rather than making _being away_ painful.
- **Short reflection works only if it's tiny and leads to action.** Effects shrink when reflection is a form to fill in. One question, with a sentence-sized answer that turns into a plan, beats a journal page.

## 5. Recommendation for Juggle's missed-deadline flow

**The order: burst, remake, reflect.** Remaking first gets the goal back into motion while motivation is highest, and avoids reflection feeling like a punishment gate.

### The burst moment should communicate

1. **"This deadline passed."** Honest and clear. The burst itself is the consequence; no extra words of blame. Example copy: _"Your deadline for Learn Spanish passed."_
2. **"The goal is still yours."** Immediately reassure that the idea survives. Example: _"Still want it? Give it a new date."_ The bubble could visibly re-form from the burst.
3. **No shame, no counters.** No "you've missed 3 deadlines", no red, no streak loss.

Make the burst happen when the user next opens the app (they see it), not as a push notification (that is nagging).

### Remake (one screen, one obvious action)

- Pre-select a suggested new deadline that is longer than the original span (for example the original 2 weeks becomes 3), with the usual chips to change it.
- Optionally ask: _"When will you take the first step?"_ (the if-then prompt). This is the single most evidence-backed addition.

### Reflection: pick 1, at most 2 prompts, all skippable

Best single prompt (combines after-action review and WOOP's obstacle step, and steers toward circumstances rather than character):

1. **"What got in the way?"** with quick-pick answers plus free text: _Took longer than I thought / Something else came up / Wasn't sure what to do next / Lost interest._

Optional second prompt, depending on the answer:

2. **"What's one thing you'll do differently?"** or, for "wasn't sure what to do next": **"What's the very first step?"** (feeds the if-then plan).

The "Lost interest" answer should open the door to shrinking or letting go (below), without judgment. Avoid prompts like "Why did you fail?" (blames the self) or long journaling.

### How many re-deadlines before suggesting a change

- **1st miss:** remake as normal. Most likely the planning fallacy.
- **2nd miss on the same goal:** still allow remake, but offer **"Make it smaller?"** first (for example turn "Write a novel" into "Write chapter 1").
- **3rd miss:** offer three equal choices: **Shrink it**, **Pause it** (park it out of the floating bubbles, no deadline), or **Let it go** (with a kind note, for example _"Letting go makes room for what matters now."_). Still allow a remake if they insist. Keep the old history so a reflection later can show what was learned.

### What to avoid

- Streaks, miss counters, or any public "failure" score.
- Push notifications about misses or repeated reminders before a deadline.
- Shaming or guilt-trip copy ("You let yourself down").
- Making reflection required before the goal can come back.
- Resetting visible progress on a goal when it is remade (resets demotivate people who were making progress, per Dai 2018). Keep progress on the remade bubble.
- Using a "fresh start" framing for someone who was on track.

## 6. Juggling several goals at once

Added after the owner asked: "I have crazy big ideas that sound interesting until the work actually comes, and multiple goals might interfere with each other."

### Why big ideas fade when the work arrives

- **Daydreaming about the finished result drains energy.** In four experiments, people who imagined an idealized future had measurably _less_ energy afterwards than people who imagined obstacles or something neutral (Kappes & Oettingen 2011). The excitement of a new idea feels like progress, so the brain relaxes.
- **The fix is to think about the obstacle right away (mental contrasting).** Picturing the goal and then the main thing in the way does something useful in both directions: when the goal is realistic, people commit harder; when it isn't, they let it go sooner (Oettingen et al. 2009). It acts as a filter, not just a motivator.
- **Motivation dips in the middle.** People push hardest near the start and near the end of a goal and sag in between ("stuck in the middle", Bonezzi, Brendl & De Angelis 2011). That middle is when a shiny new idea is most tempting. Shorter milestones shrink the middle.

### How goals interfere with each other

- **Planning many goals at once can backfire.** In lab and field experiments, making if-then plans helped people with one goal, but with several goals (for example six to-dos instead of one) planning made the juggle feel hard and _lowered_ commitment (Dalton & Spiller 2012). Helping people see the load as manageable restored the benefit.
- **Goals compete for the same time and attention.** Unfinished goals leave "attention residue": people who couldn't mentally let go of one task did worse on the next (Leroy 2009). Leroy's later work found that writing a quick "where I'll pick up" note before switching reduced this.
- **But unfinished goals stop nagging once they have a plan.** Unfulfilled goals caused intrusive thoughts and worse performance on other tasks, and simply writing a specific plan for them made that disappear, even before any work was done (Masicampo & Baumeister 2011). So parked ideas are fine, as long as they are clearly parked.
- **Spreading one action across many goals weakens each link.** The more goals a single action serves, the less useful it seems for any one of them ("goal dilution", Zhang, Fishbach & Kruglanski 2007).
- **Conflict and support are separate things.** Goals can both compete for time and help each other (learning Spanish helps a trip to Spain). Support between goals is linked to more progress; conflict is linked to stress and less progress (Riediger & Freund 2004). Having many goals is not the problem in itself; having many goals that fight is.
- **Committing to one goal quietly pushes rivals away.** When a goal is active, people automatically pay less attention to competing goals ("goal shielding", Shah, Friedman & Kruglanski 2002). Picking a clear focus helps the brain do the rest.

I found no research giving a magic number of goals. "Limit work in progress" is solid advice from software teams (Kanban), but it is practice, not a study.

### What this suggests for Juggle

1. **Separate "ideas" from "active goals".** Let users capture every idea instantly (that cuts friction, Juggle's core job), but only a few become active, floating bubbles. Parked ideas need a small "someday" spot so they stop nagging. This fits the existing "N more goals" pill.
2. **Soft cap on active goals, about 3.** Not a hard block. When adding a fourth, ask: _"You have 3 active goals. Park one, or park this idea for later?"_ Treat 3 as a starting guess to tune, not a research finding.
3. **A short "is this real?" step when an idea becomes active.** One prompt: _"What's the biggest thing that could get in the way?"_ This is mental contrasting: it strengthens commitment to realistic goals and lets fantasy goals fade before they get a deadline.
4. **Plan the first step for one goal at a time.** Ask the if-then question only for the goal the user is about to work on, not for every goal at once (Dalton & Spiller).
5. **One focus at a time.** Visually lift the goal being worked on and dim the others, and offer a one-line "where I'll pick up" note when the user switches away.
6. **Show when goals help each other.** Later, the AI could suggest links ("Learn Spanish helps Trip to Madrid") and flag clashes (two big goals due the same week).
7. **Keep milestones short** so no goal sits in the long, boring middle where new ideas win.

---

## Sources

1. Gollwitzer & Sheeran (2006). Implementation intentions and goal achievement: a meta-analysis. _Advances in Experimental Social Psychology_. [Summary, NCI](https://cancercontrol.cancer.gov/brp/research/constructs/implementation-intentions)
2. Sheeran, Listrom & Gollwitzer (2024). The when and how of planning: meta-analysis of 642 tests. _European Review of Social Psychology_. [doi](https://informahealthcare.com/doi/full/10.1080/10463283.2024.2334563)
3. Locke & Latham (2002). Building a practically useful theory of goal setting. _American Psychologist_. [PDF](https://home.ubalt.edu/tmitch/642/articles%20syllabus/locke%20pract%20goal%20setting%202002%20am%20psy.pdf)
4. Epton et al. (2017). Unique effects of setting goals on behavior change. _J. Consulting and Clinical Psychology_. [PubMed](https://pubmed.ncbi.nlm.nih.gov/29189034/)
5. Bandura & Schunk (1981). Cultivating competence through proximal self-motivation. _JPSP_. [PDF](https://uploads-ssl.webflow.com/59faaf5b01b9500001e95457/5bc552d85141987915dab842_Bandura%20&%20Schunk,%201981.pdf)
6. Harkin et al. (2016). Does monitoring goal progress promote goal attainment? _Psychological Bulletin_. [PDF](https://eprints.whiterose.ac.uk/id/eprint/87431/)
7. Dai, Milkman & Riis (2014). The fresh start effect. _Management Science_. [PDF](https://faculty.wharton.upenn.edu/wp-content/uploads/2014/06/Dai_Fresh_Start_2014_Mgmt_Sci.pdf); Dai (2018), resetting performance metrics, _OBHDP_. [Summary](https://anderson-review.ucla.edu/reset/)
8. Milkman, Minson & Volpp (2014). Holding the Hunger Games hostage at the gym. _Management Science_. [PubMed](https://pubmed.ncbi.nlm.nih.gov/25843979/); 17-week follow-up. [PDF](https://faculty.wharton.upenn.edu/wp-content/uploads/2017/07/TemptationBundling.pdf)
9. Bryan, Karlan & Nelson (2010). Commitment devices. _Annual Review of Economics_. [Link](https://ideas.repec.org/a/anr/reveco/v2y2010p671-698.html); Giné, Karlan & Zinman (2010), CARES smoking contracts, _AEJ: Applied_.
10. Ariely & Wertenbroch (2002). Procrastination, deadlines, and performance. _Psychological Science_. **Retracted 2026.** [Replication](https://journals.sagepub.com/doi/full/10.1177/09567976261460772), [Retraction Watch](https://retractionwatch.com/2026/09/03/procrastination-study-duke-dan-ariely-psychological-science-data-colada-tampering-retraction/), [Data Colada](https://datacolada.org/138)
11. Buehler, Griffin & Ross (1994). Exploring the planning fallacy. _JPSP_. [PDF](https://bear.warrington.ufl.edu/brenner/mar7588/Papers/buehler-et-al-1994.pdf)
12. Tangney et al. on shame and guilt. [APA Monitor](https://www.apa.org/monitor/nov05/guilt); shame and procrastination. [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC9274181)
13. Breines & Chen (2012). Self-compassion increases self-improvement motivation. _PSPB_. [PubMed](https://pubmed.ncbi.nlm.nih.gov/22645164/)
14. Wohl, Pychyl & Bennett (2010). I forgive myself, now I can study. _Personality and Individual Differences_. [Summary, BPS](https://bps.org.uk/research-digest/cure-procrastination-forgive-yourself)
15. Wang, Wang & Gai (2021). Meta-analysis of mental contrasting with implementation intentions. _Frontiers in Psychology_. [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC8149892)
16. Tannenbaum & Cerasoli (2013). Do team and individual debriefs enhance performance? A meta-analysis. _Human Factors_.
17. Milkman et al. (2021). Megastudies improve the impact of applied behavioural science. _Nature_. [Link](https://ideas.repec.org/a/nat/nature/v600y2021i7889d10.1038_s41586-021-04128-4.html)
18. ten Broeke & Adriaanse (2023). Understanding the setback effect in everyday self-regulation. _European J. of Social Psychology_. [Leiden](https://scholarlypublications.universiteitleiden.nl/handle/1887/3627586)
19. Wrosch et al. (2003). Adaptive self-regulation of unattainable goals. _PSPB_. [PubMed](https://pubmed.ncbi.nlm.nih.gov/15018681/)
20. Silverman & Barasch (2023). On or off track: how (broken) streaks affect consumer decisions. _J. of Consumer Research_. [Summary](https://www.colorado.edu/business/news/2023/04/20/research-streaks-marketing-tech-barasch)

21. Kappes & Oettingen (2011). Positive fantasies about idealized futures sap energy. _J. of Experimental Social Psychology_. [PDF](https://www.psy.uni-hamburg.de/arbeitsbereiche/paedagogische-psychologie-und-motivation/personen/oettingen-gabriele/dokumente/kappes-oettingen-2011.pdf)
22. Oettingen, Mayer, Sevincer et al. (2009). Mental contrasting and goal commitment: the mediating role of energization. _PSPB_. [PDF](https://www.psy.uni-hamburg.de/arbeitsbereiche/paedagogische-psychologie-und-motivation/personen/oettingen-gabriele/dokumente/oettingen-mayer-sevincer-2009.pdf)
23. Bonezzi, Brendl & De Angelis (2011). Stuck in the middle: the psychophysics of goal pursuit. _Psychological Science_.
24. Dalton & Spiller (2012). Too much of a good thing: the benefits of implementation intentions depend on the number of goals. _J. of Consumer Research_. [Link](https://ideas.repec.org/a/oup/jconrs/doi10.1086-664500.html), [press release](https://www.eurekalert.org/news-releases/749027)
25. Leroy (2009). Why is it so hard to do my work? Attention residue when switching between work tasks. _OBHDP_. [Link](https://ideas.repec.org/a/eee/jobhdp/v109y2009i2p168-181.html)
26. Masicampo & Baumeister (2011). Consider it done! Plan making can eliminate the cognitive effects of unfulfilled goals. _JPSP_. [PubMed](https://pubmed.ncbi.nlm.nih.gov/21688924/)
27. Zhang, Fishbach & Kruglanski (2007). The dilution model: how additional goals undermine the perceived instrumentality of a shared path. _JPSP_.
28. Riediger & Freund (2004). Interference and facilitation among personal goals. _PSPB_. [Review citing it](https://www.frontiersin.org/articles/10.3389/fpsyg.2017.02011)
29. Shah, Friedman & Kruglanski (2002). Forgetting all else: on the antecedents and consequences of goal shielding. _JPSP_.

_Note on confidence:_ items 1, 2, 6, 15 and 17 are large meta-analyses or field experiments (most trustworthy). Items 7, 13 and 14 are solid but not independently replicated. Item 10 is retracted and should not be relied on. Items 21 to 29 are individual studies (mostly lab experiments), not meta-analyses, so treat section 6 as well-grounded direction rather than settled fact; items 23, 27 and 29 are cited from memory of well-known papers without a link checked here. Some figures above were checked against abstracts and summaries rather than full papers.
