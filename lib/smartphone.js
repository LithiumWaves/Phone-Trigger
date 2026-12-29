/**
 * Smartphone (touch body) parts: Okabe's SG-001 bumper frame from Steins;Gate 0 (angular
 * corner caps, speaker grilles, strap knob), Maho's WOKIA body, the status bar marks and notification icons,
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

// —— Maho's frame (WOKIA) ——
//
// Maho Hiyajo's touchscreen phone in Steins;Gate 0: a silver body that flares out to its widest
// at the bottom of the screen and narrows again into two feet, navy below with a mint neon
// stripe down each side and a neon U between the feet, the WOKIA mark on a navy bowl under the
// screen and a recessed tray holding a navy home key.
//
// Everything is drawn in the reference screenshot's own pixels (the body spans x 156-880,
// y 100-1487 there, so the viewBox is "156 100 724 1387"); the CSS in style.css sizes the
// face to the same proportions, so the glass lands on x 264-772, y 207-1106.
// Colours: silver = shell (--pp-red), navy = shell deep (--pp-red-deep), neon = the accent.

/** The body outline: arched top, sides flaring to x 156 / 880 at y 895, two feet. */
const WK_BODY = 'M236 165Q238 132 262 119Q518 83 774 119Q798 132 800 165Q846 500 880 895Q881 912 876 922L760 1440C757 1468 718 1486 678 1487L652 1487L630 1449Q628 1443 620 1443L416 1443Q408 1443 406 1449L384 1487L358 1487C318 1486 279 1468 276 1440L160 922Q155 912 156 895Q190 500 236 165Z';

/** Where the silver gives way to navy, left half (mirrored for the right). */
const WK_SHIELD_L = [[169, 942], [182, 958], [196, 984], [204, 1000], [228, 1050], [252, 1100], [268, 1130], [283, 1165], [295, 1200], [311, 1250], [327, 1300], [333, 1325], [341, 1340], [352, 1350], [372, 1353], [518, 1354]];

/** The neon stripe down the left side: its outer and inner edge, top to bottom. */
const WK_STRIPE_OUT = [[195, 1064], [200, 1080], [203, 1098], [207, 1120], [214, 1136], [223, 1150], [235, 1173], [247, 1200], [262, 1240], [282, 1300], [295, 1350], [306, 1400], [314, 1440], [319, 1470], [323, 1490]];
const WK_STRIPE_IN = [[195, 1064], [206, 1080], [214, 1094], [222, 1108], [230, 1124], [238, 1141], [245, 1157], [253, 1177], [262, 1200], [276, 1240], [294, 1300], [306, 1350], [316, 1400], [324, 1440], [328, 1470], [331, 1490]];

/** @param {number[][]} pts @returns {string} a smooth curve through the points (Catmull-Rom) */
function smooth(pts) {
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
        const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
        const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
        const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
        d += `C${c1.map((v) => v.toFixed(1)).join(' ')} ${c2.map((v) => v.toFixed(1)).join(' ')} ${p2[0]} ${p2[1]}`;
    }
    return d;
}

/** The same points mirrored about the body's centre line (x 518), in reverse order. */
const mirror = (pts) => pts.map(([x, y]) => [1036 - x, y]).reverse();

/** Silver above the navy: everything over the shield line (wide at the top, clipped to the body). */
function shieldPath() {
    const right = mirror(WK_SHIELD_L);
    return `M60 880L150 930${smooth(WK_SHIELD_L).replace(/^M/, 'L')}${smooth(right).replace(/^M[^C]*/, '')}L886 930L976 880Z`;
}

/** One neon stripe (left); the right one is the same, flipped. */
function stripePath() {
    const back = [...WK_STRIPE_IN].reverse();
    return `${smooth(WK_STRIPE_OUT)}L${back[0][0]} ${back[0][1]}${smooth(back).replace(/^M[^C]*/, '')}Z`;
}

/** Speaker holes beside the WOKIA mark: rows of 4, 3 and 2, the left group. */
function wkGrille() {
    const rows = [[319, 1124, 4], [330.5, 1137.5, 3], [342, 1151, 2]];
    return rows.flatMap(([x0, y, n]) => Array.from({ length: n }, (_, i) => `<circle cx="${x0 + i * 23}" cy="${y}" r="3.7"/>`)).join('');
}

/** The little 3 × 3 staggered dot patch at each end of the home key. @param {number} cx */
function wkKeyDots(cx) {
    const out = [];
    for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 3; c++) {
            if ((r + c) % 2 === 0) {
                out.push(`<circle cx="${cx - 9 + c * 9}" cy="${1267 + r * 6.5}" r="1.5"/>`);
            }
        }
    }
    return out.join('');
}

/** The silver/navy body with the neon stripes, shared by the front and the back. */
/** @param {string} id @param {{ back?: boolean }} [o] back = no front-side edge shading (a hard box there) */
function wkShell(id, o = {}) {
    return `
        <path class="pp-wk-silver" d="${WK_BODY}"/>
        <g clip-path="url(#${id}-body)">
            <rect x="150" y="96" width="740" height="1400" fill="url(#${id}-side)"/>
            ${o.back ? '' : `<rect x="790" y="96" width="100" height="830" fill="url(#${id}-rside)"/>`}
            <path class="pp-wk-navy" d="M140 925H900V1500H140Z"/>
            <rect x="140" y="925" width="760" height="575" fill="url(#${id}-navyg)"/>
            <path class="pp-wk-silver" d="${shieldPath()}"/>
            <path d="${shieldPath()}" fill="url(#${id}-side)"/>
            <path class="pp-wk-edge" d="${smooth(WK_SHIELD_L)}${smooth(mirror(WK_SHIELD_L)).replace(/^M[^C]*/, '')}"/>
            <g filter="url(#${id}-glow)" opacity=".55">
                <path class="pp-wk-neon" d="${stripePath()}"/>
                <path class="pp-wk-neon" d="${stripePath()}" transform="matrix(-1 0 0 1 1036 0)"/>
                <path class="pp-wk-u" d="M363 1492L371 1432Q373 1421 385 1421H651Q663 1421 665 1432L673 1492"/>
            </g>
            <path class="pp-wk-neon" d="${stripePath()}"/>
            <path class="pp-wk-neon" d="${stripePath()}" transform="matrix(-1 0 0 1 1036 0)"/>
            <path class="pp-wk-u" d="M363 1492L371 1432Q373 1421 385 1421H651Q663 1421 665 1432L673 1492"/>
        </g>
        <path class="pp-wk-rimline" d="${WK_BODY}"/>`;
}

/** Gradients the shell needs (ids prefixed so the front and back don't clash). @param {string} id */
function wkDefs(id) {
    return `
        <clipPath id="${id}-body"><path d="${WK_BODY}"/></clipPath>
        <linearGradient id="${id}-side" gradientUnits="userSpaceOnUse" x1="156" y1="0" x2="880" y2="0">
            <stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".028" stop-color="#fff" stop-opacity=".1"/>
            <stop offset=".1" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".08"/>
            <stop offset=".86" stop-color="#000" stop-opacity=".07"/><stop offset=".97" stop-color="#000" stop-opacity=".07"/>
            <stop offset="1" stop-color="#fff" stop-opacity=".3"/>
        </linearGradient>
        <linearGradient id="${id}-rside" gradientUnits="userSpaceOnUse" x1="0" y1="200" x2="0" y2="900">
            <stop offset="0" stop-color="#000" stop-opacity=".07"/><stop offset=".45" stop-color="#000" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity=".16"/>
        </linearGradient>
        <linearGradient id="${id}-navyg" gradientUnits="userSpaceOnUse" x1="0" y1="925" x2="0" y2="1490">
            <stop offset="0" stop-color="#000" stop-opacity=".12"/><stop offset=".6" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/>
        </linearGradient>
        <filter id="${id}-glow" x="100" y="1000" width="840" height="520" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="3.5"/></filter>`;
}

/**
 * A small WOKIA for the Phones menu previews, in the reference's coordinates (wrap it in a
 * transform). Plain fills from the spec, since the preview SVG stands alone.
 * @param {{ silver: string, navy: string, neon: string, screen: string, uid: string, back?: boolean }} o
 */
export function wokiaMiniSvg(o) {
    const body = `pp-wkm-${o.uid}${o.back ? 'b' : 'f'}`;
    const neon = `<path fill="${o.neon}" d="${stripePath()}"/><path fill="${o.neon}" d="${stripePath()}" transform="matrix(-1 0 0 1 1036 0)"/><path fill="none" stroke="${o.neon}" stroke-width="10" d="M363 1492L371 1432Q373 1421 385 1421H651Q663 1421 665 1432L673 1492"/>`;
    const face = o.back
        ? `<rect fill="${o.navy}" x="453" y="170" width="130" height="64" rx="16"/><circle cx="490" cy="202" r="18" fill="#3a6aa8"/><text x="518" y="760" text-anchor="middle" font-family="Arial, sans-serif" font-style="italic" font-weight="700" font-size="60" fill="${o.navy}">WOKIA</text>`
        : `<rect x="264" y="207" width="508" height="899" fill="${o.screen}"/><path fill="${o.navy}" d="M264 1104H772C760 1150 680 1186 518 1187C356 1186 276 1150 264 1104Z"/><path fill="#eef1f3" d="M370 1214H666Q676 1214 677 1224L699 1306Q701 1320 688 1322Q518 1330 348 1322Q335 1320 337 1306L359 1224Q360 1214 370 1214Z"/><rect fill="${o.navy}" x="433" y="1253" width="170" height="46" rx="8"/><rect fill="#2a2c30" x="430" y="153" width="177" height="38" rx="6"/>`;
    return `<defs><clipPath id="${body}"><path d="${WK_BODY}"/></clipPath></defs>
        <path fill="${o.silver}" d="${WK_BODY}"/>
        <g clip-path="url(#${body})"><path fill="${o.navy}" d="M140 925H900V1500H140Z"/><path fill="${o.silver}" d="${shieldPath()}"/>${neon}</g>
        ${face}`;
}

/** Maho's WOKIA phone, front: drawn behind the glass over the whole face. */
export function wokiaFrameHtml() {
    const id = 'pp-wkf';
    return `<svg class="pp-wk pp-wk-front" viewBox="156 100 724 1387" preserveAspectRatio="none" aria-hidden="true">
        <defs>
            ${wkDefs(id)}
            <linearGradient id="${id}-top" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity=".4"/>
            </linearGradient>
            <radialGradient id="${id}-dip" cx="518" cy="138" r="230" gradientUnits="userSpaceOnUse" gradientTransform="translate(518 138) scale(1 .2) translate(-518 -138)">
                <stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="${id}-bowl" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#fff" stop-opacity=".07"/><stop offset=".35" stop-color="#000" stop-opacity=".08"/><stop offset=".85" stop-color="#000" stop-opacity=".02"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/>
            </linearGradient>
            <linearGradient id="${id}-low" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".04"/>
            </linearGradient>
            <linearGradient id="${id}-ftop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".82"/><stop offset="1" stop-color="#fff" stop-opacity=".62"/></linearGradient>
            <linearGradient id="${id}-fleft" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".5" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/></linearGradient>
            <linearGradient id="${id}-fright" x1="1" y1="0" x2="0" y2=".3"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></linearGradient>
            <linearGradient id="${id}-fbot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".06"/><stop offset=".4" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity=".55"/></linearGradient>
            <linearGradient id="${id}-key" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".22" stop-color="#fff" stop-opacity=".06"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/>
            </linearGradient>
            <radialGradient id="${id}-keyhi" cx="520" cy="1257" r="60" gradientUnits="userSpaceOnUse" gradientTransform="translate(520 1257) scale(1 .12) translate(-520 -1257)">
                <stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
            </radialGradient>
            <radialGradient id="${id}-lens" cx=".42" cy=".38" r=".62">
                <stop offset="0" stop-color="#bfe2ff"/><stop offset=".35" stop-color="#4f86c8"/><stop offset=".8" stop-color="#173664"/><stop offset="1" stop-color="#0b1730"/>
            </radialGradient>
            <linearGradient id="${id}-ear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient>
        </defs>
        ${wkShell(id)}
        <g clip-path="url(#${id}-body)">
            <path d="M156 100H880V215H156Z" fill="url(#${id}-top)"/>
            <path d="M200 100H836V215H200Z" fill="url(#${id}-dip)"/>
            <path class="pp-wk-rim" d="M262 119Q518 83 774 119L790 131Q518 93 246 131Z"/>
            <path class="pp-wk-hi" d="M250 131Q518 95 786 131"/>
        </g>
        <path class="pp-wk-bezel" d="M245 1106V215Q245 203 257 203H779Q791 203 791 215V1106Z"/>
        <rect class="pp-wk-bezel-r" x="773" y="196" width="18" height="910"/>
        <rect class="pp-wk-glass" x="264" y="207" width="508" height="899"/>
        <rect x="264" y="207" width="508" height="5" fill="#161616"/>
        <path class="pp-wk-navy" d="M264 1104H772C760 1150 680 1186 518 1187C356 1186 276 1150 264 1104Z"/>
        <path d="M264 1104H772C760 1150 680 1186 518 1187C356 1186 276 1150 264 1104Z" fill="url(#${id}-bowl)"/>
        <path class="pp-wk-bowlrim" d="M268 1112C285 1155 362 1185 518 1186C674 1185 751 1155 768 1112"/>
        <path d="M296 1190C320 1205 345 1214 518 1214C691 1214 716 1205 740 1190L740 1352H296Z" fill="url(#${id}-low)"/>
        <g class="pp-wk-grille">${wkGrille()}<g transform="matrix(-1 0 0 1 1036 0)">${wkGrille()}</g></g>
        <text class="pp-wk-logo" x="518" y="1156" text-anchor="middle">WOKIA</text>
        <path class="pp-wk-tray" d="M370 1214H666Q676 1214 677 1224L699 1306Q701 1320 688 1322Q518 1330 348 1322Q335 1320 337 1306L359 1224Q360 1214 370 1214Z"/>
        <path d="M368 1217H668L606 1250H430Z" fill="url(#${id}-ftop)"/>
        <path d="M366 1219L430 1250V1302L344 1318Q339 1316 340 1307Z" fill="url(#${id}-fleft)"/>
        <path d="M670 1219L606 1250V1302L692 1318Q697 1316 696 1307Z" fill="url(#${id}-fright)"/>
        <path d="M430 1302H606L692 1318Q518 1326 344 1318Z" fill="url(#${id}-fbot)"/>
        <path class="pp-wk-crease" d="M368 1218L430 1250M668 1218L606 1250M430 1302L345 1318M606 1302L691 1318"/>
        <rect class="pp-wk-bay" x="428" y="1249" width="180" height="54" rx="10"/>
        <g class="pp-wk-key">
            <rect class="pp-wk-navy" x="433" y="1253" width="170" height="46" rx="8"/>
            <rect x="433" y="1253" width="170" height="46" rx="8" fill="url(#${id}-key)"/>
            <ellipse cx="520" cy="1257" rx="60" ry="7" fill="url(#${id}-keyhi)"/>
            <rect class="pp-wk-keyrim" x="433.5" y="1253.5" width="169" height="45" rx="7.5"/>
            <g class="pp-wk-keydots">${wkKeyDots(461)}${wkKeyDots(578)}</g>
        </g>
        <path class="pp-wk-slot" d="M382 1356H655V1362Q655 1369 648 1369H389Q382 1369 382 1362Z"/>
        <rect class="pp-wk-earplate" x="430" y="153" width="177" height="38" rx="6"/>
        <rect x="430" y="153" width="177" height="38" rx="6" fill="url(#${id}-ear)"/>
        <rect class="pp-wk-speaker" x="466" y="160" width="106" height="10" rx="5"/>
        <circle cx="448" cy="172" r="9.5" fill="#1a1f2a"/>
        <circle cx="448" cy="172" r="7.5" fill="url(#${id}-lens)"/>
        <circle cx="445.5" cy="169.2" r="2.1" fill="#fff" opacity=".75"/>
    </svg>`;
}

/**
 * The back of Maho's phone. The game never turns it over, so this is our own: the same body,
 * the navy and neon wrapping round from the front, a camera module at the top and the mark.
 */
export function wokiaBackSvg() {
    const id = 'pp-wkb';
    return `<svg class="pp-wk pp-wk-back" viewBox="156 100 724 1387" preserveAspectRatio="none" aria-hidden="true">
        <defs>
            ${wkDefs(id)}
            <radialGradient id="${id}-lens" cx=".42" cy=".38" r=".62">
                <stop offset="0" stop-color="#bfe2ff"/><stop offset=".35" stop-color="#4f86c8"/><stop offset=".8" stop-color="#173664"/><stop offset="1" stop-color="#0b1730"/>
            </radialGradient>
        </defs>
        ${wkShell(id, { back: true })}
        <rect class="pp-wk-navy" x="453" y="170" width="130" height="64" rx="16"/>
        <rect class="pp-wk-keyrim" x="453.5" y="170.5" width="129" height="63" rx="15.5"/>
        <circle cx="490" cy="202" r="21" fill="#1a1f2a"/>
        <circle cx="490" cy="202" r="16" fill="url(#${id}-lens)"/>
        <circle cx="485" cy="196.5" r="4" fill="#fff" opacity=".7"/>
        <circle cx="550" cy="202" r="8" fill="#f2f3ea" stroke="#9aa0a8" stroke-width="2"/>
        <text class="pp-wk-logo pp-wk-logo-back" x="518" y="760" text-anchor="middle">WOKIA</text>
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
/** The Amadeus tile's lettering: the supplied logo in white with a dark rim (assets/amadeus). */
const AMADEUS_TILE_LOGO = new URL('../assets/amadeus/tile-logo.webp', import.meta.url).href;

const TILES = {
    amadeus: {
        c: ['#ffd79a', '#ffa035', '#ea6a10'],
        g: `<image href="${AMADEUS_TILE_LOGO}" x="-6" y="6" width="76" height="52" preserveAspectRatio="xMidYMid meet"/>`,
    },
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
    browser: {
        c: ['#d6f2ff', '#5cb8ee', '#1a6fc0'],
        g: '<circle cx="32" cy="32" r="18" fill="#fff"/><path d="M14 32H50M32 14Q22 23 22 32Q22 41 32 50M32 14Q42 23 42 32Q42 41 32 50M17 23H47M17 41H47" fill="none" stroke="#1a6fc0" stroke-width="2.2"/><circle cx="32" cy="32" r="18" fill="none" stroke="#1a6fc0" stroke-width="2.4"/><path d="M40 37L50 47L46.5 48L49 53L46.5 54L44 49L41 51Z" fill="#ffcf3f" stroke="#a96c00" stroke-width="1.2" stroke-linejoin="round"/>',
    },
    sern: {
        c: ['#3a3f46', '#1d2127', '#07090c'],
        g: '<ellipse cx="32" cy="16" rx="16" ry="5.5" fill="#57e389"/><path d="M16 16V46Q16 51.5 32 51.5Q48 51.5 48 46V16Q48 21.5 32 21.5Q16 21.5 16 16Z" fill="#1f8a4c"/><path d="M16 26Q16 31.5 32 31.5Q48 31.5 48 26M16 36Q16 41.5 32 41.5Q48 41.5 48 36" fill="none" stroke="#57e389" stroke-width="2"/><circle cx="42" cy="45" r="3" fill="#ff4d3d"/>',
    },
};
/** Built-in tile for apps added by features (RINE's id is 'app:rine'). */
const ALIASES = { 'app:amadeus': 'amadeus', 'app:rine': 'rine', 'app:contacts': 'contacts', 'app:data': 'data', 'app:sern': 'sern', 'app:browser': 'browser' };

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
 * @param {{ stock?: boolean }} [opts] stock = ignore your own uploaded icons (someone else's phone)
 */
export function appTileHtml(id, glyph = '', opts = {}) {
    // Your own icons are for your own phone (someone else's shows the stock ones).
    const own = opts.stock ? '' : customIcon(id);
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
 * @param {{ dmail: boolean, amadeus?: boolean }} on
 */
export function homeApps(available, on) {
    const own = Array.isArray(getSettings().homeApps) ? getSettings().homeApps.filter((id) => available.includes(id)) : [];
    if (own.length) {
        return own.slice(0, HOME_SLOTS);
    }
    // Amadeus takes D-Mail's place when it's on.
    const want = ['call', 'app:rine', on.amadeus ? 'app:amadeus' : on.dmail ? 'dmail' : 'clock', 'settings', 'mail', 'clock'];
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
