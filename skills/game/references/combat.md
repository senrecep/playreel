# Fighting hand to hand

Read this for swords, fists, a duel, one big foe, or fights with several players. Guns and guards: `enemies.md`.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/{melee,warn}*.ts src/ && cp "$R"/tests/{melee,warn}*.ts tests/ && for t in melee warn melee-boss melee-rewind; do node tests/$t.ts; done
```

`stepMelee(fighters, wishes, emit)` is one step for all. `move()` walks them on open ground: your walls come after it. The numbers are starting values that only bots have played.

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

`melee-boss.ts` is an arena: three attacks, and a body that can be hurt only while it kneels. Each leg is a fighter of its own, so blows needed no new rule. Of 60 fights the good bot won 60, a slow one with bad aim 20, and one who overlooks the signs none.

## The picture

The rule knows no clip. Write down the second at which each clip touches, and show `landing(f.at, BLOWS[f.blow], contact, clip.duration)`: `action.time = ...; action.paused = true`, then `mixer.update(0)`.

`templates/parts/blow-clip.ts` lays a blow over walking legs. `carried(model, blow, 'Spine1')` keeps the turn of the hips in the back: in a test skeleton the arm pointed 61 degrees beside the record without it.
Cut the walk with `part()` into `lower` and `upper` and fade only its `upper` out, because the mixer takes the mean of all clips that move a bone.

## Where a sound comes from

`templates/parts/place-sound.ts`: `createPlaces(context, effects)`, then `listen()` for each picture and `play(buffer, at, { hidden })`. Measured in Chromium: 3.5 times as loud in the near ear, half at double the distance, duller from behind.

## Several players

The room runs the same `stepMelee` in steps of 1/60 s. `melee-rewind.ts` adds: `put()` checks a message, `take()` gives each press to one step, `remember()` and `rewound()` strike where the striker saw the other, 0.25 s back at most. Who comes in gets a truce of 5 s, until he strikes.

The page sends wishes and never "I hit him" or "I am down". Play against your room what `tests/melee-rewind.ts` plays: forty presses at once, a weapon he does not have, text and NaN, a walk longer than 1, a line of ten seconds, a closed page with the guard up.
A room that sleeps has sleeping foes, so a test bot must move.

## Not tried

People at the keys, a network, a real clip with these parts, Firefox and Safari. Left out: breath, combos, throws, walls in the rewind, bodies that push each other.
