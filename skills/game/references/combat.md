# Fighting hand to hand

Read this for swords, fists, a duel, one big foe, or fights with several players. Guns and guards: `enemies.md`.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/{melee,warn}*.ts src/ && cp "$R"/tests/{melee,warn}*.ts tests/ && for t in melee warn melee-boss melee-rewind; do node tests/$t.ts; done
```

One step for all, in your `sim.ts`. `act` is a press and not a held key. A press up to 0.25 s too early is kept.

```ts
// s.fighters = [makeFighter('hero', 'us', 0, 0), makeFighter('thief', 'them', 4, 0)]
const [hero, thief] = s.fighters, wishes = { hero: { x, y, face, guard, act }, thief: think(thief, hero) }; // act: 'light', 'heavy', 'dodge' or ''
stepMelee(s.fighters, wishes, (e) => this.events.push(e));
for (const f of s.fighters) move(f, wishes[f.id], 3.5); // on open ground: your walls come after it
```

`think`: start from `makeBot` in `tests/melee-bot.ts`. The numbers are starting values that only bots have played.

## What beats what

| | Loses to |
|---|---|
| Light blow | Guard. It is too fast to be answered by sight |
| Guard | Heavy blow |
| Heavy blow | Light blow, dodge, or parry: a guard younger than 0.15 s |

- **Who hits must be free before who is hit.** With `stuns` 0.3 instead of 0.45, pressing only the light key won 94 percent against the good bot. Now it is 5.
- **Two equal fighters:** the list turned round gives the same fight, and the first wins 51 percent of 400. Give both sides the same weapons, or you measure the weapon.
- **Armour** rings (`how: 'armour'`). The third vain blow sends `hint` with the key of a line that says what to do.
- A weapon is two rows in `BLOWS`. In a group let two strike at a time, as the guards do.

## A warned area, and a big foe

`warn.ts`: `outline()` draws the area and `inside()` hurts, from the same data. `fairWarning(area, speed)` is the shortest warning that one can walk out of.

`melee-boss.ts` is an arena: three attacks, and a body that can be hurt only while it kneels. Each leg is a fighter of its own, so blows need no new rule. Of 60 fights the good bot won 60, a slow one with bad aim 20, and one who overlooks the signs none.

## The picture

Write down the second at which each clip touches. In each picture of a blow set `action.paused = true` and `action.time = landing(f.at, BLOWS[f.blow], contact, clip.duration)`, before your `mixer.update(dt)`.

`templates/parts/blow-clip.ts` lays a blow over walking legs. `carried(model, blow, 'Spine1')`, with the lowest bone that carries no leg, keeps the turn of the hips in the back: in a test skeleton the arm pointed 61 degrees beside the record without it.
Cut the walk with `part()` into `lower` and `upper` and fade only its `upper` out, because the mixer takes the mean of all clips that move a bone.

## Where a sound comes from

`templates/parts/place-sound.ts`: `createPlaces(context, effects)` with both from `sound.ts`, then `listen()` for each picture and `play(buffer, at, { hidden })`. In Chromium: 3.5 times as loud in the near ear, half at double the distance, duller from behind.

## Several players

The room runs the same rules in steps of 1/60 s, and `melee-rewind.ts` strikes where the striker saw the other, 0.25 s back at most. Guard and dodge count as they are now, not as he saw them.

```ts
put(inbox, id, message, time);    // as each comes in: false if it is no wish
const wishes = take(inbox, time); // from here on in each step: a press goes to one only
remember(past, time, fighters);
stepMelee(fighters, wishes, emit, rewound(past, time, (id) => delays[id])); // seconds, measured by the room
```

Who comes in gets a truce of 5 s, until he strikes: `makeFighter(..., { truce: ROOM.truce })`.

The page sends wishes and never "I hit him" or "I am down". Play against your room what `tests/melee-rewind.ts` plays: forty presses at once, a weapon he does not have, text and NaN, a walk longer than 1, a line ten seconds slow, a closed page with the guard up.
One cheat is yours to stop: who leaves and comes back must not get new health and a new truce. Keep his fighter for a while.
A room without messages sleeps, and its foes too, so a test bot must move.

## Not tried

People at the keys, a network, a real clip with these parts, Firefox and Safari. Left out: breath, combos, throws, walls in the rewind, bodies that push each other.
