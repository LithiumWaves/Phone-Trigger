/**
 * Smartphone (touch body) parts: Okabe's SG-001 bumper frame from Steins;Gate 0 (angular
 * corner caps, speaker grilles, strap knob), the status bar marks and notification icons,
 * and the glossy home-screen app tiles — with your own uploaded icons and names.
 *
 * Settings:
 *   homeApps:  string[]               — the apps on the home screen, in order ([] = defaults)
 *   appIcons:  Record<appId, url>     — uploaded icons (used on the home screen and in the drawer)
 *   appLabels: Record<appId, string>  — renamed apps
 */
import { getSettings, saveSettings } from './settings.js';
import { uploadUserFile } from './userFiles.js';

export const APP_ICON_MAX_BYTES = 2 * 1024 * 1024;
export const HOME_SLOTS = 4;

/** @param {unknown} s */
function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// —— Okabe's frame ——

/** Speaker grille dots in a downward triangle. @param {number} cx */
function grille(cx) {
    const rows = [[-15, 15], [-12, 12], [-9, 9], [-6, 6], [-3, 3]];
    const out = [];
    rows.forEach(([a, b], i) => {
        for (let x = a; x <= b + 0.01; x += 5) {
            out.push(`<circle cx="${(cx + x).toFixed(1)}" cy="${10 + i * 5}" r="1.35"/>`);
        }
    });
    return `<g class="pp-sgf-grille">${out.join('')}</g>`;
}

/**
 * The bumper frame drawn over the top and bottom of the face (a 362-wide frame).
 * Colours come from the phone's CSS variables (caps = shell, panels = shell deep).
 */
export function bumperFrameHtml() {
    const top = `<svg class="pp-sgf pp-sgf-top" viewBox="0 0 362 80" preserveAspectRatio="none" aria-hidden="true">
        <defs>
            <linearGradient id="pp-sgf-cap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="pp-sgf-s-hi"/><stop offset=".35" class="pp-sgf-s-cap"/><stop offset="1" class="pp-sgf-s-capd"/></linearGradient>
            <linearGradient id="pp-sgf-mid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="pp-sgf-s-midhi"/><stop offset="1" class="pp-sgf-s-mid"/></linearGradient>
        </defs>
        <rect class="pp-sgf-metal" x="88" y="0" width="186" height="8" rx="2"/>
        <rect x="0" y="5" width="362" height="75" fill="url(#pp-sgf-mid)"/>
        <path class="pp-sgf-facet" d="M96 8L129 80H65Z"/>
        <path class="pp-sgf-facet" d="M266 8L297 80H233Z"/>
        <path class="pp-sgf-shadow" d="M96 8L65 80M266 8L297 80"/>
        <path d="M0 80V10Q0 0 10 0H96V8L65 80Z" fill="url(#pp-sgf-cap)"/>
        <path d="M362 80V10Q362 0 352 0H266V8L297 80Z" fill="url(#pp-sgf-cap)"/>
        <path class="pp-sgf-gloss" d="M3 9Q4 2.5 11 2.5H95M359 9Q358 2.5 351 2.5H267"/>
        <circle class="pp-sgf-cam" cx="181" cy="37" r="3.4"/>
        <rect class="pp-sgf-ear" x="161" y="56" width="40" height="8.5" rx="4.25"/>
    </svg>`;
    const bottom = `<svg class="pp-sgf pp-sgf-bot" viewBox="0 0 362 92" preserveAspectRatio="none" aria-hidden="true">
        <defs>
            <linearGradient id="pp-sgf-capb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="pp-sgf-s-cap"/><stop offset="1" class="pp-sgf-s-capd"/></linearGradient>
            <linearGradient id="pp-sgf-midb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="pp-sgf-s-mid"/><stop offset="1" class="pp-sgf-s-midlo"/></linearGradient>
        </defs>
        <rect x="0" y="0" width="362" height="88" fill="url(#pp-sgf-midb)"/>
        <path class="pp-sgf-facet" d="M65 0H131L97 72Z"/>
        <path class="pp-sgf-facet" d="M231 0H297L265 72Z"/>
        ${grille(97)}${grille(265)}
        <path class="pp-sgf-shadow" d="M65 0L97 72M297 0L265 72"/>
        <path d="M0 0H65L97 72V92H10Q0 92 0 82Z" fill="url(#pp-sgf-capb)"/>
        <path d="M362 0H297L265 72V92H352Q362 92 362 82Z" fill="url(#pp-sgf-capb)"/>
        <path class="pp-sgf-gloss" d="M2 3H63M360 3H299"/>
        <path class="pp-sgf-slot" d="M140 60H222L228 91H134Z"/>
        <path class="pp-sgf-lip" d="M150 66H212L216 91H146Z"/>
        <path class="pp-sgf-gloss" d="M151 66.5H211"/>
        <g class="pp-sgf-knob" transform="translate(347 66) rotate(56)">
            <rect class="pp-sgf-knob-sleeve" x="-4" y="-10" width="26" height="20" rx="3"/>
            <path class="pp-sgf-gloss" d="M-1 -7H19"/>
            <rect class="pp-sgf-knob-ring" x="20" y="-11.5" width="5" height="23" rx="1.5"/>
            <rect class="pp-sgf-knob-cap" x="24" y="-12.5" width="22" height="25" rx="4"/>
            <path class="pp-sgf-knurl" d="M28 -12V12M31.5 -12V12M35 -12V12M38.5 -12V12M42 -12V12"/>
        </g>
    </svg>`;
    return top + bottom;
}

/** The strap knob's outline alone: stacked behind the frame to give it depth (lib/phone3d.js). */
export function knobHtml() {
    return `<svg class="pp-sgf pp-sgf-bot" viewBox="0 0 362 92" preserveAspectRatio="none" aria-hidden="true"><g transform="translate(347 66) rotate(56)"><rect x="-4" y="-10" width="26" height="20" rx="3"/><rect x="24" y="-12.5" width="22" height="25" rx="4"/></g></svg>`;
}

/**
 * The black shapes on the back of Okabe's smartphone, on a 360 × 748 box: a harlequin lattice
 * with a V from the top edge (the camera sits in it), a diamond either side of it, one big
 * diamond in the centre, a diamond either side of the Λ rising from the bottom edge, and the
 * red between them running in diagonal bands.
 */
export const OKABE_BACK_BLACK = [
    'M90 0H270L180 180Z',
    'M98 87L153 197L98 307L43 197Z',
    'M262 87L317 197L262 307L207 197Z',
    'M180 214L260 374L180 534L100 374Z',
    'M98 441L153 551L98 661L43 551Z',
    'M262 441L317 551L262 661L207 551Z',
    'M90 748H270L180 568Z',
].join('');

/**
 * The back of Okabe's smartphone (S;G0): crimson, red corner caps, and the black lattice of
 * OKABE_BACK_BLACK between them. Drawn on a 360 × 748 box, the back's own proportions.
 */
export function okabeBackSvg() {
    const cap = (d) => `<path class="pp-ob-cap" d="${d}"/>`;
    return `<svg class="pp-ob" viewBox="0 0 360 748" preserveAspectRatio="none" aria-hidden="true">
        <defs>
            <linearGradient id="pp-ob-body" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" class="pp-ob-s-edge"/><stop offset=".09" class="pp-ob-s-red"/><stop offset=".5" class="pp-ob-s-hi"/><stop offset=".91" class="pp-ob-s-red"/><stop offset="1" class="pp-ob-s-edge"/>
            </linearGradient>
            <linearGradient id="pp-ob-black" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#231b1d"/><stop offset=".45" stop-color="#0b0809"/><stop offset="1" stop-color="#030203"/>
            </linearGradient>
            <linearGradient id="pp-ob-capg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" class="pp-ob-s-caphi"/><stop offset=".5" class="pp-ob-s-red"/><stop offset="1" class="pp-ob-s-deep"/>
            </linearGradient>
            <radialGradient id="pp-ob-lens" cx=".4" cy=".35" r=".7">
                <stop offset="0" stop-color="#c9cdec"/><stop offset=".6" stop-color="#9ea3d2"/><stop offset="1" stop-color="#7d82b4"/>
            </radialGradient>
        </defs>
        <rect width="360" height="748" rx="30" fill="url(#pp-ob-body)"/>
        <path class="pp-ob-black" d="${OKABE_BACK_BLACK}"/>
        <path class="pp-ob-gloss" d="M96 4H264M48 195L96 99M208 195L256 99M106 372L176 232M48 549L96 453M208 549L256 453"/>
        ${cap('M0 76V30Q0 0 30 0H90L114 70Z')}
        ${cap('M360 76V30Q360 0 330 0H270L246 70Z')}
        ${cap('M0 672V718Q0 748 30 748H90L114 678Z')}
        ${cap('M360 672V718Q360 748 330 748H270L246 678Z')}
        <path class="pp-ob-seam" d="M0 76L114 70L90 0M360 76L246 70L270 0M0 672L114 678L90 748M360 672L246 678L270 748"/>
        <path class="pp-ob-facet" d="M30 0L58 72M330 0L302 72M30 748L58 676M330 748L302 676"/>
        <path class="pp-ob-capgloss" d="M8 30Q8 7 32 7H86M352 30Q352 7 328 7H274"/>
        <circle cx="180" cy="52" r="11.5" fill="url(#pp-ob-lens)" stroke="#2a2630" stroke-width="1.4"/>
        <circle cx="177" cy="48.5" r="2.6" fill="#fff" opacity=".45"/>
        <rect x="1" y="1" width="358" height="746" rx="29" class="pp-ob-rim"/>
    </svg>`;
}

// —— Status bar ——

/** The Xp mark (Okabe's frame) — an orange X with a small P. */
export const XP_MARK = `<svg class="pp-xp" viewBox="0 0 24 14" aria-hidden="true"><defs><linearGradient id="pp-xp-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd84a"/><stop offset=".55" stop-color="#ff9a1a"/><stop offset="1" stop-color="#ef5a0c"/></linearGradient></defs><path d="M1.5 1.5H6L8.2 5.2L11 1.5H14.6L10.1 7L13.4 12.6H8.9L6.8 9L4 12.6H.3L4.9 7Z" fill="url(#pp-xp-g)"/><path d="M15.4 5H19.3Q22.2 5 21.8 7.4Q21.4 9.6 18.6 9.6H17.4L16.8 12.6H14.6ZM17.8 7.9H18.7Q19.7 7.9 19.8 7.3Q19.9 6.7 19 6.7H18.1Z" fill="url(#pp-xp-g)"/></svg>`;

const NOTE_SVG = {
    mail: '<svg viewBox="0 0 16 12" aria-hidden="true"><rect x="1" y="1.5" width="14" height="9.5" rx="1.2" fill="currentColor"/><path d="M1.6 2.2L8 7.2L14.4 2.2" fill="none" stroke="#000" stroke-width="1.3"/></svg>',
    rine: '<svg viewBox="0 0 16 13" aria-hidden="true"><path d="M2.5 1H13.5Q15 1 15 2.5V8Q15 9.5 13.5 9.5H7L3.8 12V9.5H2.5Q1 9.5 1 8V2.5Q1 1 2.5 1Z" fill="currentColor"/><circle cx="5" cy="5.3" r="1" fill="#000"/><circle cx="8" cy="5.3" r="1" fill="#000"/><circle cx="11" cy="5.3" r="1" fill="#000"/></svg>',
    call: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.2 1.2L5.4 3.8L4.2 5.6Q5.4 8.4 8.4 9.8L10.2 8.6L12.8 10.8L11.6 12.6Q10.6 13.4 8.4 12.4Q3.6 10 1.6 5.4Q.7 3.3 1.5 2.3Z" fill="currentColor"/></svg>',
};

/** @param {{ mail?: number, rine?: number, missed?: number }} n */
export function noteIconsHtml(n) {
    return [
        n.mail ? `<i class="pp-note" title="${n.mail} new mail">${NOTE_SVG.mail}</i>` : '',
        n.rine ? `<i class="pp-note" title="${n.rine} new RINE">${NOTE_SVG.rine}</i>` : '',
        n.missed ? `<i class="pp-note" title="${n.missed} missed call${n.missed === 1 ? '' : 's'}">${NOTE_SVG.call}</i>` : '',
    ].join('');
}

/** Blue signal bars and battery for touch phones. */
export const SMART_SIGNAL = '<svg class="pp-sbars" viewBox="0 0 17 12" aria-hidden="true"><rect x="0" y="9" width="2.4" height="3"/><rect x="3.6" y="7" width="2.4" height="5"/><rect x="7.2" y="5" width="2.4" height="7"/><rect x="10.8" y="2.6" width="2.4" height="9.4"/><rect x="14.4" y="0" width="2.4" height="12"/></svg>';
export const SMART_BATT = '<svg class="pp-sbatt" viewBox="0 0 26 12" aria-hidden="true"><rect x=".8" y=".8" width="22" height="10.4" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="23.6" y="3.6" width="2" height="4.8" rx=".8"/><rect x="2.8" y="2.8" width="18" height="6.4" rx="1"/></svg>';

// —— App tiles ——

/** Tile colours (top, middle, bottom of the gloss) and glyphs. */
const TILES = {
    call: {
        c: ['#e4f5fe', '#93d2f2', '#3f9ad6'],
        g: '<path d="M14 25Q14 17 32 17Q50 17 50 25V29Q50 31 47.5 31H42.5Q40 31 40 28.5V25.5Q32 23.5 24 25.5V28.5Q24 31 21.5 31H16.5Q14 31 14 29Z" fill="#2d6fb2"/><path d="M22 33Q24 30 28 30H36Q40 30 42 33L47 46Q48 49 45 49H19Q16 49 17 46Z" fill="#2d6fb2"/><circle cx="32" cy="40" r="5.6" fill="#e9f6fd"/><circle cx="32" cy="40" r="2.4" fill="#2d6fb2"/><path d="M15 24Q15 18.5 32 18.5" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.6"/>',
    },
    rine: {
        c: ['#e2fde5', '#6fe07a', '#16a22b'],
        g: '<path d="M14 21Q14 15 20 15H44Q50 15 50 21V36Q50 42 44 42H29L20 49V42H20Q14 42 14 36Z" fill="#fff"/><circle cx="25" cy="28.5" r="5.2" fill="none" stroke="#167a25" stroke-width="2.6"/><circle cx="39" cy="28.5" r="5.2" fill="none" stroke="#167a25" stroke-width="2.6"/><path d="M30.2 28Q32 26.4 33.8 28M19.8 27.2L16 25.4M44.2 27.2L48 25.4" fill="none" stroke="#167a25" stroke-width="2.2" stroke-linecap="round"/>',
    },
    dmail: {
        c: ['#ffe39a', '#fba12c', '#e2560c'],
        g: '<rect x="13" y="19" width="38" height="27" rx="3" fill="#fff"/><path d="M14.5 21L32 34.5L49.5 21" fill="none" stroke="#e9701a" stroke-width="2.6" stroke-linejoin="round"/><path d="M36 8L27 30H33L29 44L41 22H34.5L38.5 8Z" fill="#fff" stroke="#e2560c" stroke-width="1.6" stroke-linejoin="round"/>',
    },
    settings: {
        c: ['#dde4ea', '#a5b3c0', '#66798b'],
        g: '<path d="M44.5 13.5A9 9 0 0 0 35.2 25.4L16.5 44.1A3.4 3.4 0 0 0 21.3 48.9L40 30.2A9 9 0 0 0 51.9 20.9L46.6 26.2L40.6 25.2L39.6 19.2L44.9 13.9Z" fill="#fff"/><path d="M47 43.5L28.3 24.8L24.6 20.4L18.6 16.6L16.4 18.8L20.2 24.8L24.6 28.5L43.3 47.2Q45.5 49.4 47.3 47.6L47.4 47.5Q49.2 45.7 47 43.5Z" fill="#fff" stroke="#66798b" stroke-width="1.4"/>',
    },
    mail: {
        c: ['#d9e8ff', '#79a6f4', '#2f62cf'],
        g: '<rect x="12" y="18" width="40" height="28" rx="3.5" fill="#fff"/><path d="M13.5 20L32 34L50.5 20" fill="none" stroke="#3567cf" stroke-width="2.6" stroke-linejoin="round"/>',
    },
    clock: {
        c: ['#f1f2f6', '#b9bdca', '#6e7387'],
        g: '<circle cx="32" cy="32" r="17" fill="#fff"/><circle cx="32" cy="32" r="17" fill="none" stroke="#5b6076" stroke-width="2"/><path d="M32 20V32L40 37" fill="none" stroke="#3a3f52" stroke-width="3" stroke-linecap="round"/>',
    },
    worldline: {
        c: ['#e3dbff', '#9d82f3', '#5634c4'],
        g: '<rect x="12" y="20" width="40" height="24" rx="3" fill="#1b0f2e"/><text x="32" y="38.5" font-family="Consolas, monospace" font-size="14" font-weight="700" fill="#ffb347" text-anchor="middle">1.048</text>',
    },
    timeleap: {
        c: ['#ffd8e6', '#f06d9f', '#bd2766'],
        g: '<path d="M18 36V31Q18 17 32 17Q46 17 46 31V36" fill="none" stroke="#fff" stroke-width="4"/><rect x="13" y="32" width="9" height="15" rx="3" fill="#fff"/><rect x="42" y="32" width="9" height="15" rx="3" fill="#fff"/>',
    },
    board: {
        c: ['#fff0c4', '#f4c652', '#c98b12'],
        g: '<text x="32" y="43" font-family="Arial Black, Arial, sans-serif" font-size="30" font-weight="900" fill="#fff" text-anchor="middle">@</text>',
    },
    grab: {
        c: ['#e8e8ea', '#b0b1b8', '#6c6e78'],
        g: '<rect x="23" y="12" width="18" height="40" rx="4" fill="#fff"/><rect x="26" y="17" width="12" height="22" rx="1" fill="#6c6e78"/><circle cx="32" cy="45" r="2.2" fill="#6c6e78"/>',
    },
    contacts: {
        c: ['#fdebd3', '#e3b071', '#a9652a'],
        g: '<rect x="15" y="10" width="31" height="44" rx="4" fill="#fff"/><rect x="15" y="10" width="6" height="44" rx="3" fill="#f3dfc4"/><rect x="45" y="15" width="5.5" height="8" rx="2" fill="#fff" fill-opacity=".85"/><rect x="45" y="27" width="5.5" height="8" rx="2" fill="#fff" fill-opacity=".85"/><rect x="45" y="39" width="5.5" height="8" rx="2" fill="#fff" fill-opacity=".85"/><circle cx="33.5" cy="27" r="6.4" fill="#a9652a"/><path d="M22.5 45.5Q22.5 35.5 33.5 35.5Q44.5 35.5 44.5 45.5Z" fill="#a9652a"/>',
    },
    data: {
        c: ['#d9f7f3', '#5ccdc1', '#178c87'],
        g: '<path d="M10 20Q10 16 14 16H25.5L30 20.5H50Q54 20.5 54 24.5V45Q54 49 50 49H14Q10 49 10 45Z" fill="#fff"/><rect x="17" y="26" width="30" height="17" rx="2" fill="#178c87"/><path d="M17 43L26.5 32.5L33 39L37.5 34.5L47 43Z" fill="#c4f2ec"/><circle cx="40.5" cy="30.5" r="2.7" fill="#ffd25a"/>',
    },
    sern: {
        c: ['#3a3f46', '#1d2127', '#07090c'],
        g: '<ellipse cx="32" cy="16" rx="16" ry="5.5" fill="#57e389"/><path d="M16 16V46Q16 51.5 32 51.5Q48 51.5 48 46V16Q48 21.5 32 21.5Q16 21.5 16 16Z" fill="#1f8a4c"/><path d="M16 26Q16 31.5 32 31.5Q48 31.5 48 26M16 36Q16 41.5 32 41.5Q48 41.5 48 36" fill="none" stroke="#57e389" stroke-width="2"/><circle cx="42" cy="45" r="3" fill="#ff4d3d"/>',
    },
};
/** Built-in tile for apps added by features (RINE's id is 'app:rine'). */
const ALIASES = { 'app:rine': 'rine', 'app:contacts': 'contacts', 'app:data': 'data', 'app:sern': 'sern' };

/** On a smartphone the call app is the Phone. */
const SMART_LABELS = { call: 'Phone' };

/**
 * The name an app shows on the home screen.
 * @param {string} id @param {string} fallback @param {boolean} okabe
 */
export function appLabel(id, fallback, okabe) {
    const own = String(getSettings().appLabels?.[id] || '').trim();
    void okabe;
    return own || SMART_LABELS[id] || fallback;
}

/** @param {string} id */
export function customIcon(id) {
    return String(getSettings().appIcons?.[id] || '');
}

/**
 * A glossy rounded app tile.
 * @param {string} id menu item id
 * @param {string} glyph fallback glyph (the phone's pixel icon) for apps without a built-in tile
 */
export function appTileHtml(id, glyph = '') {
    const own = customIcon(id);
    if (own) {
        return `<span class="pp-tile pp-tile-own"><img src="${esc(own)}" alt="" draggable="false"></span>`;
    }
    const t = TILES[ALIASES[id] || id];
    if (!t) {
        return `<span class="pp-tile" style="--t0:#e6eaef;--t1:#9aa7b6;--t2:#5a6a7d"><span class="pp-tile-glyph">${glyph}</span></span>`;
    }
    return `<span class="pp-tile" style="--t0:${t.c[0]};--t1:${t.c[1]};--t2:${t.c[2]}"><svg viewBox="0 0 64 64" aria-hidden="true">${t.g}</svg></span>`;
}

/**
 * The apps on the home screen.
 * @param {string[]} available ids that can be opened right now
 * @param {{ dmail: boolean }} on
 */
export function homeApps(available, on) {
    const own = Array.isArray(getSettings().homeApps) ? getSettings().homeApps.filter((id) => available.includes(id)) : [];
    if (own.length) {
        return own.slice(0, HOME_SLOTS);
    }
    const want = ['call', 'app:rine', on.dmail ? 'dmail' : 'clock', 'settings', 'mail', 'clock'];
    const out = [];
    for (const id of want) {
        if (available.includes(id) && !out.includes(id)) {
            out.push(id);
        }
    }
    return out.slice(0, HOME_SLOTS);
}

/** @param {string[]} ids */
export function setHomeApps(ids) {
    getSettings().homeApps = ids.slice(0, HOME_SLOTS);
    saveSettings();
}

/** @param {string} id @param {string} label */
export function setAppLabel(id, label) {
    const s = getSettings();
    s.appLabels = { ...(s.appLabels || {}) };
    if (String(label || '').trim()) {
        s.appLabels[id] = String(label).trim().slice(0, 16);
    } else {
        delete s.appLabels[id];
    }
    saveSettings();
}

/** @param {string} id @param {string} url ('' = the built-in icon) */
export function setAppIcon(id, url) {
    const s = getSettings();
    s.appIcons = { ...(s.appIcons || {}) };
    if (url) {
        s.appIcons[id] = url;
    } else {
        delete s.appIcons[id];
    }
    saveSettings();
}

/** Upload a picture for an app icon; returns its link. @param {File} file */
export function uploadAppIcon(file) {
    return uploadUserFile(file, {
        name: 'app_icon',
        maxBytes: APP_ICON_MAX_BYTES,
        types: ['image/'],
        typeError: 'that is not a picture',
        fallbackExt: 'png',
    });
}

/** Dock icons for the soft keys of a smartphone. */
export const DOCK_ICONS = {
    Home: '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 1.5L1.5 10.5H4.6V20.5H10V14.5H14V20.5H19.4V10.5H22.5Z" fill="currentColor"/><rect x="15.5" y="3" width="3" height="5" fill="currentColor"/></svg>',
    Mail: '<svg viewBox="0 0 24 18" aria-hidden="true"><rect x="1.5" y="2" width="21" height="14" rx="1.5" fill="currentColor"/><path d="M2.5 3L12 10.5L21.5 3" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="1.6"/></svg>',
    Menu: '<svg viewBox="0 0 24 20" aria-hidden="true"><rect x="2" y="2" width="20" height="3.6" rx="1" fill="currentColor"/><rect x="2" y="8.2" width="20" height="3.6" rx="1" fill="currentColor"/><rect x="2" y="14.4" width="20" height="3.6" rx="1" fill="currentColor"/></svg>',
    Back: '<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M9 3L2 10L9 17V12.2Q17 11.8 22 17.5Q20.6 8.2 9 7.8Z" fill="currentColor"/></svg>',
};
