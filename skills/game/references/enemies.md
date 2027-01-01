# Enemies that fight fair

Read this when enemies see, hide, aim or shoot. Blades, fists and a big foe: `combat.md`. Enemies that only chase the player need only
"Around walls" at the end.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/enemies.ts src/ && cp "$R"/tests/enemies.ts tests/ && node tests/enemies.ts
```

`stepGuards()` decides: patrol, alert, attack, search the last known place, patrol again. A sound leads to the search too. Your `sim.ts` moves the guards and does the damage.
`clear(from, to)` is yours too. It says whether a wall stands between the two. In 3D send one ray to the head and one to the chest.

```ts
stepGuards(s.guards, s.player, clear, (e) => {
  this.events.push(e);
  if (e.type !== 'shot' || e.miss) return;
  const g = s.guards.find((o) => o.id === e.id)!;
  s.player.hp -= damageAt(RIFLE, Math.hypot(g.x - s.player.x, g.y - s.player.y));
});
```

## Behaviour

The numbers are in `GUARD`, at the top of the file. They are starting values, and a person must judge the feel.

- Two distances: a guard sees at 10 m and gives up at 14 m. It also stays at least 0.4 s in each state. Measured with a player who steps in and
  out at the border for 20 s: 2 to 4 changes of state. With one distance it was 37.
- Look about 7 times a second, and start each guard at another seeded moment. Test distance first, then the cone, then the ray.
- Seeing fills `aware` from 0 to 1, and the guard attacks when it is full. Show it: the head turns, a sign fills, a sound plays.
- Handle death and stun in one place, before all states.

## Hearing

`stepGuards()` takes a fifth value, if you give one: how many metres the player is heard in this step, 0 for silence. Starting values: 14 running,
6 walking, 2 crouching. A shot is one step with a large number.

```ts
stepGuards(s.guards, s.player, clear, emit, NOISE[s.player.pace]);
```

- A wall between the two halves the range.
- A guard that hears turns to the sound and searches there, at `known`. It does not attack before it sees. While it searches it sees to all sides.
- Each sound starts the 4 s of the search anew. Then it goes back on patrol.
- Your `sim.ts` walks it to `known`.

There is one source of sound, the player, and no echo or way round a corner.

**Light and stance:** with `hear.ts` beside it, `giveAway(pace, light, lamp)` is the fifth value and also sets how far the guards see: 10 m in full light, 3.5 m in the dark, 60 percent of it in a crouch, 18 m with a lamp in the hand.
It changes `GUARD` for all, so it is for one player. `light` is yours: ask the lamps, not the picture.
Measured on 300 m at night past 14 posts: 1.3 meetings in a crouch, 2.2 walking, 6.5 walking with a lamp. `tests/hear.ts` also prints the seconds between two meetings. Put your own places in.

## A table, a tree or a plan

An `if` for each case works for three states. With ten nobody knows any more which one wins. There are three ways out, and nearly every game needs only the first:

- **A table of states:** `RULES` in `enemies.ts`. Each line is one reason to change: from, to, when. The first line that fits wins, so what matters most stands on top.
  A guard who flees is one word in `MODES` and two lines, and no other line changes:

  ```ts
  ['any', 'flee', (g) => g.hp < 30],
  ['flee', 'patrol', (g) => g.hp >= 30],
  ```

  `tests/enemies.ts` fails when a state has no way in or no line of its own that leads away (`any` does not count). It reads the table and not the conditions: whether one ever holds, only play shows. What the body does stands in a second table in your game, `const ACTS: Record<Guard['mode'], (g: Guard) => void>`, and the compiler names the state that you forgot.
- **A behaviour tree** pays when many kinds of enemy share long plans. Halo 2 had about 50 behaviours, some of them used by many kinds ([Isla, 2005](https://www.gamedeveloper.com/programming/gdc-2005-proceeding-handling-complexity-in-the-i-halo-2-i-ai)).
- **GOAP,** goal-oriented action planning: the enemy looks for a chain of actions that reaches its goal. F.E.A.R. took the reasons to change out of its state machine, because all behaviours together had become too much to manage by hand ([Orkin, 2006](https://pages.cs.wisc.edu/~dyer/cs540/handouts/gdc2006_orkin_jeff_fear.pdf)).
  The more an enemy plans, the harder it is to foresee, for the player and for the bot.

Tree and plan are not in the templates and were not tried. First give the table more lines, and each kind of enemy its own numbers.

## Fair

- From sight to the first shot: 0.65 to 0.73 s in 100 seeded games. That is 0.4 s to be sure, 0.25 s to aim, and up to 0.15 s until the next look.
- The first two shots of each attack miss on purpose (`miss`). Draw them close to the player, so that they warn.
- Two guards attack at the same time. The others move or take cover.
- Play a sound and a pose at the `aim` event. An attack without a sign before it feels like a bug.

## Weapons

- Time to kill = (ceil(health / damage) - 1) / shots per second. The first shot costs no time. `tests/enemies.ts` prints the table.
- Look for the steps of `ceil` before you "add 10 percent". At 100 health, 33 to 34 damage saves a shot, and 34 to 49 changes nothing.
- Starting values: 0.2 to 0.5 s in a hard realistic game, 0.8 s and more in an arena. Head shots x2 to x4.
- `damageAt()` lowers the damage with distance: full up to 20 to 30 m, and 50 to 70 percent from 50 to 60 m on (starting values).
- Use `fire()` for the player's gun too. The usual `cooldown = 1 / rate` rounds to whole steps. Over 10 s, 11 shots per second gave 100 shots.
  With `fire()` it was 111, first shot included.
- Spread in a circle needs the root, or half of all shots land in the inner quarter of the area:

```ts
const r = spread * Math.sqrt(random()), angle = 2 * Math.PI * random();
```

- Third person: cast from the camera to find the aim point, then from the muzzle to that point. Otherwise shots pass through the wall beside
  the player. This one is not in the template and was not run.

## Check

`tests/enemies.ts` fails when a guard flickers, hears a walker through a wall, shoots too early, sees behind its back, or when more than two attack. It also counts the shots in
10 s. Run it after each change in `GUARD`, and then let the bot play whole fights.

## Around walls

On one flat floor no package is needed. Copy `search.ts` from `templates/rules/src`. `distances()` counts the steps from the player to every cell of
the grid, and one such map serves all enemies:

```ts
if (cell(player) !== this.goal) { this.goal = cell(player); this.far = distances(WIDTH, OPEN, this.goal); }
const i = cell(guard);
const next = [i - 1, i + 1, i - WIDTH, i + WIDTH].find((to) => this.far[to] === this.far[i] - 1);
const target = straight(guard, player) || next === undefined ? player : middle(next);
```

- `cell()`, `middle()` and `straight()` are yours. `straight()` must test the width of the body and not a thin line, or enemies stick at corners.
- After each step push every body out of the walls, sides before corners.
- Test every pair of start and target cells: the enemy arrives, and it never stands in a wall. In a yard of 15x13 cells that was 14,042 pairs. Let
  the enemies walk straight once, and the test must fail.
- Ramps, stairs and several floors need `recast-navigation`, in `tool-list.md` of `playreel:playreel`.
