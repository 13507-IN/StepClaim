// From frontend: node scripts/build-landing-map.mjs <osm-map.json>
// Source: https://api.openstreetmap.org/api/0.6/map.json?bbox=77.213,28.587,77.227,28.6
// Map and route data © OpenStreetMap contributors, ODbL 1.0.
// Generate both assets together. No location permission, external tiles or H3 bundle at runtime.
import { readFileSync, writeFileSync } from 'node:fs';
import { cellToBoundary, latLngToCell, polygonToCells } from 'h3-js';

const { elements } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const nodes = new Map(elements.filter(e => e.type === 'node').map(n => [n.id, n]));
const ways = elements.filter(e => e.type === 'way');
const viewBox = '122 -116 1152 1152';

// Local coordinates in metres, with north at the top.
const project = ([lat, lon]) => [700 + (lon - 77.22) * 97700, 700 - (lat - 28.5915) * 111300].map(Math.round);
const unproject = ([x, y]) => [28.5915 - (y - 700) / 111300, 77.22 + (x - 700) / 97700];
const point = id => {
  const { lat, lon } = nodes.get(id);
  return project([lat, lon]);
};

const paths = (filter, style) => {
  const data = ways.filter(w => filter(w.tags ?? {}, w.id))
    .map(w => 'M' + w.nodes.map(point).join('L')).join('');
  return '<path ' + style + ' d="' + data + '"/>';
};
const label = (text, x, y, angle = 0, size = 21, color = '#687479') =>
  '<text transform="translate(' + x + ' ' + y + ') rotate(' + angle + ')" font-size="' + size +
  '" fill="' + color + '">' + text + '</text>';

const main = t => ['secondary', 'secondary_link', 'tertiary'].includes(t.highway);
const street = t => ['residential', 'unclassified', 'living_street'].includes(t.highway);
const trail = t => ['path', 'footway', 'steps'].includes(t.highway);
const map = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + viewBox + '" stroke-linejoin="round" stroke-linecap="round">',
  '<title>Lodhi Gardens, New Delhi</title>',
  '<metadata>© OpenStreetMap contributors, https://www.openstreetmap.org/copyright</metadata>',
  '<rect x="122" y="-116" width="1152" height="1152" fill="#f2f1ed"/>',
  paths(t => t.leisure === 'park', 'fill="#d4e9cc"'),
  paths(t => ['pitch','garden'].includes(t.leisure) || t.landuse === 'grass', 'fill="#bfdeb6"'),
  paths(t => t.building, 'fill="#dfdfda" stroke="#d9d9d4" stroke-width="1"'),
  paths((t, id) => t.natural === 'water' || id === 163779656, 'fill="#96d3ed"'),
  paths((t, id) => id === 1301985135, 'fill="#bfdcb7"'),
  '<g fill="none">',
  paths(t => t.highway === 'service', 'stroke="#fff" stroke-width="6"'),
  paths(street, 'stroke="#dcdedc" stroke-width="17"'),
  paths(street, 'stroke="white" stroke-width="14"'),
  paths(main, 'stroke="#dcdedc" stroke-width="17"'),
  paths(main, 'stroke="#fffdf8" stroke-width="14"'),
  paths(trail, 'stroke="#fcfff6" stroke-width="6"'),
  '</g>',
  '<g text-anchor="middle" font-family="Arial, sans-serif" font-weight="600" stroke="#ffffff" stroke-opacity=".85" stroke-width="4" paint-order="stroke">',
  label('Amrita Shergil Marg', 431, 450, -50),
  label('Prithviraj Road', 310, 299, -50),
  label('Max Mueller Marg', 1043, 389, 87),
  label('Lodhi Road', 820, 840, -6, 23),
  label('Jor Bagh', 536, 965, 0, 26, '#778087'),
  label('Lodhi Estate', 1165, 262, 0, 24, '#778087'),
  label('Lodhi Gardens', 784, 335, 0, 32, '#3d704f'),
  '</g></svg>',
];
writeFileSync('public/images/lodhi-gardens.svg', map.join('\n') + '\n');

// Connected footways around the park, including Athpula Bridge. Each entry is
// [OSM way, first node index, last node index]. Fail if a revised way breaks the loop.
const legs = [
  [275289701, 2, 7], [1119916544, 0, 12], [275400493, 1, 0], [275290015, 0, 2],
  [275400778, 0, 1], [275400780, 0, 9], [275290016, 0, 3], [644732083, 7, 13],
  [1531825674, 3, 8], [738895053, 0, 1], [738895056, 0, 3], [275402766, 3, 1],
  [644732087, 0, 1], [1119916545, 0, 3],
];
const route = [];
for (const [id, start, end] of legs) {
  const way = ways.find(w => w.id === id);
  const leg = way.nodes.slice(Math.min(start, end), Math.max(start, end) + 1);
  if (start > end) leg.reverse();
  if (route.length && route.pop() !== leg[0]) throw new Error('Disconnected way ' + id);
  route.push(...leg);
}
if (route.at(-1) !== route[0]) throw new Error('Route must close');

// Round the bends within a few metres of each mapped corner. Use the exact
// same sampled line for the moving dot, the distance and H3 entry times.
const points = route.slice(0, -1).map(point);
const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const inset = (p, next) => mix(p, next, Math.min(.4, 12 / distance(p, next)));
const track = points.flatMap((p, i) => {
  const a = inset(p, points.at(i - 1));
  const b = inset(p, points[(i + 1) % points.length]);
  return [0, .25, .5, .75, 1].map(t =>
    mix(mix(a, p, t), mix(p, b, t), t).map(n => +n.toFixed(1)));
});
track.push(track[0]);

const entered = new Map();
let metres = 0;
for (let i = 1; i < track.length; i++) {
  const a = track[i - 1], b = track[i];
  const length = distance(a, b);
  for (let step = 0; step < length; step++) {
    const id = latLngToCell(...unproject(mix(a, b, step / length)), 10);
    if (!entered.has(id)) entered.set(id, Math.round(metres + step));
  }
  metres += length;
}
const enclosed = polygonToCells(track.map(unproject), 10).filter(id => !entered.has(id));
const boundary = id => cellToBoundary(id).map(project).join(' ');
const replay = {
  viewBox, metres: Math.round(metres), track: track.join(' '),
  crossings: [...entered].map(([id, at]) => ({ at, points: boundary(id) })),
  interior: enclosed.map(boundary),
};
writeFileSync('src/components/landing/lodhi-loop.json', JSON.stringify(replay, null, 2) + '\n');
