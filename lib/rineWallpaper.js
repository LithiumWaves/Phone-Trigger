/**
 * RINE wallpapers — the picture behind a conversation's bubbles, chosen per conversation
 * (chat settings ≡ → Wallpaper) with a default for every chat (settings.rineWallpaper).
 *
 * chat.wallpaper / settings.rineWallpaper:
 *   '' (the default) | a preset id | 'phone' (the phone's own wallpaper) | 'url:<link>' (a photo:
 *   one you uploaded, or one from the Data folder)
 */
import { getSettings, saveSettings } from './settings.js';
import { uploadUserFile } from './userFiles.js';

export const RINE_WALL_MAX_BYTES = 8 * 1024 * 1024;

/** Seeded random, so the trees are the same every time. @param {number} seed */
function rng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

/**
 * A bare winter tree as SVG strokes.
 * @param {() => number} r
 * @param {number} x @param {number} y foot of the trunk
 * @param {number} h height
 */
function tree(r, x, y, h) {
    const out = [];
    const branch = (x0, y0, len, ang, w, depth) => {
        const x1 = x0 + Math.cos(ang) * len;
        const y1 = y0 + Math.sin(ang) * len;
        const mx = (x0 + x1) / 2 + (r() - 0.5) * len * 0.25;
        const my = (y0 + y1) / 2 + (r() - 0.5) * len * 0.25;
        out.push(`<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}" stroke-width="${w.toFixed(2)}"/>`);
        if (depth <= 0 || len < 3) {
            return;
        }
        const n = 2 + (r() < 0.45 ? 1 : 0);
        for (let i = 0; i < n; i++) {
            const spread = (i - (n - 1) / 2) * (0.5 + r() * 0.35);
            branch(x1, y1, len * (0.62 + r() * 0.16), ang + spread + (r() - 0.5) * 0.3, w * 0.66, depth - 1);
        }
    };
    branch(x, y, h * 0.34, -Math.PI / 2 + (r() - 0.5) * 0.12, Math.max(1.2, h / 42), 5);
    return out.join('');
}

/** The default backdrop: pale sky, bare trees in the mist, snow on the ground. */
function treesSvg() {
    const r = rng(20101);
    const far = [];
    for (let i = 0; i < 9; i++) {
        far.push(tree(r, 10 + i * 24 + (r() - 0.5) * 10, 236 + r() * 6, 60 + r() * 40));
    }
    const near = [];
    for (const x of [18, 92, 170]) {
        near.push(tree(r, x + (r() - 0.5) * 14, 262, 120 + r() * 40));
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300" preserveAspectRatio="xMidYMax slice">
<defs>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4edf4"/><stop offset=".55" stop-color="#c3d5e3"/><stop offset=".78" stop-color="#d6e2eb"/><stop offset="1" stop-color="#eef3f7"/></linearGradient>
<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9f0f5" stop-opacity="0"/><stop offset=".6" stop-color="#e9f0f5" stop-opacity=".55"/><stop offset="1" stop-color="#f3f6f9" stop-opacity=".9"/></linearGradient>
</defs>
<rect width="200" height="300" fill="url(#s)"/>
<g fill="none" stroke="#8ea8bd" stroke-linecap="round" opacity=".45">${far.join('')}</g>
<rect y="150" width="200" height="150" fill="url(#f)"/>
<g fill="none" stroke="#7690a6" stroke-linecap="round" opacity=".42">${near.join('')}</g>
<path d="M0 262 Q50 254 100 260 T200 256 V300 H0Z" fill="#f2f6f9" opacity=".9"/>
<rect width="200" height="300" fill="#dfe9f1" opacity=".18"/>
</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** Snowflakes over a pale gradient. */
function snowCss() {
    const r = rng(7);
    const flakes = Array.from({ length: 34 }, () => `<circle cx="${(r() * 120).toFixed(1)}" cy="${(r() * 120).toFixed(1)}" r="${(0.6 + r() * 1.4).toFixed(2)}"/>`).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><g fill="#fff" opacity=".8">${flakes}</g></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 0 0 / 120px 120px repeat, linear-gradient(180deg, #b7cadb, #dbe6ee)`;
}

/** @type {{ id: string, name: string, css: () => string }[]} */
export const RINE_WALLS = [
    { id: 'trees', name: 'Winter trees', css: () => `center bottom / cover no-repeat ${treesSvg()}, #c9d9e6` },
    { id: 'snow', name: 'Snowfall', css: snowCss },
    { id: 'sky', name: 'Clear sky', css: () => 'linear-gradient(180deg, #8fc2ec 0%, #c3e0f5 55%, #eef6fb 100%)' },
    { id: 'dusk', name: 'Dusk', css: () => 'linear-gradient(180deg, #4b4f7d 0%, #b07393 48%, #f2b27f 100%)' },
    { id: 'night', name: 'Night', css: () => 'radial-gradient(1px 1px at 20% 30%, #fff, transparent), radial-gradient(1px 1px at 70% 15%, #fff, transparent), radial-gradient(1.2px 1.2px at 45% 60%, #dfe8ff, transparent), radial-gradient(1px 1px at 85% 75%, #fff, transparent), linear-gradient(180deg, #0d1630, #243a63)' },
    { id: 'plain', name: 'Plain', css: () => '#c6d6e3' },
];

/** Memoised preset CSS (the trees are drawn once). */
const cssCache = new Map();

/** @param {string} id */
export function presetCss(id) {
    const w = RINE_WALLS.find((x) => x.id === id) || RINE_WALLS[0];
    if (!cssCache.has(w.id)) {
        cssCache.set(w.id, w.css());
    }
    return cssCache.get(w.id);
}

/** The wallpaper every chat uses unless it has its own. */
export function defaultRineWall() {
    return String(getSettings().rineWallpaper || 'trees');
}

/** @param {string} v */
export function setDefaultRineWall(v) {
    getSettings().rineWallpaper = String(v || 'trees');
    saveSettings();
}

/**
 * The CSS background for a wallpaper value.
 * @param {string} value
 * @param {() => string} [phoneCss] the phone's own wallpaper (for 'phone')
 */
export function wallCss(value, phoneCss) {
    const v = String(value || '');
    if (v.startsWith('url:')) {
        return `center / cover no-repeat url("${v.slice(4).replace(/"/g, '%22')}"), #c6d6e3`;
    }
    if (v === 'phone') {
        return phoneCss?.() || presetCss('trees');
    }
    return presetCss(v || 'trees');
}

/**
 * A chat's background.
 * @param {{ wallpaper?: string } | null | undefined} chat
 * @param {() => string} [phoneCss]
 */
export function chatWallCss(chat, phoneCss) {
    return wallCss(chat?.wallpaper || defaultRineWall(), phoneCss);
}

/** Whether a wallpaper is dark (the day dividers and names then go light). @param {string} value */
export function wallIsDark(value) {
    return ['dusk', 'night'].includes(String(value || ''));
}

/**
 * Upload a picture for a wallpaper; returns its value ('url:<link>').
 * @param {File} file
 */
export async function uploadRineWall(file) {
    const url = await uploadUserFile(file, {
        name: 'rine_wallpaper',
        maxBytes: RINE_WALL_MAX_BYTES,
        types: ['image/'],
        typeError: 'that is not a picture',
        fallbackExt: 'jpg',
    });
    return `url:${url}`;
}
