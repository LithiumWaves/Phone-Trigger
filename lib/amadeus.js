/**
 * Amadeus — the Viktor Chondria lab's AI, on the phone: the incoming-call screen ("Call from
 * Kurisu." + CONNECT), the call itself (her portrait on the lab's data screen) and
 * "Disconnected.". Visuals only for now; the call logic comes later.
 *
 * Laid out to the game's screens (471×679): positions and sizes are measured off them, the
 * artwork itself is drawn clean rather than copying the shots' blur. The backdrop and the light
 * sheen are smooth fields fitted to the screenshots; the logo is the supplied lettering
 * (assets/amadeus/logo.webp), shown as is; the captions are Kosugi (Apache 2.0, assets/fonts)
 * at the game's size; CONNECT is Liberation Serif Bold (OFL) set to the button's measured width.
 */
import { getContext } from './settings.js';
import { registerPhoneApp } from './phone.js';
import { cardImageUrl } from './rineAvatars.js';
import { esc } from './ui.js';

/** The screen's canvas: the game's 471×679 shot, widened to show both copper rails whole. */
const W = 478;
const H = 679;
/** The sheen's left edge: x = SHEEN_X + SHEEN_K·y. */
const SHEEN_X = 50;
const SHEEN_K = 0.571;

/** Backdrop colour and sheen opacity, sampled on a 24×34 grid (corners on the canvas corners). */
const GRID = [24, 34];
const BACK_PNG = 'iVBORw0KGgoAAAANSUhEUgAAABgAAAAiCAIAAADK9I5kAAACWUlEQVR42o1VUZbjIAyTvFxiLjH3v1uLNB+2gaSZ3aV5aV4eCEkWDr+/v0ZEBIMEScAgDAO2JdiQLUGyhClrekpzek693/P1nq/XewBwXzCABMn1MCDbhvc9//czbMDDtTkEEDaYKDlbKl6y5QT9GLDtIZsyAmE4lbWuIiXnfbHQB14zsiWAJQ1NJ92xFlw59Yg1JAMIwgTbnfbINqwyO9c3liRLdiKqgUAQm9ThbsFJdV+X3TCy7DGzNgSJHE5aadCJkjIPrLqWNKYuVvG7ahcUb3VZQd1sGppCRKS08jqTYd0Etk0ppyzr56GcTnNrQ5X0yOFKQK5sm9psY0gGzQujiusKQWeqST2lckj4T6CmlnDHSwDNCCRZcUQX7Q5hXPJdR673XUCb0XnW8MyrrjqwAIDR3OzqIZuSi9mxeDNeUUkCHBIQiC1qRbJJtcYuKL1o9FEgMFb8dooa0eAyC6BXx2oidUBBgNFS2c1td8jCuoxaVm/JKhQ5cg25bcNW7uN5cybp5U2PkTt4n9lT5OVdblYVqV4hZq8Pj8LMNQcPogzwfZOFZCCCMhnkKLd4TK5oMsvzSTW5ETSsQACGBxgk+bjg7g5WT2fuYoQjqzKWWw8etbQbePZkc3V+GB7Zi24m1WdysfgcFdcDiGQkDpfXfFD1T6CI9GhlDDSuOcf+OvwChAegJnPP4hMQbPW3eQE9zbw7fBXXPYG+AvWu7lB/1v7asszV8ewC2t9HgP7d6Q1lmtmxIDEiRvxZBvES7L9CmfULK49q5ugmhN21bwCH9UaeEfX5/wHccqc3bPeA0gAAAABJRU5ErkJggg==';
const SHEEN_A_PNG = 'iVBORw0KGgoAAAANSUhEUgAAABgAAAAiCAYAAABFlhkzAAABTUlEQVR42q2Xaw6DMAyDnYqr7f4HGk32Y4BCcErKFilSRVd/cV8wMbMXvmEAdMsOYHX5TtL/prvxe8gCoDkAXLttKa4dU1y/bSleiwGMiEqSe7+G5ycH/oGvRJPqvXgGTqdIXUVZ9XeuSg6Y7Zk8CbaC5aeQi4OfBd0uEgDSXAf+VLXXQXRgD4SY+0OrMWqIYYWkfYK3wWAGrLg5ARtqkbkrObCCOGtjxoGhHjJYAzAHIJfdk0hPshFxI+BZ2HGSo4CH/OoKS1ItE7QALblY3K0ZRWwgWoYsZEoycXuyNsyBToKmARkESdtmAHDieuOCbYAyQAvT9TcHGqAjR8YAPRzxKFzZXRhNUSd3kt7kaJqMAeInX0WwtH0jIG7VSvXZITyuijW8OkcAmwRdHEgY1AsgHSy8eAeNHJz9v0Ivng+6yGv4hKyuw92dJQDsAxH6GDL3scKzAAAAAElFTkSuQmCC';
/**
 * The copper rails down each side, drawn clean: [x from the screen edge, width, colour], the
 * right one mirrored. Colours from the game's shots, edges sharpened.
 */
const RAIL = [
    [0, 1.5, '#2a0d04'],
    [1.5, 7, 'url(#RL)'],
    [8.5, 1, '#b4602f'],
    [9.5, 2, '#300a02'],
    [11.5, 1.5, '#120604'],
];
/** CONNECT in Liberation Serif Bold, font units (2048/em), baseline at 0. */
const CONNECT_D = 'M815 20Q478 20 289.0 -159.0Q100 -338 100 -655Q100 -999 280.5 -1177.5Q461 -1356 814 -1356Q1047 -1356 1297 -1289L1303 -967H1213L1185 -1161Q1053 -1251 878 -1251Q646 -1251 539.0 -1106.5Q432 -962 432 -658Q432 -377 544.0 -230.0Q656 -83 870 -83Q983 -83 1067.5 -113.0Q1152 -143 1200 -184L1232 -404H1323L1317 -64Q1227 -29 1083.0 -4.5Q939 20 815 20ZM1911 -672Q1911 -353 1998.5 -216.5Q2086 -80 2276 -80Q2465 -80 2552.5 -217.0Q2640 -354 2640 -672Q2640 -989 2552.5 -1122.0Q2465 -1255 2276 -1255Q2086 -1255 1998.5 -1122.0Q1911 -989 1911 -672ZM1579 -672Q1579 -1356 2276 -1356Q2620 -1356 2796.0 -1182.5Q2972 -1009 2972 -672Q2972 -331 2794.0 -155.5Q2616 20 2276 20Q1937 20 1758.0 -155.0Q1579 -330 1579 -672ZM4227 -1242 4047 -1268V-1341H4524V-1268L4352 -1242V0H4235L3408 -1078V-100L3588 -73V0H3111V-73L3283 -100V-1242L3111 -1268V-1341H3570L4227 -484ZM5706 -1242 5526 -1268V-1341H6003V-1268L5831 -1242V0H5714L4887 -1078V-100L5067 -73V0H4590V-73L4762 -100V-1242L4590 -1268V-1341H5049L5706 -484ZM6065 -73 6237 -100V-1242L6065 -1268V-1341H7207V-1000H7116L7084 -1217Q6972 -1231 6760 -1231H6552V-739H6903L6934 -887H7023V-475H6934L6903 -627H6552V-110H6805Q7063 -110 7143 -126L7200 -374H7291L7272 0H6065ZM8211 20Q7874 20 7685.0 -159.0Q7496 -338 7496 -655Q7496 -999 7676.5 -1177.5Q7857 -1356 8210 -1356Q8443 -1356 8693 -1289L8699 -967H8609L8581 -1161Q8449 -1251 8274 -1251Q8042 -1251 7935.0 -1106.5Q7828 -962 7828 -658Q7828 -377 7940.0 -230.0Q8052 -83 8266 -83Q8379 -83 8463.5 -113.0Q8548 -143 8596 -184L8628 -404H8719L8713 -64Q8623 -29 8479.0 -4.5Q8335 20 8211 20ZM9185 0V-73L9398 -100V-1235H9347Q9118 -1235 9025 -1215L8998 -966H8907V-1341H10210V-966H10118L10091 -1215Q10008 -1233 9763 -1233H9714V-100L9927 -73V0Z';
const CONNECT_ADV = 10241;

const LOGO_URL = new URL('../assets/amadeus/logo.webp', import.meta.url).href;
/** Where the logo sits on the call screens (shown as supplied, at full sharpness). */
const LOGO = { x: 41.21, y: 77.74, w: 392.37, h: 269.05 };

/** The captions' font: Kosugi's ASCII, loaded once (falls back to the system's Japanese gothic). */
const CAPTION_FONT = '"PT Kosugi", Kosugi, "MS Gothic", "Osaka-Mono", monospace';
let fontState = 'idle';
function loadCaptionFont() {
    if (fontState !== 'idle' || typeof FontFace === 'undefined' || !document.fonts) {
        return;
    }
    fontState = 'loading';
    const face = new FontFace('PT Kosugi', `url(${new URL('../assets/fonts/kosugi-ascii.woff2', import.meta.url).href})`);
    face.load().then((f) => {
        document.fonts.add(f);
        fontState = 'ready';
    }).catch(() => {
        fontState = 'failed';
    });
}

/** The caption: 29.8 px Kosugi stretched 1.085 tall, one 14.9 px cell a character. */
const CAPTION = { x: 41.57, base: 440.97, size: 29.83, sy: 1.085, cell: 14.915, fill: '#dccd8f', weight: 0.45 };

let uidSeq = 0;

/** Backdrop + sheen + rails, stretched to the view (they're smooth, so any shape works). */
function frameLayers(uid, { call = false } = {}) {
    const dx = W / (GRID[0] - 1);
    const dy = H / (GRID[1] - 1);
    const field = (png) => `<image href="data:image/png;base64,${png}" x="${(-dx / 2).toFixed(3)}" y="${(-dy / 2).toFixed(3)}" width="${(W + dx).toFixed(3)}" height="${(H + dy).toFixed(3)}" preserveAspectRatio="none"/>`;
    const rails = [false, true].map((right) => RAIL.map(([x, w, c]) => `<rect x="${right ? W - x - w : x}" width="${w}" height="${H}" fill="${c.replace('RL', `${uid}-rl`)}"/>`).join('')).join('');
    const back = call ? callBackdrop(uid) : field(BACK_PNG);
    const bottom = SHEEN_X + SHEEN_K * H;
    return {
        back: `<svg class="pt-ama-layer" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${back}</svg>`,
        front: `<svg class="pt-ama-layer" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
            <defs>
                <clipPath id="${uid}-sh"><path d="M${SHEEN_X} 0H${W}V${H}H${bottom.toFixed(2)}Z"/></clipPath>
                <linearGradient id="${uid}-rl" x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0" stop-color="#4a1c0c"/><stop offset="0.55" stop-color="#7a3520"/><stop offset="1" stop-color="#8c4026"/>
                </linearGradient>
            </defs>
            <g clip-path="url(#${uid}-sh)">${field(SHEEN_A_PNG)}</g>
            ${rails}
        </svg>`,
    };
}

/** The data screen behind the call: near-black, a faint grid, readouts either side. */
function callBackdrop(uid) {
    const lines = [];
    for (let x = 4; x < W; x += 23.2) {
        lines.push(`M${x.toFixed(1)} 0V${H}`);
    }
    for (let y = 2; y < H; y += 23.4) {
        lines.push(`M0 ${y.toFixed(1)}H${W}`);
    }
    const left = [140, 185, 232, 275, 327].map((y) => `<text x="95" y="${y}">/ ·· ·</text>`).join('');
    const right = [[137, '10 1 0 1 0'], [185, '1.1.1000000'], [282, '1 1 2000 1 1'], [330, '100 10 1 0'], [378, '1 0 1 1 0']]
        .map(([y, s]) => `<text x="${W - 16}" y="${y}" text-anchor="end">${s}</text>`).join('');
    return `<rect width="${W}" height="${H}" fill="#0e0f11"/>
        <rect x="360" width="${W - 360}" height="${H}" fill="#131518"/>
        <path d="${lines.join('')}" stroke="#1d232a" stroke-width="0.7" fill="none"/>
        <g font-family='${CAPTION_FONT}' font-size="15" fill="#3e4750">${left}${right}</g>`;
}

/** The Amadeus logo. */
function logoSvg(uid, box = LOGO, opacity = 1) {
    return `<image href="${LOGO_URL}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="none"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;
}

function captionSvg(uid, text) {
    loadCaptionFont();
    const n = Array.from(text).length;
    const room = W - CAPTION.x - 22;
    const len = Math.min(n * CAPTION.cell, room);
    return `<text class="pt-ama-caption" x="${CAPTION.x}" y="${(CAPTION.base / CAPTION.sy).toFixed(3)}" transform="scale(1 ${CAPTION.sy})"
            font-family='${CAPTION_FONT}' font-size="${CAPTION.size}" fill="${CAPTION.fill}" stroke="${CAPTION.fill}" stroke-width="${CAPTION.weight}" stroke-linejoin="round"
            textLength="${len.toFixed(2)}" lengthAdjust="spacingAndGlyphs">${esc(text)}</text>`;
}

/** The CONNECT pill: a glowing orange rim round a maroon well, the word in gold, drawn clean. */
const PILL = { x: 133.3, y: 493.5, w: 209.5, h: 45 };
const WORD = { x: 151.93, base: 529.69, size: 39.06, sx: 0.903 };

function connectSvg(uid) {
    const r = PILL.h / 2;
    const k = WORD.size / 2048;
    const rect = (extra) => `<rect x="${PILL.x}" y="${PILL.y}" width="${PILL.w}" height="${PILL.h}" rx="${r}" ${extra}/>`;
    const word = `d="${CONNECT_D}" transform="translate(${WORD.x} ${WORD.base}) scale(${(k * WORD.sx).toFixed(6)} ${k.toFixed(6)})"`;
    return `<defs>
            <filter id="${uid}-glow" x="-15%" y="-60%" width="130%" height="220%"><feGaussianBlur stdDeviation="2.4"/></filter>
            <filter id="${uid}-soft" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="1.5"/></filter>
            <clipPath id="${uid}-in">${rect('')}</clipPath>
            <linearGradient id="${uid}-well" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stop-color="#5c1608"/><stop offset="0.5" stop-color="#2e0906"/><stop offset="1" stop-color="#4c1006"/>
            </linearGradient>
            <linearGradient id="${uid}-rim" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stop-color="#ffc47a"/><stop offset="0.5" stop-color="#ec8a34"/><stop offset="1" stop-color="#d0641c"/>
            </linearGradient>
            <linearGradient id="${uid}-wd" x1="0" x2="0" y1="-1400" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0" stop-color="#fff09a"/><stop offset="0.45" stop-color="#ffc23c"/><stop offset="1" stop-color="#ff8c1e"/>
            </linearGradient>
        </defs>
        <g class="pt-ama-connect" role="button" tabindex="0" aria-label="Connect">
            ${rect(`fill="none" stroke="#ff7a1a" stroke-width="5" opacity="0.45" filter="url(#${uid}-glow)"`)}
            ${rect(`fill="url(#${uid}-well)"`)}
            <g clip-path="url(#${uid}-in)">${rect(`fill="none" stroke="#c04a10" stroke-width="7" opacity="0.85" filter="url(#${uid}-soft)"`)}</g>
            ${rect(`fill="none" stroke="url(#${uid}-rim)" stroke-width="2.8"`)}
            <g filter="url(#${uid}-glow)" opacity="0.55"><path ${word} fill="none" stroke="#ff6a10" stroke-width="${(4 / k).toFixed(1)}"/></g>
            <path ${word} fill="url(#${uid}-wd)" stroke="#8c2200" stroke-width="${(2.2 / k).toFixed(1)}" stroke-linejoin="round" paint-order="stroke"/>
        </g>`;
}

/**
 * The caller on the call screen. An expression sprite is a cut-out: she stands on the data
 * screen, centred, waist up (filling its width, top-aligned, the rest below the screen's edge).
 * A card picture fills the screen the same way, its own background and all.
 */
function portraitSvg(uid, src, sprite) {
    return `<clipPath id="${uid}-pt"><rect x="14" width="${W - 28}" height="${H}"/></clipPath>
        <image class="pt-ama-portrait${sprite ? ' pt-ama-sprite' : ''}" href="${esc(src)}" x="14" y="${sprite ? 8 : 0}" width="${W - 28}" height="${H}"
            preserveAspectRatio="xMidYMin slice" clip-path="url(#${uid}-pt)"/>`;
}

/**
 * One Amadeus screen.
 * @param {'ring' | 'call' | 'ended'} state
 * @param {{ name?: string, portrait?: string, sprite?: boolean }} [o]  sprite: the portrait is an expression sprite
 */
export function amadeusScreenHtml(state, o = {}) {
    const uid = `pt-ama-${++uidSeq}`;
    const layers = frameLayers(uid, { call: state === 'call' });
    let mid;
    if (state === 'call') {
        const mark = { x: 360, y: 648, w: 96, h: 65.8 };
        mid = `
            ${o.portrait ? portraitSvg(uid, o.portrait, Boolean(o.sprite)) : ''}
            ${logoSvg(uid, mark, 0.55)}`;
    } else {
        const caption = state === 'ring' ? `Call from ${o.name || 'Kurisu'}.` : 'Disconnected.';
        mid = `${logoSvg(uid)}${captionSvg(uid, caption)}${state === 'ring' ? connectSvg(uid) : ''}`;
    }
    return `<div class="pt-ama pt-ama-${state}">
        ${layers.back}
        <svg class="pt-ama-layer pt-ama-mid" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${mid}</svg>
        ${layers.front}
    </div>`;
}

// —— The app (a viewer for now: ring → CONNECT → call → End → Disconnected) ——

/** @type {'ring' | 'call' | 'ended'} */
let state = 'ring';

/**
 * The character's "neutral" expression sprite (SillyTavern's Character Expressions), if one is
 * uploaded: '' when there's none, undefined while it's still being looked up.
 * @type {Map<string, string | undefined>}
 */
const neutralSprites = new Map();

/** Sprite folders to look in: the Expressions override for this card, its file name, its name. */
function spriteFolders(ch) {
    const file = String(ch.avatar || '').replace(/\.[^.]+$/, '');
    const overrides = getContext().extensionSettings?.expressionOverrides;
    const override = Array.isArray(overrides) ? overrides.find((o) => o?.name === file)?.path : '';
    return [...new Set([override, file, ch.name].filter(Boolean).map(String))];
}

/**
 * Look the neutral sprite up once per character; `done` runs when a lookup finishes.
 * @param {any} ch
 * @param {() => void} done
 */
function findNeutralSprite(ch, done) {
    const key = String(ch?.avatar || ch?.name || '');
    if (!key || neutralSprites.has(key)) {
        return;
    }
    neutralSprites.set(key, undefined);
    (async () => {
        for (const folder of spriteFolders(ch)) {
            try {
                const res = await fetch(`/api/sprites/get?name=${encodeURIComponent(folder)}`, { credentials: 'same-origin' });
                if (!res.ok) {
                    continue;
                }
                const list = await res.json();
                const hit = Array.isArray(list) && list.find((sp) => String(sp?.label || '').toLowerCase() === 'neutral' && sp?.path);
                if (hit) {
                    return String(hit.path);
                }
            } catch {
                // no sprites for this folder
            }
        }
        return '';
    })().then((path) => {
        neutralSprites.set(key, path);
        if (path) {
            done();
        }
    });
}

/** Who's calling: name, and the picture for the call (neutral sprite, else the card's picture). */
function caller(onSprite = () => {}) {
    const ctx = getContext();
    const ch = ctx.characters?.[Number(ctx.characterId)];
    if (!ch) {
        return { name: 'Kurisu', portrait: '', sprite: false };
    }
    findNeutralSprite(ch, onSprite);
    const sprite = neutralSprites.get(String(ch.avatar || ch.name || ''));
    return {
        name: ch.name || 'Kurisu',
        portrait: sprite || (ch.avatar ? cardImageUrl(ch.avatar) : ''),
        sprite: Boolean(sprite),
    };
}

registerPhoneApp('amadeus', {
    title: 'Amadeus',
    icon: '△',
    menuIcon: 'amadeus',
    home: () => true,
    render(view, a) {
        a.setSoftLabels('', state === 'call' ? 'End' : 'Back');
        view.style.background = '#000';
        // The sprite lookup starts on the ringing screen, so it's usually ready by CONNECT.
        view.innerHTML = amadeusScreenHtml(state, caller(() => {
            if (state === 'call' && a.isActive()) {
                a.render();
            }
        }));
        const connect = view.querySelector('.pt-ama-connect');
        const go = () => {
            state = 'call';
            a.render();
        };
        connect?.addEventListener('click', go);
        connect?.addEventListener('keydown', (e) => {
            if (/** @type {KeyboardEvent} */ (e).key === 'Enter' || /** @type {KeyboardEvent} */ (e).key === ' ') {
                e.preventDefault();
                go();
            }
        });
    },
    back: () => {
        if (state === 'call') {
            state = 'ended';
            return 'stay';
        }
        state = 'ring';
        return undefined;
    },
});
