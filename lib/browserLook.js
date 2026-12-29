/**
 * A site's own web design, written by the model once per site in one short line (about forty
 * tokens) and kept with the site, so its pages cost nothing extra:
 *
 *   bg:#0d1117 ink:#e6edf3 accent:#ff4f8b font:mono corners:sharp pattern:grid header:banner
 *
 * It becomes CSS variables and a few switches on the page (the "own" look, before the three
 * built-in ones). Anything missing or unreadable falls back to something sensible.
 */

export const LOOK_FONTS = ['sans', 'serif', 'mono', 'round', 'display', 'hand', 'pixel'];
export const LOOK_CORNERS = ['sharp', 'soft', 'round'];
export const LOOK_PATTERNS = ['none', 'dots', 'grid', 'stripes', 'waves', 'checks', 'stars'];
export const LOOK_HEADERS = ['bar', 'plain', 'banner', 'center'];

/** What the model is asked to write (one line). */
export const LOOK_SPEC = `bg:#hex ink:#hex accent:#hex font:${LOOK_FONTS.join('|')} corners:${LOOK_CORNERS.join('|')} pattern:${LOOK_PATTERNS.join('|')} header:${LOOK_HEADERS.join('|')}`;

/**
 * @typedef {{ bg: string, ink: string, accent: string, font: string, corners: string, pattern: string, header: string }} Look
 */

/** @param {any} v */
function hex(v) {
    const m = String(v || '').trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!m) {
        return '';
    }
    const h = m[1].length === 3 ? m[1].split('').map((x) => x + x).join('') : m[1];
    return `#${h.toLowerCase()}`;
}

/** @param {string} h #rrggbb @returns {number[]} */
function rgb(h) {
    return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
}

/** Relative luminance (0 dark … 1 light). @param {string} h */
function lum(h) {
    const [r, g, b] = rgb(h).map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** @param {string} a @param {string} b */
function contrast(a, b) {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
}

/** a mixed toward b by t (0…1). @param {string} a @param {string} b @param {number} t */
function mix(a, b, t) {
    const A = rgb(a);
    const B = rgb(b);
    return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Read a look from what the model wrote (a line, or an object).
 * @param {any} raw
 * @returns {Look | null}
 */
export function parseLook(raw) {
    /** @type {Record<string, string>} */
    const kv = {};
    if (raw && typeof raw === 'object') {
        for (const [k, v] of Object.entries(raw)) {
            kv[k.toLowerCase()] = String(v);
        }
    } else {
        for (const m of String(raw || '').matchAll(/([a-z]+)\s*[:=]\s*(#?[\w-]+)/gi)) {
            kv[m[1].toLowerCase()] = m[2];
        }
    }
    const pick = (v, list, def) => (list.includes(String(v || '').toLowerCase()) ? String(v).toLowerCase() : def);
    const bg = hex(kv.bg || kv.background);
    const accent = hex(kv.accent || kv.color || kv.brand);
    if (!bg && !accent) {
        return null;
    }
    const base = bg || '#ffffff';
    let ink = hex(kv.ink || kv.text || kv.fg);
    if (!ink || contrast(ink, base) < 4.5) {
        ink = lum(base) > 0.4 ? '#16181d' : '#eef0f4';
    }
    return {
        bg: base,
        ink,
        accent: accent || mix(ink, base, 0.3),
        font: pick(kv.font, LOOK_FONTS, 'sans'),
        corners: pick(kv.corners || kv.corner, LOOK_CORNERS, 'soft'),
        pattern: pick(kv.pattern, LOOK_PATTERNS, 'none'),
        header: pick(kv.header, LOOK_HEADERS, 'bar'),
    };
}

const FONTS = {
    sans: '-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    serif: 'Georgia, "Times New Roman", "Hiragino Mincho ProN", serif',
    mono: 'Consolas, "SFMono-Regular", "Courier New", monospace',
    round: '"Arial Rounded MT Bold", "Varela Round", "Nunito", "Hiragino Maru Gothic Pro", sans-serif',
    display: '"Trebuchet MS", "Segoe UI", Arial, sans-serif',
    hand: '"Comic Sans MS", "Comic Neue", "Chalkboard SE", cursive',
    pixel: '"Press Start 2P", "VT323", "Courier New", monospace',
};
const HEAD_FONTS = {
    ...FONTS,
    display: 'Impact, "Arial Black", "Haettenschweiler", sans-serif',
};

/**
 * The page's CSS variables for a look.
 * @param {Look} l
 */
export function lookStyle(l) {
    const dark = lum(l.bg) < 0.25;
    const onAccent = contrast('#ffffff', l.accent) >= 3 ? '#ffffff' : '#16181d';
    // The accent as text has to read on the page.
    const accentText = contrast(l.accent, l.bg) >= 3 ? l.accent : mix(l.accent, l.ink, 0.55);
    const vars = {
        '--pw-c': l.accent,
        '--pw-ct': accentText,
        '--pw-on-c': onAccent,
        '--pw-bg': l.bg,
        '--pw-ink': l.ink,
        '--pw-card': mix(l.bg, l.ink, dark ? 0.08 : 0.035),
        '--pw-card2': mix(l.bg, l.ink, dark ? 0.14 : 0.07),
        '--pw-line': mix(l.bg, l.ink, dark ? 0.2 : 0.12),
        '--pw-mute': mix(l.ink, l.bg, 0.42),
        '--pw-pat': mix(l.bg, l.ink, dark ? 0.1 : 0.06),
        '--pw-tint': mix(l.bg, l.accent, dark ? 0.22 : 0.1),
        '--pw-r': l.corners === 'sharp' ? '0px' : l.corners === 'round' ? '14px' : '6px',
        '--pw-font': FONTS[l.font] || FONTS.sans,
        '--pw-hfont': HEAD_FONTS[l.font] || FONTS.sans,
    };
    return Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';');
}

/** The switches the CSS reads. @param {Look} l */
export function lookAttrs(l) {
    return `data-pat="${l.pattern}" data-head="${l.header}" data-font="${l.font}" data-dark="${lum(l.bg) < 0.25 ? 1 : 0}"`;
}
