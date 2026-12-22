// Generates start → finish line drawings for exercises into public/exercises/.
// Usage: node scripts/exercise-figures.mjs public/exercises
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
mkdirSync(out, { recursive: true });

const INK = '#18181b';
const ACC = '#ea580c';
const GREY = '#a1a1aa';

const head = (x, y, r = 10) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}" stroke="none"/>`;
const pl = (pts) => `<polyline points="${pts}"/>`;
const ball = (x, y, r = 10) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${ACC}" stroke="none"/>`;
const db = (x1, x2, y) => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${ACC}" stroke-width="8"/>`;
const arrow = (d) => `<path d="${d}" stroke="${ACC}" stroke-width="3" stroke-dasharray="6 5" fill="none" marker-end="url(#a)"/>`;
const cable = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ACC}" stroke-width="2.5"/><circle cx="${x2}" cy="${y2}" r="4" fill="${ACC}" stroke="none"/>`;
const stack = (x) => `<rect x="${x}" y="20" width="10" height="130" rx="3" fill="${GREY}" stroke="none"/>`;
const ground = `<line x1="10" y1="151" x2="150" y2="151" stroke="#d4d4d8" stroke-width="3"/>`;
const bar = `<line x1="20" y1="22" x2="140" y2="22" stroke="#71717a" stroke-width="6"/>`;

function svg(title, [a, b]) {
  const panel = (p, dx, n) => `
  <g transform="translate(${dx},0)">
    <g stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none">${p.body}</g>
    <text x="80" y="178" text-anchor="middle">${n} · ${p.label}</text>
  </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 190" role="img" aria-label="${title}: ${a.label}, then ${b.label}">
  <title>${title}</title>
  <defs><marker id="a" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${ACC}"/></marker></defs>
  <rect width="340" height="190" rx="16" fill="#f4f4f5"/>
  <line x1="170" y1="16" x2="170" y2="160" stroke="#d4d4d8" stroke-width="2" stroke-dasharray="4 4"/>
  <g font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="600" fill="#3f3f46">${panel(a, 5, 1)}${panel(b, 175, 2)}
  </g>
</svg>
`;
}

const figures = {
  'med-ball-rotational-throw': ['Medicine ball rotational wall throw', [
    { label: 'Ball low by back hip', body: `${ground}<rect x="146" y="20" width="8" height="131" fill="${GREY}" stroke="none"/>
      ${head(78, 34)}${pl('78,46 80,96')}${pl('80,96 66,122 60,150')}${pl('80,96 94,122 102,150')}
      ${pl('78,56 62,78 50,98')}${pl('78,56 66,82 54,100')}${ball(46, 104)}
      ${arrow('M40,82 Q66,52 104,66')}` },
    { label: 'Turn, throw at wall', body: `${ground}<rect x="146" y="20" width="8" height="131" fill="${GREY}" stroke="none"/>
      ${head(80, 34)}${pl('80,46 84,96')}${pl('84,96 70,122 62,150')}${pl('84,96 98,122 108,148')}
      ${pl('80,56 102,62 120,64')}${pl('80,56 100,68 118,70')}${ball(134, 62)}
      ${arrow('M100,40 L128,48')}` },
  ]],
  'med-ball-slam': ['Kneeling-to-standing medicine ball slam', [
    { label: 'Kneel tall, slam', body: `${ground}
      ${head(70, 52)}${pl('70,64 74,108')}${pl('74,108 78,146 46,148')}
      ${pl('70,72 66,46 70,26')}${pl('70,72 78,46 76,26')}${ball(73, 15)}
      ${arrow('M92,22 Q124,52 120,128')}<ellipse cx="120" cy="146" rx="12" ry="4" fill="${ACC}" opacity=".35" stroke="none"/>` },
    { label: 'Stand on toes, slam', body: `${ground}
      ${head(78, 46, 9)}${pl('78,58 78,102')}${pl('78,102 74,128 74,144 80,150')}${pl('78,102 86,128 86,144 92,150')}
      ${pl('78,60 68,40 74,24')}${pl('78,60 88,40 82,24')}${ball(78, 13)}
      ${arrow('M98,22 Q130,52 126,128')}<ellipse cx="126" cy="146" rx="12" ry="4" fill="${ACC}" opacity=".35" stroke="none"/>` },
  ]],
  'db-push-press': ['Dumbbell push press', [
    { label: 'Dip hips and knees', body: `${ground}
      ${head(80, 40)}${pl('80,52 80,98')}${pl('80,98 66,120 72,150')}${pl('80,98 94,120 88,150')}
      ${pl('80,60 62,72 64,54')}${pl('80,60 98,72 96,54')}${db(54, 74, 52)}${db(86, 106, 52)}
      ${arrow('M126,84 L126,112')}` },
    { label: 'Drive up, press', body: `${ground}
      ${head(80, 42)}${pl('80,54 80,100')}${pl('80,100 72,150')}${pl('80,100 88,150')}
      ${pl('80,60 70,36 68,16')}${pl('80,60 90,36 92,16')}${db(58, 78, 14)}${db(82, 102, 14)}
      ${arrow('M128,118 L128,62')}` },
  ]],
  'pull-up': ['Pull-up', [
    { label: 'Full hang', body: `${bar}
      ${pl('64,24 70,60')}${pl('96,24 90,60')}${head(80, 52)}${pl('80,64 80,108')}${pl('80,108 76,150')}${pl('80,108 84,150')}` },
    { label: 'Chin over the bar', body: `${bar}
      ${head(80, 8)}${pl('60,24 52,50 70,38')}${pl('100,24 108,50 90,38')}${pl('80,22 80,80')}${pl('80,80 77,124')}${pl('80,80 83,124')}
      ${arrow('M134,118 L134,62')}` },
  ]],
  'negative-pull-up': ['Negative (eccentric) pull-up', [
    { label: 'Start at the top', body: `${bar}<rect x="58" y="132" width="44" height="18" rx="3" fill="${GREY}" stroke="none"/>
      ${head(80, 8)}${pl('60,24 52,50 70,38')}${pl('100,24 108,50 90,38')}${pl('80,22 80,80')}${pl('80,80 77,124')}${pl('80,80 83,124')}` },
    { label: 'Lower slowly, 3–5 s', body: `${bar}
      ${pl('62,24 54,60 70,54')}${pl('98,24 106,60 90,54')}${head(80, 42)}${pl('80,54 80,102')}${pl('80,102 77,146')}${pl('80,102 83,146')}
      ${arrow('M134,56 L134,124')}<text x="134" y="46" text-anchor="middle" stroke="none" fill="${ACC}" font-size="12">3–5 s</text>` },
  ]],
  'low-cable-crossover': ['Low cable crossover fly', [
    { label: 'Opposite handles, crossed', body: `${stack(4)}${stack(146)}${ground}
      ${cable(14, 140, 70, 104)}${cable(146, 140, 90, 104)}
      ${head(80, 36)}${pl('80,48 80,98')}${pl('80,98 70,150')}${pl('80,98 90,150')}
      ${pl('90,56 86,82 70,104')}${pl('70,56 74,82 90,104')}` },
    { label: 'Sweep up and out', body: `${stack(4)}${stack(146)}${ground}
      ${cable(14, 140, 130, 60)}${cable(146, 140, 30, 60)}
      ${head(80, 36)}${pl('80,48 80,98')}${pl('80,98 70,150')}${pl('80,98 90,150')}
      ${pl('90,56 110,60 130,60')}${pl('70,56 50,60 30,60')}` },
  ]],
  'cable-woodchop': ['Cable woodchop, low to high', [
    { label: 'Hips back, hands low', body: `${stack(4)}${ground}
      ${cable(14, 140, 48, 120)}
      ${head(62, 58)}${pl('70,70 86,100')}${pl('86,100 74,124 70,150')}${pl('86,100 100,124 106,150')}
      ${pl('70,72 56,100 48,120')}${pl('72,74 60,102 48,120')}` },
    { label: 'Turn up to high right', body: `${stack(4)}${ground}
      ${cable(14, 140, 128, 34)}
      ${head(86, 40)}${pl('86,52 86,100')}${pl('86,100 74,124 70,150')}${pl('86,100 100,124 106,150')}
      ${pl('86,60 108,48 128,34')}${pl('86,62 110,52 128,34')}
      ${arrow('M44,104 Q70,50 112,30')}` },
  ]],
  'rotational-back-extension': ['Rotational back extension (Roman chair)', [
    { label: 'Lower, hands together', body: `<g stroke="${GREY}"><line x1="20" y1="151" x2="150" y2="151" stroke-width="4"/><line x1="144" y1="150" x2="96" y2="108"/><line x1="84" y1="96" x2="102" y2="110" stroke-width="12"/><circle cx="140" cy="138" r="5"/></g>
      ${pl('134,134 92,98')}${pl('92,98 76,126')}${head(70, 136, 9)}${pl('78,124 88,120')}` },
    { label: 'Rise, turn to one side', body: `<g stroke="${GREY}"><line x1="20" y1="151" x2="150" y2="151" stroke-width="4"/><line x1="144" y1="150" x2="96" y2="108"/><line x1="84" y1="96" x2="102" y2="110" stroke-width="12"/><circle cx="140" cy="138" r="5"/></g>
      ${pl('134,134 92,98')}${pl('92,98 56,68')}${head(46, 60, 9)}${pl('60,72 62,40')}${pl('60,72 70,88')}
      ${arrow('M34,96 Q20,70 40,34')}` },
  ]],
};

for (const [id, [title, panels]] of Object.entries(figures)) {
  writeFileSync(join(out, `${id}.svg`), svg(title, panels));
}
console.log(Object.keys(figures).join('\n'));
