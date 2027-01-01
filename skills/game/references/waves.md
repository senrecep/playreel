# Waves, towers and money

Read this for tower defence, arena survival or any game that sends stronger and stronger groups. It finds a wall or a boring stretch before
anybody plays.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/{search,waves}.ts src/ && cp "$R"/tests/waves.ts tests/ && node tests/waves.ts
```

Put your waves and prices into `tests/waves.ts`, or better, import them there from `tuning.ts`.

## The number

- `pressure` = damage per second that a wave needs, divided by what the player can own by then.
- A wave needs the larger of two things: all its health over the time it is in range, or the toughest enemy over its own time in range.
- Armour as a share: real health = health / (1 - armour).
- Above 1 is a wall. Aim for 0.6 to 0.95, with a calmer wave after each hard one. These limits are starting values.
- `forecast()` spends all gold on one kind of tower before each wave and then adds what the dead enemies pay.

Health growth is very sensitive. Measured with 300 gold, towers for 100 gold with 20 damage per second, 8 + 1 enemies per wave from 40
health, and 10 percent more gold per enemy and wave:

| Health per wave | Result in 30 waves |
|---|---|
| x1.10, x1.12 | Too easy: pressure falls to 0.20 and 0.34 |
| x1.15 | 0.59 to 0.93, a good start |
| x1.18, x1.20, x1.25 | A wall at wave 20, 13 and 2 |

So change health and income together, and run it again after each change.

## What the forecast cannot see

It ignores placement, splash and slowing. `efficiency`, the share of damage that arrives, starts as a guess of 0.6. I compared it with a small
simulation, in which all towers stand in one good spot. There x1.18 won all 20 games, and x1.20 lost around wave 25. The guess was too
careful, and with the measured share of about 1.0 the forecast hit the first leak within one wave.

Measure `efficiency` as damage dealt / (damage per second x time in range), in a wave that leaks. In easy waves the enemies die early, and it
reads far too low (0.53 here).

The bot has the last word. Keep the wave in the state, and print where the games end. A bot that builds only one kind of tower must not win.

```ts
const lost = Map.groupBy(runs.filter((r) => r.phase === 'lost'), (r) => r.wave);
console.log(JSON.stringify(Object.fromEntries([...lost].map(([wave, games]) => [wave, games.length]))));
```

`{"24":1,"25":17,"26":2}` is a wall at 25. A healthy game spreads its losses.

## Design and traps

- Each enemy type asks a question: fast (range), armoured (big hits), swarm (splash), flying (ignores the maze), boss (one target).
- Show a new type alone, mix it one wave later, and show the next wave on screen.
- Selling gives back 50 to 80 percent (starting value). A leak costs a life and also the gold for that enemy.
- Move enemies with one number, `walked`, and `along(path, walked)`. Moving from point to point loses time in each corner at high speed.
- Aim at the enemy with the highest `walked`, not at the nearest one.
- If towers can block the way, run `distances()` from the goal first. Refuse the tower when the entry or a living enemy gets -1.
  All enemies then follow the same distances downhill, without a path search for each.
- Fast forward runs more steps per frame, never longer steps.
- Arena without towers: use the time an enemy needs to reach the player in place of the time in range.

## One against hundreds

Copy `swarm.ts` from the same two folders: the player only moves, the weapon fires by itself, and what the dead leave makes it stronger. Rules and a test, no page to play.

- **Ask the grid, not everybody.** `makeGrid()` sorts all into cells once a step, `near()` visits those in reach. The test holds both against asking all pairs. Pushing 4000 apart took 1 to 1.5 ms in Node, without the grid 43 to 50; 1000 took 0.3 to 0.7 and 3 to 18 (a busy machine).
- **Work out every push first, then move.** Otherwise the order of the list shapes the crowd.
- **Two bots set the numbers:** the one that runs wins 6 of 10 rounds of three minutes, the one that stands still none. A hand 300 ms late wins 7: this is about where to go, not about quick fingers.
- **It tips over.** `tougher` at 0.15 instead of 0.11 left 3 wins, at 0.2 none. Change one number of `SWARM` at a time.
- **What the web starter lacks for it:** `input.ts` knows only left and right, so up and down in `ACTIONS`, in `Input` and in `text.ts` are yours to add, and `stick.ts` for the thumb. The field is 2400 wide and the picture 960: `glide.ts` moves the camera both ways ("A camera that follows" in `phaser.md`), with the score fixed to the picture.
- Not tried on a screen. Draw the foes as instances, and read the warning about thousands of bodies in `steps.ts`.
