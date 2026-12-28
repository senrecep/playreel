# Weather and the hour of the day

Read this when the scene needs rain, snow, fog, night or another hour. The relations come from published tables and scenes in
Blender. Rain, wet ground, the evening and the night ran in three.js on the pages named here. Fog by its distance, snow and lightning were not checked there, so look at the result and adjust.

## The hour

Set the sun height, its colour and how strong the sky is compared to the sun. All three change together. A sunset that keeps the
sky light of noon looks like noon with an orange lamp.

| Hour | Sun height | Sun colour, linear RGB | Sky light for sun light 1 |
|---|---|---|---|
| Noon | 60° | 1.00 0.86 0.68 | 0.12 |
| Afternoon | 35° | 1.00 0.83 0.61 | 0.16 |
| Morning | 20° | 1.00 0.78 0.49 | 0.26 |
| Golden hour | 6° | 1.00 0.55 0.16 | About 1 |
| Sunset | 1° | 1.00 0.22 0.00 | About 17 |
| Blue hour | -4° | No sun | Sky only |
| Night | Below -12° | A weak, cool moon | Lamps do the work |

All of it in one running evening, from golden hour to stars: `evening.md`.

Choose the light before the colours of dust, sand and smoke. What was tuned in another light has to be tuned again.

In `look.ts` these are `sunElevation`, `sunColor`, `sunIntensity` and `skyLight`.

Lamps in kelvin: candle 1850, old street lamp 2000 to 2200, bulb 2700, new street lamp 4000 to 4500, overcast sky 6500 to 7500.

## Fog

Choose how far one can see, in metres: light haze 1000, a foggy street 250, dense fog 35. For `FogExp2` and
`densityFogFactor` the density is 1.978 divided by that distance, so 0.0079 for 250 m. For plain exponential fog it is 3.912
divided by the distance.

## Rain

- Drops fall at 4, 6.5 and 9 m/s for sizes of 1, 2 and 5 mm. A streak is the speed times the exposure: 7 m/s at 1/48 s is 15 cm.
- The angle is `atan(wind / fall speed)`. Wind of 2 to 5 m/s slants the rain, and more than 10 is a storm.
- Rain shows against the light. Put a lamp or a bright sky behind it, or it cannot be seen.
- Splashes are 2 to 4 cm wide and last 50 to 100 ms.
- Wet asphalt, concrete, brick, wood and cloth get 20 to 50 percent darker. Metal, glass, plastic and car paint do not.
- A puddle has roughness 0.02 to 0.05 and a flat normal. Lift it at least 2 mm above the ground, or it flickers.

## Snow, embers and lightning

- Snow falls at 0.5 to 1.5 m/s and sways. Snow on the ground lies only on faces that look up, colour 0.8 to 0.9, roughness 0.5 to 0.7.
- Embers glow, rise and sway. They need bloom and a dark background.
- Real lightning flashes three or four times, 40 to 60 ms apart. That is unsafe for people with photosensitive epilepsy. Use one
  soft flash by default, and stay under three flashes per second in every setting.

## Drawing it

Rain is ready: copy `templates/parts/rain.ts` into `src/`. It uses the numbers above.

```ts
const rain = createRain(scene, { size: 12, wind: { x: 2.5, z: 0 }, stop: (x, z) => (inHouse(x, z) ? 3 : 0) }); // inHouse is yours, 3 is the height of its roof
rain.update(camera, harness.clock, 0.6);   // each frame, after the camera is placed. 0 is dry, 1 a downpour
```

- **`stop` is the roof.** It returns the height where rain ends: the ground, or the roof above it. No streak and no splash was found under a test roof. It is called for
  every drop in every frame, so it must be quick. A height made of noise took the processor about 15 ms for 5,000 drops. Read the height from a table instead.
- **How many.** `most` is 3000 streaks and 600 splashes in a box of 12 m. The table counts the streaks:

  | Streaks | Processor, `update()` alone | Graphics card | Pixels changed |
  |---|---|---|---|
  | 1,000 | 0.13 ms | not measurable | 0.3 % |
  | 5,000 | 0.5 ms | 0.1 ms or less | 1.7 % |

  Measured in the scene of `techniques.md`. `update()` was timed in Node with flat ground. On a phone begin with a few hundred.
- **A camera far above** needs a larger `size`, 26 for the plain 3D view. The larger box spreads the same drops thinner, here about ten times, so raise `most` with it.
  In pictures of that view at amount 0.6, `most: 3000` looked like scattered dashes and `most: 20000` like rain, by eye. With 20000 `update()` took 3 to 4 ms in the browser. The splashes are too small to see from there.
- **Night:** give a darker `color`, such as 0x8a94a6, or the streaks glow. By day they show in front of walls and hardly in front of the sky.
- **Streaks that break into dots:** `soft-rain.ts` draws the same drops as soft bands, never thinner than 1.6 pixels, and leans them against a fast camera. It needs `WebGPURenderer` and a scene of its own: `parts.md`.
- **At the end of a level** call `rain.dispose()`. Taking only the meshes out of the scene keeps their memory.
- The setting "Shake and flashes" halves streaks and splashes when it is off.
- The wind stays the same from start to end. Rain does not make the ground wet: darken it as above, and let it mirror with "Two that come with rain" in `techniques.md`.

It ran in the plain 3D view and with `WebGPURenderer`, by day and by night. On WebGL 2 one picture by day was compared: 0.01 % differed.

For snow and embers use the same idea: one `InstancedMesh` in a box around the camera. The place of each flake is `(start + velocity * time) mod box`, so
nothing has to be created or removed.
