/**
 * Maho's smartphone wallpaper (Steins;Gate 0): a soft-focus macro of a white daisy — pale
 * petals over a sky-white top, the yellow-green centre, the dark stem crossing into a deep
 * blue-black corner — seen through translucent light bands that cross as V shapes, with fine
 * horizontal scanlines over everything.
 *
 * Rebuilt from a 502×775 reference, in layers:
 *   1. the colour field: 63×97 colours measured from the reference (one every 8 px, the
 *      band light taken out by a least-squares fit), smoothed back up with a 2.5 px blur, and
 *      over the flower's centre a finer 52×68 patch (one every 4 px) for the pollen, feathered in;
 *   2. the bands: two families of straight edges at ±17.3° from vertical (each edge moves
 *      241 px sideways top to bottom), fitted from the image's own gradients; every patch
 *      where an A strip crosses a B strip lifts or tints the field by its own measured offset;
 *   3. scanlines: one every 4.42 px (measured), a hair lighter / darker in turn.
 */

const W = 502;
const H = 775;
/** Band edges: x where each edge meets the top; at the bottom it has moved by ±SHIFT. */
const SHIFT = 241;
const EDGES_A = [-137, -93, -15, 20, 50, 128, 172, 216]; // run down to the right (\\)
const EDGES_B = [322, 399, 444, 509, 528, 553, 606, 650]; // run down to the left (/)
/** Per strip (left of the first edge, then after each one): RGB offset in 0-255 units. */
const LIFT_A = [[0, 0, 0], [-12, -9, -5], [8, 8, 12], [-1, 1, 5], [-2, -1, 4], [9, 10, 14], [4, 3, 11], [-6, -4, 3], [1, -1, 6]];
const LIFT_B = [[0, 0, 0], [16, 10, 7], [8, 4, 2], [1, -4, -5], [7, 4, 4], [21, 16, 16], [13, 7, 4], [8, 4, 7], [-1, -8, -9]];

/** The colour field: 63×97 cells of 8 px, plus a 2-cell border repeated outwards for the blur. */
const CELL = 8;
const BLUR = 2.5;
const PAD = 2;
const FIELD_COLS = 63;
const FIELD_ROWS = 97;
const FIELD_PNG = [
    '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',
    'gKZ+8OdjdAAAAABJRU5ErkJggg==',
].join('');

/** The flower's centre, finer: 52×68 cells of 4 px over [x0, y0, x1, y1], feathered over FEATHER px. */
const CENTRE_BOX = [120, 272, 328, 544];
const CENTRE_BLUR = 1.2;
const FEATHER = 24;
const CENTRE_PNG = [
    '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',
    'FhPVI08gAAAAAElFTkSuQmCC',
].join('');

const SCAN_PERIOD = 4.418;
const SCAN_PHASE = 2.5;

/** @param {number} n */
const f = (n) => (Math.round(n * 100) / 100).toString();

/** Corner of the patch between A-edge position ua and B-edge position ub (x at the top). */
function corner(ua, ub) {
    // ua = x - k y, ub = x + k y  →  x = (ua + ub) / 2, y = (ub - ua) / 2k
    const k = SHIFT / (H - 1);
    return [(ua + ub) / 2, (ub - ua) / (2 * k)];
}

/** Every patch where an A strip crosses a B strip, with its RGB lift (0-1). */
function patches() {
    const far = 4000;
    const a = [-far, ...EDGES_A, far];
    const b = [-far, ...EDGES_B, far];
    const out = [];
    // Each patch reaches a hair over its neighbours (drawn later on top), so no seam shows.
    const o = 0.6;
    for (let i = 0; i < a.length - 1; i++) {
        for (let j = 0; j < b.length - 1; j++) {
            const [a0, a1, b0, b1] = [a[i] - o, a[i + 1] + o, b[j] - o, b[j + 1] + o];
            const pts = [corner(a0, b0), corner(a1, b0), corner(a1, b1), corner(a0, b1)];
            const xs = pts.map((p) => p[0]);
            const ys = pts.map((p) => p[1]);
            if (Math.max(...xs) < 0 || Math.min(...xs) > W || Math.max(...ys) < 0 || Math.min(...ys) > H) {
                continue;
            }
            const lift = [0, 1, 2].map((c) => (LIFT_A[i][c] + LIFT_B[j][c]) / 255);
            out.push({ d: `M${pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L')}Z`, lift });
        }
    }
    return out;
}

/** A 0 → 1 → 1 → 0 ramp across [a, b] for the centre patch's feathering. */
function ramp(id, a, b, vertical) {
    const t = FEATHER / (b - a);
    const [x1, y1, x2, y2] = vertical ? [0, a, 0, b] : [a, 0, b, 0];
    return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="#000"/><stop offset="${f(t)}" stop-color="#fff"/><stop offset="${f(1 - t)}" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>`;
}

export function mahoWallpaperSvg() {
    const px = -PAD * CELL;
    const fw = (FIELD_COLS + PAD * 2) * CELL;
    const fh = (FIELD_ROWS + PAD * 2) * CELL;
    const [cx0, cy0, cx1, cy1] = CENTRE_BOX;
    const img = (png) => `href="data:image/png;base64,${png}" xlink:href="data:image/png;base64,${png}"`;
    const sRGB = 'color-interpolation-filters="sRGB"';
    const defs = [];
    const uses = [];
    patches().forEach((p, n) => {
        const fn = (v) => `<feFunc${'RGB'[v]} type="linear" slope="1" intercept="${Math.round(p.lift[v] * 1000) / 1000}"/>`;
        defs.push(`<clipPath id="c${n}"><path d="${p.d}"/></clipPath><filter id="l${n}" x="0" y="0" width="${W}" height="${H}" filterUnits="userSpaceOnUse" ${sRGB}><feComponentTransfer>${fn(0)}${fn(1)}${fn(2)}</feComponentTransfer></filter>`);
        uses.push(`<g clip-path="url(#c${n})"><use href="#fld" xlink:href="#fld" filter="url(#l${n})"/></g>`);
    });
    const half = SCAN_PERIOD / 2;
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice">
<defs>
<filter id="bc" x="0" y="0" width="${W}" height="${H}" filterUnits="userSpaceOnUse" ${sRGB}><feGaussianBlur stdDeviation="${BLUR}"/></filter>
<filter id="bf" x="${cx0}" y="${cy0}" width="${cx1 - cx0}" height="${cy1 - cy0}" filterUnits="userSpaceOnUse" ${sRGB}><feGaussianBlur stdDeviation="${CENTRE_BLUR}" edgeMode="duplicate"/></filter>
${ramp('rx', cx0, cx1, false)}${ramp('ry', cy0, cy1, true)}
<mask id="mx" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect x="${cx0}" y="${cy0}" width="${cx1 - cx0}" height="${cy1 - cy0}" fill="url(#rx)"/></mask>
<mask id="my" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect x="${cx0}" y="${cy0}" width="${cx1 - cx0}" height="${cy1 - cy0}" fill="url(#ry)"/></mask>
<g id="fld">
<image x="${px}" y="${px}" width="${fw}" height="${fh}" preserveAspectRatio="none" filter="url(#bc)" ${img(FIELD_PNG)}/>
<g mask="url(#mx)"><g mask="url(#my)"><image x="${cx0}" y="${cy0}" width="${cx1 - cx0}" height="${cy1 - cy0}" preserveAspectRatio="none" filter="url(#bf)" ${img(CENTRE_PNG)}/></g></g>
</g>
<pattern id="scan" width="${W}" height="${SCAN_PERIOD}" patternUnits="userSpaceOnUse" patternTransform="translate(0 ${SCAN_PHASE})"><rect width="${W}" height="${f(half)}" fill="#fff" fill-opacity=".004"/><rect y="${f(half)}" width="${W}" height="${f(half)}" fill="#000" fill-opacity=".03"/></pattern>
${defs.join('')}
</defs>
<rect width="${W}" height="${H}" fill="#7fa8a8"/>
${uses.join('')}
<rect width="${W}" height="${H}" fill="url(#scan)"/>
</svg>`;
}

let cssCache = '';

/** CSS background for a phone screen. */
export function mahoWallpaperCss() {
    if (!cssCache) {
        cssCache = `#9fc3c4 url("data:image/svg+xml,${encodeURIComponent(mahoWallpaperSvg())}") center / cover no-repeat`;
    }
    return cssCache;
}
