# Relay's rewards: one complete system

A reward in Relay says "you kept turning up" or "you got stronger". The existing set is large and well drawn, so it stays:
same art, same rarity, same names except two. Four things are fixed around it. Rewards stop asking for perfect attendance.
There is always another one ahead, even in year five. You can see what you have and what is next without going looking.
And nothing you earn slips past you.

**Nobody loses anything.** Every changed rule is wider than before or adds something new. No target goes up, and people who
already hold a border keep it, worn, with its original date.

Built as changes C2, C3, C5, C6 and C10 in [`CHANGES.md`](CHANGES.md); the weekly streak is C1.

## The four kinds of reward

| Kind | What it means | How many | How it looks |
| --- | --- | --- | --- |
| **Border** | Something you have built up. You wear one around your photo | 71 before, 78 after | Five levels, below |
| **Season** | A yearly, dated border for training regularly in a stretch of the year | 4 a year before, 5 after | A frame with the year on it |
| **Badge** | A first, or a moment. You pin up to four | 13 | Bronze, silver, gold |
| **Challenge** | Something you choose to start, with an end date | 2, with three levels each | A badge |

There are no points, coins, daily tasks or leaderboards, on purpose: they pay people for opening the app, not for training.

## The levels

| Level | Rough meaning | Example |
| --- | --- | --- |
| Common | First weeks | First Steps, 5 workouts |
| Rare | Months | Regular, 50 workouts |
| Epic | About a year | Veteran, 250 workouts |
| Legendary | Years | Living Legend, 1,000 workouts (new) |
| Mythic | Ability only: strength, or a fast 5 km | Bench Club V |

Turning up for years reaches Legendary at most. Mythic is only for ability.

## How they are earned: what changes

### Rest days, illness and holidays no longer cost you a reward

| Reward | Before | After |
| --- | --- | --- |
| Seven Straight, renamed **Seven Strong** | 7 days in a row | 7 days within any three weeks |
| Locked In | 30 days in a row | 30 days within any three months |
| Hundred Days | 100 days in a row | 100 days within any 200 days (about 3.5 days a week, so still a stretch) |
| Never Miss a Monday, renamed **Monday Club** | 12 Mondays in a row | 12 Mondays; once you start, up to two of the seven before each one can be missed |
| Iron Habit, Iron Legion | 4 or 5 days a week, 16 or 26 weeks straight | The same weeks; up to two of the seven before each one can be lighter |
| Four Seasons | 12 months in a row | 12 months; up to two of the eleven before each one can be missed |

The two names change only because the old ones would no longer be true. The first three also stop rewarding a weigh-in every
day for 100 days.

### The streak counts weeks, by the same rule

> A week counts when you train at least once. Once a streak starts, up to two of the seven weeks before each
> one that counts can be missed. With a third, the streak starts again from the weeks that still fit the rule.

Nobody has to tell the app that they are ill or away. A paused streak shows no warning and no countdown. After a
break your best streak stays visible beside the new one, and nobody ever sees a zero.

### Something ahead for long-time members

| Continues | New level | For |
| --- | --- | --- |
| Veteran | Old Guard, Epic | 500 workouts |
| | Living Legend, Legendary | 1,000 workouts |
| Million Kilo Club | Moonshot, Epic | 3,000 tonnes, about the weight of a moon rocket |
| | Iron Lady, Legendary | 7,300 tonnes, all the iron in the Eiffel Tower |
| Four Seasons | Eight Seasons, Epic | 24 months with four or more training days |
| | Twelve Seasons, Legendary | 36 such months |
| | Twenty Seasons, Legendary | 60 such months |

The three long seasons count every such month there ever was. A break never sets them back: years of training do not start
again because of an operation or a baby.

A new **Autumn** season (March to May, following the southern year like Winter) fills the longest empty stretch.

## Where you see them, and nowhere else

| Job | Place |
| --- | --- |
| The moment | The reward popup, and its "4 more rewards in your Collection" message |
| Where they live | Your profile ("25 collected · Next: Regular, 43 / 50 workouts") and the Collection, where every earned level shows the next one |
| Looking back | The weekly review, as before |

The finish popup stays about the workout. It shows the nearest reward only when there is no record to talk about, this
workout moved it and it is nearly there. Home shows nothing about rewards.

**Relay never pushes anyone towards a heavier lift.** The "next" reward is always one for turning up: workouts, weeks, hours,
tonnes. Strength levels stay in the Collection for people who look for them.

## How unlocking feels

The full-screen moment stays: your own photo in the new frame, grander with each level. It now arrives sooner after a
workout, never throws the rest away when you close it, and the grandest one runs smoothly. With reduced motion on, it fades
in without spinning or confetti, as before.

## Rules for every reward, now and later

1. Two rest days a week and a two-week holiday never rule it out.
2. It never rewards a body weight, losing weight, or weighing in often.
3. Turning up is prompted. Heavy lifts are not.
4. A closed season is never shown as a loss.
5. Once earned, it is kept. If a rule must ever become stricter, the people who already met it are kept in the same change.

The four existing seasons do not meet the first rule yet: somebody training three times a week finished 3 of 20 in five
simulated years. Their numbers were set on purpose this month, so lowering them is a question for the owner
([`BACKLOG.md`](BACKLOG.md)).

## Pacing

Rewards held (borders, seasons and badges together) by eight simulated people over five years from 4 January 2027. Each misses some sessions and
takes three to seven weeks a year off for holidays and illness. "Before" is `develop`; "after" is C2 and C6 together.

| Person | | 1 week | 1 month | 3 months | 1 year | 3 years | 5 years | In years 4 and 5 | Longest wait |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Man, lifts 3 times a week | before | 3 | 7 | 13 | 23 | 34 | 35 | 1 | 423 days |
|  | after | 3 | 8 | 15 | 26 | 42 | 47 | 5 | 224 days (from year 5) |
| Woman, lifts 3 times a week | before | 2 | 5 | 12 | 21 | 31 | 37 | 6 | 310 days |
|  | after | 2 | 6 | 14 | 24 | 38 | 49 | 11 | 187 days (from year 3) |
| Man, lifts 3 and runs 2 | before | 1 | 6 | 13 | 29 | 49 | 58 | 9 | 195 days |
|  | after | 1 | 7 | 15 | 34 | 60 | 73 | 13 | 112 days (from year 3) |
| Woman, walks 6 times a week | before | 2 | 4 | 8 | 18 | 29 | 38 | 9 | 189 days |
|  | after | 2 | 5 | 11 | 23 | 39 | 52 | 13 | 120 days (from year 3) |
| Man, lifts 2 times a week | before | 1 | 5 | 11 | 20 | 30 | 32 | 2 | 523 days |
|  | after | 1 | 6 | 13 | 23 | 37 | 43 | 6 | 241 days (from year 4) |
| Man, lifts 4 times a week | before | 2 | 7 | 17 | 26 | 43 | 51 | 8 | 202 days |
|  | after | 2 | 8 | 19 | 31 | 54 | 66 | 12 | 119 days (from year 4) |
| Woman, 3 a week, misses 1 in 5, seven weeks off a year | before | 1 | 4 | 6 | 19 | 28 | 34 | 6 | 324 days |
|  | after | 1 | 5 | 8 | 22 | 36 | 44 | 8 | 264 days (from year 4) |
| Man, only cycles, 3 times a week | before | 1 | 3 | 4 | 9 | 15 | 18 | 3 | 338 days |
|  | after | 1 | 4 | 6 | 13 | 23 | 30 | 7 | 226 days (from year 5) |

### What it shows

- **Nobody loses anything and nothing comes later:** each reward earned under the old rules is there under the new ones, on the same or an earlier day.
- **The longest wait shrinks for all eight**, for the first person from 423 to 224 days, for the runner from 195 to 112.
- **Years four and five are no longer empty:** 5 to 13 rewards instead of 1 to 9.
- **The first week and month barely change, on purpose.** They were already good.
- **The rules for rest work:** all eight now earn Seven Strong and Locked In in their first three months; before, nobody earned Seven Straight in five years.
- **Of the new levels**, seven of the eight reach Twenty Seasons at the end of year five (all but the busy person); Living Legend goes to the two who train five or six times a week;
  Iron Lady to the one who lifts four times a week.

### Waits that stay long

- **Four of the eight still wait 224 to 264 days once**, all in year four or five: the lifter with three sessions a week (224), the one with two (241), the busy
  person who misses one session in five (264) and the cyclist (226). Each of the four also has a second wait of 184 to 238 days.
- **Why:** the levels left are far off by then (Living Legend, Iron Lady, Thousand Hours), so these years live on the seasons. Of those, Winter asks for
  36 of 92 days: three sessions a week make 39 at most, so one week off and a missed session or two are enough to miss it. None of these four ever got it.
- The first proposal reached 105 days for the first person because it also lowered New Year, Winter, Halloween and Christmas. Those numbers were set on
  purpose and are a question for the owner ([`BACKLOG.md`](BACKLOG.md)), so they are not in this change.
- One simulated run per person: read the numbers as examples, not promises.

Autumn asks for **24 training days from March to May** (13 weeks, so about two a week). It is offered from 2027.
