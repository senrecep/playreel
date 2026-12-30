# Where the ball will land

Read this for basketball, golf, tennis or anything that is thrown, when the player or a computer player has to know where it comes down.

```bash
R="<this skill>/templates/rules"
cp "$R"/src/ball.ts src/ && cp "$R"/tests/ball.ts tests/ && node tests/ball.ts
```

Rules and a test, without a page to play. `step(ball, walls)` moves the ball by 1/60 s and returns the place where it touched the floor. `whereItLands(ball, walls)` runs a copy with the same step and gives `path`, `land` and `steps`. Metres, y up. The place of a ball is its centre: on the floor it stands at y = `radius`, and one that starts lower lands at once.

- **One step for both:** the game moves the real ball with `step`. A second formula for the aiming line is wrong at the first bounce.
- **Aiming:** give `whereItLands` the ball with the speed that it would get, and draw `path` as dots and `land` as a ring on the floor.
- **A computer player** tries many speeds and takes the one that lands nearest to its goal. Add seeded noise, or it never misses.
- **How much to show** is a setting of the difficulty: the whole path, its first third, or nothing.
- **Sizes:** `BALL` holds radius, air, bounce and the rest, as starting values. Hand another set to both functions for each kind of ball.

## What it leaves out

- What comes after the first touch. `path` and `land` end there, so for golf they do not show the bounces and the roll. For that, run `step` on a copy until it is slow enough.
- Spin. A ball with spin curves, and then `step` needs it, so that the line shows it too.
- A floor with slopes, and walls with ends or a top: a net or a backboard is your own test in `step`.
- A physics package. If it moves the ball, this line does not match: run a copy of its world instead.
- Scoring and the rules of a sport.
