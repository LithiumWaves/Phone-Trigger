/**
 * Live divergence meter — a canvas remake of divmeter.mp4 that can land on any value.
 *
 * Timeline (matches the 6.04 s clip so its soundtrack stays in sync):
 *   0.00–1.00  out of the dark: a blurred, dim extreme close-up that pulls back to the row
 *   0.95–1.40  the tubes flare up
 *   1.30–3.00  every unlocked tube ticks +1 per frame; decimals lock left → right,
 *              the integer tube spins until last
 *   3.00–3.35  settle flash
 *   3.70–4.95  the row recedes into the tunnel, dims and fades; streaks fly past to the end
 */
import { reduceFlashing } from './settings.js';

/** Reduce flashing, read once per scene. */
let calmFx = false;

export const DIVMETER_DURATION = 6.04;

const T_ROLL = 1.3;
const T_LOCK_FIRST = 2.1;
const T_LOCK_STEP = 0.14;
const T_LOCK_INT = 3.0;
const T_ARM_DISTORT = 4.3;
const TICK = 1 / 24;

/** Tube height ÷ width, and the gap between tubes ÷ width (as in the clip). */
const TUBE_K = 2.8;
const GAP_K = 0.1;

/** Glyph box: x 0..1, y 0..2 (tall, narrow IN-12 numerals) */
const GLYPH_H = 2.0;

/** @type {Record<string, (p: Path2D) => void>} */
const GLYPHS = {
    '0': (p) => p.ellipse(0.5, 1.0, 0.42, 0.95, 0, 0, Math.PI * 2),
    '1': (p) => {
        p.moveTo(0.5, 0.05);
        p.lineTo(0.5, 1.96);
    },
    '2': (p) => {
        p.moveTo(0.08, 0.5);
        p.bezierCurveTo(0.08, -0.12, 0.92, -0.12, 0.92, 0.5);
        p.quadraticCurveTo(0.9, 0.86, 0.06, 1.95);
        p.lineTo(0.96, 1.95);
    },
    '3': (p) => {
        p.moveTo(0.08, 0.05);
        p.lineTo(0.9, 0.05);
        p.lineTo(0.4, 0.84);
        p.bezierCurveTo(1.02, 0.74, 1.04, 1.96, 0.5, 1.96);
        p.bezierCurveTo(0.26, 1.96, 0.1, 1.82, 0.06, 1.6);
    },
    '4': (p) => {
        p.moveTo(0.72, 1.96);
        p.lineTo(0.72, 0.05);
        p.lineTo(0.04, 1.36);
        p.lineTo(0.97, 1.36);
    },
    '5': (p) => {
        p.moveTo(0.9, 0.05);
        p.lineTo(0.16, 0.05);
        p.lineTo(0.12, 0.88);
        p.bezierCurveTo(0.42, 0.68, 0.97, 0.76, 0.94, 1.38);
        p.bezierCurveTo(0.92, 2.02, 0.24, 2.04, 0.06, 1.68);
    },
    '6': (p) => {
        p.moveTo(0.84, 0.12);
        p.bezierCurveTo(0.46, -0.1, 0.06, 0.3, 0.08, 1.44);
        p.moveTo(0.92, 1.46);
        p.ellipse(0.5, 1.46, 0.42, 0.5, 0, 0, Math.PI * 2);
    },
    '7': (p) => {
        p.moveTo(0.04, 0.05);
        p.lineTo(0.96, 0.05);
        p.lineTo(0.3, 1.96);
    },
    '8': (p) => {
        p.moveTo(0.84, 0.5);
        p.ellipse(0.5, 0.5, 0.34, 0.45, 0, 0, Math.PI * 2);
        p.moveTo(0.93, 1.44);
        p.ellipse(0.5, 1.44, 0.43, 0.52, 0, 0, Math.PI * 2);
    },
    '9': (p) => {
        p.moveTo(0.92, 0.54);
        p.ellipse(0.5, 0.54, 0.42, 0.5, 0, 0, Math.PI * 2);
        p.moveTo(0.92, 0.58);
        p.bezierCurveTo(0.94, 1.5, 0.6, 1.96, 0.16, 1.9);
    },
};

/**
 * In the clip a lit numeral never glows alone: the cathodes stacked behind it catch part of
 * the discharge, so most digits show a bright spine or crossbar too (1 reads as †).
 * @type {Record<string, (p: Path2D) => void>}
 */
const BLEED = {
    '0': (p) => { p.moveTo(0.5, 0.08); p.lineTo(0.5, 1.92); },
    '1': (p) => { p.moveTo(0.16, 0.62); p.lineTo(0.84, 0.62); },
    '2': (p) => { p.moveTo(0.5, 0.06); p.lineTo(0.5, 1.92); },
    '3': (p) => { p.moveTo(0.5, 0.86); p.lineTo(0.5, 1.94); p.moveTo(0.08, 1.4); p.lineTo(0.92, 1.4); },
    '5': (p) => { p.moveTo(0.5, 0.06); p.lineTo(0.5, 1.94); p.moveTo(0.08, 1.36); p.lineTo(0.94, 1.36); },
    '6': (p) => { p.moveTo(0.08, 1.46); p.lineTo(0.92, 1.46); },
    '7': (p) => { p.moveTo(0.1, 0.62); p.lineTo(0.9, 0.62); },
    '8': (p) => { p.moveTo(0.5, 0.06); p.lineTo(0.5, 1.94); },
    '9': (p) => { p.moveTo(0.5, 0.06); p.lineTo(0.5, 1.94); },
};

/** @type {Map<string, Path2D>} */
const glyphCache = new Map();

function glyphPath(ch, table = GLYPHS) {
    const key = (table === BLEED ? 'b' : 'g') + ch;
    let p = glyphCache.get(key);
    if (!p) {
        p = new Path2D();
        table[ch]?.(p);
        glyphCache.set(key, p);
    }
    return p;
}

/** Lowest reading: the Omega attractor field lies below zero (−0.999999 … −0.000001). */
export const MIN_DIVERGENCE = -0.999999;

/**
 * Normalise to "d.dddddd" (or "-0.dddddd" in the Omega attractor field) or null.
 * @param {unknown} value
 * @returns {string | null}
 */
export function formatDivergence(value) {
    const n = Number.parseFloat(String(value ?? '').replace(/\u2212/g, '-').replace(',', '.'));
    if (!Number.isFinite(n)) {
        return null;
    }
    const v = Math.min(9.999999, Math.max(MIN_DIVERGENCE, n));
    if (v < 0) {
        // Never "-0.000000": a negative reading stays visibly in the Omega field.
        return `-${Math.max(0.000001, -v).toFixed(6)}`;
    }
    return v.toFixed(6);
}

/**
 * "1.130426" → ['1', '.', '1', '3', '0', '4', '2', '6']. The meter can't show a minus sign:
 * an Omega reading (-0.275349) leaves the first tube dark → ['', '.', '2', '7', …].
 */
export function tubeChars(value) {
    const v = formatDivergence(value) || '0.000000';
    if (v.startsWith('-')) {
        return ['', '.', ...v.slice(3).split('')];
    }
    return [v[0], '.', ...v.slice(2).split('')];
}

const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const ramp = (t, a, b) => clamp01((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;

// —— Tubes ——

function tubeGlyphBox(w, h) {
    const gw = w * 0.8;
    return { x: (w - gw) / 2, y: h * 0.13, w: gw, h: gw * GLYPH_H };
}

/** The anode mesh: a fine grid in front of the cathodes. */
function meshPath(box, w) {
    const step = w * 0.055;
    const p = new Path2D();
    for (let x = box.x - step; x <= box.x + box.w + step; x += step) {
        p.moveTo(x, box.y - step);
        p.lineTo(x, box.y + box.h + step);
    }
    for (let y = box.y - step; y <= box.y + box.h + step; y += step) {
        p.moveTo(box.x - step, y);
        p.lineTo(box.x + box.w + step, y);
    }
    return p;
}

/**
 * Pre-render the unlit tube: smoky glass, silver rim, glowing getter, ghost cathodes, mesh
 * and the wire supports under the numerals.
 * @param {number} w tube width in device px
 * @param {number} h tube height in device px
 */
function buildTubeSprite(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w);
    c.height = Math.ceil(h);
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    const top = h * 0.018;
    const bot = h * 0.935;
    const box = tubeGlyphBox(w, h);
    const lw = (k) => Math.max(0.6, w * k);

    // Smoky glass
    const glass = g.createLinearGradient(0, 0, w, 0);
    glass.addColorStop(0, 'rgba(104, 78, 66, 0.72)');
    glass.addColorStop(0.1, 'rgba(58, 42, 36, 0.64)');
    glass.addColorStop(0.5, 'rgba(34, 23, 19, 0.58)');
    glass.addColorStop(0.9, 'rgba(58, 42, 36, 0.64)');
    glass.addColorStop(1, 'rgba(104, 78, 66, 0.72)');
    g.fillStyle = glass;
    g.beginPath();
    g.roundRect(0, top, w, bot - top, [w * 0.14, w * 0.14, w * 0.04, w * 0.04]);
    g.fill();
    // a soft glint down each side of the cylinder
    g.strokeStyle = 'rgba(255, 222, 205, 0.1)';
    g.lineWidth = lw(0.022);
    g.beginPath();
    g.moveTo(w * 0.1, h * 0.06);
    g.lineTo(w * 0.1, h * 0.9);
    g.moveTo(w * 0.87, h * 0.06);
    g.lineTo(w * 0.87, h * 0.9);
    g.stroke();

    // Side rods and the mount under the numerals
    g.strokeStyle = 'rgba(190, 168, 156, 0.13)';
    g.lineWidth = lw(0.014);
    g.beginPath();
    g.moveTo(w * 0.17, h * 0.1);
    g.lineTo(w * 0.17, h * 0.86);
    g.moveTo(w * 0.83, h * 0.1);
    g.lineTo(w * 0.83, h * 0.86);
    g.stroke();
    g.strokeStyle = 'rgba(200, 180, 168, 0.3)';
    g.lineWidth = lw(0.016);
    g.beginPath();
    g.moveTo(w * 0.14, h * 0.75);
    g.lineTo(w * 0.86, h * 0.75);
    // ʃ l ʃ — the wire feet the clip shows below each numeral
    for (const x of [0.3, 0.68]) {
        g.moveTo(w * (x - 0.05), h * 0.77);
        g.bezierCurveTo(w * (x + 0.06), h * 0.78, w * (x - 0.07), h * 0.84, w * (x + 0.05), h * 0.86);
    }
    g.moveTo(w * 0.5, h * 0.765);
    g.lineTo(w * 0.5, h * 0.865);
    g.moveTo(w * 0.42, h * 0.8);
    g.lineTo(w * 0.42, h * 0.865);
    g.stroke();

    // Base
    const base = g.createLinearGradient(0, h * 0.87, 0, h);
    base.addColorStop(0, 'rgba(20, 14, 12, 0)');
    base.addColorStop(0.35, 'rgba(34, 27, 25, 0.9)');
    base.addColorStop(1, 'rgba(58, 50, 47, 0.95)');
    g.fillStyle = base;
    g.fillRect(0, h * 0.87, w, h * 0.13);
    g.strokeStyle = 'rgba(225, 205, 195, 0.2)';
    g.lineWidth = lw(0.012);
    g.beginPath();
    g.ellipse(w * 0.5, h * 0.93, w * 0.46, h * 0.012, 0, 0, Math.PI * 2);
    g.stroke();

    // Faint mesh, then the ghost cathodes behind it
    g.strokeStyle = 'rgba(255, 140, 80, 0.07)';
    g.lineWidth = lw(0.008);
    g.stroke(meshPath(box, w));
    g.save();
    g.translate(box.x, box.y);
    g.scale(box.w, box.w);
    g.strokeStyle = 'rgba(205, 96, 44, 0.24)';
    g.lineWidth = 0.022;
    for (const ch of Object.keys(GLYPHS)) {
        g.stroke(glyphPath(ch));
    }
    g.restore();

    // Silver rim and the orange getter glowing just under it
    const cap = g.createLinearGradient(0, 0, 0, h * 0.024);
    cap.addColorStop(0, '#9a938e');
    cap.addColorStop(1, '#2e2a28');
    g.fillStyle = cap;
    g.beginPath();
    g.roundRect(w * 0.1, 0, w * 0.8, h * 0.024, h * 0.012);
    g.fill();
    const gy = h * 0.052;
    const halo = g.createRadialGradient(w * 0.5, gy, 0, w * 0.5, gy, w * 0.2);
    halo.addColorStop(0, 'rgba(255, 110, 40, 0.75)');
    halo.addColorStop(0.45, 'rgba(230, 60, 20, 0.3)');
    halo.addColorStop(1, 'rgba(200, 40, 10, 0)');
    g.fillStyle = halo;
    g.fillRect(w * 0.25, gy - w * 0.2, w * 0.5, w * 0.4);
    g.fillStyle = 'rgba(255, 170, 110, 0.85)';
    g.beginPath();
    g.ellipse(w * 0.5, gy, w * 0.08, h * 0.008, 0, 0, Math.PI * 2);
    g.fill();
    return c;
}

/**
 * Lit cathode with neon glow, the bleed it throws on the cathodes behind it, and the anode
 * mesh in front.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} ch digit, '.' or ':'
 * @param {number} w
 * @param {number} h
 */
function drawLit(ctx, ch, w, h) {
    const box = tubeGlyphBox(w, h);
    ctx.save();
    ctx.translate(box.x, box.y);
    ctx.scale(box.w, box.w);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const passes = [
        { width: 0.2, color: 'rgba(255, 74, 0, 0.42)', blur: w * 0.26 },
        { width: 0.098, color: 'rgba(255, 150, 28, 1)', blur: w * 0.08 },
        { width: 0.048, color: 'rgba(255, 220, 136, 1)', blur: w * 0.018 },
    ];
    const bleed = BLEED[ch] ? glyphPath(ch, BLEED) : null;
    for (const pass of passes) {
        ctx.shadowColor = 'rgba(255, 90, 0, 0.95)';
        ctx.shadowBlur = pass.blur;
        ctx.fillStyle = pass.color;
        ctx.strokeStyle = pass.color;
        ctx.lineWidth = pass.width;
        if (ch === '.') {
            ctx.beginPath();
            ctx.arc(0.8, 2.12, pass.width * 0.72, 0, Math.PI * 2);
            ctx.fill();
        } else if (ch === ':') {
            // Colon tube (Lab Radio clock): two neon dots
            ctx.beginPath();
            ctx.arc(0.5, 0.66, pass.width * 1.1, 0, Math.PI * 2);
            ctx.arc(0.5, 1.4, pass.width * 1.1, 0, Math.PI * 2);
            ctx.fill();
        } else {
            if (bleed) {
                ctx.save();
                ctx.globalAlpha = 0.62;
                ctx.lineWidth = pass.width * 0.85;
                ctx.stroke(bleed);
                ctx.restore();
            }
            ctx.stroke(glyphPath(ch));
        }
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(12, 5, 2, 0.5)';
    ctx.lineWidth = Math.max(0.6, w * 0.011);
    ctx.stroke(meshPath(box, w));
    ctx.restore();
}

/**
 * Tube body plus every lit cathode, pre-rendered at one size so frames are plain blits
 * (neon shadow blur is far too slow to redo per frame on phones).
 * @param {number} w
 * @param {number} h
 */
function buildTubeSet(w, h) {
    const pad = Math.ceil(w * 0.4);
    /** @type {Map<string, HTMLCanvasElement>} */
    const lit = new Map();
    for (const ch of [...Object.keys(GLYPHS), '.', ':']) {
        const c = document.createElement('canvas');
        c.width = Math.ceil(w + pad * 2);
        c.height = Math.ceil(h + pad * 2);
        const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
        g.translate(pad, pad);
        drawLit(g, ch, w, h);
        lit.set(ch, c);
    }
    return { w, h, pad, tube: buildTubeSprite(w, h), lit };
}

/**
 * Lay out and draw the 8-tube row centred on (cx, cy).
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ chars: string[], tubeW: number, tubeH: number, cx: number, cy: number, glow: number, lit?: number, set: ReturnType<typeof buildTubeSet> }} o
 *   glow > 1 overexposes the cathodes (flash); lit < 1 dims them
 */
function drawTubeRow(ctx, o) {
    const gap = o.tubeW * GAP_K;
    const total = o.chars.length * o.tubeW + (o.chars.length - 1) * gap;
    const k = o.tubeW / o.set.w;
    const pad = o.set.pad * k;
    const litAlpha = clamp01(o.lit ?? 1);
    let x = o.cx - total / 2;
    const y = o.cy - o.tubeH / 2;
    for (const ch of o.chars) {
        ctx.drawImage(o.set.tube, x, y, o.tubeW, o.tubeH);
        const lit = o.set.lit.get(ch);
        if (lit && litAlpha > 0) {
            const lw = lit.width * k;
            const lh = lit.height * k;
            ctx.save();
            ctx.globalAlpha = litAlpha;
            ctx.drawImage(lit, x - pad, y - pad, lw, lh);
            if (o.glow > 1) {
                // Flash: add the cathode on top of itself
                ctx.globalCompositeOperation = 'lighter';
                ctx.globalAlpha = Math.min(1, (o.glow - 1) * 0.8) * litAlpha;
                ctx.drawImage(lit, x - pad, y - pad, lw, lh);
            }
            ctx.restore();
        }
        x += o.tubeW + gap;
    }
}

// —— Handwritten equations ——

/** Caveat for the Latin, Zen Kurenaido for the Greek (both OFL; see assets/fonts). */
const HAND_FONT = '"PT Hand", "PT Hand Greek", "Segoe Print", "Bradley Hand", cursive';
/** @type {'idle' | 'loading' | 'ready' | 'failed'} */
let handFont = 'idle';

function loadHandFont() {
    if (handFont !== 'idle' || typeof FontFace === 'undefined' || !document.fonts) {
        return;
    }
    handFont = 'loading';
    const url = (f) => `url(${new URL(`../assets/fonts/${f}`, import.meta.url).href})`;
    const faces = [
        new FontFace('PT Hand', url('caveat-latin.woff2'), { weight: '500' }),
        new FontFace('PT Hand Greek', url('kurenaido-greek.woff2')),
    ];
    Promise.all(faces.map((f) => f.load()))
        .then((loaded) => {
            loaded.forEach((f) => document.fonts.add(f));
            handFont = 'ready';
            eqSprites.clear();
        })
        .catch(() => {
            handFont = 'failed';
        });
}

/**
 * Tiny math markup: {num|den} is a fraction, ^x / _x a one-character super/subscript,
 * ^<…> / _<…> a longer one.
 * @typedef {{ k: 'text', s: string } | { k: 'frac', n: EqNode[], d: EqNode[] } | { k: 'sup' | 'sub', c: EqNode[] }} EqNode
 */
function parseEq(src) {
    let i = 0;
    /** @returns {EqNode[]} */
    const seq = (stops) => {
        /** @type {EqNode[]} */
        const out = [];
        let buf = '';
        const flush = () => {
            if (buf) {
                out.push({ k: 'text', s: buf });
                buf = '';
            }
        };
        while (i < src.length && !stops.includes(src[i])) {
            const ch = src[i];
            if (ch === '{') {
                flush();
                i++;
                const n = seq(['|']);
                i++;
                const d = seq(['}']);
                i++;
                out.push({ k: 'frac', n, d });
            } else if (ch === '^' || ch === '_') {
                flush();
                i++;
                let c;
                if (src[i] === '<') {
                    i++;
                    c = seq(['>']);
                    i++;
                } else {
                    c = [{ k: 'text', s: src[i] }];
                    i++;
                }
                out.push({ k: ch === '^' ? 'sup' : 'sub', c });
            } else {
                buf += ch;
                i++;
            }
        }
        flush();
        return out;
    };
    return seq([]);
}

/**
 * Measure (and, given a context to draw on, draw) a run of nodes. Baseline at y.
 * @param {CanvasRenderingContext2D} g
 * @param {EqNode[]} nodes
 * @param {number} size font px
 * @param {number} x
 * @param {number} y
 * @param {boolean} draw
 * @returns {number} width
 */
function layEq(g, nodes, size, x, y, draw) {
    let w = 0;
    for (const n of nodes) {
        if (n.k === 'text') {
            g.font = `500 ${size}px ${HAND_FONT}`;
            if (draw) {
                g.fillText(n.s, x + w, y);
            }
            w += g.measureText(n.s).width;
        } else if (n.k === 'sup' || n.k === 'sub') {
            const s = size * 0.62;
            w += layEq(g, n.c, s, x + w + size * 0.03, y + (n.k === 'sup' ? -size * 0.42 : size * 0.2), draw) + size * 0.06;
        } else {
            const s = size * 0.7;
            const nw = layEq(g, n.n, s, 0, 0, false);
            const dw = layEq(g, n.d, s, 0, 0, false);
            const fw = Math.max(nw, dw) + size * 0.24;
            const bar = y - size * 0.3;
            if (draw) {
                layEq(g, n.n, s, x + w + (fw - nw) / 2, bar - size * 0.14, true);
                layEq(g, n.d, s, x + w + (fw - dw) / 2, bar + size * 0.58, true);
                g.save();
                g.lineWidth = size * 0.055;
                g.lineCap = 'round';
                g.beginPath();
                g.moveTo(x + w + size * 0.06, bar + size * 0.02);
                g.quadraticCurveTo(x + w + fw / 2, bar - size * 0.03, x + w + fw - size * 0.05, bar);
                g.stroke();
                g.restore();
            }
            w += fw + size * 0.06;
        }
    }
    return w;
}

/**
 * The equations as the clip shows them: written large in glowing orange, flying at the
 * camera (they grow as they drift). x is the left edge in stage widths, y the baseline in
 * stage heights, s the font size in stage heights.
 */
const EQUATIONS = [
    { src: 'ds^2 = –c^2(1 – {2GM|c^2r}) dt^2 – (1 – {2GM|c^2r})^<–1> dr^2', t0: 1.08, t1: 2.45, x0: 0.37, y0: 0.25, s0: 0.044, x1: 0.2, y1: 0.03, s1: 0.2 },
    { src: 'R_<μν> – {1|2} R g_<μν> + Λ g_<μν> = {8πG|c^4} T_<μν>', t0: 1.62, t1: 2.55, x0: 0.11, y0: 0.87, s0: 0.065, x1: 0.02, y1: 0.95, s1: 0.095 },
    { src: '[dt – a sin^2θ dφ]^2 + {Σ|Δ} dr^2', t0: 1.95, t1: 2.75, x0: -0.02, y0: 0.76, s0: 0.055, x1: -0.06, y1: 0.8, s1: 0.078 },
    { src: '– {4Mra sin^2θ|Σ} dt dφ + {Σ|Δ} dr^2 + Σ dθ^2 + (r^2 + a^2 + {2a^2Mr sin^2θ|Σ}) sin^2θ dφ^2', t0: 2.45, t1: 3.95, x0: -0.24, y0: 0.18, s0: 0.085, x1: -0.46, y1: 0.08, s1: 0.13 },
    { src: '{sin^2θ|ρ^2}[(r^2 + a^2) dφ – a dt]^2 + {ρ^2|Δ} dr^2 + ρ^2 dθ^2', t0: 2.55, t1: 3.45, x0: -0.04, y0: 0.94, s0: 0.078, x1: -0.12, y1: 0.97, s1: 0.099 },
    { src: 'R_<μν> – {1|2} R g_<μν> = {8πG|c^4} T_<μν>', t0: 2.72, t1: 3.85, x0: 0.62, y0: 0.765, s0: 0.047, x1: 0.6, y1: 0.78, s1: 0.057 },
];

/** @type {Map<string, { c: HTMLCanvasElement, base: number, size: number, pad: number }>} */
const eqSprites = new Map();

function eqSprite(i, size) {
    const key = `${i}|${size}|${handFont}`;
    let hit = eqSprites.get(key);
    if (hit) {
        return hit;
    }
    const nodes = parseEq(EQUATIONS[i].src);
    const probe = /** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d'));
    const width = layEq(probe, nodes, size, 0, 0, false);
    const pad = Math.ceil(size * 0.4);
    const c = document.createElement('canvas');
    c.width = Math.min(16000, Math.ceil(width + pad * 2));
    c.height = Math.ceil(size * 2.3 + pad * 2);
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    const base = pad + size * 1.35;
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#ff6420';
    g.strokeStyle = '#ff6420';
    g.shadowColor = 'rgba(255, 60, 0, 0.9)';
    g.shadowBlur = size * 0.16;
    layEq(g, nodes, size, pad, base, true);
    g.shadowBlur = 0;
    g.globalAlpha = 0.28;
    g.fillStyle = '#ffa070';
    g.strokeStyle = '#ffa070';
    layEq(g, nodes, size, pad, base, true);
    hit = { c, base, size, pad };
    eqSprites.set(key, hit);
    if (eqSprites.size > 24) {
        eqSprites.delete(eqSprites.keys().next().value);
    }
    return hit;
}

function drawEquations(ctx, stage, t) {
    const size = Math.round(Math.min(120, Math.max(24, stage.h * 0.1)));
    EQUATIONS.forEach((e, i) => {
        if (t < e.t0 || t > e.t1) {
            return;
        }
        // fast at first, then drifting: they rush up out of the dark
        const p = Math.sqrt(ramp(t, e.t0, e.t1));
        const a = Math.min(ramp(t, e.t0, e.t0 + 0.18), 1 - ramp(t, e.t1 - 0.35, e.t1));
        if (a <= 0) {
            return;
        }
        const sp = eqSprite(i, size);
        const k = (e.s0 * Math.pow(e.s1 / e.s0, p) * stage.h) / sp.size;
        const x = stage.x + lerp(e.x0, e.x1, p) * stage.w - sp.pad * k;
        const y = stage.y + lerp(e.y0, e.y1, p) * stage.h - sp.base * k;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.drawImage(sp.c, x, y, sp.c.width * k, sp.c.height * k);
        ctx.restore();
    });
}

// —— Background: a dark tunnel of red ribbons with binary flying past ——

function seeded(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function makeStreaks(count) {
    const rnd = seeded(20100610);
    return Array.from({ length: count }, () => {
        let bits = '';
        const len = 10 + Math.floor(rnd() * 26);
        for (let i = 0; i < len; i++) {
            bits += rnd() < 0.5 ? '0' : '1';
        }
        const wide = rnd() < 0.35;
        return {
            bits,
            y: 0.5 + (rnd() - 0.5) * (wide ? 0.9 : 0.34),
            side: rnd() < 0.5 ? -1 : 1,
            d0: rnd() * 1.2,
            speed: 0.05 + rnd() * 0.12,
            size: 0.016 + rnd() * 0.03,
            alpha: 0.16 + rnd() * 0.36,
        };
    });
}

/**
 * Bundles of fine red lines on huge ellipses around the camera: the top ones bow down at the
 * sides, the bottom ones up, as in the clip. cy/rx/ry in screen units.
 */
const RIBBONS = [
    { bottom: true, cy: 0.4, rx: 0.9, ry: 0.44, n: 18, a: 0.62, tilt: 0.05, hot: 0.22, phase: 0 },
    { bottom: true, cy: 0.34, rx: 1.25, ry: 0.6, n: 14, a: 0.5, tilt: -0.06, hot: 0.8, phase: 1.3 },
    { bottom: true, cy: 0.46, rx: 0.7, ry: 0.36, n: 9, a: 0.32, tilt: 0.1, hot: 0.55, phase: 2.1 },
    { bottom: false, cy: 0.66, rx: 1.05, ry: 0.5, n: 16, a: 0.62, tilt: -0.08, hot: 0.25, phase: 0.6 },
    { bottom: false, cy: 0.62, rx: 1.4, ry: 0.56, n: 12, a: 0.45, tilt: 0.09, hot: 0.75, phase: 2.6 },
];

/** Red dials: concentric rings with ticks that drift through now and then. In stage units. */
const DIALS = [
    { x: 0.44, y: 0.74, r: 0.2, t0: 0.15, t1: 1.05, spin: 0.9 },
    { x: 0.74, y: 0.13, r: 0.13, t0: 0.75, t1: 1.7, spin: -0.7 },
    { x: 0.87, y: 0.74, r: 0.22, t0: 1.85, t1: 3.05, spin: 0.5 },
    { x: 0.88, y: 0.52, r: 0.3, t0: 3.15, t1: 4.3, spin: -0.4 },
];

/** Soft layers render at this fraction of full size; upscaling blurs them for free. */
const LOW_RES = 1 / 3;

function drawRibbons(g, lw, lh, t) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineWidth = Math.max(0.8, lh * 0.005);
    for (const r of RIBBONS) {
        const grow = 1 + 0.05 * t;
        const angle = r.tilt + 0.09 * Math.sin(t * 0.7 + r.phase);
        const hot = Math.min(0.9, Math.max(0.1, r.hot + 0.08 * Math.sin(t * 0.5 + r.phase))); // the glint slides
        const grad = g.createLinearGradient(0, 0, lw, 0);
        const stops = [0, Math.max(0.01, hot - 0.35), hot, Math.min(0.99, hot + 0.35), 1];
        const alphas = [0.25, 0.55, 1, 0.55, 0.25];
        stops.forEach((s, i) => grad.addColorStop(s, `rgba(205, 30, 16, ${alphas[i]})`));
        g.strokeStyle = grad;
        const mid = r.bottom ? Math.PI / 2 : -Math.PI / 2;
        const spread = 1 + r.n * 0.008;
        g.save();
        g.globalAlpha = r.a * 0.28;
        g.lineWidth = lh * r.ry * r.n * 0.016;
        g.beginPath();
        g.ellipse(lw * 0.5, lh * r.cy, lw * r.rx * grow * (1 + r.n * 0.003), lh * r.ry * grow * spread, angle, mid - 1.35, mid + 1.35);
        g.stroke();
        g.restore();
        for (let k = 0; k < r.n; k++) {
            g.globalAlpha = 0.8 * r.a * (0.45 + 0.55 * Math.abs(Math.sin(k * 1.7 + r.phase)));
            g.beginPath();
            g.ellipse(lw * 0.5, lh * r.cy, lw * r.rx * grow * (1 + k * 0.006), lh * r.ry * grow * (1 + k * 0.016), angle, mid - 1.35, mid + 1.35);
            g.stroke();
        }
    }
    g.restore();
}

function drawDials(g, stage, t) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const d of DIALS) {
        const a = Math.min(ramp(t, d.t0, d.t0 + 0.25), 1 - ramp(t, d.t1 - 0.35, d.t1));
        if (a <= 0) {
            continue;
        }
        const x = stage.x + d.x * stage.w;
        const y = stage.y + d.y * stage.h;
        const r = d.r * stage.h * (1 + 0.25 * ramp(t, d.t0, d.t1));
        const rot = t * d.spin;
        g.strokeStyle = `rgba(235, 64, 26, ${0.3 * a})`;
        g.lineWidth = Math.max(0.8, r * 0.02);
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.moveTo(x + r * 0.78, y);
        g.arc(x, y, r * 0.78, 0, Math.PI * 2);
        g.moveTo(x + r * 0.3, y);
        g.arc(x, y, r * 0.3, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        for (let i = 0; i < 36; i++) {
            const an = rot + (i / 36) * Math.PI * 2;
            const r0 = i % 3 ? r * 0.88 : r * 0.82;
            g.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0);
            g.lineTo(x + Math.cos(an) * r * 0.95, y + Math.sin(an) * r * 0.95);
        }
        g.moveTo(x + Math.cos(rot) * r * 1.1, y + Math.sin(rot) * r * 1.1);
        g.lineTo(x - Math.cos(rot) * r * 1.1, y - Math.sin(rot) * r * 1.1);
        g.stroke();
        g.strokeStyle = `rgba(255, 96, 40, ${0.4 * a})`;
        g.lineWidth = Math.max(1, r * 0.045);
        g.beginPath();
        g.arc(x, y, r * 0.55, -rot * 1.6, -rot * 1.6 + 1.9);
        g.stroke();
        g.fillStyle = `rgba(255, 140, 70, ${0.8 * a})`;
        g.beginPath();
        g.arc(x + Math.cos(-rot * 1.6) * r * 0.55, y + Math.sin(-rot * 1.6) * r * 0.55, Math.max(1, r * 0.05), 0, Math.PI * 2);
        g.fill();
    }
    g.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} W
 * @param {number} H
 * @param {number} t seconds
 * @param {ReturnType<typeof makeStreaks>} streaks
 * @param {HTMLCanvasElement} low scratch canvas for the soft layers
 * @param {{ x: number, y: number, w: number, h: number }} stage
 */
function drawBackground(ctx, W, H, t, streaks, low, stage, blurLow) {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1c0503');
    bg.addColorStop(0.3, '#090101');
    bg.addColorStop(0.5, '#050000');
    bg.addColorStop(0.7, '#0a0201');
    bg.addColorStop(1, '#200604');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const lw = Math.max(1, Math.round(W * LOW_RES));
    const lh = Math.max(1, Math.round(H * LOW_RES));
    if (low.width !== lw || low.height !== lh) {
        low.width = lw;
        low.height = lh;
    }
    const g = /** @type {CanvasRenderingContext2D} */ (low.getContext('2d'));
    g.clearRect(0, 0, lw, lh);

    drawRibbons(g, lw, lh, t);
    drawDials(g, { x: stage.x * LOW_RES, y: stage.y * LOW_RES, w: stage.w * LOW_RES, h: stage.h * LOW_RES }, t);

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(low, 0, 0, W, H);
    drawStreaks(ctx, W, H, t, streaks, blurLow, stage.h);
    ctx.restore();
}

/** Binary flying past the camera, drawn small and smeared sideways, then upscaled soft. */
function drawStreaks(ctx, W, H, t, streaks, low, stageH) {
    const lw = Math.max(1, Math.round(W / 4));
    const lh = Math.max(1, Math.round(H / 4));
    if (low.width !== lw || low.height !== lh) {
        low.width = lw;
        low.height = lh;
    }
    const g = /** @type {CanvasRenderingContext2D} */ (low.getContext('2d'));
    g.clearRect(0, 0, lw, lh);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    const boost = 1 + 1.6 * ramp(t, 3.9, 6);
    for (const st of streaks) {
        const dist = (st.d0 + st.speed * t * boost) % 1.2;
        const a = st.alpha * ramp(dist, 0, 0.18) * (1 - ramp(dist, 0.95, 1.2));
        if (a <= 0.01) {
            continue;
        }
        const grow = 0.55 + dist * 1.1; // nearer = bigger, further out
        const px = Math.max(2.5, st.size * (stageH / 4) * grow * 0.95);
        g.font = `700 ${px.toFixed(1)}px "Courier New", monospace`;
        const x = lw * (0.5 + st.side * dist * 0.62);
        const y = lh * (0.5 + (st.y - 0.5) * (0.8 + dist * 0.6));
        const smear = px * (1 + dist * 2.2);
        for (let k = -3; k <= 3; k++) {
            g.fillStyle = `rgba(226, 218, 212, ${(a * (k ? 0.18 : 0.46)).toFixed(3)})`;
            g.fillText(st.bits, x + (k * smear) / 3, y);
        }
    }
    ctx.drawImage(low, 0, 0, W, H);
}

// —— Scene ——

/**
 * Tube characters at time t: rolling from `from` and locking onto `to`.
 * @param {string[]} fromChars
 * @param {string[]} toChars
 * @param {number} t
 */
function charsAt(fromChars, toChars, t, crossing = false) {
    if (t < T_ROLL) {
        return fromChars;
    }
    const ticks = Math.floor((t - T_ROLL) / TICK) + 1;
    return toChars.map((target, i) => {
        if (i === 1) {
            return '.';
        }
        if (i === 0 && crossing) {
            // Crossing an attractor field: the leading tube hesitates between the two fields.
            const lockLate = T_LOCK_INT + 0.32;
            if (t >= lockLate) {
                return target;
            }
            if (t >= T_LOCK_INT - 0.45) {
                return Math.floor(t * 14) % 3 === 0 ? target : fromChars[0];
            }
        }
        const lockAt = i === 0 ? T_LOCK_INT : T_LOCK_FIRST + (i - 2) * T_LOCK_STEP;
        if (t >= lockAt) {
            return target;
        }
        return String(((Number(fromChars[i]) || 0) + ticks) % 10);
    });
}

/** A smooth rise-and-fall: 0 before a, 1 at b, back to 0 at c. */
function bump(t, a, b, c) {
    return t < b ? easeInOut(ramp(t, a, b)) : 1 - easeInOut(ramp(t, b, c));
}

/**
 * Draw one frame of the full-screen scene.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ W: number, H: number, t: number, fromChars: string[], toChars: string[], streaks: ReturnType<typeof makeStreaks>, low: HTMLCanvasElement, streakLow: HTMLCanvasElement, rowCanvas: HTMLCanvasElement, setFor: (w: number, h: number) => ReturnType<typeof buildTubeSet>, crossing?: boolean }} o
 */
function drawScene(ctx, o) {
    const { W, H, t } = o;
    // The clip's 16:9 frame, fitted inside the screen; the background fills the rest.
    const sw = Math.min(W, (H * 16) / 9);
    const sh = (sw * 9) / 16;
    const stage = { x: (W - sw) / 2, y: (H - sh) / 2, w: sw, h: sh };
    drawBackground(ctx, W, H, t, o.streaks, o.low, stage, o.streakLow);

    // Camera: a blurred, dim close-up that pulls back, then the row recedes into the tunnel.
    const intro = easeInOut(ramp(t, 0.1, 1.0));
    const away = ramp(t, 3.45, 4.8);
    const scale = (2.0 - 1.0 * intro) * (1 + 0.025 * ramp(t, 1.0, 3.7)) * (1 - 0.5 * away);
    const tubeW = ((sw * 0.82) / (8 + 7 * GAP_K)) * scale;
    const tubeH = tubeW * TUBE_K;
    const focus = 0.15 * (1 - intro) * (tubeW * (1 + GAP_K)); // close-up sits a little right of centre
    const flare = calmFx ? 0.35 : 1.1;
    const glow = 1
        + flare * bump(t, 0.85, 1.02, 1.45)
        + (t >= T_LOCK_INT ? (calmFx ? 0.3 : 1.2) * (1 - ramp(t, T_LOCK_INT, 3.35)) : 0);
    const lit = (0.55 + 0.45 * ramp(t, 0.45, 0.9)) * (1 - 0.45 * ramp(t, 3.35, 3.9));
    const rowAlpha = ramp(t, 0.05, 0.45) * (1 - ramp(t, 4.2, 4.95));
    const blur = (6 * (1 - ramp(t, 0.3, 1.0)) + 4.5 * ramp(t, 3.35, 4.1)) * (sw / 1280);

    if (rowAlpha > 0) {
        const rc = o.rowCanvas;
        if (rc.width !== W || rc.height !== H) {
            rc.width = W;
            rc.height = H;
        }
        const rg = /** @type {CanvasRenderingContext2D} */ (rc.getContext('2d'));
        rg.clearRect(0, 0, W, H);
        drawTubeRow(rg, {
            chars: charsAt(o.fromChars, o.toChars, t, o.crossing),
            tubeW,
            tubeH,
            cx: W * 0.5 - focus - 0.1 * sw * away, // drifts left as it recedes
            cy: stage.y + sh * (0.5 - 0.03 * (1 - intro) - 0.03 * away),
            glow,
            lit,
            set: o.setFor(tubeW, tubeH),
        });
        ctx.save();
        ctx.globalAlpha = rowAlpha;
        if (blur > 0.25 && 'filter' in ctx) {
            ctx.filter = `blur(${blur.toFixed(2)}px)`;
        }
        ctx.drawImage(rc, 0, 0);
        ctx.restore();
    }

    drawEquations(ctx, stage, t);

    // Fade in from / out to black
    const black = Math.max(1 - ramp(t, 0, 0.3), ramp(t, 5.7, DIVMETER_DURATION));
    if (black > 0) {
        ctx.fillStyle = `rgba(0, 0, 0, ${black})`;
        ctx.fillRect(0, 0, W, H);
    }
}

function tubeSetCache() {
    /** @type {ReturnType<typeof buildTubeSet> | null} */
    let cached = null;
    // Rebuild only when the size changes noticeably (the camera moves continuously).
    return (w, h) => {
        if (!cached || Math.abs(cached.w - w) / w > 0.12) {
            cached = buildTubeSet(w, h);
        }
        return cached;
    };
}

/**
 * Mount the animated meter on a canvas and run it once.
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *   from: string,
 *   to: string,
 *   crossing?: boolean,
 *   onArmDistort?: () => void,
 *   onDone?: () => void,
 * }} opts
 * @returns {() => void} stop
 */
export function runDivergenceScene(canvas, opts) {
    calmFx = reduceFlashing();
    loadHandFont();
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    const fromChars = tubeChars(opts.from);
    const toChars = tubeChars(opts.to);
    const streaks = makeStreaks(52);
    const setFor = tubeSetCache();
    const low = document.createElement('canvas');
    const streakLow = document.createElement('canvas');
    const rowCanvas = document.createElement('canvas');
    const start = performance.now();
    let raf = 0;
    let armed = false;
    let stopped = false;

    const frame = () => {
        if (stopped) {
            return;
        }
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = Math.round(canvas.clientWidth * dpr);
        const H = Math.round(canvas.clientHeight * dpr);
        if (canvas.width !== W || canvas.height !== H) {
            canvas.width = W;
            canvas.height = H;
        }
        const t = (performance.now() - start) / 1000;
        drawScene(ctx, { W, H, t, fromChars, toChars, streaks, low, streakLow, rowCanvas, setFor, crossing: Boolean(opts.crossing) });
        if (!armed && t >= T_ARM_DISTORT) {
            armed = true;
            opts.onArmDistort?.();
        }
        if (t >= DIVMETER_DURATION) {
            stopped = true;
            opts.onDone?.();
            return;
        }
        raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
        stopped = true;
        cancelAnimationFrame(raf);
    };
}

/**
 * Static meter (phone home screen): tubes only, on a transparent canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {string} value
 */
export function drawStaticMeter(canvas, value) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const H = Math.max(1, Math.round(canvas.clientHeight * dpr));
    canvas.width = W;
    canvas.height = H;
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    ctx.clearRect(0, 0, W, H);
    const tubeW = Math.min(W / (8 + 7 * GAP_K), H / TUBE_K);
    const tubeH = tubeW * TUBE_K;
    drawTubeRow(ctx, {
        chars: tubeChars(value),
        tubeW,
        tubeH,
        cx: W / 2,
        cy: H / 2,
        glow: 1,
        set: buildTubeSet(tubeW, tubeH),
    });
}

/** @type {{ key: string, set: ReturnType<typeof buildTubeSet> } | null} */
let rowCache = null;

/**
 * A row of the meter's nixie tubes showing any characters (digits, '.', ':'; anything else
 * leaves that tube unlit, ghost cathodes only). Used by Lab Radio.
 * @param {HTMLCanvasElement} canvas sized by CSS; drawn at device resolution
 * @param {string[]} chars
 * @param {{ alpha?: number, pool?: boolean, foot?: number, span?: number, shadow?: boolean }} [opts]
 *   alpha = lit brightness (paused: dimmer); foot = share of the canvas height below the tube
 *   bases (the board they stand on); span = share of the width the row may use;
 *   shadow = contact shadows on the board; pool = neon glow spilling across the board
 */
export function drawNixieRow(canvas, chars, opts = {}) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const H = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
    }
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    ctx.clearRect(0, 0, W, H);
    const n = chars.length;
    const gapK = GAP_K;
    const foot = Math.max(0, Math.min(0.5, opts.foot ?? 0)) * H;
    const span = Math.max(0.2, Math.min(1, opts.span ?? 1));
    const tubeW = Math.min((W * span) / (n + (n - 1) * gapK), ((H - foot) * 0.97) / TUBE_K);
    const tubeH = tubeW * TUBE_K;
    const key = `${Math.round(tubeW)}x${Math.round(tubeH)}`;
    if (!rowCache || rowCache.key !== key) {
        rowCache = { key, set: buildTubeSet(tubeW, tubeH) };
    }
    const set = rowCache.set;
    const alpha = Math.max(0, Math.min(1, opts.alpha ?? 1));
    const gap = tubeW * gapK;
    const total = n * tubeW + (n - 1) * gap;
    const base = H - foot;
    const y = base - tubeH;
    const x0 = (W - total) / 2;
    const k = tubeW / set.w;
    const pad = set.pad * k;

    // On the board first: contact shadows, then the glow lying flat across it
    for (let i = 0; i < n; i++) {
        const cx = x0 + i * (tubeW + gap) + tubeW / 2;
        if (opts.shadow) {
            ctx.save();
            ctx.translate(cx + tubeW * 0.08, base);
            ctx.scale(1, 0.22);
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, tubeW * 0.75);
            g.addColorStop(0, 'rgba(25, 12, 4, 0.55)');
            g.addColorStop(0.7, 'rgba(25, 12, 4, 0.25)');
            g.addColorStop(1, 'rgba(25, 12, 4, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, tubeW * 0.75, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        if (opts.pool && set.lit.get(chars[i])) {
            ctx.save();
            ctx.translate(cx, base + foot * 0.25);
            ctx.scale(1, 0.3);
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, tubeW * 1.25);
            g.addColorStop(0, `rgba(255, 130, 35, ${0.38 * alpha})`);
            g.addColorStop(1, 'rgba(255, 120, 30, 0)');
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, tubeW * 1.25, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }
    // Then the tubes standing on it
    for (let i = 0; i < n; i++) {
        const x = x0 + i * (tubeW + gap);
        const lit = set.lit.get(chars[i]);
        ctx.drawImage(set.tube, x, y, tubeW, tubeH);
        if (lit && alpha > 0) {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.drawImage(lit, x - pad, y - pad, lit.width * k, lit.height * k);
            ctx.restore();
        }
    }
}

/** @type {Map<string, HTMLCanvasElement>} */
const meterImageCache = new Map();

/**
 * A reading as a small nixie-tube image (offscreen, cached) — used as labels on the
 * worldline map.
 * @param {string} value
 * @param {number} w pixel width
 * @param {number} h pixel height
 * @returns {HTMLCanvasElement}
 */
export function renderMeterImage(value, w, h) {
    const key = `${value}|${w}|${h}`;
    const hit = meterImageCache.get(key);
    if (hit) {
        return hit;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w));
    canvas.height = Math.max(1, Math.round(h));
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    const tubeW = Math.min(canvas.width / (8 + 7 * GAP_K), canvas.height / TUBE_K);
    const tubeH = tubeW * TUBE_K;
    drawTubeRow(ctx, {
        chars: tubeChars(value),
        tubeW,
        tubeH,
        cx: canvas.width / 2,
        cy: canvas.height / 2,
        glow: 1,
        set: buildTubeSet(tubeW, tubeH),
    });
    if (meterImageCache.size > 80) {
        meterImageCache.delete(meterImageCache.keys().next().value);
    }
    meterImageCache.set(key, canvas);
    return canvas;
}
