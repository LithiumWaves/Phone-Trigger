/**
 * Amadeus — the Viktor Chondria lab's AI, on the phone: the incoming-call screen ("Call from
 * Kurisu." + CONNECT), the call itself (her portrait on the lab's data screen) and
 * "Disconnected.". Visuals only for now; the call logic comes later.
 *
 * Measured off the game's screens (471×679), nothing copied but the lettering you supplied
 * (assets/amadeus/logo.webp): the backdrop and the light sheen are smooth fields fitted to the
 * screenshots (RMSE under 2 levels away from the logo and text), the logo is softened and toned
 * the way the game shows it, the captions are Kosugi (Apache 2.0, assets/fonts) at the game's
 * size, and CONNECT is Liberation Serif Bold (OFL) set to the button's measured width.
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
/** The copper rails, 1 px a stop: the left one from the screen's edge inwards, the right one
 * from the inside out (it's wider and brighter in the game). */
const RAIL_L = ["#4c3022", "#391b0d", "#431e11", "#4d2214", "#532618", "#59291b", "#5e2c1e", "#613022", "#522214", "#3e1407", "#2b0600", "#260904", "#210e09", "#1c120e", "#181312", "#141515"];
const RAIL_R = ["#1d1818", "#231713", "#281006", "#3e1204", "#53200e", "#672e1a", "#6c2e17", "#702e15", "#752f15", "#712a11", "#682510", "#5a1e0c", "#401206", "#280802", "#160300", "#0e0200"];
/** CONNECT in Liberation Serif Bold, font units (2048/em), baseline at 0. */
const CONNECT_D = 'M815 20Q478 20 289.0 -159.0Q100 -338 100 -655Q100 -999 280.5 -1177.5Q461 -1356 814 -1356Q1047 -1356 1297 -1289L1303 -967H1213L1185 -1161Q1053 -1251 878 -1251Q646 -1251 539.0 -1106.5Q432 -962 432 -658Q432 -377 544.0 -230.0Q656 -83 870 -83Q983 -83 1067.5 -113.0Q1152 -143 1200 -184L1232 -404H1323L1317 -64Q1227 -29 1083.0 -4.5Q939 20 815 20ZM1911 -672Q1911 -353 1998.5 -216.5Q2086 -80 2276 -80Q2465 -80 2552.5 -217.0Q2640 -354 2640 -672Q2640 -989 2552.5 -1122.0Q2465 -1255 2276 -1255Q2086 -1255 1998.5 -1122.0Q1911 -989 1911 -672ZM1579 -672Q1579 -1356 2276 -1356Q2620 -1356 2796.0 -1182.5Q2972 -1009 2972 -672Q2972 -331 2794.0 -155.5Q2616 20 2276 20Q1937 20 1758.0 -155.0Q1579 -330 1579 -672ZM4227 -1242 4047 -1268V-1341H4524V-1268L4352 -1242V0H4235L3408 -1078V-100L3588 -73V0H3111V-73L3283 -100V-1242L3111 -1268V-1341H3570L4227 -484ZM5706 -1242 5526 -1268V-1341H6003V-1268L5831 -1242V0H5714L4887 -1078V-100L5067 -73V0H4590V-73L4762 -100V-1242L4590 -1268V-1341H5049L5706 -484ZM6065 -73 6237 -100V-1242L6065 -1268V-1341H7207V-1000H7116L7084 -1217Q6972 -1231 6760 -1231H6552V-739H6903L6934 -887H7023V-475H6934L6903 -627H6552V-110H6805Q7063 -110 7143 -126L7200 -374H7291L7272 0H6065ZM8211 20Q7874 20 7685.0 -159.0Q7496 -338 7496 -655Q7496 -999 7676.5 -1177.5Q7857 -1356 8210 -1356Q8443 -1356 8693 -1289L8699 -967H8609L8581 -1161Q8449 -1251 8274 -1251Q8042 -1251 7935.0 -1106.5Q7828 -962 7828 -658Q7828 -377 7940.0 -230.0Q8052 -83 8266 -83Q8379 -83 8463.5 -113.0Q8548 -143 8596 -184L8628 -404H8719L8713 -64Q8623 -29 8479.0 -4.5Q8335 20 8211 20ZM9185 0V-73L9398 -100V-1235H9347Q9118 -1235 9025 -1215L8998 -966H8907V-1341H10210V-966H10118L10091 -1215Q10008 -1233 9763 -1233H9714V-100L9927 -73V0Z';
const CONNECT_ADV = 10241;

const LOGO_URL = new URL('../assets/amadeus/logo.webp', import.meta.url).href;
/** Where the logo sits on the call screens, and how the game softens and tones it. */
const LOGO = { x: 41.21, y: 77.74, w: 392.37, h: 269.05, blur: 1.8 };
const LOGO_TONE = '0.852 0.181 0.090 0 0.049  0.207 0.796 -0.099 0 0  0.191 0.027 0.576 0 0  0 0 0 1 0';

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
const CAPTION = { x: 41.57, base: 440.97, size: 29.83, sy: 1.085, cell: 14.915, fill: '#cebe7b', blur: 1.4 };

let uidSeq = 0;

/** Backdrop + sheen + rails, stretched to the view (they're smooth, so any shape works). */
function frameLayers(uid, { call = false } = {}) {
    const dx = W / (GRID[0] - 1);
    const dy = H / (GRID[1] - 1);
    const field = (png) => `<image href="data:image/png;base64,${png}" x="${(-dx / 2).toFixed(3)}" y="${(-dy / 2).toFixed(3)}" width="${(W + dx).toFixed(3)}" height="${(H + dy).toFixed(3)}" preserveAspectRatio="none"/>`;
    const stops = (list, n) => list.map((c, i) => `<stop offset="${((i + 0.5) / n).toFixed(4)}" stop-color="${c}"/>`).join('');
    const back = call ? callBackdrop(uid) : field(BACK_PNG);
    const bottom = SHEEN_X + SHEEN_K * H;
    return {
        back: `<svg class="pt-ama-layer" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${back}</svg>`,
        front: `<svg class="pt-ama-layer" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
            <defs>
                <clipPath id="${uid}-sh"><path d="M${SHEEN_X} 0H${W}V${H}H${bottom.toFixed(2)}Z"/></clipPath>
                <linearGradient id="${uid}-rl" x1="0" x2="18" y1="0" y2="0" gradientUnits="userSpaceOnUse">${stops(RAIL_L, 18)}<stop offset="1" stop-color="${RAIL_L[RAIL_L.length - 1]}" stop-opacity="0"/></linearGradient>
                <linearGradient id="${uid}-rr" x1="${W - 18}" x2="${W}" y1="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${RAIL_R[0]}" stop-opacity="0"/>${stops(['', '', ...RAIL_R], 18).replace(/<stop[^>]*stop-color=""\/>/g, '')}</linearGradient>
            </defs>
            <g clip-path="url(#${uid}-sh)">${field(SHEEN_A_PNG)}</g>
            <rect width="18" height="${H}" fill="url(#${uid}-rl)"/>
            <rect x="${W - 18}" width="18" height="${H}" fill="url(#${uid}-rr)"/>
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
        .map(([y, s]) => `<text x="372" y="${y}">${s}</text>`).join('');
    return `<defs><filter id="${uid}-soft" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="1.8"/></filter></defs>
        <rect width="${W}" height="${H}" fill="#0f1012"/>
        <rect x="360" width="${W - 360}" height="${H}" fill="#15171a"/>
        <path d="${lines.join('')}" stroke="#2a3038" stroke-width="1" opacity="0.18"/>
        <g font-family='${CAPTION_FONT}' font-size="17" fill="#454b53" filter="url(#${uid}-soft)">${left}${right}</g>`;
}

/** The Amadeus logo, as the game shows it. */
function logoSvg(uid, box = LOGO, opacity = 1) {
    return `<image href="${LOGO_URL}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="none" filter="url(#${uid}-lg)"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;
}

function logoFilter(uid) {
    return `<filter id="${uid}-lg" x="-3%" y="-3%" width="106%" height="106%" color-interpolation-filters="sRGB">
        <feGaussianBlur stdDeviation="${LOGO.blur}"/><feColorMatrix type="matrix" values="${LOGO_TONE}"/></filter>`;
}

function captionSvg(uid, text) {
    loadCaptionFont();
    const n = Array.from(text).length;
    const room = W - CAPTION.x - 22;
    const len = Math.min(n * CAPTION.cell, room);
    return `<filter id="${uid}-cp" x="-2%" y="-20%" width="104%" height="140%"><feGaussianBlur stdDeviation="${CAPTION.blur}"/></filter>
        <text class="pt-ama-caption" x="${CAPTION.x}" y="${(CAPTION.base / CAPTION.sy).toFixed(3)}" transform="scale(1 ${CAPTION.sy})"
            font-family='${CAPTION_FONT}' font-size="${CAPTION.size}" fill="${CAPTION.fill}" filter="url(#${uid}-cp)"
            textLength="${len.toFixed(2)}" lengthAdjust="spacingAndGlyphs">${esc(text)}</text>`;
}

/** The CONNECT pill: an orange rim round a maroon well, the word in gold. */
const PILL = { x: 133.3, y: 493.5, w: 209.5, h: 45 };
const WORD = { x: 151.93, base: 529.69, size: 39.06, sx: 0.903 };

function connectSvg(uid) {
    const r = PILL.h / 2;
    const k = WORD.size / 2048;
    const rect = (extra) => `<rect x="${PILL.x}" y="${PILL.y}" width="${PILL.w}" height="${PILL.h}" rx="${r}" ${extra}/>`;
    return `<defs>
            <filter id="${uid}-b1" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="1.6"/></filter>
            <filter id="${uid}-b2" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="0.75"/></filter>
            <filter id="${uid}-b3" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="1"/></filter>
            <clipPath id="${uid}-in">${rect('')}</clipPath>
            <linearGradient id="${uid}-wd" x1="0" x2="0" y1="-1400" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0" stop-color="#ffa63c"/><stop offset="0.45" stop-color="#ffbc30"/><stop offset="1" stop-color="#ffa444"/>
            </linearGradient>
        </defs>
        <g class="pt-ama-connect" role="button" tabindex="0" aria-label="Connect">
            ${rect(`fill="none" stroke="#5a2a06" stroke-width="9" filter="url(#${uid}-b1)"`)}
            ${rect('fill="#44120a"')}
            <g clip-path="url(#${uid}-in)">${rect(`fill="none" stroke="#c4621c" stroke-width="9" filter="url(#${uid}-b1)"`)}</g>
            ${rect(`fill="none" stroke="#e0964f" stroke-width="2.6" filter="url(#${uid}-b2)"`)}
            <g filter="url(#${uid}-b3)"><path d="${CONNECT_D}" transform="translate(${WORD.x} ${WORD.base}) scale(${(k * WORD.sx).toFixed(6)} ${k.toFixed(6)})"
                fill="url(#${uid}-wd)" stroke="#d04a10" stroke-width="${(2.6 / k).toFixed(1)}" paint-order="stroke"/></g>
        </g>`;
}

/**
 * One Amadeus screen.
 * @param {'ring' | 'call' | 'ended'} state
 * @param {{ name?: string, portrait?: string }} [o]
 */
export function amadeusScreenHtml(state, o = {}) {
    const uid = `pt-ama-${++uidSeq}`;
    const layers = frameLayers(uid, { call: state === 'call' });
    let mid;
    if (state === 'call') {
        const mark = { x: 360, y: 648, w: 96, h: 65.8 };
        mid = `<defs>${logoFilter(uid)}</defs>
            ${o.portrait ? `<image class="pt-ama-portrait" href="${esc(o.portrait)}" x="14" y="0" width="${W - 28}" height="${H}" preserveAspectRatio="xMidYMin slice"/>` : ''}
            ${logoSvg(uid, mark, 0.55)}`;
    } else {
        const caption = state === 'ring' ? `Call from ${o.name || 'Kurisu'}.` : 'Disconnected.';
        mid = `<defs>${logoFilter(uid)}</defs>${logoSvg(uid)}${captionSvg(uid, caption)}${state === 'ring' ? connectSvg(uid) : ''}`;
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

function caller() {
    const ctx = getContext();
    const ch = ctx.characters?.[Number(ctx.characterId)];
    return { name: ch?.name || 'Kurisu', portrait: ch?.avatar ? cardImageUrl(ch.avatar) : '' };
}

registerPhoneApp('amadeus', {
    title: 'Amadeus',
    icon: '△',
    menuIcon: 'amadeus',
    home: () => true,
    render(view, a) {
        a.setSoftLabels('', state === 'call' ? 'End' : 'Back');
        view.style.background = '#000';
        view.innerHTML = amadeusScreenHtml(state, caller());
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
