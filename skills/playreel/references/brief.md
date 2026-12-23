# From an idea to a plan

Read this when the person gives you a subject and not a design: "a video about the history of chess", "a game where developers fight AI
agents". The plan fits on one page. Show it and get a yes before you build.

## 1. One sentence

- **Game:** the player does *this* to get *that*, while *something* gets in the way.
- **Video:** after watching, the viewer knows or feels *this*.

If the sentence needs an "and also", cut the idea in half and keep the better part.

## 2. The form

For a game, find the verb in the subject and let it choose the form:

| The subject is about | Try |
|---|---|
| Fighting off many enemies | Arena survival, tower defence. For the balance read `waves.md` in `playreel:game` |
| Aiming and shooting | First-person range or shooter. Read `first-person.md` in `playreel:game` |
| Outwitting one opponent | Turn-based duel, boss fight |
| Moving well: driving, climbing, riding | Time trial with a ghost of the best run |
| Building or organising | Small management game with one resource that runs short |
| Finding out, remembering | Point and click, hidden object, quiz with stakes |
| Being afraid, being hunted | Stealth with sound and light as the rules |

Take the joke or the idea of the subject into the rules, not only into the pictures. When agents that write code are the enemy, let
them copy themselves, or let a fixed bug come back as two.

For a video, choose how it moves forward:

| The subject is | Build it as |
|---|---|
| History, a biography | A journey: five to seven turning points, one map or timeline that comes back |
| How something works | A question, a wrong guess, the mechanism, the answer |
| A comparison | Same picture twice, one difference at a time |
| A product | The problem, the moment it is solved, the proof |
| A story | Someone wants something, it gets worse, they choose, it ends |

## 3. The facts

For any real subject write `facts.md` before the script: the claim, a source, a second source for every date, number and "first". Then:

- Use museums, encyclopedias, papers and official pages. Open the page: a search summary is not a source.
- Where sources disagree, say "around" or "probably", on the screen as well.
- A quotation needs the original text and its place in it. Leave out the famous ones that nobody can trace.
- Everything on the screen must be in `facts.md`.
- Real people who are alive: no invented words, no face made by a generator.

## 4. The look

Choose the look by what you can fill it with. A plain look carried through is better than a rich one with gaps.

| Look | Works with |
|---|---|
| Flat shapes and type | Any subject. Nothing to download |
| Archive: old pictures, maps, paper | History, science, biography. Pictures from museums and Wikimedia Commons |
| Low poly 3D | Games with people and places. Ready-made characters share one style |
| Film-like 3D | One place, few people, strong light. A game: `cinematic.md` in `playreel:game`. A video: `blender-film.md` in `playreel:video` |
| Pixel art | Small 2D games. Ready-made sheets with animation |

## 5. The cast and the parts

List everything that will be seen or heard, the biggest on the screen first:

| Part | Seen for how long | Ready-made from | If that fails |
|---|---|---|---|
| Player character | Always | A rigged character with animations | Another character of the same pack |
| Enemy, three kinds | Always | The same pack, other colours and props | One body, three sizes |
| Desk, screen, chair | Often | A furniture pack | Boxes from a Blender script |

- People, animals and anything else that must move like a living thing: use ready-made ones. Read `references/characters.md` in `playreel:assets`.
- Things with a simple shape: make them, so that they fit.
- Take all characters from one maker. The eye forgives a simple style and not a mixed one.
- Find the three most important parts before you write the script. They decide what you can show.

## 6. The order

Start with the part you are least sure of: the character that has to walk, the rule that has to be fun, the picture you may not find. Build
one finished minute or one finished level, show it, and then make the rest like it.
