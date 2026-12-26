/**
 * SG0 smartphone wallpaper — a vector remake of the blue blueprint backdrop on Okabe's red
 * smartphone in Steins;Gate 0: a navy-to-sky-blue gradient over a faint checkerboard and
 * scanlines, with white schematic line work (dials, hatched rings, gears, long construction
 * lines) and glowing cyan nodes.
 *
 * Laid out on a 450×720 canvas (positions measured from a reference screenshot); everything is
 * generated here as plain SVG, so nothing is copied.
 */

const W = 450;
const H = 720;

/** @param {number} n */
const f = (n) => (Math.round(n * 10) / 10).toString();

/** Seeded random for the hatching jitter. @param {number} seed */
function rng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

/** @param {number} cx @param {number} cy @param {number} r @param {string} [extra] */
const circle = (cx, cy, r, extra = '') => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" ${extra}/>`;

/** @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 @param {string} [extra] */
const line = (x1, y1, x2, y2, extra = '') => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" ${extra}/>`;

/** An arc from angle a0 to a1 (degrees, 0 = right, clockwise). */
function arc(cx, cy, r, a0, a1, extra = '') {
    const p = (a) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
    return `<path d="M${f(x0)} ${f(y0)}A${f(r)} ${f(r)} 0 ${large} 1 ${f(x1)} ${f(y1)}" ${extra}/>`;
}

/** Radial ticks between r1 and r2, n of them over [a0, a1]. */
function ticks(cx, cy, r1, r2, n, a0 = 0, a1 = 360) {
    const out = [];
    const span = a1 - a0;
    const full = span >= 360;
    for (let i = 0; i < n; i++) {
        const a = ((a0 + (span * i) / (full ? n : n - 1)) * Math.PI) / 180;
        out.push(`M${f(cx + r1 * Math.cos(a))} ${f(cy + r1 * Math.sin(a))}L${f(cx + r2 * Math.cos(a))} ${f(cy + r2 * Math.sin(a))}`);
    }
    return `<path d="${out.join('')}"/>`;
}

/** A hatched band (ring segment) — the dials' scale marks. */
function band(cx, cy, r1, r2, a0, a1, n) {
    return arc(cx, cy, r1, a0, a1) + arc(cx, cy, r2, a0, a1) + ticks(cx, cy, r1, r2, n, a0, a1);
}

/** Two opposite hatched fans (a bow tie) through the centre. */
function bowtie(cx, cy, r, a, spread, n) {
    return band(cx, cy, 0, r, a - spread, a + spread, n) + band(cx, cy, 0, r, a + 180 - spread, a + 180 + spread, n);
}

/** Ticks along a line, perpendicular to it. */
function lineTicks(x1, y1, x2, y2, n, len) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l = Math.hypot(dx, dy) || 1;
    const nx = (-dy / l) * len;
    const ny = (dx / l) * len;
    const out = [];
    for (let i = 0; i <= n; i++) {
        const x = x1 + (dx * i) / n;
        const y = y1 + (dy * i) / n;
        out.push(`M${f(x - nx)} ${f(y - ny)}L${f(x + nx)} ${f(y + ny)}`);
    }
    return `<path d="${out.join('')}"/>`;
}

/** A glowing node: soft halo, bright core, a ring or two. */
function node(cx, cy, r, rings = 1) {
    let s = `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 2.1)}" fill="url(#halo)"/>`;
    s += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 0.55)}" fill="url(#core)"/>`;
    for (let i = 0; i < rings; i++) {
        s += circle(cx, cy, r * (1 + i * 0.22), 'class="g"');
    }
    return s;
}

function lineWork() {
    const r = rng(9);
    const L = [];
    const G = []; // brighter, glowing strokes

    // —— Construction lines (long, thin) ——
    L.push(line(20, 8, 52, 50), line(0, 20, 52, 50));
    L.push(line(48, 95, 115, 250), line(115, 250, 215, 525));
    L.push(line(0, 225, 115, 250), line(115, 250, 182, 345));
    L.push(line(160, 64, 290, 192), line(284, 186, 296, 198));
    L.push(line(360, 37, 440, 115), line(360, 37, 450, 0));
    L.push(line(215, 360, 450, 585));
    L.push(line(0, 567, 225, 525), line(225, 525, 282, 295));
    L.push(line(282, 295, 398, 137), line(282, 295, 182, 345));
    L.push(line(100, 360, 190, 535), line(65, 406, 190, 500));
    L.push(line(0, 470, 65, 445), line(65, 445, 160, 417), line(160, 417, 257, 392));
    L.push(line(130, 235, 0, 360, 'stroke-dasharray="2 4"'));
    L.push(line(398, 140, 398, 290), line(337, 330, 337, 412, 'stroke-dasharray="3 3"'));
    L.push(line(337, 472, 337, 660), line(340, 472, 340, 600), line(310, 660, 367, 660));
    L.push(line(187, 660, 367, 660), lineTicks(187, 660, 230, 660, 6, 3));
    L.push(line(45, 600, 25, 720, 'stroke-dasharray="2 3"'), line(120, 470, 150, 720, 'stroke-dasharray="2 3"'));
    L.push(line(390, 15, 450, 15), lineTicks(400, 369, 428, 369, 6, 3), line(437, 369, 450, 369));
    L.push(line(225, 525, 450, 430, 'stroke-dasharray="1.5 3"'));

    // —— Top-left dial, half off the edge ——
    L.push(circle(-2, 130, 50), circle(-2, 130, 46), circle(-2, 130, 26));
    L.push(ticks(-2, 130, 27, 45, 64, -90, 90));
    // triangle corner mark
    L.push(`<path d="M20 8L52 50L0 22"/>`);

    // —— Big ring cluster (top centre) ——
    L.push(circle(225, 125, 82), circle(225, 125, 75), circle(225, 135, 40), circle(252, 100, 31), circle(252, 100, 27));
    G.push(circle(252, 100, 29));
    L.push(band(225, 135, 25, 31, 15, 165, 34));
    L.push(circle(185, 170, 17, 'stroke-dasharray="2 2.5"'), circle(170, 184, 5));
    L.push(`<path d="M132 36L185 50L150 88Z"/>`, circle(155, 57, 14), circle(155, 57, 7));
    L.push(circle(197, 100, 1.6, 'fill="#fff" stroke="none"'), circle(160, 64, 2, 'fill="#fff" stroke="none"'));

    // —— Top right: crossed circle, sun dial, fan ——
    L.push(circle(299, 54, 30), circle(299, 54, 33), line(278, 33, 320, 75), line(320, 33, 278, 75), line(299, 0, 299, 108, 'stroke-dasharray="2 3"'));
    L.push(circle(337, 15, 21), ticks(337, 15, 4, 19, 40), circle(337, 15, 5));
    L.push(circle(370, 45, 15), circle(370, 45, 2, 'fill="#fff" stroke="none"'));
    L.push(circle(432, 15, 4), line(415, 15, 428, 15));
    L.push(band(415, 100, 14, 26, 0, 180, 30), circle(415, 100, 3));
    L.push(circle(340, 92, 22), line(318, 92, 368, 92), line(355, 92, 362, 92));
    G.push(circle(318, 92, 9), circle(326, 92, 9));
    L.push(arc(452, 165, 40, 90, 270));

    // —— Zigzag with the hatched ramp ——
    L.push(`<path d="M337 130V177L397 137"/>`, line(331, 130, 343, 130));
    L.push(`<path d="M340 210L397 150M346 214L401 156"/>`, lineTicks(343, 205, 397, 150, 14, 3));
    L.push(`<path d="M394 170L402 170L398 177Z"/>`, circle(398, 287, 4));

    // —— Ring with ticks + gear (centre right) ——
    L.push(circle(335, 240, 75, 'stroke-dasharray="1.5 3"'));
    L.push(circle(337, 240, 30), circle(337, 240, 26), circle(337, 240, 13), line(337, 240, 345, 250));
    L.push(band(337, 240, 26, 30, 20, 80, 16));
    L.push(circle(377, 240, 7));
    G.push(circle(398, 242, 15), circle(398, 242, 9));
    L.push(ticks(398, 242, 9, 15, 36));
    L.push(circle(435, 232, 21), line(420, 217, 450, 247), line(420, 247, 450, 217), band(435, 232, 10, 21, 90, 180, 18));

    // —— Bottom-right wheel (top half) ——
    L.push(circle(432, 330, 27), circle(432, 330, 23), ticks(432, 330, 0, 23, 12));
    L.push(circle(335, 332, 12), line(323, 332, 347, 332), line(335, 320, 335, 344));
    L.push(arc(80, 345, 15, 120, 400), circle(88, 348, 4));

    // —— Circle around the small node; arrow chain ——
    L.push(circle(222, 350, 42), circle(257, 392, 6));
    L.push(`<path d="M333 363L337 369L341 363Z"/>`, circle(337, 412, 6), circle(352, 427, 1.6, 'fill="#fff" stroke="none"'));
    L.push(circle(337, 472, 22), circle(437, 580, 6));
    for (const [x, y] of [[290, 422], [310, 444], [320, 452], [331, 466]]) {
        L.push(circle(x, y, 2, 'fill="#fff" stroke="none"'));
    }
    L.push(`<path d="M362 497l6 5l-6 5M367 497l6 5l-6 5"/>`);
    // beads running down-left from the circle
    const beads = [[323, 490, 5], [312, 502, 5], [302, 512, 4.5], [293, 521, 4], [283, 530, 6.5]];
    for (const [x, y, rr] of beads) {
        G.push(circle(x, y, rr));
    }
    L.push(line(337, 472, 280, 535), `<path d="M272 534L279 541L270 545Z" fill="#fff"/>`);

    // —— Left dial with the bow tie ——
    G.push(circle(65, 445, 39), circle(65, 445, 32));
    L.push(circle(65, 445, 25), circle(65, 445, 18), circle(65, 445, 11));
    L.push(bowtie(65, 445, 38, 0, 28, 22));
    L.push(band(65, 445, 32, 39, -80, 10, 24));
    // belt to the target
    L.push(line(52, 408, 175, 506), line(80, 480, 205, 564));

    // —— Concentric target ——
    G.push(circle(190, 535, 35), circle(190, 535, 28), circle(190, 535, 20), circle(190, 535, 12));
    L.push(circle(190, 535, 4));

    // —— Big glowing ring, bottom ——
    G.push(circle(280, 655, 75), circle(280, 655, 71), circle(280, 655, 68));
    L.push(circle(275, 660, 22), circle(275, 660, 19), bowtie(275, 660, 19, -50, 22, 14));
    L.push(line(187, 650, 187, 670), line(367, 650, 367, 670));

    // —— Bottom-left wheel and its big arcs ——
    L.push(circle(40, 680, 37), circle(40, 680, 33), ticks(40, 680, 0, 33, 14));
    L.push(`<path d="M10 640L75 645L80 700L20 712Z" stroke-opacity=".35"/>`);
    L.push(arc(40, 720, 110, -120, -10), arc(40, 720, 150, -110, 0, 'stroke-dasharray="1.5 3"'));
    L.push(circle(125, 600, 2, 'fill="#fff" stroke="none"'), circle(177, 688, 2, 'fill="#fff" stroke="none"'), circle(8, 650, 3));

    // little scattered dots
    for (let i = 0; i < 26; i++) {
        L.push(circle(r() * W, r() * H, 0.9 + r() * 0.8, 'fill="#fff" stroke="none" opacity="0.7"'));
    }

    // —— Glowing nodes ——
    const nodes = [
        node(115, 250, 17, 2), node(282, 295, 22, 1), node(180, 345, 7), node(227, 572, 17, 2),
        node(190, 535, 7), node(65, 445, 9), node(337, 472, 4), node(283, 530, 4), node(398, 242, 5),
        node(337, 15, 6), node(52, 50, 2.5), node(160, 417, 2.5),
    ];
    // spokes in the bright wheel
    L.push(ticks(282, 295, 0, 21, 14), circle(282, 295, 22));
    L.push(ticks(115, 250, 12, 17, 40));
    return { lines: L.join(''), glow: G.join(''), nodes: nodes.join('') };
}

function checker() {
    const s = 30;
    const out = [];
    for (let y = 0; y < H; y += s) {
        for (let x = 0; x < W; x += s) {
            if (((x + y) / s) % 2 === 0) {
                out.push(`M${x} ${y}h${s}v${s}h-${s}z`);
            }
        }
    }
    return `<path d="${out.join('')}" fill="#fff" opacity="0.055"/>`;
}

export function sg0WallpaperSvg() {
    const { lines, glow, nodes } = lineWork();
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0.18" y2="1">
<stop offset="0" stop-color="#002b8c"/><stop offset=".25" stop-color="#0a45b4"/><stop offset=".5" stop-color="#136ddc"/><stop offset=".75" stop-color="#1a9aee"/><stop offset="1" stop-color="#20b6f8"/>
</linearGradient>
<radialGradient id="glowbg" cx=".55" cy=".8" r=".7"><stop offset="0" stop-color="#5fe8ff" stop-opacity=".45"/><stop offset="1" stop-color="#5fe0ff" stop-opacity="0"/></radialGradient>
<radialGradient id="halo"><stop offset="0" stop-color="#b5f5ff" stop-opacity=".6"/><stop offset=".35" stop-color="#6fe2ff" stop-opacity=".22"/><stop offset="1" stop-color="#3fc8ff" stop-opacity="0"/></radialGradient>
<radialGradient id="core"><stop offset="0" stop-color="#f4feff"/><stop offset=".55" stop-color="#b8f6ff"/><stop offset="1" stop-color="#7fe6ff" stop-opacity=".5"/></radialGradient>
<pattern id="scan" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#fff" opacity=".07"/></pattern>
<filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="bloom" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<rect width="${W}" height="${H}" fill="url(#glowbg)"/>
${checker()}
<rect width="${W}" height="${H}" fill="url(#scan)"/>
<g fill="none" stroke="#cdf3ff" stroke-width=".7" stroke-opacity=".6" stroke-linecap="round" filter="url(#soft)">${lines}</g>
<g fill="none" stroke="#7ff0ff" stroke-width="1.3" stroke-opacity=".95" filter="url(#bloom)">${glow}</g>
<g filter="url(#soft)">${nodes.replace(/class="g"/g, 'fill="none" stroke="#bdf7ff" stroke-width="1.1"')}</g>
</svg>`;
}

let cssCache = '';

/** CSS background for a phone screen. */
export function sg0WallpaperCss() {
    if (!cssCache) {
        cssCache = `#0d4fbf url("data:image/svg+xml,${encodeURIComponent(sg0WallpaperSvg())}") center / cover no-repeat`;
    }
    return cssCache;
}
