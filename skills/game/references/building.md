# Building and workshops

Read this for a base, a tower of parts, a settlement: the player puts pieces on a grid, workshops turn goods into others, and what loses its support falls.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/building.ts src/ && cp "$R"/tests/building.ts tests/ && node tests/building.ts
```

Rules and a test, no page to play. Put your pieces into `KINDS`, with your goods in `Good`, and the ground into `SITE`. A game from the side has a `depth` of 1.

| Call | Gives |
|---|---|
| `refused(town, kind, x, y, z)` | Why not: outside (half a cell too, so round the finger first), taken, nothing holds it, too dear. The shadow under the finger and `place()` both ask it, so the picture promises nothing that the rule refuses |
| `strike(town, x, y, z)` | Takes one piece away and returns what falls with it. For the rules it is gone at once, the view lets it drop |
| `work(town, dt)` | One step of all workshops, from one store. The oldest takes first |
| `bottleneck(town, 'tool')` | The workshop of which there are too few. Empty `town.spent`, let a minute pass, then ask |

- **Support** counts cells to the side from whatever stands on the ground. Upwards costs nothing, and each piece says with `hangs` how far out it may be. Weight is not counted: a tower on one pillar stands.
- **Who makes it is rarely the cause.** In 40 random towns one more smith was the best choice in 13. `bottleneck()` was right in all 40, checked by building one more of each and counting.
- **Put goods aside,** `town.saved`. The workshops ate what the bot was saving for: 200 tools took it 890 s, with goods put aside 420. Building all four kinds by turns took 490.
- **A start that ends at once.** The bot first spent its last planks on a smith and could never build again. Give a way out: a workshop that costs nothing, or goods to find.

Carrying takes no time here, and there are no workers. Not tried: a picture, a finger that drags, thousands of pieces. `held()` looks at all of them for each question. `bottleneck()` knows one workshop for each good: with two that make the same it sees only the first in `KINDS`.
