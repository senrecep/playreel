# An evening that runs, from golden hour to stars

The mountain lake of `landscape.md`, and the sun goes down over it in one unbroken shot: gold, red, blue hour, then stars, a moon and a lit window. Read this for any scene whose
light must change while one looks. For one fixed hour the table in `weather.md` is enough. Set up the lake as in `landscape.md`, then add to the address:

`?hour=20.3` shows one hour. `?hour=19.4-21&seconds=90` runs from golden hour to night in one shot. The sun touches the horizon at 20.0. Without `?hour=` nothing of it runs, and the lake looks as it did before. The rules know nothing of the hour. It follows the clock of the game, so a pause stops the sun too.

`ROWS` in `hour.ts` has one row for each of seven heights of the sun, from 9° to -13°. A row holds everything: light, sky, exposure, haze, mist, water, stars, window. What lies between is mixed. **Change a row, never one value in the code**: a sunset with
the exposure of noon is black. The first row is the light in `LOOK`, so change both together. Switches: `dusk`, `clouds`, `stars`, `moon`, `grade`.

## The parts

The rule in `techniques.md` says how to switch, count and judge. The shares are from the road, and from the water in front of the hut. **ms:** each part was switched off and on by turns, four times, and none gave back a time that could be told from 0.

| Technique, switch | Without it | Usual failure | It works when | ms | % road, water |
|---|---|---|---|---|---|
| **Sky after the sun** `dusk` | The sky is black behind red clouds, and the land goes dark with it | A grey sky, or a pink one: glow added to blue. Take the blue away first | Red, gold and pale blue lie above each other where the sun went, and a rose band opposite | 0 | 100, 95 at 20.05 |
| **Clouds at sunset** `clouds` | An empty gradient | They stay white | They glow from below when the ground is already dark | 0 | 54, 17 at 20.05 |
| **Stars, moon** `stars`, `moon` | A blank blue wall over the mountains | Dots that flicker, and stars in front of a bright sky | They come one by one, and the crescent is lit from where the sun is | 0 | under 0.2 at 20.9: points are few pixels |
| **Night colours** `grade` | Grass as green as by day, under a night sky | A grey night | Dark things are blue, and the lamp keeps its orange | 0 | 24, 33 at 20.9 |
| **Emissive bloom** `windows,bloom` | Nobody is at home | White holes | The brightest thing in the picture, and grass and water have their light | 0 | 1.3, 7 at 20.9 |

**Cost.** The last hour (21.1) takes 9.2 ms, before the brighter night 9.0. The rest of this paragraph is from an earlier round. Time of the graphics card at 2560x1440 on an RTX 4060 with WebGPU, with a camera that moves: 8.3 ms without an hour, 8.7 with one that stands still, 8.7 with one that runs. So the evening costs 0.4 ms, and that the sun moves costs nothing on the card: both shadow maps near you are
drawn for every picture anyway, because the camera moves. All shadows together are 1.3 ms. The processor pays for the map of the mountains: 64 ms for a whole one, in parts of 1.2 ms (one in twenty took more than 5.5, on a busy machine).
At 90 seconds for the evening a new one is due every 1.7 seconds. WebGL 2 differed in 0.1 % of the pixels at 20.05 and at 20.9. Its time with an hour was not measured, and no phone was.

## What went wrong here, and why

- **A lamp in the water that went out within a second.** The glare of the sun was a round disc, and the ridge cut it off at once. In the evening it is now a road of sparks, as for the moon but wider, and it grows weaker while the sun still has 30 m of ridge left (`road`, `setting` in `world.ts`). So with `?hour=` the water differs from the lake without it.
- **A flash when the moon takes over.** There is one light with one shadow, first the sun and then the moon. It changes at -2.5°, where it gives no light. But `SkyMesh` follows the same direction, and painted a day around the moon. Its sky must be gone before.
  The columns in the mist and the glint on the water need a 0 there too: `beam`, `glint`.
- **The shadow of the mountains moves in steps.** It is a map made by the processor. Now there are two, and the picture goes slowly from one to the next while the next but one is made, 16 lines per picture.
- **Black trees at night.** A stronger moon made the grass white and left the trees black. More light from the sky cured both.
- **Mountains brighter than the sky.** At night the sky just above them must be the brighter one: `rim`.
- **A night too dark to steer in.** Beside the hut it looked right, and 1000 m further nobody saw the road. Look at the darkest place of the way, not at the best one. The last two rows now have more than three times the moon, a quarter more exposure, and `edge`: light along the outline of the rider, as a film puts a lamp behind an actor. It stays blue, because all that was added is blue.
- **Stars like snow.** The brightest were 6 to 8 pixels wide. A brighter star may be a little larger, not three times.
- **Film grain hid the stars.** It only adds light, so its strength falls with the hour.

## Limits

Hours end at 19.37 and 21.1: before that `LOOK` is right, and after it the moon goes behind the wall. There is no morning. A real crescent gives far less light. "Start again" in the menu begins the evening anew. A restart with Space goes on with the hour. While an hour is set, the sliders for light do nothing. The car of `offroad.md` is made for one light: its haze (`air.ts`), its panes and the sky it mirrors stay as by day, and at sunset the far shore turns green.

For another scene take `hour.ts` with it: `evening` needs a `SkyMesh`, a `SunLight` and a noise picture, `live(key, plain)` gives a material its number for the hour, and `lens.grade` in `look.ts` takes the night colours. Then give `ROWS` your own first row.
