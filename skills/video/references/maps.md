# Maps

Never draw a coastline from memory. Natural Earth is public domain, needs no credit, and one file is enough:

```
curl -fL -o countries.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_110m_admin_0_countries.geojson
```

It has 839 KB. For a close view of small countries take `ne_50m_admin_0_countries.geojson` (3.1 MB) from the same address. Save this script as
`map.mjs`. It needs no package. It writes the map into the page, so nothing loads during the render:

```js
// node map.mjs countries.geojson index.html : puts the map into the element with id="map"
import { readFileSync, writeFileSync } from 'node:fs';
const [data, page] = process.argv.slice(2), pick = ['TUR', 'FRA', 'NOR'], R = 1920 / (2 * Math.PI);
const xy = ([lon, lat]) => [960 + R * lon * Math.PI / 180, 690 - R * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];
const box = [Infinity, Infinity, -Infinity, -Infinity];
const paths = JSON.parse(readFileSync(data, 'utf8')).features.filter((f) => f.properties.ADM0_A3 !== 'ATA').map(({ properties: { ADM0_A3: id }, geometry: g }) => {
  const parts = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((rings) => rings.map((ring) => ring.map(xy)));
  if (pick.includes(id)) {   // only the largest part, or French Guiana pulls the frame across the Atlantic
    for (const [x, y] of parts.map((p) => p[0]).sort((a, b) => b.length - a.length)[0]) {
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    }
  }
  const d = parts.flat().map((ring) => `M${ring.map((p) => p.map((n) => n.toFixed(2))).join('L')}Z`).join('');
  return `<path id="${id}"${pick.includes(id) ? ' class="on"' : ''} d="${d}"/>`;
});
const w = Math.max(box[2] - box[0], (box[3] - box[1]) * 16 / 9) * 1.3;   // 16:9 around the picked countries, with air
const near = [(box[0] + box[2] - w) / 2, (box[1] + box[3] - w * 9 / 16) / 2, w, w * 9 / 16].map((n) => n.toFixed(1)).join(' ');
const svg = `<svg id="map" data-layout-ignore viewBox="0 0 1920 1080" data-near="${near}">${paths.join('')}</svg>`;
writeFileSync(page, readFileSync(page, 'utf8').replace(/<svg id="map"[^]*?<\/svg>/, () => svg));
console.log(near);
```

Put `<svg id="map"></svg>` as the first child of the scene, run the script, and add:

```css
#map { position: absolute; inset: 0; width: 100%; height: 100%; }
#map path { fill: #333a4f; stroke: #14161f; stroke-width: 2; vector-effect: non-scaling-stroke; }
```

```js
tl.to("#map", { attr: { viewBox: document.querySelector("#map").dataset.near }, duration: 2, ease: "power2.inOut" }, 3.9);
tl.to("#map .on", { fill: "#ffb938", duration: 0.4, stagger: 0.25 }, 5.4);
```

This starts with the world, moves to the picked countries and colours them one after the other, in the order of the file.

- Compare `ADM0_A3`, or `ISO_A2_EH`. The plain `ISO_A3` is `-99` for France and Norway.
- France includes French Guiana and Corsica, and Norway includes Svalbard. All parts get the colour, but only the largest sets the frame.
- For a city use `xy([lon, lat])`: longitude first. Draw the circle inside the same `<svg>`, or it stays behind when the map moves.
- This is Mercator. It keeps shapes right in a close view and makes the north far too large. Do not compare the size of countries on it.
- The borders show who controls the land, not every claim. For a disputed area ask the person which border to show, and for history say that
  the borders are of today.
- Put text over the map as HTML, not into the `<svg>`, or it grows with the zoom.
