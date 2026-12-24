# Weather and the hour of the day

Read this when the scene needs rain, snow, fog, night or another hour. The relations come from published tables and scenes in
Blender. They were not run in three.js here, so look at the result and adjust.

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

Use one `InstancedMesh` of quads in a box around the camera. The place of each drop is `(start + velocity * time) mod box`, so
nothing has to be created or removed. Begin with a few hundred streaks on a phone and a few thousand on a computer.
