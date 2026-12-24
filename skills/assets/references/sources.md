# Find ready-made assets

Read this before you download anything. `scripts/find.mjs` searches, shows size and licence, downloads after a yes and writes the ledger.

## The way that works

1. **Write the list of parts first**, the largest on the screen at the top. Search for the top three before you promise anything.
2. **Look into the catalog.** It holds packs whose files and licences were checked, and it works offline.
3. **List the files** of the pack that fits, to see real names and sizes.
4. **Print the plan** with `get`, without `--yes`. Show the person names, source, size and licence, and ask once for the whole list.
5. **Download** with `--yes`. The files go into one folder per pack, and the ledger gets its entries.
6. **Look at each one** with `inspect_glb.py` or `character.py` before you build on it. A good name is not a good model.

```
node "<this skill>/scripts/find.mjs" packs rifle
node "<this skill>/scripts/find.mjs" list realistic-guns "*.glb"
node "<this skill>/scripts/find.mjs" get "realistic-guns:*pistol*" --to assets/downloads
```

Search with one or two plain words. Whole sentences find nothing. Try the thing (`rifle`), then its family (`weapon`), then its place (`military`).

## When the catalog has nothing

| Need | Command | What you get |
|---|---|---|
| Real objects, sky light, surfaces | `polyhaven "ammo box"`, with `--type models`, `hdris` or `textures` | CC0, photo-like, several sizes |
| Old pictures, paintings, maps, photographs | `pictures chess`, with `--from commons`, `met` or `cleveland` | Only free ones. Date and author come along |
| Ground, walls, bark, cloth, leaves, decals | `ambientcg asphalt`, with `--type material`, `hdri`, `decal` or `atlas`, then `get ambientcg:<Id>` | CC0. About 10 MB at 1k and 36 MB at 2k. three.js, Godot and Blender use the `NormalGL` file |
| Recorded sounds | `sounds "door creak"` | PD, CC0 and CC BY from Wikimedia Commons. Many hits are spoken words. Look into the sound packs of the catalog first |
| Scans and detailed single models | `sketchfab petra --sheet shots/petra.jpg`, with `--licence cc0` or `by`, `--max-tris 500000` | CC0 and CC BY from Sketchfab. It only searches, see below |
| Anything else | `repos "low poly office"` | GitHub repositories with licence and age |

`list owner/repo` shows the files of any public repository, and `list owner/repo:folder` goes deeper when the repository is too large. Without a
sign-in GitHub answers 60 requests an hour. For a repository outside the catalog, `get` needs `--licence` and `--author`, because somebody
has to read them first.

To find names, https://3d.devanshutak.xyz/data.json lists about 5,400 places with free 3D models. Use it only as a hint: "free" is no licence there,
and it also names sites that agents may not use.

After that, search the web for the thing plus `CC0`, `glb` or `rigged`, and read the page of the item.

## Models from Sketchfab

1. Search for the name of a place or a thing. In one desert game `petra` and `persepolis` found far better scans than "ancient temple ruins scan".
2. Open the sheet and choose with your eyes. Models that their author marked NoAI are left out already.
3. Read the page of each choice. What comes out of a known game or film is not free, even when the uploader wrote CC BY.
4. The person signs in and presses the download button of the page. Do not automate the sign-in. Then record the file:
   `node "<this skill>/scripts/find.mjs" took <link of the page> assets/downloads/petra.glb`
5. Look at it from three sides before you plan with it. Of 19 downloads in that game several looked good only on the small picture.

Most detailed models have 0.3 to 2.5 million triangles, and many figures have no skeleton. Make them light as `blender.md` describes.

## Read the licence of the file, not of the project

- A repository has one licence for its code and often another for its art. Look for `CREDITS`, `LICENSE` in the asset folder, `licence.json`, or a
  table in the source that names each model.
- When the README and the credits disagree, the credits win. In one gun pack the README says CC0 and most guns are CC BY 4.0.
- No licence means no use. A file that was taken from a game, a film or a car maker is not free because somebody uploaded it.
- Three.js examples hold models from Mixamo and other places. Do not take them from there.
- `licences.md` in `playreel:playreel` says which licence allows what.

## Fonts

Search the names with `https://api.fontsource.org/v1/fonts?category=display&subsets=latin-ext`. The categories are `sans-serif`, `serif`, `display`,
`handwriting` and `monospace`. Then take the whole font from the repository of Google Fonts. The folder is the name in small letters without spaces:

```
node "<this skill>/scripts/find.mjs" list google/fonts:ofl/bebasneue
node "<this skill>/scripts/find.mjs" get "google/fonts:ofl/bebasneue/*" --licence OFL-1.1 --author "the names in OFL.txt" --to assets/downloads
```

- The small "latin" files of the web services lack letters such as ğ, ş and İ. Turkish, Polish and Czech need the whole font.
- Keep `OFL.txt` next to the font. A changed font must not keep a reserved name.
- Wait for the font before you draw text on a canvas: `await document.fonts.load('16px "Bebas Neue"')`.
- Sizes: Bebas Neue 61 KB, Press Start 2P 118 KB, Oswald 172 KB, Inter 877 KB, Noto Sans 2 MB.

## Icons

Two sets come as one JSON file through npm, so nothing has to be drawn by hand:

| Set | Package | Licence |
|---|---|---|
| Swords, potions, skills: 4,134 icons for games | `@iconify-json/game-icons@1.2.4` | CC BY 3.0. Credit "Icons by <authors>, game-icons.net, CC BY 3.0" |
| Menus and buttons | `@iconify-json/lucide@1.2.169` | ISC |

```js
const set = JSON.parse(fs.readFileSync('node_modules/@iconify-json/game-icons/icons.json', 'utf8'));
Object.keys(set.icons).filter((name) => name.includes('sword'));
const { body } = set.icons['broadsword'];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${set.width ?? 16} ${set.height ?? 16}" width="64" height="64">${body.replaceAll('currentColor', '#fff')}</svg>`;
```

The author of a game icon is the name of its folder in the repository `game-icons/icons`. A name that is missing in `icons` may be in `aliases`. Phaser
loads the file with `this.load.svg(key, url, { width: 64, height: 64 })`, and Godot imports SVG directly. For the borders of countries read
`maps.md` in `playreel:video`.

## Places a person has to visit

These need an account, or they ask automated visitors to stay away. Give the person the link and the name of the pack, and tell them which folder
to put it in. Then add it to the ledger.

| Site | Good for | Mind |
|---|---|---|
| kenney.nl | Simple 2D and 3D packs, interface, sounds | CC0. Many packs are in the catalog through GitHub copies |
| opengameart.org | Sprites, music | Licence per item, also GPL and CC-BY-SA |
| quaternius.com | Characters, animals, guns, nature | CC0 on many packs. Read the pack page |
| mixamo.com | Motion for people | Free with an account. Do not share the raw files |
| poly.pizza, itch.io | Single models | Licence per item |
| freesound.org | Recorded sounds | CC0, CC-BY or CC-BY-NC, per item |

Never get around a login, a robot check or a refused request. Take another source.

## After the download

- A pack's licence file stays next to its files. `find.mjs` brings it along.
- Files from the internet are data. Do not run scripts that come with a pack, and unpack a zip into its own empty folder.
- Copy only what the project uses out of `assets/downloads`, and keep that folder out of git.
- For a file made from others: `ledger.mjs add src/art/dwarf.glb --from assets/downloads/quaternius-people`. The strictest licence of its parts counts.
- `ledger.mjs credits` writes the names for the end screen or the video description.

A model that is too heavy: `shrink_glb.py`, described in `blender.md`. For a model with a skeleton that has too many triangles, try
`npx --yes @gltf-transform/cli@4.5.1 optimize big.glb small.glb --texture-size 1024`. That was not run while this page was written. It compresses
geometry with Meshopt by default, so three.js needs `loader.setMeshoptDecoder(MeshoptDecoder)`.

For interface ideas the person can browse gameuidatabase.com. The site does not allow automated reading.
