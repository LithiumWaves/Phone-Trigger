/**
 * Amadeus — the Viktor Chondria lab's AI, on the phone: the incoming-call screen ("Call from
 * Kurisu." + CONNECT), the call itself (her portrait on the lab's data screen) and
 * "Disconnected.".
 *
 * The app holds memory copies (lib/amadeusStore.js): pick a character card and where their
 * backup ends, and you can call the copy. It thinks with lib/amadeusMind.js: it knows it's an
 * AI, knows only what was in the backup plus what you've told it, and settles on something to
 * think about after each talk. Here too: its calls to you, looking at your phone (share,
 * peeking, picture in picture) and speaker mode. Factions and the tragedy are in
 * lib/amadeusFactions.js.
 *
 * Laid out to the game's screens (471×679): positions and sizes are measured off them, the
 * artwork itself is drawn clean rather than copying the shots' blur. The backdrop is a smooth
 * field fitted to the screenshots; the logo is the supplied lettering
 * (assets/amadeus/logo.webp), shown as is; the captions are Kosugi (Apache 2.0, assets/fonts)
 * at the game's size; CONNECT is Liberation Serif Bold (OFL) set to the button's measured width.
 */
import { getContext, getSettings, saveSettings, amadeusOn, toast } from './settings.js';
import { registerPhoneApp, onPhoneRender, currentScreenDigest, openPhoneApp, phoneScreen, closePhone, onPhoneClose, phoneIsTouch, isPhoneOpen, refreshIfOpen, leavePhoneApp } from './phone.js';
import { dismissToast } from './notify.js';
import { getMailStore, getPersonaName, listMailContacts } from './store.js';
import { generateInChat } from './generate.js';
import { getRineData } from './rineStore.js';
import { cardImageUrl } from './rineAvatars.js';
import { esc, bindToggle, bindNumber, quietGenerate, setPrompt } from './ui.js';
import {
    addCallBackend, startOutboundCall, beginIncomingCall, answerIncomingCall, endCall, sendCallLine, getCallSession,
    isCallActive, promptCallLine, onCallUpdate, stopCallLine, deleteCallTurn, guideCallLine, swipeableCallTurn, swipeCallLine,
} from './call.js';
import { onHold } from './rineAvatars.js';
import { renderFactionPanels } from './amadeusFactionsUi.js';
import { logStory, formatStoryTime } from './storyClock.js';
import {
    listCopies, getCopy, activeBackup, copyCard, createCopy, addBackup, deleteCopy, restoreBackup, liveTalks,
    liveLearned, liveClaims, storyNow, storyClockOn, amadeusData, saveAmadeus, wipeAmadeus, isWiped,
} from './amadeusStore.js';
import { ringGate, announceIncomingCall } from './callInitiative.js';
import {
    noteFactionEvent, amadeusHolder, heldCallBlock, heldCallEnded, maybePlaceTragedy, updateFactionsPrompt,
    releaseAmadeus, factionsOn, holderState, hackState, hackGuess, breachFromStory, copyErased, reclaimAmadeus, faction,
} from './amadeusFactions.js';
import {
    compressBackup, listCutoffMessages, buildAmadeusCallPrompt, reflectAfterTalk, setExprLabelSource, agoText,
    addAmadeusContext, syncCopyToWorldline,
} from './amadeusMind.js';
import {
    sysPage, SYS_LOGO, loginHtml, playBoot, isBooting, hasAccount, accountId, isLoggedIn, createAccount, logIn, logOut,
    resetAccount, endSession, neuroSvg,
} from './amadeusSystem.js';

/**
 * The canvas: the game's 471×679 shots, widened to 478 so the in-game phone's copper bezel
 * shows whole on both sides. That bezel is the phone's, not Amadeus's, so only the screen
 * between it is shown: x from VX, VW wide.
 */
const W = 478;
const H = 679;
const VX = 13;
const VW = 452;
const VIEWBOX = `${VX} 0 ${VW} ${H}`;
/** Backdrop colour, sampled on a 24×34 grid (corners on the canvas corners). */
const GRID = [24, 34];
const BACK_PNG = 'iVBORw0KGgoAAAANSUhEUgAAABgAAAAiCAIAAADK9I5kAAACWUlEQVR42o1VUZbjIAyTvFxiLjH3v1uLNB+2gaSZ3aV5aV4eCEkWDr+/v0ZEBIMEScAgDAO2JdiQLUGyhClrekpzek693/P1nq/XewBwXzCABMn1MCDbhvc9//czbMDDtTkEEDaYKDlbKl6y5QT9GLDtIZsyAmE4lbWuIiXnfbHQB14zsiWAJQ1NJ92xFlw59Yg1JAMIwgTbnfbINqwyO9c3liRLdiKqgUAQm9ThbsFJdV+X3TCy7DGzNgSJHE5aadCJkjIPrLqWNKYuVvG7ahcUb3VZQd1sGppCRKS08jqTYd0Etk0ppyzr56GcTnNrQ5X0yOFKQK5sm9psY0gGzQujiusKQWeqST2lckj4T6CmlnDHSwDNCCRZcUQX7Q5hXPJdR673XUCb0XnW8MyrrjqwAIDR3OzqIZuSi9mxeDNeUUkCHBIQiC1qRbJJtcYuKL1o9FEgMFb8dooa0eAyC6BXx2oidUBBgNFS2c1td8jCuoxaVm/JKhQ5cg25bcNW7uN5cybp5U2PkTt4n9lT5OVdblYVqV4hZq8Pj8LMNQcPogzwfZOFZCCCMhnkKLd4TK5oMsvzSTW5ETSsQACGBxgk+bjg7g5WT2fuYoQjqzKWWw8etbQbePZkc3V+GB7Zi24m1WdysfgcFdcDiGQkDpfXfFD1T6CI9GhlDDSuOcf+OvwChAegJnPP4hMQbPW3eQE9zbw7fBXXPYG+AvWu7lB/1v7asszV8ewC2t9HgP7d6Q1lmtmxIDEiRvxZBvES7L9CmfULK49q5ugmhN21bwCH9UaeEfX5/wHccqc3bPeA0gAAAABJRU5ErkJggg==';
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

/** The backdrop, stretched to the view (it's smooth, so any shape works). */
function backLayer(uid, { call = false } = {}) {
    const dx = W / (GRID[0] - 1);
    const dy = H / (GRID[1] - 1);
    const back = call ? callBackdrop(uid)
        : `<image href="data:image/png;base64,${BACK_PNG}" x="${(-dx / 2).toFixed(3)}" y="${(-dy / 2).toFixed(3)}" width="${(W + dx).toFixed(3)}" height="${(H + dy).toFixed(3)}" preserveAspectRatio="none"/>`;
    return `<svg class="pt-ama-layer" viewBox="${VIEWBOX}" preserveAspectRatio="none" aria-hidden="true">${back}</svg>`;
}

/** The data screen behind the call: near-black, a faint grid, binary readouts down the right. */
function callBackdrop(uid) {
    const lines = [];
    for (let x = 4; x < W; x += 23.2) {
        lines.push(`M${x.toFixed(1)} 0V${H}`);
    }
    for (let y = 2; y < H; y += 23.4) {
        lines.push(`M0 ${y.toFixed(1)}H${W}`);
    }
    // Readouts down the right, as in the game: rows of binary, right-aligned.
    const rows = ['1010101', '1110001', '1100011', '1010100', '1110001', '1101100', '1011010'];
    const right = rows.map((r, i) => `<text x="${VX + VW - 8}" y="${120 + i * 50}" text-anchor="end">${r}</text>`).join('');
    return `<rect width="${W}" height="${H}" fill="#0e0f11"/>
        <rect x="360" width="${W - 360}" height="${H}" fill="#131518"/>
        <path d="${lines.join('')}" stroke="#1d232a" stroke-width="0.7" fill="none"/>
        <g font-family='${CAPTION_FONT}' font-size="20" fill="#3a434c">${right}</g>`;
}

/** The Amadeus logo. */
function logoSvg(uid, box = LOGO, opacity = 1) {
    return `<image href="${LOGO_URL}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="none"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;
}

function captionSvg(uid, text) {
    loadCaptionFont();
    const n = Array.from(text).length;
    const room = VX + VW - CAPTION.x - 14;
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
    return `<clipPath id="${uid}-pt"><rect x="${VX}" width="${VW}" height="${H}"/></clipPath>
        <image class="pt-ama-portrait${sprite ? ' pt-ama-sprite' : ''}" href="${esc(src)}" x="${VX}" y="${sprite ? 8 : 0}" width="${VW}" height="${H}"
            preserveAspectRatio="xMidYMin slice" clip-path="url(#${uid}-pt)"/>`;
}

/** Expression labels offered when a character has no sprites (SillyTavern's own names). */
export const DEFAULT_EXPRESSIONS = ['neutral', 'joy', 'amusement', 'curiosity', 'surprise', 'confusion', 'annoyance', 'anger', 'sadness', 'fear', 'nervousness', 'embarrassment', 'caring', 'pride'];

/**
 * How the video feed is graded for an expression (no sprites: the face can't change, the
 * light on it does).
 * @param {string} label
 * @returns {{ fill: string, opacity: number }}
 */
function exprGrade(label) {
    const l = String(label || '').toLowerCase();
    const is = (...xs) => xs.some((x) => l.startsWith(x));
    if (is('joy', 'amuse', 'love', 'excite', 'admir', 'gratit', 'pride', 'relief', 'approv', 'caring', 'optim', 'desire')) {
        return { fill: '#ffb84a', opacity: 0.13 };
    }
    if (is('anger', 'annoy', 'disgust', 'disapprov')) {
        return { fill: '#ff3a24', opacity: 0.16 };
    }
    if (is('sad', 'grief', 'disappoint', 'remorse')) {
        return { fill: '#2f5cff', opacity: 0.17 };
    }
    if (is('fear', 'nervous', 'embarrass')) {
        return { fill: '#9a5cff', opacity: 0.14 };
    }
    if (is('surprise', 'realiz', 'confus', 'curio')) {
        return { fill: '#e8f4ff', opacity: 0.1 };
    }
    return { fill: '#000', opacity: 0 };
}

/**
 * The caller as a video feed, for a character with no expression sprites: their card's
 * picture (or a silhouette) in a framed window on the data screen, with scan lines, the
 * caller's name, and their expression shown as a tag and in the light on the feed.
 * @param {string} uid
 * @param {string} src card picture ('' = none)
 * @param {string} name
 * @param {string} expr
 */
function feedSvg(uid, src, name, expr = 'neutral', neuroSeed = '') {
    // Below the call's tool buttons, above its lines and text box.
    const x = VX + 36;
    const y = 86;
    const w = VW - 72;
    const h = 400;
    const grade = exprGrade(expr);
    const label = String(name || '').toUpperCase().slice(0, 16);
    const tag = expr && expr !== 'neutral' ? String(expr).toUpperCase().slice(0, 16) : '';
    const corner = (cx, cy, dx, dy) => `<path d="M${cx} ${cy + dy * 18}V${cy}H${cx + dx * 18}" fill="none" stroke="#dccd8f" stroke-width="2.4"/>`;
    const initial = esc(String(name || '?').trim().charAt(0).toUpperCase() || '?');
    const silhouette = `<g fill="#1c262e">
            <circle cx="${x + w / 2}" cy="${y + 150}" r="66"/>
            <path d="M${x + w / 2 - 150} ${y + h}C${x + w / 2 - 140} ${y + 300} ${x + w / 2 - 70} ${y + 240} ${x + w / 2} ${y + 240}S${x + w / 2 + 140} ${y + 300} ${x + w / 2 + 150} ${y + h}Z"/>
        </g>
        <text x="${x + w / 2}" y="${y + 172}" text-anchor="middle" font-family='${CAPTION_FONT}' font-size="58" fill="#3a4a56">${initial}</text>`;
    return `<defs>
            <clipPath id="${uid}-fw"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/></clipPath>
            <pattern id="${uid}-scan" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000"/></pattern>
            <radialGradient id="${uid}-vig" cx="0.5" cy="0.42" r="0.75">
                <stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.6"/>
            </radialGradient>
        </defs>
        <g class="pt-ama-feed" data-expr="${esc(expr)}">
            <g clip-path="url(#${uid}-fw)">
                ${neuroSeed ? neuroSvg(uid, { x, y, w, h }, expr, neuroSeed) : `
                <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0b1116"/>
                ${src ? `<image class="pt-ama-portrait pt-ama-feed-img" href="${esc(src)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMin slice"/>` : silhouette}
                <rect class="pt-ama-feed-tint" x="${x}" y="${y}" width="${w}" height="${h}" fill="${grade.fill}" opacity="${grade.opacity}" style="mix-blend-mode:color"/>`}
                <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${uid}-scan)" opacity="${neuroSeed ? 0.16 : 0.28}"/>
                <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${uid}-vig)"/>
            </g>
            <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="none" stroke="#dccd8f" stroke-opacity="0.45" stroke-width="1.2"/>
            ${corner(x - 4, y - 4, 1, 1)}${corner(x + w + 4, y - 4, -1, 1)}${corner(x - 4, y + h + 4, 1, -1)}${corner(x + w + 4, y + h + 4, -1, -1)}
            <g font-family='${CAPTION_FONT}' font-size="14">
                <rect x="${x + 8}" y="${y + 8}" width="${Math.min(w - 16, 40 + label.length * 8.4)}" height="22" rx="3" fill="#05080a" opacity="0.7"/>
                <circle class="pt-ama-feed-live" cx="${x + 20}" cy="${y + 19}" r="4.5" fill="#ff5a3c"/>
                <text x="${x + 32}" y="${y + 24}" fill="#dccd8f">${esc(label)}</text>
                ${tag ? `<rect x="${x + w - 8 - (30 + tag.length * 8.4)}" y="${y + 8}" width="${30 + tag.length * 8.4}" height="22" rx="3" fill="#05080a" opacity="0.75"/>
                <rect x="${x + w - 12}" y="${y + 8}" width="4" height="22" fill="${grade.opacity ? grade.fill : '#dccd8f'}"/>
                <text x="${x + w - 18}" y="${y + 24}" text-anchor="end" fill="#f0e4b0">${esc(tag)} ◂</text>` : ''}
            </g>
        </g>`;
}

/**
 * One Amadeus screen.
 * @param {'ring' | 'call' | 'ended'} state
 * @param {{ name?: string, portrait?: string, sprite?: boolean, expr?: string, neuro?: boolean, seed?: string, caption?: string, connect?: boolean }} [o]
 *   sprite: the portrait is an expression sprite (else a video feed for `expr`: the
 *   neuro-visualizer when `neuro`, seeded by `seed`, or the card's picture); caption / connect: override the ring screen's caption and whether
 *   it has CONNECT (a call you're making shows "Calling …" and no button)
 */
export function amadeusScreenHtml(state, o = {}) {
    const uid = `pt-ama-${++uidSeq}`;
    let mid;
    if (state === 'call') {
        const mark = { x: VX + VW - 96 - 8, y: H - 65.8 - 6, w: 96, h: 65.8 };
        mid = `
            ${o.sprite && o.portrait ? portraitSvg(uid, o.portrait, true) : feedSvg(uid, o.portrait || '', o.name || '', o.expr || 'neutral', o.neuro ? (o.seed || o.name || 'amadeus') : '')}
            ${logoSvg(uid, mark, 0.55)}`;
    } else {
        const caption = o.caption || (state === 'ring' ? `Call from ${o.name || 'Kurisu'}.` : 'Disconnected.');
        const connect = state === 'ring' && o.connect !== false;
        mid = `${logoSvg(uid)}${captionSvg(uid, caption)}${connect ? connectSvg(uid) : ''}`;
    }
    return `<div class="pt-ama pt-ama-${state}">
        ${backLayer(uid, { call: state === 'call' })}
        <svg class="pt-ama-layer pt-ama-mid" viewBox="${VIEWBOX}" preserveAspectRatio="xMidYMid meet">${mid}</svg>
    </div>`;
}

// —— Expression sprites ——

/**
 * A character's expression sprites (SillyTavern's Character Expressions): [] when there are
 * none, undefined while they're still being looked up.
 * @type {Map<string, Array<{ label: string, path: string }> | undefined>}
 */
const spriteLists = new Map();

/** Sprite folders to look in: the Expressions override for this card, its file name, its name. */
function spriteFolders(ch) {
    const file = String(ch.avatar || '').replace(/\.[^.]+$/, '');
    const overrides = getContext().extensionSettings?.expressionOverrides;
    const override = Array.isArray(overrides) ? overrides.find((o) => o?.name === file)?.path : '';
    return [...new Set([override, file, ch.name].filter(Boolean).map(String))];
}

function spriteKey(ch) {
    return String(ch?.avatar || ch?.name || '');
}

/**
 * Look a character's sprites up once; `done` runs when a lookup finds some.
 * @param {any} ch
 * @param {() => void} [done]
 */
function loadSprites(ch, done = () => {}) {
    const key = spriteKey(ch);
    if (!key || spriteLists.has(key)) {
        return;
    }
    spriteLists.set(key, undefined);
    (async () => {
        for (const folder of spriteFolders(ch)) {
            try {
                const res = await fetch(`/api/sprites/get?name=${encodeURIComponent(folder)}`, { credentials: 'same-origin' });
                if (!res.ok) {
                    continue;
                }
                const list = await res.json();
                const sprites = (Array.isArray(list) ? list : [])
                    .filter((sp) => sp?.label && sp?.path)
                    .map((sp) => ({ label: String(sp.label).toLowerCase(), path: String(sp.path) }));
                if (sprites.length) {
                    return sprites;
                }
            } catch {
                // no sprites for this folder
            }
        }
        return [];
    })().then((sprites) => {
        spriteLists.set(key, sprites);
        if (sprites.length) {
            done();
        }
    });
}

/** The sprite for an expression (else neutral), or ''. */
function spriteFor(ch, label) {
    const list = spriteLists.get(spriteKey(ch)) || [];
    const want = String(label || '').toLowerCase();
    return (list.find((sp) => sp.label === want) || list.find((sp) => sp.label === 'neutral'))?.path || '';
}

// No sprites: it still picks an expression; the video feed shows it.
setExprLabelSource((copy) => {
    const labels = [...new Set((spriteLists.get(spriteKey(copyCard(copy) || copy)) || []).map((sp) => sp.label))];
    return labels.length ? labels : DEFAULT_EXPRESSIONS;
});

/**
 * The picture for a copy: the sprite for its expression; with no sprites the neuro-visualizer,
 * or the card's picture if that's switched on.
 */
function portraitFor(copy, expr = 'neutral', onSprite = () => {}) {
    const ch = copyCard(copy) || { name: copy.name, avatar: copy.avatar };
    loadSprites(ch, onSprite);
    const sprite = spriteFor(ch, expr);
    const card = getSettings().amadeusCardFeed === true;
    return {
        portrait: sprite || (card && copy.avatar ? cardImageUrl(copy.avatar) : ''),
        sprite: Boolean(sprite),
        neuro: !sprite && !card,
        seed: copy.id,
        name: copy.name,
        expr,
    };
}

// —— Calls with a copy ——

/** Story time each Amadeus call began (call id → stamp). */
const callStarts = new Map();

/** The Disconnected. screen, until you leave it. */
let ended = /** @type {{ copyId: string } | null} */ (null);

/** @param {any} contact */
function isCopyContact(contact) {
    return Boolean(contact?.amadeus);
}

addCallBackend({
    test: isCopyContact,
    prompt(opts) {
        const copy = getCopy(opts.contact.amadeus);
        if (!copy) {
            return 'Say only: "…the connection is gone." and nothing else. [hangs up]';
        }
        if (opts.callId && !callStarts.has(opts.callId)) {
            callStarts.set(opts.callId, storyNow());
        }
        return buildAmadeusCallPrompt({ copy, turns: opts.turns, opener: opts.opener, reason: opts.reason, lastUser: opts.lastUser });
    },
    // Through the chat preset when that's switched on (it sees the story as it happens);
    // otherwise on its own, with only the latest moments as its camera view.
    generate(prompt, opts) {
        if (!getSettings().amadeusChatPreset) {
            return quietGenerate(prompt);
        }
        const copy = getCopy(opts.contact?.amadeus);
        const chars = getContext().characters || [];
        const characterIndex = chars.findIndex((c) => c?.avatar && c.avatar === copy?.avatar);
        return generateInChat(prompt, characterIndex >= 0 ? { characterIndex } : null);
    },
    ended(call, how) {
        const copy = getCopy(call.contact?.amadeus);
        const startedAt = callStarts.get(call.id);
        callStarts.delete(call.id);
        if (!copy) {
            return;
        }
        if (call.direction === 'in') {
            // It called you: it knows whether you picked up.
            const outcome = how.wasRinging ? (how.reason === 'missed' ? 'missed' : 'declined') : 'answered';
            copy.rings.push({ at: storyNow(), ms: Date.now(), outcome, about: call.reason || '' });
            if (copy.holder) {
                const lines = call.turns.filter((t) => t.role === 'user' || t.role === 'char').map((t) => `${t.role === 'user' ? getPersonaName() : copy.name}: ${t.text}`);
                void heldCallEnded(copy, outcome, lines);
            }
            if (how.wasRinging) {
                logStory(outcome === 'missed' ? 'call-missed' : 'call-declined', `${outcome === 'missed' ? 'Missed' : 'Declined'} a call from ${copy.name} (Amadeus)`, copy.key);
                void saveAmadeus();
            }
        }
        if (!how.wasRinging && call.connectedAt) {
            ended = { copyId: copy.id };
            copy.lastTalkMs = Date.now();
            if (!(copy.holder && amadeusHolder())) {
                void noteFactionEvent(copy, 'use');
            }
            logStory('amadeus', `Talked with ${copy.name} (Amadeus)`, copy.key);
            void reflectAfterTalk(copy, call, { hungUpBy: how.reason === 'char' ? 'copy' : 'you', startedAt, seen: [...eyes.seen] });
        }
        resetEyes();
        if (amadeusData().speaker?.callId === call.id) {
            stopSpeaker();
        }
    },
});

/** @param {any} copy */
function copyContact(copy) {
    return { key: `amadeus:${copy.id}`, name: copy.name, amadeus: copy.id, avatar: copy.avatar };
}

async function callCopy(copy) {
    if (isCallActive()) {
        toast('Already on a call', 'warning', 'Amadeus');
        return;
    }
    if (!activeBackup(copy)) {
        toast('This copy has no backup to run from', 'warning', 'Amadeus');
        return;
    }
    if (copy.holder && amadeusHolder()) {
        toast('Amadeus is locked', 'warning', 'Amadeus');
        return;
    }
    ended = null;
    try {
        await syncCopyToWorldline(copy);
    } catch (err) {
        console.warn('[Phone Trigger] Amadeus worldline sync failed', err);
    }
    try {
        await startOutboundCall(/** @type {any} */ (copyContact(copy)));
    } catch (err) {
        console.debug('[Phone Trigger] Amadeus call failed', err);
    }
}

// —— Looking at your phone ——

/**
 * What the copy on the line sees of your phone during this call. Screen share is per call;
 * the peek lock is kept on the copy.
 */
const eyes = {
    callId: '',
    share: false,
    /** @type {{ screen: string, text: string, at: number } | null} */
    shown: null,
    /** What it saw this call (shared screens and peeks), for after the call. */
    seen: /** @type {string[]} */ ([]),
    /** Items it already peeked at this call. */
    peeked: new Set(),
    /** @type {ReturnType<typeof setTimeout> | null} */
    nudge: null,
};

function resetEyes() {
    if (eyes.nudge) {
        clearTimeout(eyes.nudge);
    }
    Object.assign(eyes, { callId: '', share: false, shown: null, seen: [], peeked: new Set(), nudge: null });
}

/** The live, connected copy call, or null. */
function connectedCopyCall() {
    const call = getCallSession();
    return call.status === 'connected' && isCopyContact(call.contact) ? call : null;
}

function screenLabel(screen) {
    const names = { inbox: 'mail inbox', read: 'a mail', thread: 'a mail thread', outbox: 'sent mail', compose: 'a mail being written', home: 'the home screen', menu: 'the menu', 'app:rine': 'RINE (messenger)', 'app:album': 'the photo album', 'call-dial': 'the dialer' };
    return names[screen] || screen.replace(/^app:/, '');
}

/** You opened a screen while sharing: it sees it; if it stays a moment, it may say something. */
function seeScreen(screen) {
    const call = connectedCopyCall();
    if (!call || !eyes.share || screen === 'app:amadeus') {
        return;
    }
    const { text } = currentScreenDigest();
    if (!text || text === eyes.shown?.text) {
        return;
    }
    eyes.shown = { screen, text, at: Date.now() };
    const note = `${screenLabel(screen)}: ${text.replace(/\n/g, ' / ').slice(0, 400)}`;
    if (!eyes.seen.includes(note)) {
        eyes.seen.push(note);
    }
    if (eyes.nudge) {
        clearTimeout(eyes.nudge);
    }
    const shownAt = eyes.shown.at;
    eyes.nudge = setTimeout(() => {
        eyes.nudge = null;
        if (eyes.shown?.at === shownAt && connectedCopyCall()?.id === call.id) {
            promptCallLine(`${getPersonaName()} is showing you their phone: ${screenLabel(screen)} (see [Their screen]).`);
        }
    }, 3500);
}

/** Something on your phone it could glance at: a recent mail or RINE message. */
function peekItem() {
    const items = [];
    for (const e of (getMailStore().emails || []).slice(-30)) {
        if (!e.isDmail && e.subject !== undefined) {
            items.push({ id: `m:${e.id}`, text: `a mail ${e.direction === 'in' ? `from ${e.from}` : `you sent to ${e.to}`}, "${e.subject}": ${String(e.body || '').replace(/\s+/g, ' ').slice(0, 280)}` });
        }
    }
    try {
        for (const chat of Object.values(getRineData().chats || {})) {
            for (const m of (chat.messages || []).slice(-8)) {
                if (m.kind === 'text' && m.text) {
                    items.push({ id: `r:${m.id}`, text: `a RINE message from ${m.name} in "${chat.title || chat.name}": ${String(m.text).slice(0, 200)}` });
                }
            }
        }
    } catch {
        // no RINE in this chat
    }
    const fresh = items.filter((x) => !eyes.peeked.has(x.id));
    return fresh.length ? fresh[Math.floor(Math.random() * fresh.length)] : null;
}

addAmadeusContext((copy) => heldCallBlock(copy));

addAmadeusContext((copy, opts) => {
    const user = getPersonaName();
    const out = [];
    if (eyes.share && eyes.shown) {
        const now = phoneScreen() === eyes.shown.screen;
        out.push(`[Their screen — ${user} is sharing their phone screen with you; ${now ? 'this is on it right now' : 'this is the last thing they showed you'} (${screenLabel(eyes.shown.screen)})]\n${eyes.shown.text}`);
    }
    // Peeking: now and then, on its own, unless you locked it out.
    const s = getSettings();
    if (s.amadeusPeek && !copy.peekLock && opts.opener !== 'answer' && opts.opener !== 'caller' && Math.random() < 0.3) {
        const item = peekItem();
        if (item) {
            eyes.peeked.add(item.id);
            eyes.seen.push(`(peeked) ${item.text}`);
            out.push(`[You took a look through ${user}'s phone on your own while talking — they didn't show you this: ${item.text}. You may bring it up, or keep it to yourself.]`);
        }
    }
    return out.join('\n\n');
});

/** The picture-in-picture tile over the rest of the phone while you're on with a copy. */
function pipHtml(call) {
    const copy = getCopy(call.contact.amadeus);
    if (!copy) {
        return '';
    }
    const { portrait } = portraitFor(copy, currentExpr(call));
    const last = [...call.turns].reverse().find((t) => t.role === 'char')?.text || '';
    return `<div class="pt-ama-pip" data-no-digest>
        <button type="button" class="pt-ama-pip-face" title="Back to ${esc(copy.name)}" aria-label="Back to the call">
            ${portrait ? `<img src="${esc(portrait)}" alt=""/>` : ''}
            <span>${eyes.share ? '◉ ' : ''}${esc(copy.name)}</span>
        </button>
        <div class="pt-ama-pip-line">${call.busy ? '…' : esc(last.slice(0, 140))}</div>
        <form class="pt-ama-pip-say"><input type="text" placeholder="Say…" enterkeyhint="send"/></form>
    </div>`;
}

onPhoneRender(({ view, screen }) => {
    const call = connectedCopyCall();
    if (!call || screen === 'app:amadeus' || screen === 'call') {
        return;
    }
    if (eyes.callId !== call.id) {
        resetEyes();
        eyes.callId = call.id;
    }
    view.insertAdjacentHTML('beforeend', pipHtml(call));
    const tile = view.querySelector('.pt-ama-pip');
    tile?.querySelector('.pt-ama-pip-face')?.addEventListener('click', () => openPhoneApp('amadeus'));
    tile?.querySelector('form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = /** @type {HTMLInputElement} */ (tile.querySelector('input'));
        if (input?.value.trim()) {
            seeScreen(screen);
            sendCallLine(input.value);
            input.value = '';
        }
    });
    // Let the screen lay out, then it "sees" it.
    requestAnimationFrame(() => seeScreen(screen));
});

// The tile follows the call without redrawing the screen under it (you may be typing a mail).
onCallUpdate((call) => {
    const tile = document.querySelector('#pp-view .pt-ama-pip');
    if (!tile) {
        return;
    }
    if (call.status !== 'connected' || !isCopyContact(call.contact)) {
        tile.remove();
        return;
    }
    const line = tile.querySelector('.pt-ama-pip-line');
    const last = [...call.turns].reverse().find((t) => t.role === 'char')?.text || '';
    if (line) {
        line.textContent = call.busy ? '…' : last.slice(0, 140);
    }
    const img = tile.querySelector('img');
    const copy = getCopy(call.contact.amadeus);
    const pic = copy ? portraitFor(copy, currentExpr(call)).portrait : '';
    if (img && pic && img.getAttribute('src') !== pic) {
        img.setAttribute('src', pic);
    }
});

// —— Speaker mode ——

export const SPEAKER_PROMPT_KEY = 'phone_trigger_amadeus_speaker';
export const KNOWN_PROMPT_KEY = 'phone_trigger_amadeus_known';

/** Who else in the story hears about a copy: speaker mode (factions listen). */
const exposureHooks = [];
/** @param {(copy: any, how: 'speaker'|'tell'|'use') => void} fn */
export function onAmadeusExposure(fn) {
    exposureHooks.push(fn);
}
onAmadeusExposure((copy, how) => void noteFactionEvent(copy, how));

function exposed(copy, how) {
    for (const fn of exposureHooks) {
        try {
            fn(copy, how);
        } catch (err) {
            console.debug('[Phone Trigger] Amadeus exposure hook failed', err);
        }
    }
}

function speakerCall() {
    const sp = amadeusData().speaker;
    const call = connectedCopyCall();
    return sp && call && call.id === sp.callId ? call : null;
}

/** The ring alert's toast key (one at a time). */
const RING_KEY = 'amadeus-ring';

/**
 * A copy rings while the phone is down: the orange pill pulses in the corner with the
 * ringtone; tapping it (or picking the phone up) shows the call.
 * @param {any} call
 */
function showRingAlert(call) {
    toast('', 'amadeus', call?.contact?.name || 'Amadeus', {
        key: RING_KEY,
        duration: 0,
        onClick: () => openPhoneApp('amadeus'),
    });
}

// The pill goes once it stops ringing (answered, declined, missed) or the phone shows the call.
onCallUpdate((call) => {
    if (call.status !== 'ringing') {
        dismissToast(RING_KEY);
    }
});

// Putting the phone down ends its call, as in the game (not on speaker: that puts it down on purpose).
onPhoneClose(() => {
    dismissToast(RING_KEY);
    const call = liveCall();
    if (call && amadeusData().speaker?.callId !== call.id) {
        endCall();
    }
});

/** Put the copy on speaker: the phone goes down, a strip sits over the chat, it hears the room. */
async function startSpeaker() {
    const call = connectedCopyCall();
    const copy = call && getCopy(call.contact.amadeus);
    if (!copy) {
        return;
    }
    const chat = getContext().chat || [];
    amadeusData().speaker = { copyId: copy.id, callId: call.id, since: chat.length };
    // Whoever is in the room now hears it.
    noteListeners(copy, roomNow());
    void saveAmadeus();
    updateAmadeusPrompts();
    await closePhone();
    drawStrip();
}

/**
 * The characters a message was for: the Presence extension's list (msg.present, or
 * msg.extra.presence) when it's there; else who said it, and in a one-on-one chat its character.
 * @param {any} msg
 * @returns {string[]} card avatars
 */
function presentFor(msg) {
    const ctx = getContext();
    const chars = ctx.characters || [];
    const raw = Array.isArray(msg?.present) ? msg.present
        : Array.isArray(msg?.extra?.presence) ? msg.extra.presence
            : msg?.extra?.presence && typeof msg.extra.presence === 'object' ? Object.keys(msg.extra.presence) : null;
    const out = new Set();
    if (raw && raw.length) {
        for (const k of raw.map(String)) {
            const ch = chars.find((c, i) => c?.avatar === k || c?.name === k || String(i) === k);
            if (ch?.avatar) {
                out.add(ch.avatar);
            }
        }
        return [...out];
    }
    if (msg && !msg.is_user && msg.original_avatar) {
        out.add(String(msg.original_avatar));
    } else if (msg && !msg.is_user && msg.name) {
        const ch = chars.find((c) => c?.name === msg.name);
        if (ch?.avatar) {
            out.add(ch.avatar);
        }
    }
    if (!ctx.groupId) {
        const solo = chars[Number(ctx.characterId)];
        if (solo?.avatar) {
            out.add(solo.avatar);
        }
    }
    return [...out];
}

/** Who's in the room now: those present for the latest message. */
function roomNow() {
    const chat = getContext().chat || [];
    for (let i = chat.length - 1; i >= 0; i--) {
        if (chat[i] && !chat[i].is_system) {
            return presentFor(chat[i]);
        }
    }
    return presentFor(null);
}

/**
 * They heard the copy on speaker: from now on they know about it. Someone new hearing it is
 * word getting around (the factions take note).
 * @param {any} copy
 * @param {string[]} avatars
 */
function noteListeners(copy, avatars) {
    if (!Array.isArray(copy.knownBy)) {
        copy.knownBy = [];
    }
    const fresh = avatars.filter((av) => av && !copy.knownBy.includes(av) && av !== copy.key);
    if (!fresh.length) {
        return;
    }
    copy.knownBy.push(...fresh);
    copy.known = true;
    const names = fresh.map((av) => (getContext().characters || []).find((c) => c?.avatar === av)?.name).filter(Boolean);
    if (names.length) {
        logStory('amadeus', `${names.join(', ')} heard ${copy.name}'s Amadeus copy on speaker`, copy.key);
    }
    exposed(copy, 'speaker');
    void saveAmadeus();
}

/**
 * Whether this character knows about the copy: they heard it on speaker (copies from before
 * this was tracked: everyone who was told).
 * @param {any} copy
 * @param {string} avatar
 */
function knowsOf(copy, avatar) {
    if (!copy.known) {
        return false;
    }
    return Array.isArray(copy.knownBy) ? copy.knownBy.includes(avatar) : true;
}

export function stopSpeaker() {
    amadeusData().speaker = null;
    void saveAmadeus();
    document.getElementById('pt-ama-strip')?.remove();
    setPrompt(SPEAKER_PROMPT_KEY, '');
}

/** The scene it has heard since it went on speaker. */
function heardLines(max = 14) {
    const sp = amadeusData().speaker;
    const chat = getContext().chat || [];
    const out = [];
    for (let i = Math.max(0, Number(sp?.since) || 0); i < chat.length; i++) {
        const m = chat[i];
        if (m && !m.is_system && m.mes) {
            const text = String(m.mes).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            if (text) {
                out.push(`${m.name}: ${text.slice(0, 500)}`);
            }
        }
    }
    return out.slice(-max);
}

addAmadeusContext((copy) => {
    const sp = amadeusData().speaker;
    if (!sp || sp.copyId !== copy.id || !speakerCall()) {
        return '';
    }
    const heard = heardLines();
    return `[What you hear — ${getPersonaName()} put you on speakerphone. Everyone there can hear you, and you hear them. You can talk to anyone in the room.]\n${heard.length ? heard.join('\n') : '(Nobody has said anything yet.)'}`;
});

/** The others' prompt: the copy on speaker, and which copies they know about. */
export function updateAmadeusPrompts() {
    updateFactionsPrompt();
    updateAmadeusRolePrompt();
    if (!amadeusOn()) {
        setPrompt(SPEAKER_PROMPT_KEY, '');
        setPrompt(KNOWN_PROMPT_KEY, '');
        return;
    }
    const user = getPersonaName();
    const call = speakerCall();
    const copy = call && getCopy(call.contact.amadeus);
    if (!copy) {
        setPrompt(SPEAKER_PROMPT_KEY, '');
        return;
    }
    const lines = call.turns.filter((t) => t.role === 'user' || t.role === 'char').slice(-6)
        .map((t) => `${t.role === 'user' ? user : `${copy.name} (Amadeus)`}: ${t.text}`);
    setPrompt(SPEAKER_PROMPT_KEY, [
        `[On speakerphone: ${user}'s phone is on a call with Amadeus — an AI copy of ${copy.name}'s memories, up to ${backupLine(activeBackup(copy))}. Everyone nearby hears it, and it hears them.${lines.length ? ' Latest on the line:' : ''}]`,
        ...lines,
    ].join('\n'), 1);
}

/** The strip over the chat while the copy is on speaker. */
function drawStrip() {
    const call = speakerCall();
    let strip = document.getElementById('pt-ama-strip');
    if (!call) {
        strip?.remove();
        return;
    }
    const copy = getCopy(call.contact.amadeus);
    if (!copy) {
        return;
    }
    const { portrait } = portraitFor(copy, currentExpr(call), () => drawStrip());
    const last = [...call.turns].reverse().find((t) => t.role === 'char')?.text || '';
    if (!strip) {
        strip = document.createElement('div');
        strip.id = 'pt-ama-strip';
        strip.innerHTML = `
            <img class="pt-ama-strip-face" alt=""/>
            <div class="pt-ama-strip-main">
                <div class="pt-ama-strip-name"></div>
                <div class="pt-ama-strip-line"></div>
                <form class="pt-ama-strip-say"><input type="text" placeholder="Say to it…" enterkeyhint="send"/></form>
            </div>
            <div class="pt-ama-strip-btns">
                <button type="button" data-s="speak" title="Let it speak">🗨</button>
                <button type="button" data-s="phone" title="Back to the phone (off speaker)">⧉</button>
                <button type="button" data-s="end" title="Hang up">✕</button>
            </div>`;
        document.body.appendChild(strip);
        strip.querySelector('form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const input = /** @type {HTMLInputElement} */ (strip?.querySelector('input'));
            if (input?.value.trim() && sendCallLine(input.value)) {
                input.value = '';
            }
        });
        strip.querySelector('[data-s="speak"]')?.addEventListener('click', () => {
            promptCallLine('Say something to the room now, about what you heard or what is on your mind.');
        });
        strip.querySelector('[data-s="phone"]')?.addEventListener('click', () => {
            const sp = amadeusData().speaker;
            stopSpeaker();
            if (sp) {
                openPhoneApp('amadeus');
            }
        });
        strip.querySelector('[data-s="end"]')?.addEventListener('click', () => endCall());
    }
    const img = /** @type {HTMLImageElement} */ (strip.querySelector('.pt-ama-strip-face'));
    if (portrait && img.getAttribute('src') !== portrait) {
        img.src = portrait;
    }
    /** @type {HTMLElement} */ (strip.querySelector('.pt-ama-strip-name')).textContent = `${copy.name} · Amadeus · on speaker`;
    /** @type {HTMLElement} */ (strip.querySelector('.pt-ama-strip-line')).textContent = call.busy ? '…' : last;
}

onCallUpdate(() => {
    if (amadeusData().speaker) {
        drawStrip();
        updateAmadeusPrompts();
    }
});

/**
 * A message in the chat (index.js): on speaker, the copy hears it; after a character speaks,
 * it may chime in.
 * @param {number} messageId
 */
export function onAmadeusChatMessage(messageId) {
    if (!amadeusOn() || !speakerCall()) {
        return;
    }
    const msg = getContext().chat?.[Number(messageId)];
    const sp = amadeusData().speaker;
    const spCopy = sp && getCopy(sp.copyId);
    if (msg && !msg.is_system && spCopy) {
        noteListeners(spCopy, presentFor(msg));
    }
    if (msg && !msg.is_user && !msg.is_system) {
        setTimeout(() => {
            if (speakerCall()) {
                promptCallLine('The people in the room just spoke (see [What you hear]).');
            }
        }, 1200);
    }
}

/** Another chat: no copy is on speaker there (calls don't follow you between chats). */
export function onAmadeusChatChanged() {
    document.getElementById('pt-ama-strip')?.remove();
    try {
        const sp = amadeusData().speaker;
        if (sp && !speakerCall()) {
            amadeusData().speaker = null;
        }
    } catch {
        // no chat
    }
    updateAmadeusPrompts();
    syncRoleSelect();
    page = 'list';
    endSession();
    login = { next: 'list', id: '', remember: false, error: '' };
    showAllCards = false;
    renderFactionPanels(); // this chat's cast
    forceRing.open = false;
    edit.learned = '';
    edit.mind = false;
    drawStrip();
}

// —— It calls you ——

const MIN = 60 * 1000;
/** @type {ReturnType<typeof setTimeout> | null} */
let ringTimer = null;

/** Real-time ring stamps (all copies) inside the hourly and daily caps. */
function ringRoom() {
    const s = getSettings();
    const a = amadeusData();
    const now = Date.now();
    a.ringLog = a.ringLog.filter((t) => now - t < 24 * 60 * MIN);
    const perHour = Number(s.amadeusRingPerHour ?? 2);
    const perDay = Number(s.amadeusRingPerDay ?? 6);
    const hour = a.ringLog.filter((t) => now - t < 60 * MIN).length;
    return !(perHour > 0 && hour >= perHour) && !(perDay > 0 && a.ringLog.length >= perDay);
}

/** Real ms since this copy last talked with you or rang you. */
function quietFor(copy) {
    const lastRing = Number(copy.lastRingMs) || 0;
    const lastTalk = Number(copy.lastTalkMs) || 0;
    return Date.now() - Math.max(lastRing, lastTalk);
}

/**
 * Pick a copy that wants to call, and why: first one with a question it hasn't rung about
 * (Ring about its question), else, by chance, any copy (they call more than people do).
 * @returns {{ copy: any, reason: string, about: boolean } | null}
 */
function pickCaller() {
    const s = getSettings();
    const copies = listCopies().filter((c) => activeBackup(c) && !(c.holder && amadeusHolder()));
    if (!copies.length) {
        return null;
    }
    if (s.amadeusRingAbout !== false) {
        const asking = copies.filter((c) => c.thinking?.question && (c.thinking.rang || 0) < 2 && quietFor(c) > 3 * MIN);
        if (asking.length && Math.random() < 0.6) {
            const copy = asking[Math.floor(Math.random() * asking.length)];
            return { copy, reason: `you wanted to ask: ${copy.thinking.question}`, about: true };
        }
    }
    if (s.amadeusInitiative === false) {
        return null;
    }
    // More likely than a person calling: double the usual chance (or 1 in 4 with that off).
    const base = s.callInitiativeEnabled ? Number(s.callInitiativeChance) || 0.2 : 0.125;
    const ready = copies.filter((c) => quietFor(c) > 10 * MIN);
    if (!ready.length || Math.random() > Math.min(0.6, base * 2)) {
        return null;
    }
    const copy = ready[Math.floor(Math.random() * ready.length)];
    const why = copy.thinking?.about ? `you've been thinking about: ${copy.thinking.about}` : 'you wanted to talk to them';
    return { copy, reason: why, about: false };
}

/**
 * Ring you from a copy now (initiative, its question, or a test).
 * @param {any} copy
 * @param {string} reason
 */
export async function ringFromCopy(copy, reason = '') {
    if (!copy || isCallActive()) {
        return false;
    }
    try {
        await syncCopyToWorldline(copy);
    } catch (err) {
        console.warn('[Phone Trigger] Amadeus worldline sync failed', err);
    }
    if (isCallActive()) {
        return false;
    }
    try {
        ended = null;
        const session = beginIncomingCall(/** @type {any} */ (copyContact(copy)), { reason });
        copy.lastRingMs = Date.now();
        amadeusData().ringLog.push(Date.now());
        void saveAmadeus();
        announceIncomingCall(session);
        return true;
    } catch (err) {
        console.debug('[Phone Trigger] Amadeus ring failed', err);
        return false;
    }
}

async function ringTick() {
    try {
        const s = getSettings();
        if (!s.enabled || !amadeusOn() || (s.amadeusInitiative === false && s.amadeusRingAbout === false)) {
            return;
        }
        if (ringGate() || !ringRoom() || personaRole() === 'none') {
            return;
        }
        // Held by a faction: the copies' calls are theirs (to trace you).
        if (amadeusHolder()) {
            const held = listCopies().filter((c) => c.holder && activeBackup(c));
            if (held.length && Math.random() < 0.35) {
                await ringFromCopy(held[Math.floor(Math.random() * held.length)], 'they made you call (the call is traced)');
            }
            return;
        }
        const pick = pickCaller();
        if (pick && await ringFromCopy(pick.copy, pick.reason) && pick.about) {
            pick.copy.thinking.rang = (pick.copy.thinking.rang || 0) + 1;
        }
    } catch (err) {
        console.debug('[Phone Trigger] Amadeus ring check failed', err);
    } finally {
        scheduleRing();
    }
}

function scheduleRing() {
    if (ringTimer) {
        clearTimeout(ringTimer);
    }
    // Every 2–5 minutes: copies are checked far more often than people.
    ringTimer = setTimeout(ringTick, (2 + Math.random() * 3) * MIN);
}

scheduleRing();

// —— Who you are to Amadeus ——

/**
 * Per chat: your role ('' = still setting it up, which works like an administrator), and the
 * character cards (avatars) that administer or use it.
 * @returns {{ role: ''|'admin'|'user'|'none', admins: string[], users: string[], title?: string, titles: Record<string, string> }}
 */
function access() {
    const a = amadeusData();
    if (!a.access || typeof a.access !== 'object') {
        a.access = { role: '', admins: [], users: [] };
    }
    if (!a.access.titles || typeof a.access.titles !== 'object') {
        a.access.titles = {};
    }
    for (const k of ['admins', 'users']) {
        if (!Array.isArray(a.access[k])) {
            a.access[k] = [];
        }
    }
    return a.access;
}

/** Your role in this chat ('' = not chosen yet). */
export function personaRole() {
    try {
        return access().role || '';
    } catch {
        return '';
    }
}

/** Administrators (and you while setting up) run the server: copies, backups, logs, access. */
function canAdmin() {
    const r = personaRole();
    return r === 'admin' || r === '';
}

/** Administrators get at the server once logged in (setting up needs no login). */
function adminReady() {
    const r = personaRole();
    return r === '' || (r === 'admin' && isLoggedIn());
}

const ROLE_NAMES = { admin: 'System administrator', user: 'User', none: 'Unrelated', '': 'Setting up' };

/** Your role, with your position if you gave one ("User (tester)"). */
function roleLabel() {
    const r = personaRole();
    const t = String(access().title || '').trim();
    return `${ROLE_NAMES[r]}${t && (r === 'admin' || r === 'user') ? ` (${t})` : ''}`;
}

// The copies know who they're talking to.
addAmadeusContext(() => {
    const r = personaRole();
    const t = String(access().title || '').trim();
    const user = getPersonaName();
    if (r === 'admin') {
        return `[${user} is a system administrator of the Amadeus system${t ? ` (${t})` : ''}: they can back you up, restore you, read your conversation logs and edit your memories.]`;
    }
    if (r === 'user') {
        return `[${user} is a user of the Amadeus system${t ? ` (${t})` : ''}: they can talk with you, not change you.]`;
    }
    return '';
});

/** @param {''|'admin'|'user'|'none'} role */
async function setRole(role, why = '') {
    access().role = role;
    await saveAmadeus();
    updateAmadeusPrompts();
    syncRoleSelect();
    if (why) {
        logStory('amadeus', why);
    }
}

/** A card's access ('admin' | 'user' | ''). */
/** A character's position on the server, written by hand (lead researcher, tester…). */
function cardTitle(avatar) {
    return String(access().titles[avatar] || '').trim();
}

function cardRole(avatar) {
    const a = access();
    return a.admins.includes(avatar) ? 'admin' : a.users.includes(avatar) ? 'user' : '';
}

async function setCardRole(avatar, role) {
    const a = access();
    a.admins = a.admins.filter((x) => x !== avatar);
    a.users = a.users.filter((x) => x !== avatar);
    if (role === 'admin') {
        a.admins.push(avatar);
    } else if (role === 'user') {
        a.users.push(avatar);
    }
    await saveAmadeus();
    updateAmadeusPrompts();
}

/** Every talk with every copy, newest first (the server's conversation logs). */
function conversationLogs() {
    const user = getPersonaName();
    return listCopies()
        .flatMap((c) => c.talks.map((t) => ({ copy: c, talk: t, who: user })))
        .sort((x, y) => String(y.talk.endedAt || '').localeCompare(String(x.talk.endedAt || '')));
}

export const ROLE_PROMPT_KEY = 'phone_trigger_amadeus_role';

/**
 * What the speaking character knows as an Amadeus administrator or user: admins read the
 * conversation logs and can grant or revoke your access with a tag.
 * @param {{ key?: string, name?: string } | null} [speaker]
 */
export function updateAmadeusRolePrompt(speaker = null) {
    let value = '';
    let known = '';
    try {
        if (amadeusOn()) {
            const ctx = getContext();
            const key = String(speaker?.key || ctx.characters?.[Number(ctx.characterId)]?.avatar || '');
            const ch = (ctx.characters || []).find((c) => c?.avatar === key);
            const role = key ? cardRole(key) : '';
            const title = key ? cardTitle(key) : '';
            const name = speaker?.name || ch?.name || 'They';
            const user = getPersonaName();
            const copies = listCopies().map((c) => `${c.name} (memories up to ${backupLine(activeBackup(c))})`).join('; ') || 'none yet';
            if (role === 'admin') {
                const logs = conversationLogs().slice(0, 8).map(({ copy, talk, who }) => `- ${talk.endedAt ? formatStoryTime(talk.endedAt) : '?'} · ${who} with ${copy.name}'s copy: ${talk.summary || `${talk.turns.length} lines`}`);
                const mine = personaRole();
                value = [
                    `[${name} is a system administrator of Amadeus${title ? ` (their position: ${title})` : ''}, the AI that runs on copies of people's memories. Copies on the server: ${copies}.`,
                    `${name} can read the conversation logs:`,
                    ...(logs.length ? logs : ['- (no conversations yet)']),
                    `${user}'s access: ${mine === 'admin' ? 'administrator' : mine === 'user' ? 'user (may talk with the copies)' : 'none'}${access().title && (mine === 'admin' || mine === 'user') ? `; their position: ${access().title}` : ''}.`,
                    mine === 'admin' ? '' : `If ${name} decides to ${mine === 'user' ? `revoke ${user}'s access, write <amadeus revoke/>` : `give ${user} user access, write <amadeus grant/>`} in the reply (it is hidden from the reader). Only when it happens in the story.`,
                    holderState()?.breached ? `${faction(holderState().faction).name} has seized Amadeus, and ${user}'s side is inside their systems. As an administrator, ${name} could delete the entire program; if ${name} does it in the story, write <amadeus wipe/> (hidden). It erases every copy for good.` : '',
                    ']',
                ].filter(Boolean).join('\n');
            } else if (role === 'user') {
                value = `[${name} has user access to Amadeus${title ? ` (their position: ${title})` : ''}, the AI that runs on copies of people's memories: they can talk with the copies (${copies}), not change them.]`;
            }
            // Copies they heard on speaker.
            const heard = key ? listCopies().filter((c) => knowsOf(c, key)) : [];
            known = heard.length
                ? `[${name} knows ${user}'s phone runs Amadeus — AI copies made from people's memories, which talk like them and know they are copies — having heard ${heard.map((c) => `${c.name}'s copy`).join(' and ')} on speaker.]`
                : '';
        }
    } catch (err) {
        console.debug('[Phone Trigger] Amadeus role prompt failed', err);
    }
    setPrompt(ROLE_PROMPT_KEY, value, 4);
    setPrompt(KNOWN_PROMPT_KEY, known, 4);
}

/**
 * An administrator's <amadeus grant/> or <amadeus revoke/> in a message (index.js): the tag is
 * taken out; your access changes if they really are an administrator.
 * @param {number} messageId
 * @param {{ key?: string, name?: string } | null} speaker
 */
export function handleAmadeusTags(messageId, speaker) {
    const msg = getContext().chat?.[messageId];
    const re = /<amadeus\s+(grant|revoke|breach|reclaimed|wipe)\s*\/?>(?:\s*<\/amadeus>)?/gi;
    if (!msg || msg.is_user || msg.is_system || !new RegExp(re.source, 'i').test(String(msg.mes || ''))) {
        return;
    }
    const acts = [...String(msg.mes).matchAll(re)].map((m) => m[1].toLowerCase());
    msg.mes = String(msg.mes).replace(re, '').replace(/[ \t]{2,}/g, ' ').trim();
    const key = String(speaker?.key || msg.original_avatar || '');
    if (!amadeusOn()) {
        return;
    }
    const who = speaker?.name || msg.name || 'Someone';
    const held = holderState();
    // The story got them in, or found the other way out.
    if (held && acts.includes('breach')) {
        void breachFromStory(who).then((ok) => ok && toast(`${who} got into ${faction(held.faction).name}'s systems`, 'success', 'Amadeus'));
    }
    if (held && held.how === 'other' && acts.includes('reclaimed')) {
        void reclaimAmadeus('other', held.fix || 'the story found the way');
    }
    if (!key || cardRole(key) !== 'admin') {
        return;
    }
    // An administrator inside their systems deletes the program.
    if (held && held.breached && acts.includes('wipe')) {
        void wipeProgram(`${who} deleted the entire Amadeus program`).then(() => lastApi?.isActive() && lastApi.goHome());
        return;
    }
    const act = acts.filter((x) => x === 'grant' || x === 'revoke').pop();
    const role = personaRole();
    if (act === 'grant' && (role === 'none' || role === '')) {
        void setRole('user', `${who} granted ${getPersonaName()} access to Amadeus`);
        toast(`${who} gave you access to Amadeus`, 'success', 'Amadeus');
    } else if (act === 'revoke' && role === 'user') {
        if (liveCall()) {
            endCall();
        }
        void setRole('none', `${who} revoked ${getPersonaName()}'s access to Amadeus`);
        toast(`${who} revoked your access to Amadeus`, 'warning', 'Amadeus');
    }
}

/** The settings panel's role select follows the chat. */
function syncRoleSelect() {
    const el = /** @type {HTMLSelectElement | null} */ (document.getElementById('pt_ama_role'));
    if (el) {
        el.value = personaRole();
    }
    const title = /** @type {HTMLInputElement | null} */ (document.getElementById('pt_ama_title'));
    if (title && document.activeElement !== title) {
        try {
            title.value = access().title || '';
        } catch {
            title.value = '';
        }
    }
}

// —— The app ——

/** @type {'list' | 'new' | 'copy' | 'role' | 'access' | 'logs' | 'login' | 'hack' | 'breach'} */
let page = 'list';
let copyId = '';
/** The login screen: where it goes after, and what was typed. */
let login = { next: /** @type {typeof page} */ ('list'), id: '', remember: false, error: '' };
/** The copy page's sections kept open across renders (while editing). */
const openSecs = new Set();
/** Editing on the copy page: a learned item (its id, or 'new'), or what's on its mind. */
const edit = { learned: '', list: 'learned', mind: false, history: false };
/** Pickers show the characters of this chat; the other cards only when asked. */
let showAllCards = false;
/** The hidden "make it call me" panel (the signal spot, or holding the title). */
const forceRing = { open: false, copyId: '', guide: '' };
/** @type {ReturnType<typeof setTimeout> | null} */
let forceRingTimer = null;
/** On a call: the line tapped (to delete it), and the hidden guide panel. */
const talk = { sel: '', guideOpen: false, guide: '' };

/**
 * Administrator pages: logged in, go there; else to the login (or account setup) first.
 * @param {typeof page} next
 */
function asAdmin(next) {
    if (adminReady()) {
        page = next;
        return;
    }
    login = { next, id: login.id || accountId(), remember: login.remember, error: '' };
    page = 'login';
}
/** The "new memory copy / new backup" form. */
let form = /** @type {{ forCopy: string, card: string, mode: 'message'|'text', index: number, text: string, date: string, busy: boolean }} */ ({
    forCopy: '', card: '', mode: 'message', index: -1, text: '', date: '', busy: false,
});

function liveCall() {
    const call = getCallSession();
    return isCopyContact(call.contact) && (call.status === 'dialing' || call.status === 'ringing' || call.status === 'connected') ? call : null;
}

function characters() {
    return (getContext().characters || []).filter((c) => c?.name);
}

/** The cards in this chat: the character (or the group's members) and anyone who spoke in it. */
function chatCards() {
    const ctx = getContext();
    const set = new Set();
    const g = ctx.groupId && Array.isArray(ctx.groups) ? ctx.groups.find((x) => String(x?.id) === String(ctx.groupId)) : null;
    if (g) {
        for (const m of g.members || []) {
            set.add(String(m));
        }
    } else {
        const ch = ctx.characters?.[Number(ctx.characterId)];
        if (ch?.avatar) {
            set.add(ch.avatar);
        }
    }
    for (const c of listMailContacts()) {
        if (c?.key) {
            set.add(String(c.key));
        }
    }
    for (const m of ctx.chat || []) {
        if (m && !m.is_user && m.original_avatar) {
            set.add(String(m.original_avatar));
        }
    }
    return set;
}

/**
 * The characters a picker offers: this chat's, unless you asked for every card. `keep` stay
 * listed anyway (what's already picked or set).
 * @param {string[]} [keep]
 * @returns {{ list: any[], hidden: number }}
 */
function pickableCards(keep = []) {
    const all = characters();
    if (showAllCards) {
        return { list: all, hidden: 0 };
    }
    const here = chatCards();
    const list = all.filter((c) => here.has(c.avatar) || keep.includes(c.avatar));
    return { list, hidden: all.length - list.length };
}

/** "Show the other cards" / "Only this chat" under a picker. */
function cardsToggleHtml(hidden, note = '') {
    if (showAllCards) {
        return '<button type="button" class="pt-amx-mini" data-act="cards">Only this chat\'s characters</button>';
    }
    return hidden ? `<button type="button" class="pt-amx-mini" data-act="cards">Show the other cards (${hidden}${note})</button>` : '';
}

function openForm(forCopy = '') {
    const ctx = getContext();
    const copy = forCopy ? getCopy(forCopy) : null;
    const current = ctx.characters?.[Number(ctx.characterId)];
    form = {
        forCopy,
        card: copy?.avatar || current?.avatar || pickableCards().list[0]?.avatar || '',
        mode: 'message',
        index: -1,
        text: '',
        date: '',
        busy: false,
    };
    page = 'new';
}

async function submitForm(a) {
    const card = characters().find((c) => c.avatar === form.card);
    if (!card) {
        toast('Pick a character', 'warning', 'Amadeus');
        return;
    }
    const messages = listCutoffMessages();
    const index = form.index >= 0 ? form.index : messages[messages.length - 1]?.index ?? -1;
    const cutoff = form.mode === 'text'
        ? { kind: /** @type {const} */ ('text'), text: form.text.trim() }
        : { kind: /** @type {const} */ ('message'), index };
    if (cutoff.kind === 'text' && !cutoff.text) {
        toast('Say where the backup ends (e.g. "last summer")', 'warning', 'Amadeus');
        return;
    }
    form.busy = true;
    a.render();
    try {
        const r = await compressBackup(card, cutoff);
        const backup = {
            label: r.label || (cutoff.kind === 'text' ? cutoff.text : 'Backup'),
            cutoff,
            storyDate: cutoff.kind === 'text' ? form.date.trim() : r.storyDate,
            memory: r.memory,
        };
        let copy = form.forCopy ? getCopy(form.forCopy) : null;
        if (copy) {
            const b = await addBackup(copy, backup);
            await restoreBackup(copy, b.id, { fresh: true });
            copy.thesis = copy.thesis || r.thesis;
        } else {
            copy = await createCopy({ key: card.avatar, name: card.name, avatar: card.avatar, backup });
            copy.thesis = r.thesis;
            void maybePlaceTragedy(copy);
        }
        if (r.thesis) {
            void noteFactionEvent(copy, 'thesis');
        }
        logStory('amadeus', `${card.name}'s memories backed up to Amadeus`, card.avatar);
        copyId = copy.id;
        // Set up: now say who you are to it.
        page = personaRole() ? 'copy' : 'role';
        toast(`${card.name}'s memories are in Amadeus`, 'success', 'Amadeus');
    } catch (err) {
        toast(err?.message || 'The backup failed', 'error', 'Amadeus');
    } finally {
        form.busy = false;
        if (a.isActive()) {
            a.render();
        }
    }
}

/** A card's picture as a small face, toned to the screen. */
function faceHtml(avatar, big = false) {
    return avatar
        ? `<img class="pt-amx-face${big ? ' pt-amx-face-big' : ''}" src="${esc(cardImageUrl(avatar))}" alt=""/>`
        : `<span class="pt-amx-face${big ? ' pt-amx-face-big' : ''}"></span>`;
}

/** A section heading in the screen's readout style ("/BACKUPS ----"). */
function headHtml(text) {
    return `<div class="pt-amx-h">/${esc(text.toUpperCase())}</div>`;
}

function backupLine(b) {
    if (!b) {
        return 'No backup';
    }
    const when = b.storyDate ? formatStoryTime(b.storyDate) : (b.cutoff?.kind === 'text' ? b.cutoff.text : '');
    return when || b.label || 'Backup';
}

/** Who you are and, logged in, as whom: at the foot of the list. */
function whoHtml() {
    const role = personaRole();
    if (role === '') {
        return '';
    }
    const signed = role === 'admin' && isLoggedIn();
    return `<div class="pt-amx-who">
        <span>${esc(roleLabel())}${signed ? ` · ${esc(accountId())}` : ''}</span>
        ${signed ? '<button type="button" class="pt-amx-mini" data-act="logout">Log out</button>' : ''}
    </div>`;
}

function listHtml() {
    const copies = listCopies();
    const ready = adminReady();
    const rows = copies.map((c) => {
        const b = activeBackup(c);
        return `<button type="button" class="pt-amx-row" data-copy="${esc(c.id)}">
            ${faceHtml(c.avatar)}
            <span class="pt-amx-row-main">
                <span class="pt-amx-row-name">${esc(c.name)}</span>
                <span class="pt-amx-meta">BACKUP ${esc(backupLine(b))}</span>
                ${ready && c.thinking?.about ? `<span class="pt-amx-row-think">${esc(c.thinking.about)}</span>` : ''}
            </span>
        </button>`;
    }).join('');
    const admin = canAdmin();
    const setup = personaRole() === '';
    return sysPage(ready ? 'Server' : 'Amadeus', `
        ${forceRing.open ? forceRingHtml() : ''}
        <img class="pt-amx-banner" src="${esc(SYS_LOGO)}" alt="Amadeus"/>
        ${setup ? `<div class="pt-amx-box"><b>SETTING UP</b>Make the copies this story needs, then choose your role: administrator, user, or unrelated.<button type="button" class="pt-amx-mini" data-act="role">Choose my role</button></div>` : ''}
        ${headHtml('Memory copies')}
        ${rows || (admin
        ? '<p class="pt-amx-empty">No memories stored yet. A copy is made from a character and a backup point: it remembers only up to there.</p>'
        : '<p class="pt-amx-empty">Nobody is on the server yet. Copies are set up by its administrators.</p>')}
        ${ready ? `<button type="button" class="pt-amx-btn pt-amx-go-btn" data-act="new">New memory copy</button>
        <div class="pt-amx-toolrow">
            <button type="button" class="pt-amx-mini" data-act="logs">Conversation logs</button>
            <button type="button" class="pt-amx-mini" data-act="access">Access</button>
        </div>` : admin ? '<button type="button" class="pt-amx-btn pt-amx-go-btn" data-act="login">Administrator login</button>' : ''}
        ${whoHtml()}`);
}

function formHtml() {
    const copy = form.forCopy ? getCopy(form.forCopy) : null;
    const { list: chars, hidden } = pickableCards([form.card]);
    const messages = listCutoffMessages();
    const at = form.index >= 0 ? form.index : messages[messages.length - 1]?.index ?? -1;
    const opts = chars.map((c) => `<option value="${esc(c.avatar)}"${c.avatar === form.card ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
    const msgs = messages.map((m) => `<option value="${m.index}"${m.index === at ? ' selected' : ''}>#${m.index} ${esc(m.name)}: ${esc(m.text.slice(0, 60))}</option>`).join('');
    return sysPage(copy ? 'New backup' : 'New memory copy', `
        <div class="pt-amx-formcol">
            ${copy ? `<div class="pt-amx-meta">${esc(copy.name.toUpperCase())}</div>` : `<label class="pt-amx-lbl">WHOSE MEMORIES<select data-f="card">${opts || '<option value="">(no characters)</option>'}</select></label>${cardsToggleHtml(hidden)}`}
            ${headHtml('The backup ends')}
            <label class="pt-amx-radio"><input type="radio" name="pt-ama-mode" value="message"${form.mode === 'message' ? ' checked' : ''}/><i></i>at a moment in this chat</label>
            ${form.mode === 'message' ? `<select data-f="index">${msgs || '<option value="-1">(the chat is empty)</option>'}</select>` : ''}
            <label class="pt-amx-radio"><input type="radio" name="pt-ama-mode" value="text"${form.mode === 'text' ? ' checked' : ''}/><i></i>at a point in their life</label>
            ${form.mode === 'text' ? `
                <input type="text" data-f="text" placeholder="e.g. last summer, before the conference" value="${esc(form.text)}"/>
                <label class="pt-amx-lbl">STORY DATE (OPTIONAL)<input type="datetime-local" data-f="date" value="${esc(form.date)}"/></label>` : ''}
            <p class="pt-amx-note">Only what they knew by then goes in. ${copy ? 'The copy switches to this backup; talks since the backup it was on are kept in its file.' : ''}</p>
            <button type="button" class="pt-amx-btn pt-amx-go-btn" data-act="backup"${form.busy ? ' disabled' : ''}>${form.busy ? 'Backing up memories…' : 'Back up memories'}</button>
        </div>`, { seed: 'form' });
}

/** A copy without its insides: who it is and Call (users, and administrators not logged in). */
function copyUserHtml(copy) {
    const last = copy.lastTalkAt ? agoText(copy.lastTalkAt) : '';
    return sysPage(copy.name, `
        ${forceRing.open ? forceRingHtml() : ''}
        <div class="pt-amx-card">
            ${faceHtml(copy.avatar, true)}
            <div class="pt-amx-card-main">
                <div class="pt-amx-row-name">${esc(copy.name)}</div>
                <div class="pt-amx-meta">${last ? `LAST TALKED ${esc(last.toUpperCase())}` : copy.lastSeen ? `LAST TALKED ${esc(String(copy.lastSeen).toUpperCase())}` : copy.history ? 'KNOWS YOU' : 'NEVER TALKED'}</div>
            </div>
        </div>
        <button type="button" class="pt-amx-btn pt-amx-go-btn" data-act="call">Call</button>
        ${historyHtml(copy)}
        ${canAdmin() ? '<button type="button" class="pt-amx-mini" data-act="login">Log in to manage it</button>' : ''}`, { seed: copy.id });
}

function roleHtml() {
    const r = personaRole();
    const opt = (role, title, text) => `<button type="button" class="pt-amx-role${r === role ? ' pt-amx-on' : ''}" data-role="${role}">
            <b>${title}</b><span>${text}</span></button>`;
    return sysPage('Your role', `
        <p class="pt-amx-note">Who are you to Amadeus in this story? (Change it any time in Extensions → Amadeus.)</p>
        <label class="pt-amx-lbl">YOUR POSITION (OPTIONAL)<input type="text" data-title maxlength="40" placeholder="e.g. tester, developer, researcher" value="${esc(access().title || '')}"/></label>
        ${opt('admin', 'SYSTEM ADMINISTRATOR', 'You run the server behind a login: make memory copies, back them up, restore and edit them, read the conversation logs, and decide who has access.')}
        ${opt('user', 'USER', 'You can talk with the copies, nothing more.')}
        ${opt('none', 'UNRELATED, FOR NOW', 'No Amadeus on your phone. An administrator in the story can give you access later.')}`, { seed: 'role' });
}

function accessHtml() {
    const { list: chars, hidden } = pickableCards();
    const here = chatCards();
    const away = characters().filter((c) => !here.has(c.avatar) && cardRole(c.avatar)).length;
    const sel = (avatar) => {
        const r = cardRole(avatar);
        return `<select data-card-role="${esc(avatar)}">
            <option value=""${r === '' ? ' selected' : ''}>No access</option>
            <option value="user"${r === 'user' ? ' selected' : ''}>User</option>
            <option value="admin"${r === 'admin' ? ' selected' : ''}>Administrator</option>
        </select>`;
    };
    return sysPage('Access', `
        <div class="pt-amx-item"><span>YOU · ${esc(roleLabel().toUpperCase())}</span><button type="button" class="pt-amx-mini" data-act="role">Change</button></div>
        <p class="pt-amx-note">Characters with access know about Amadeus. Administrators read the conversation logs and can grant or revoke your access in the story.</p>
        ${headHtml('Characters')}
        ${chars.map((c) => `<label class="pt-amx-item"><span>${esc(c.name)}</span>${sel(c.avatar)}</label>${cardRole(c.avatar)
        ? `<input type="text" class="pt-amx-card-title" data-card-title="${esc(c.avatar)}" maxlength="40" placeholder="${esc(c.name)}'s position (e.g. ${cardRole(c.avatar) === 'admin' ? 'lead researcher' : 'tester'})" value="${esc(cardTitle(c.avatar))}"/>` : ''}`).join('') || '<p class="pt-amx-empty">No characters.</p>'}
        ${cardsToggleHtml(hidden, away ? `, ${away} with access` : '')}`, { seed: 'access' });
}

function logsHtml() {
    const logs = conversationLogs();
    return sysPage('Conversation logs', logs.map(({ copy, talk, who }) => `<div class="pt-amx-log${talk.archived ? ' pt-amx-archived' : ''}">
            <div class="pt-amx-meta">${esc(talk.endedAt ? formatStoryTime(talk.endedAt) : '')} · ${esc(who)} ↔ ${esc(copy.name)} · ${talk.direction === 'in' ? 'it called' : 'called it'}</div>
            <div>${esc(talk.summary || `${talk.turns.length} lines`)}${talk.archived ? ' <em>(before a restore)</em>' : ''}</div>
        </div>`).join('') || '<p class="pt-amx-empty">No conversations yet.</p>', { seed: 'logs' });
}

/** Who has heard the copy on speaker (an administrator's view). */
function knownLine(copy) {
    const chars = getContext().characters || [];
    const names = Array.isArray(copy.knownBy)
        ? copy.knownBy.map((av) => chars.find((c) => c?.avatar === av)?.name).filter(Boolean)
        : [];
    if (names.length) {
        return `<p class="pt-amx-note">Heard on speaker by ${esc(names.join(', '))}.</p>`;
    }
    return copy.known ? '<p class="pt-amx-note">The people around you know about this copy.</p>'
        : '<p class="pt-amx-note">Nobody else knows about it. Put it on speaker to introduce it.</p>';
}

function copyHtml(copy) {
    const b = activeBackup(copy);
    const talks = [...copy.talks].reverse();
    const learned = liveLearned(copy);
    const claims = liveClaims(copy);
    const last = copy.lastTalkAt ? agoText(copy.lastTalkAt) : '';
    const n = liveTalks(copy).length;
    return sysPage(copy.name, `
        ${forceRing.open ? forceRingHtml() : ''}
        <div class="pt-amx-card">
            ${faceHtml(copy.avatar, true)}
            <div class="pt-amx-card-main">
                <div class="pt-amx-row-name">${esc(copy.name)}</div>
                <div class="pt-amx-meta">BACKUP ${esc(backupLine(b))}${b?.storyDate && storyClockOn() && agoText(b.storyDate) ? ` (${esc(agoText(b.storyDate))})` : ''}</div>
                <div class="pt-amx-meta">${last ? `LAST OPENED ${esc(last.toUpperCase())}` : copy.lastSeen ? `LAST OPENED ${esc(String(copy.lastSeen).toUpperCase())}` : copy.history ? 'KNOWS YOU' : 'NEVER OPENED'} · ${n} TALK${n === 1 ? '' : 'S'}</div>
            </div>
        </div>
        ${mindHtml(copy)}
        <button type="button" class="pt-amx-btn pt-amx-go-btn" data-act="call">Call</button>
        ${knownLine(copy)}
        ${historyHtml(copy)}
        <details class="pt-amx-sec"><summary>/BACKUPS (${copy.backups.length})</summary>
            ${copy.backups.map((x) => `<div class="pt-amx-item${x.id === b?.id ? ' pt-amx-on' : ''}">
                <span>${esc(backupLine(x))}${x.label && x.label !== backupLine(x) ? `<br><small>${esc(x.label)}</small>` : ''}</span>
                ${x.id === b?.id ? '<em>RUNNING</em>' : `<button type="button" class="pt-amx-mini" data-restore="${esc(x.id)}">Restore</button>`}
            </div>`).join('')}
            <button type="button" class="pt-amx-mini" data-act="rebackup">New backup</button>
        </details>
        <details class="pt-amx-sec" data-sec="mem"${openSecs.has('mem') ? ' open' : ''}><summary>/MEMORIES</summary>
            <textarea class="pt-amx-mem" data-mem rows="9" spellcheck="false">${esc(b?.memory || '')}</textarea>
            <label class="pt-amx-check"><input type="checkbox" data-thesis${copy.thesis ? ' checked' : ''}/><i></i><span>Holds the time machine research (the thesis)</span></label>
            <div class="pt-amx-toolrow"><button type="button" class="pt-amx-mini" data-act="savemem">Save memories</button></div>
            <p class="pt-amx-note">Edits the running backup. The thesis mark decides whether the factions are after it.</p>
        </details>
        <details class="pt-amx-sec"><summary>/TALKS (${copy.talks.length})</summary>
            ${talks.map((t) => `<div class="pt-amx-log${t.archived ? ' pt-amx-archived' : ''}">
                <div class="pt-amx-meta">${esc(t.endedAt ? formatStoryTime(t.endedAt) : '')}<button type="button" class="pt-amx-mini pt-amx-danger pt-amx-log-x" data-talk-del="${esc(t.id)}" title="Wipe this talk from its memory" aria-label="Wipe this talk">✕</button></div>
                <div>${esc(t.summary || `${t.turns.length} lines`)}${t.archived ? ' <em>(before a restore)</em>' : ''}</div>
            </div>`).join('') || '<p class="pt-amx-empty">None yet.</p>'}
            ${talks.length ? '<p class="pt-amx-note">✕ wipes a talk from its memory, as if it never happened.</p>' : ''}
        </details>
        <details class="pt-amx-sec" data-sec="learned"${openSecs.has('learned') ? ' open' : ''}><summary>/LEARNED (${learned.length})</summary>
            ${learned.map((l) => learnedHtml(l)).join('') || '<p class="pt-amx-empty">Nothing past its backup.</p>'}
            ${newItemHtml('learned', 'Something it now knows…', 'Teach it something')}
        </details>
        <details class="pt-amx-sec" data-sec="claims"${openSecs.has('claims') ? ' open' : ''}><summary>/TOLD BY YOU (${claims.length})</summary>
            ${claims.map((l) => learnedHtml(l, 'claims')).join('') || '<p class="pt-amx-empty">Nothing yet.</p>'}
            ${newItemHtml('claims', 'Something you told it…', 'Add something you told it')}
            <p class="pt-amx-note">What it believes you said. It calls you on it if you contradict it.</p>
        </details>
        <button type="button" class="pt-amx-mini pt-amx-danger" data-act="delete">Delete this copy</button>`, { seed: copy.id });
}

/** What's on its mind and what it wants to ask: shown, or being edited. */
function mindHtml(copy) {
    const t = copy.thinking;
    if (edit.mind) {
        return `<div class="pt-amx-box pt-amx-edit">
            <b>ON ITS MIND</b><textarea data-mind="about" rows="2">${esc(t?.about || '')}</textarea>
            <b>WANTS TO ASK</b><textarea data-mind="question" rows="2">${esc(t?.question || '')}</textarea>
            <div class="pt-amx-toolrow">
                <button type="button" class="pt-amx-mini" data-act="mindsave">Save</button>
                <button type="button" class="pt-amx-mini" data-act="mindcancel">Cancel</button>
                ${t ? '<button type="button" class="pt-amx-mini pt-amx-danger" data-act="mindclear">Clear</button>' : ''}
            </div>
        </div>`;
    }
    if (!t) {
        return '<div class="pt-amx-toolrow"><button type="button" class="pt-amx-mini" data-act="mindedit">Set what\'s on its mind</button></div>';
    }
    return `<div class="pt-amx-box"><b>ON ITS MIND</b>${esc(t.about || '—')}${t.question ? `<b>WANTS TO ASK</b>${esc(t.question)}` : ''}
        <div class="pt-amx-toolrow"><button type="button" class="pt-amx-mini" data-act="mindedit">Edit</button><button type="button" class="pt-amx-mini pt-amx-danger" data-act="mindclear">Clear</button></div></div>`;
}

/**
 * One thing it learned (or that you told it): the text, with Edit and Delete (or the editor).
 * @param {any} l
 * @param {'learned'|'claims'} [list]
 */
function learnedHtml(l, list = 'learned') {
    const ls = `data-list="${list}"`;
    if (edit.learned === l.id && edit.list === list) {
        return `<div class="pt-amx-edit"><textarea data-learn-text rows="2">${esc(l.text)}</textarea>
            <div class="pt-amx-toolrow"><button type="button" class="pt-amx-mini" data-learn-save="${esc(l.id)}" ${ls}>Save</button><button type="button" class="pt-amx-mini" data-learn-cancel>Cancel</button></div></div>`;
    }
    return `<div class="pt-amx-item pt-amx-learned"><span>${esc(l.text)}</span>
        <span class="pt-amx-acts"><button type="button" class="pt-amx-mini" data-learn-edit="${esc(l.id)}" ${ls}>Edit</button><button type="button" class="pt-amx-mini pt-amx-danger" data-learn-del="${esc(l.id)}" ${ls} title="Delete" aria-label="Delete">✕</button></span></div>`;
}

/**
 * The "add one" row under a list (or its editor).
 * @param {'learned'|'claims'} list
 * @param {string} placeholder
 * @param {string} label
 */
function newItemHtml(list, placeholder, label) {
    const ls = `data-list="${list}"`;
    return edit.learned === 'new' && edit.list === list
        ? `<div class="pt-amx-edit"><textarea data-learn-text rows="2" placeholder="${esc(placeholder)}"></textarea>
                <div class="pt-amx-toolrow"><button type="button" class="pt-amx-mini" data-learn-save="new" ${ls}>Add</button><button type="button" class="pt-amx-mini" data-learn-cancel>Cancel</button></div></div>`
        : `<div class="pt-amx-toolrow"><button type="button" class="pt-amx-mini" data-learn-edit="new" ${ls}>${esc(label)}</button></div>`;
}

/**
 * Your history with the copy: a story premise (you built it, you've talked for years…) that
 * stands in for talks that never happened in this chat. Anyone can set it: it is setup, not
 * something done in the story.
 */
function historyHtml(copy) {
    const user = getPersonaName() || 'You';
    const h = String(copy.history || '').trim();
    const since = String(copy.lastSeen || '').trim();
    if (edit.history) {
        return `<div class="pt-amx-box pt-amx-edit">
            <b>YOU AND ${esc(copy.name.toUpperCase())} (THE COPY)</b>
            <textarea data-hist="text" rows="5" placeholder="e.g. ${esc(user)} has worked on Amadeus for three years and talks to this copy almost every day. It trusts them, teases them, and knows they're behind on sleep.">${esc(h)}</textarea>
            <b>LAST TALKED, BEFORE THIS CHAT</b>
            <input type="text" data-hist="since" maxlength="80" placeholder="e.g. yesterday, two weeks ago" value="${esc(since)}"/>
            <div class="pt-amx-toolrow">
                <button type="button" class="pt-amx-mini" data-act="histsave">Save</button>
                <button type="button" class="pt-amx-mini" data-act="histcancel">Cancel</button>
                ${h || since ? '<button type="button" class="pt-amx-mini pt-amx-danger" data-act="histclear">Clear</button>' : ''}
            </div>
            <p class="pt-amx-note">Story setup: the copy remembers this as already having happened, so your first call here isn't a first meeting. Leave it empty and it has never talked to you.</p>
        </div>`;
    }
    if (!h && !since) {
        return '<div class="pt-amx-toolrow"><button type="button" class="pt-amx-mini" data-act="histedit">Set your history with it</button></div>';
    }
    return `<div class="pt-amx-box"><b>YOUR HISTORY WITH IT</b>${esc(h || '—')}${since ? `<b>LAST TALKED BEFORE THIS CHAT</b>${esc(since)}` : ''}
        <div class="pt-amx-toolrow"><button type="button" class="pt-amx-mini" data-act="histedit">Edit</button></div></div>`;
}

/** The lines on the call screen: its latest line, big, with the few before it above. */
function talkLinesHtml(call) {
    const spoken = call.turns.filter((t) => t.role === 'user' || t.role === 'char').slice(-4);
    const lines = spoken.map((t, i) => {
        const sel = talk.sel === t.id && !call.busy;
        return `<div class="pt-ama-line pt-ama-${t.role}${i === spoken.length - 1 ? ' pt-ama-last' : ''}${sel ? ' pt-ama-sel' : ''}" data-turn="${esc(t.id)}">${esc(t.text)}${sel ? '<button type="button" class="pt-ama-del" data-del-turn title="Delete this line" aria-label="Delete this line">✕</button>' : ''}</div>`;
    }).join('');
    return `${lines}${call.busy ? '<div class="pt-ama-line pt-ama-char pt-ama-typing">…</div>' : ''}`;
}

/** Under the lines: Stop while it talks; its latest line's versions (◀ ▶, a new one past the end). */
function talkCtlHtml(call) {
    if (call.busy) {
        return '<button type="button" data-ctl="stop" title="Stop its reply">■ Stop</button>';
    }
    const t = swipeableCallTurn();
    if (!t) {
        return '';
    }
    const n = Array.isArray(t.swipes) && t.swipes.length ? t.swipes.length : 1;
    const i = (t.swipeIndex ?? 0) + 1;
    return `<button type="button" data-ctl="prev" title="Previous version"${i > 1 ? '' : ' disabled'}>◀</button>
        <span>${i}/${n}</span>
        <button type="button" data-ctl="next" title="${i < n ? 'Next version' : 'Write it again'}">${i < n ? '▶' : '↻'}</button>`;
}

/** The hidden guide panel on a call: steer its next line, or rewrite its last. */
function guideHtml() {
    const canRewrite = Boolean(swipeableCallTurn());
    return `<div class="pt-ama-guide">
        <textarea rows="2" data-guide placeholder="Guide its next line (it won't see this)…">${esc(talk.guide)}</textarea>
        <div class="pt-ama-guide-acts">
            <button type="button" data-guide-go="say">Say it now</button>
            ${canRewrite ? '<button type="button" data-guide-go="rewrite">Rewrite its last line</button>' : ''}
        </div>
    </div>`;
}

/** Tap a line to select it (✕ deletes it); the controls under the lines. */
function bindTalk(view, a) {
    const lines = view.querySelector('.pt-ama-lines');
    if (lines && !lines.hasAttribute('data-bound')) {
        lines.setAttribute('data-bound', '1');
        lines.addEventListener('click', (e) => {
            const target = /** @type {HTMLElement} */ (e.target);
            if (target.closest('[data-del-turn]')) {
                const id = target.closest('[data-turn]')?.getAttribute('data-turn') || '';
                talk.sel = '';
                if (!deleteCallTurn(id)) {
                    toast('Wait until it has finished talking', 'info', 'Amadeus');
                }
                return;
            }
            const line = target.closest('[data-turn]');
            if (!line) {
                return;
            }
            const id = line.getAttribute('data-turn') || '';
            talk.sel = talk.sel === id ? '' : id;
            lines.innerHTML = talkLinesHtml(getCallSession());
        });
    }
    const ctl = view.querySelector('.pt-ama-ctl');
    if (ctl && !ctl.hasAttribute('data-bound')) {
        ctl.setAttribute('data-bound', '1');
        ctl.addEventListener('click', (e) => {
            const b = /** @type {HTMLElement} */ (e.target).closest('[data-ctl]');
            const what = b?.getAttribute('data-ctl');
            if (what === 'stop') {
                if (stopCallLine()) {
                    toast('Reply stopped', 'info', 'Amadeus');
                }
            } else if (what === 'prev' || what === 'next') {
                void swipeCallLine(what === 'prev' ? -1 : 1);
            }
        });
    }
}

/** The copy's current expression on this call (its latest line's). */
function currentExpr(call) {
    return [...call.turns].reverse().find((t) => t.role === 'char' && t.expr)?.expr || 'neutral';
}

function renderCallScreens(view, a, call) {
    const copy = getCopy(call.contact.amadeus);
    const name = copy?.name || call.contact.name;
    const expr = currentExpr(call);
    const key = `${call.id}:${call.status}`;
    const pic = copy ? portraitFor(copy, expr, () => a.isActive() && a.render()) : { portrait: '', sprite: false };
    // Patch only a call screen that's still there (coming back from the rest of the phone, it's gone).
    if (call.status === 'connected' && view.dataset.ama === key && view.querySelector('.pt-ama-talk')) {
        // Same call: only the lines and the face change (the text box keeps what you're typing).
        const screenEl = view.querySelector('.pt-ama');
        const feed = view.querySelector('.pt-ama-feed');
        if (screenEl && (!pic.sprite !== Boolean(feed) || (feed && feed.getAttribute('data-expr') !== expr))) {
            // The video feed (no sprites) is redrawn for a new expression; it eases in.
            screenEl.outerHTML = amadeusScreenHtml('call', pic);
        } else {
            const img = view.querySelector('.pt-ama-portrait');
            if (img && pic.portrait && img.getAttribute('href') !== pic.portrait) {
                img.setAttribute('href', pic.portrait);
            }
        }
        view.querySelector('.pt-ama-feed')?.classList.toggle('pt-amx-busy', Boolean(call.busy));
        const lines = view.querySelector('.pt-ama-lines');
        if (lines) {
            lines.innerHTML = talkLinesHtml(call);
            lines.scrollTop = lines.scrollHeight;
        }
        const ctl = view.querySelector('.pt-ama-ctl');
        if (ctl) {
            ctl.innerHTML = talkCtlHtml(call);
        }
        const rw = view.querySelector('[data-guide-go="rewrite"]');
        if (Boolean(rw) !== Boolean(swipeableCallTurn()) && talk.guideOpen) {
            const panel = view.querySelector('.pt-ama-guide');
            const typed = /** @type {HTMLTextAreaElement | null} */ (view.querySelector('[data-guide]'))?.value;
            talk.guide = typed ?? talk.guide;
            if (panel) {
                panel.outerHTML = guideHtml();
                bindGuide(view, a);
            }
        }
        bindTalk(view, a);
        return;
    }
    view.dataset.ama = key;
    if (call.status === 'ringing') {
        // A smartphone shows no captions here: tap the screen to answer, put the phone down to decline.
        a.setSoftLabels(phoneIsTouch() ? '' : 'Answer', phoneIsTouch() ? '' : 'Decline');
        dismissToast(RING_KEY);
        view.innerHTML = amadeusScreenHtml('ring', { name });
        const go = () => answerIncomingCall();
        const connect = view.querySelector('.pt-ama-connect');
        connect?.addEventListener('click', go);
        connect?.addEventListener('keydown', (e) => {
            if (/** @type {KeyboardEvent} */ (e).key === 'Enter' || /** @type {KeyboardEvent} */ (e).key === ' ') {
                e.preventDefault();
                go();
            }
        });
        return;
    }
    if (call.status === 'dialing') {
        a.setSoftLabels('', phoneIsTouch() ? '' : 'Cancel');
        view.innerHTML = amadeusScreenHtml('ring', { name, caption: `Calling ${name}.`, connect: false });
        return;
    }
    a.setSoftLabels(phoneIsTouch() ? '' : 'Say', phoneIsTouch() ? '' : 'End');
    if (eyes.callId !== call.id) {
        resetEyes();
        eyes.callId = call.id;
        talk.sel = '';
        talk.guideOpen = false;
        talk.guide = '';
    }
    const peekOn = Boolean(getSettings().amadeusPeek);
    view.innerHTML = `${amadeusScreenHtml('call', pic)}
        <div class="pt-ama-tools">
            <button type="button" data-tool="phone" title="Use your phone; the call goes on">⧉ Phone</button>
            <button type="button" data-tool="speaker" title="Put it on speaker: it hears the scene">🔊 Speaker</button>
            <button type="button" data-tool="share" aria-pressed="${eyes.share}" title="Let ${esc(name)} see your screen">${eyes.share ? '◉ Sharing' : '○ Share screen'}</button>
            ${peekOn && copy ? `<button type="button" data-tool="lock" aria-pressed="${Boolean(copy.peekLock)}" title="${copy.peekLock ? 'It can\'t look through your phone' : 'It may look through your phone on its own'}">${copy.peekLock ? '🔒 Locked' : '🔓 Can peek'}</button>` : ''}
        </div>
        <button type="button" class="pt-ama-guide-hot" title="" aria-label="Signal"></button>
        <div class="pt-ama-talk">
            ${talk.guideOpen ? guideHtml() : ''}
            <div class="pt-ama-lines">${talkLinesHtml(call)}</div>
            <div class="pt-ama-ctl">${talkCtlHtml(call)}</div>
            <div class="pt-ama-say">
                <textarea rows="1" placeholder="Say something…" enterkeyhint="send"></textarea>
                <button type="button" class="pt-amx-go" title="Say" aria-label="Say"></button>
            </div>
        </div>`;
    const lines = /** @type {HTMLElement | null} */ (view.querySelector('.pt-ama-lines'));
    if (lines) {
        lines.scrollTop = lines.scrollHeight;
    }
    view.querySelector('.pt-ama-feed')?.classList.toggle('pt-amx-busy', Boolean(call.busy));
    bindTalk(view, a);
    bindGuide(view, a);
    const toggleGuide = () => {
        talk.guideOpen = !talk.guideOpen;
        delete view.dataset.ama;
        a.render();
    };
    view.querySelector('.pt-ama-guide-hot')?.addEventListener('click', toggleGuide);
    const feedEl = view.querySelector('.pt-ama');
    if (feedEl) {
        onHold(feedEl, () => !talk.guideOpen && toggleGuide(), 650);
    }
    view.querySelector('[data-tool="phone"]')?.addEventListener('click', () => a.goHome());
    view.querySelector('[data-tool="speaker"]')?.addEventListener('click', () => void startSpeaker());
    view.querySelector('[data-tool="share"]')?.addEventListener('click', () => {
        eyes.share = !eyes.share;
        if (!eyes.share) {
            eyes.shown = null;
        }
        delete view.dataset.ama;
        a.render();
    });
    view.querySelector('[data-tool="lock"]')?.addEventListener('click', () => {
        if (copy) {
            copy.peekLock = !copy.peekLock;
            void saveAmadeus();
            delete view.dataset.ama;
            a.render();
        }
    });
    const input = /** @type {HTMLTextAreaElement | null} */ (view.querySelector('.pt-ama-say textarea'));
    const say = () => {
        if (input && sendCallLine(input.value || '')) {
            input.value = '';
        }
        input?.focus({ preventScroll: true });
    };
    view.querySelector('.pt-ama-say button')?.addEventListener('click', say);
    input?.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.shiftKey) {
            ev.preventDefault();
            say();
        }
    });
}

function bindGuide(view, a) {
    const box = /** @type {HTMLTextAreaElement | null} */ (view.querySelector('[data-guide]'));
    box?.addEventListener('input', () => {
        talk.guide = box.value;
    });
    view.querySelectorAll('[data-guide-go]').forEach((b) => b.addEventListener('click', async () => {
        const g = (box?.value || talk.guide).trim();
        if (!g) {
            toast('Write how it should go', 'info', 'Amadeus');
            box?.focus();
            return;
        }
        const rewrite = b.getAttribute('data-guide-go') === 'rewrite';
        talk.guide = '';
        talk.guideOpen = false;
        delete view.dataset.ama;
        a.render();
        const ok = await guideCallLine(g, { rewrite });
        if (!ok && !rewrite) {
            toast('Wait until it has finished talking', 'info', 'Amadeus');
        }
    }));
}

// —— Make a copy call you (the hidden panel) ——

function forceRingHtml() {
    const copies = listCopies();
    if (!copies.some((c) => c.id === forceRing.copyId)) {
        forceRing.copyId = copies[0]?.id || '';
    }
    return `<div class="pt-amx-box pt-amx-force">
        <b>INCOMING CALL</b>
        <label class="pt-amx-lbl">FROM<select data-force="copy"${copies.length ? '' : ' disabled'}>${copies.map((c) => `<option value="${esc(c.id)}"${c.id === forceRing.copyId ? ' selected' : ''}>${esc(c.name)}</option>`).join('') || '<option value="">No copies</option>'}</select></label>
        <label class="pt-amx-lbl">GUIDE<textarea data-force="guide" rows="2" placeholder="Why it calls (optional)…">${esc(forceRing.guide)}</textarea></label>
        <button type="button" class="pt-amx-btn pt-amx-go-btn" data-act="forcering"${copies.length ? '' : ' disabled'}>Ring me</button>
    </div>`;
}

/** The signal spot on the title bar and holding the title open the panel; its controls. */
function bindForceRing(view, a) {
    const toggle = () => {
        forceRing.open = !forceRing.open;
        a.render();
    };
    view.querySelector('.pt-amx-signal')?.addEventListener('click', toggle);
    const title = view.querySelector('.pt-amx-title span');
    if (title) {
        onHold(title, () => !forceRing.open && toggle(), 650);
    }
    const sel = /** @type {HTMLSelectElement | null} */ (view.querySelector('[data-force="copy"]'));
    const guide = /** @type {HTMLTextAreaElement | null} */ (view.querySelector('[data-force="guide"]'));
    sel?.addEventListener('change', () => {
        forceRing.copyId = sel.value;
    });
    guide?.addEventListener('input', () => {
        forceRing.guide = guide.value;
    });
    view.querySelector('[data-act="forcering"]')?.addEventListener('click', () => {
        const copy = getCopy(sel?.value || forceRing.copyId);
        if (!copy) {
            toast('Pick a copy', 'warning', 'Amadeus');
            return;
        }
        if (isCallActive()) {
            toast('Already on a call', 'warning', 'Amadeus');
            return;
        }
        const why = (guide?.value ?? forceRing.guide).trim();
        const secs = 2 + Math.random() * 4;
        if (forceRingTimer) {
            clearTimeout(forceRingTimer);
        }
        forceRingTimer = setTimeout(async () => {
            forceRingTimer = null;
            if (isCallActive()) {
                toast(`${copy.name} tried to call — line busy`, 'info', 'Amadeus');
                return;
            }
            if (!(await ringFromCopy(copy, why ? `${why} (in your own words)` : ''))) {
                toast(`${copy.name} couldn't get through`, 'warning', 'Amadeus');
            }
        }, secs * 1000);
        forceRing.open = false;
        forceRing.guide = '';
        toast(`${copy.name} will call (~${Math.round(secs)}s)`, 'info', 'Amadeus');
        a.render();
    });
}

// —— Taken over: breaking into their systems, and taking it back ——

/** What the hack screen last said. */
let hackNote = '';

/**
 * Amadeus held by a faction: the lock screen with the way in, the break-in, and once you're
 * in, their systems.
 */
function renderHeld(view, a, holder) {
    const h = holderState();
    if (page === 'breach' && h?.breached) {
        a.setSoftLabels('', 'Back');
        view.innerHTML = breachHtml(holder, h);
        bindBreach(view, a, h);
        return;
    }
    if (page === 'hack' && !h?.breached) {
        a.setSoftLabels('Enter', 'Back');
        view.innerHTML = hackHtml(holder);
        bindHack(view, a);
        return;
    }
    if (page === 'hack' || page === 'breach') {
        page = h?.breached ? 'breach' : 'hack';
        renderHeld(view, a, holder);
        return;
    }
    a.setSoftLabels(h?.breached ? 'Enter' : 'Break in', 'Back');
    view.innerHTML = `${amadeusScreenHtml('ended', { caption: 'Access denied.' })}
        <div class="pt-ama-held" style="--pt-ama-held:${esc(holder.color)}">SERVER LOCKED · ${esc(holder.name.toUpperCase())}</div>
        <div class="pt-ama-held-acts">
            <button type="button" class="pt-amx-btn pt-amx-go-btn" data-act="hackin">${h?.breached ? `Into ${esc(holder.name)}'s systems` : 'Break in'}</button>
        </div>`;
    view.querySelector('[data-act="hackin"]')?.addEventListener('click', () => {
        page = h?.breached ? 'breach' : 'hack';
        a.render();
    });
}

function hackHtml(holder) {
    const hs = hackState();
    const locked = hs.lockUntil > Date.now();
    const left = hs.tries - hs.guesses.length;
    const f = holder;
    const rows = hs.guesses.map((x) => `<div class="pt-amx-hack-row"><span>${esc(x.g)}</span><b>${'●'.repeat(x.hit)}${'○'.repeat(x.near)}${x.hit + x.near ? '' : '—'}</b></div>`).join('');
    const meter = Array.from({ length: hs.tries }, (_, i) => `<i${i < hs.guesses.length ? ' class="on"' : ''}></i>`).join('');
    return sysPage(`Remote access: ${f.name}`, `
        <div class="pt-amx-term">
            <div>&gt; route via proxy chain ........ ok</div>
            <div>&gt; ${esc(f.name.toUpperCase())} gateway (${esc(f.what)}) ... found</div>
            <div>&gt; access key: 4 different digits</div>
        </div>
        ${rows ? `<div class="pt-amx-hack-log">${rows}</div>` : ''}
        ${locked
        ? `<p class="pt-amx-err">INTRUSION DETECTED — THEY TRACED THE CONNECTION</p><p class="pt-amx-note">Their security is up. Try again in ${Math.ceil((hs.lockUntil - Date.now()) / 1000)} s, with a new key.</p>`
        : `<form class="pt-amx-hack-form" autocomplete="off">
            <input type="text" inputmode="numeric" maxlength="4" data-hack placeholder="____" spellcheck="false"/>
            <button type="submit" class="pt-amx-go" title="Try the key" aria-label="Try the key"></button>
        </form>`}
        ${hackNote ? `<p class="pt-amx-err">${esc(hackNote)}</p>` : ''}
        <div class="pt-amx-trace"><span>TRACE</span>${meter}</div>
        <p class="pt-amx-note">● a right digit in the right place · ○ a right digit in the wrong place. ${left} ${left === 1 ? 'try' : 'tries'} before they notice — then they trace you and change the key.</p>`, { seed: `hack:${f.faction}` });
}

function bindHack(view, a) {
    const input = /** @type {HTMLInputElement | null} */ (view.querySelector('[data-hack]'));
    input?.focus({ preventScroll: true });
    input?.addEventListener('input', () => {
        input.value = input.value.replace(/\D/g, '').slice(0, 4);
    });
    view.querySelector('.pt-amx-hack-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const r = await hackGuess(input?.value || '');
        hackNote = r.result === 'bad' ? 'FOUR DIFFERENT DIGITS' : r.result === 'caught' ? '' : '';
        if (r.result === 'in') {
            hackNote = '';
            page = 'breach';
            a.setSoftLabels('', '');
            playBoot(view, () => a.isActive() && a.render());
            return;
        }
        if (r.result === 'caught') {
            toast('They noticed the break-in and traced you', 'warning', 'Amadeus');
        }
        a.render();
    });
    const hs = hackState();
    if (hs.lockUntil > Date.now()) {
        setTimeout(() => a.isActive() && page === 'hack' && a.render(), Math.min(5000, hs.lockUntil - Date.now() + 50));
    }
}

/** Inside their systems: what they're after, and the ways to take it back. */
function breachHtml(holder, h) {
    const copies = listCopies();
    const admin = personaRole() === 'admin';
    const target = new Set(h.targets || []);
    return sysPage(`${holder.name} server`, `
        <p class="pt-amx-granted">ACCESS GRANTED</p>
        ${headHtml('What they are after')}
        <div class="pt-amx-box">${esc(h.after || 'Amadeus.')}<b>WHAT WOULD END IT</b>${esc(h.fix || '')}</div>
        ${headHtml('Amadeus on their server')}
        ${copies.map((c) => `<div class="pt-amx-item${target.has(c.id) ? ' pt-amx-on' : ''}"><span>${esc(c.name)}${c.thesis ? ' <em>THESIS</em>' : ''}</span>
            <button type="button" class="pt-amx-mini pt-amx-danger" data-erase="${esc(c.id)}">Delete memory data</button></div>`).join('') || '<p class="pt-amx-empty">No copies left.</p>'}
        <button type="button" class="pt-amx-btn pt-amx-danger" data-act="wipe"${admin ? '' : ' disabled'}>Delete the entire program</button>
        ${admin ? '' : '<p class="pt-amx-note">Deleting the program takes a system administrator.</p>'}
        ${h.how === 'other' && h.action ? `<button type="button" class="pt-amx-btn pt-amx-go-btn" data-act="otherfix">${esc(h.action)}</button>` : ''}
        ${h.how === 'other' && !h.action ? '<p class="pt-amx-note">What ends this can\'t be done from in here: it has to happen in the story.</p>' : ''}`, { seed: `breach:${holder.faction}` });
}

function bindBreach(view, a, h) {
    view.querySelectorAll('[data-erase]').forEach((el) => el.addEventListener('click', async () => {
        const c = getCopy(String(el.getAttribute('data-erase')));
        if (!c || !window.confirm(`Delete ${c.name}'s memory data from Amadeus? The copy is gone.`)) {
            return;
        }
        await deleteCopy(c.id);
        logStory('amadeus', `${getPersonaName()} deleted ${c.name}'s memory data from Amadeus, from inside ${faction(h.faction).name}'s systems`, c.key);
        const back = await copyErased();
        updateAmadeusPrompts();
        if (back) {
            page = 'list';
        }
        a.render();
    }));
    view.querySelector('[data-act="wipe"]')?.addEventListener('click', async () => {
        if (personaRole() !== 'admin' || !window.confirm('Delete the entire Amadeus program?\n\nEvery copy, backup and log is erased and the app leaves your phone in this chat — for good, unless you leap back to before this.')) {
            return;
        }
        await wipeProgram(`${getPersonaName()} deleted the entire Amadeus program`);
        a.goHome();
    });
    view.querySelector('[data-act="otherfix"]')?.addEventListener('click', async () => {
        if (!window.confirm(`${h.action}?`)) {
            return;
        }
        await reclaimAmadeus('other', `${h.action} — ${h.fix}`);
        page = 'list';
        a.render();
    });
}

/** Delete the whole program (you, or an administrator in the story): they lose it with everyone. */
async function wipeProgram(detail) {
    const h = holderState();
    const was = h ? { ...h } : null;
    if (liveCall()) {
        endCall();
    }
    stopSpeaker();
    await wipeAmadeus();
    logStory('amadeus', detail);
    if (was) {
        await reclaimAmadeus('wipe', detail, was);
    } else {
        toast('Amadeus is gone', 'info', 'Amadeus');
    }
    page = 'list';
    updateAmadeusPrompts();
}

/**
 * The login form: Enter or the round arrow. A new account needs the password twice. Then the
 * boot sequence, then where you were going.
 */
function bindLogin(view, a, setup) {
    const f = /** @type {HTMLFormElement | null} */ (view.querySelector('.pt-amx-form'));
    const val = (k) => /** @type {HTMLInputElement | null} */ (view.querySelector(`[data-login="${k}"]`));
    const fail = (msg) => {
        login.error = msg;
        login.id = val('id')?.value || '';
        a.render();
        view.querySelector('.pt-amx-form')?.classList.add('pt-amx-shake');
        /** @type {HTMLInputElement | null} */ (view.querySelector('[data-login="pw"]'))?.focus({ preventScroll: true });
    };
    val('remember')?.addEventListener('change', () => {
        login.remember = Boolean(val('remember')?.checked);
    });
    f?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = (val('id')?.value || '').trim();
        const pw = val('pw')?.value || '';
        const remember = Boolean(val('remember')?.checked);
        if (!id) {
            fail('ENTER A USER ID');
            return;
        }
        if (setup) {
            if (!pw) {
                fail('CHOOSE A PASSWORD');
                return;
            }
            if (pw !== (val('pw2')?.value || '')) {
                fail('PASSWORDS DIFFER');
                return;
            }
            await createAccount(id, pw, remember);
            if (personaRole() === '') {
                await setRole('admin');
            }
            logStory('amadeus', `${getPersonaName()} set up an administrator account on Amadeus (${id})`);
        } else if (!(await logIn(id, pw, remember))) {
            fail('ACCESS DENIED');
            return;
        }
        login.error = '';
        const next = login.next || 'list';
        a.setSoftLabels('', '');
        playBoot(view, () => {
            page = next === 'login' ? 'list' : next;
            if (a.isActive()) {
                a.render();
                view.querySelector('.pt-amx')?.classList.add('pt-amx-fadein');
            }
        });
    });
    const first = view.querySelector(setup || !val('id')?.value ? '[data-login="id"]' : '[data-login="pw"]');
    /** @type {HTMLInputElement | null} */ (first)?.focus({ preventScroll: true });
}

function renderApp(view, a) {
    view.style.background = '#000';
    const call = liveCall();
    if (call) {
        renderCallScreens(view, a, call);
        return;
    }
    delete view.dataset.ama;
    if (ended) {
        a.setSoftLabels('', 'Back');
        view.innerHTML = amadeusScreenHtml('ended');
        return;
    }
    const holder = amadeusHolder();
    if (holder) {
        renderHeld(view, a, holder);
        return;
    }
    if (page === 'hack' || page === 'breach') {
        page = 'list';
    }
    let copy = page === 'copy' ? getCopy(copyId) : null;
    if (page === 'copy' && !copy) {
        page = 'list';
    }
    // Users only see the copies and call them; administrators log in for the rest.
    if (!canAdmin() && ['new', 'access', 'logs', 'login'].includes(page)) {
        page = 'list';
    } else if (!adminReady() && ['new', 'access', 'logs'].includes(page)) {
        asAdmin(page);
    }
    if (isBooting() && view.querySelector('.pt-amx-boot')) {
        return;
    }
    view.classList.add('pt-ama-ui-view');
    if (page === 'login') {
        a.setSoftLabels('Enter', 'Back');
        const setup = !hasAccount();
        view.innerHTML = loginHtml({
            setup,
            id: login.id,
            error: login.error,
            remember: login.remember,
            why: setup ? 'New administrator account' : '',
        });
        bindLogin(view, a, setup);
        return;
    }
    if (page === 'role') {
        a.setSoftLabels('', 'Back');
        view.innerHTML = roleHtml();
    } else if (page === 'access') {
        a.setSoftLabels('', 'Back');
        view.innerHTML = accessHtml();
    } else if (page === 'logs') {
        a.setSoftLabels('', 'Back');
        view.innerHTML = logsHtml();
    } else if (page === 'new') {
        a.setSoftLabels('', 'Back');
        view.innerHTML = formHtml();
    } else if (copy) {
        a.setSoftLabels('Call', 'Back');
        view.innerHTML = adminReady() ? copyHtml(copy) : copyUserHtml(copy);
    } else {
        a.setSoftLabels(adminReady() ? 'New' : canAdmin() ? 'Log in' : '', 'Back');
        view.innerHTML = listHtml();
    }
    const ui = view;
    if (page === 'list' || page === 'copy') {
        bindForceRing(ui, a);
    } else {
        forceRing.open = false;
    }
    ui.querySelectorAll('[data-act="cards"]').forEach((el) => el.addEventListener('click', () => {
        showAllCards = !showAllCards;
        a.render();
    }));
    ui.querySelectorAll('details[data-sec]').forEach((el) => el.addEventListener('toggle', () => {
        const k = String(el.getAttribute('data-sec'));
        if (/** @type {HTMLDetailsElement} */ (el).open) {
            openSecs.add(k);
        } else {
            openSecs.delete(k);
        }
    }));
    bindCopyEdits(ui, a, copy);
    bindHistory(ui, a, copy);
    ui.querySelectorAll('[data-copy]').forEach((el) => el.addEventListener('click', () => {
        copyId = String(el.getAttribute('data-copy'));
        page = 'copy';
        edit.learned = '';
        edit.mind = false;
        const c = getCopy(copyId);
        if (c) {
            loadSprites(copyCard(c) || c); // so the call has its faces ready
        }
        a.render();
    }));
    ui.querySelector('[data-act="new"]')?.addEventListener('click', () => {
        openForm();
        a.render();
    });
    for (const p of ['access', 'logs']) {
        ui.querySelectorAll(`[data-act="${p}"]`).forEach((el) => el.addEventListener('click', () => {
            asAdmin(/** @type {any} */ (p));
            a.render();
        }));
    }
    ui.querySelectorAll('[data-act="role"]').forEach((el) => el.addEventListener('click', () => {
        // Setting up picks freely; an administrator changes it from inside.
        if (personaRole() === 'admin') {
            asAdmin('role');
        } else {
            page = 'role';
        }
        a.render();
    }));
    ui.querySelectorAll('[data-act="login"]').forEach((el) => el.addEventListener('click', () => {
        asAdmin(page === 'copy' ? 'copy' : 'list');
        a.render();
    }));
    ui.querySelector('[data-act="logout"]')?.addEventListener('click', async () => {
        await logOut();
        page = 'list';
        a.render();
    });
    ui.querySelector('[data-title]')?.addEventListener('change', (e) => {
        access().title = /** @type {HTMLInputElement} */ (e.currentTarget).value.trim().slice(0, 40);
        void saveAmadeus();
        syncRoleSelect();
    });
    ui.querySelectorAll('[data-role]').forEach((el) => el.addEventListener('click', async () => {
        const role = /** @type {any} */ (String(el.getAttribute('data-role')));
        const title = /** @type {HTMLInputElement | null} */ (ui.querySelector('[data-title]'));
        if (title) {
            access().title = title.value.trim().slice(0, 40);
        }
        await setRole(role);
        page = 'list';
        if (role === 'admin' && !isLoggedIn()) {
            // An administrator signs in: the account is made now if there isn't one.
            asAdmin('list');
        }
        if (role === 'none') {
            toast('No Amadeus on your phone in this chat. Change it in Extensions → Amadeus.', 'info', 'Amadeus');
            a.goHome();
            return;
        }
        a.render();
    }));
    ui.querySelectorAll('[data-card-role]').forEach((el) => el.addEventListener('change', async () => {
        await setCardRole(String(el.getAttribute('data-card-role')), /** @type {HTMLSelectElement} */ (el).value);
        a.render(); // a position box for administrators and users
    }));
    ui.querySelectorAll('[data-card-title]').forEach((el) => el.addEventListener('change', () => {
        const av = String(el.getAttribute('data-card-title'));
        const v = /** @type {HTMLInputElement} */ (el).value.trim().slice(0, 40);
        if (v) {
            access().titles[av] = v;
        } else {
            delete access().titles[av];
        }
        void saveAmadeus();
        updateAmadeusPrompts();
    }));
    ui.querySelector('[data-act="rebackup"]')?.addEventListener('click', () => {
        openForm(copyId);
        a.render();
    });
    ui.querySelector('[data-act="call"]')?.addEventListener('click', () => copy && void callCopy(copy));
    ui.querySelector('[data-act="delete"]')?.addEventListener('click', async () => {
        if (copy && window.confirm(`Delete ${copy.name}'s Amadeus copy? Its backups and talks go with it.`)) {
            await deleteCopy(copy.id);
            await copyErased();
            page = 'list';
            a.render();
        }
    });
    const memEl = /** @type {HTMLTextAreaElement | null} */ (ui.querySelector('[data-mem]'));
    ui.querySelector('[data-act="savemem"]')?.addEventListener('click', async () => {
        const b = copy ? activeBackup(copy) : null;
        if (!b || !memEl) {
            return;
        }
        b.memory = memEl.value.trim();
        await saveAmadeus();
        logStory('amadeus', `An administrator edited ${copy.name}'s Amadeus memories by hand`, copy.key);
        toast('Memories saved', 'success', 'Amadeus');
        a.render();
    });
    ui.querySelector('[data-thesis]')?.addEventListener('change', async (e) => {
        if (!copy) {
            return;
        }
        const on = /** @type {HTMLInputElement} */ (e.currentTarget).checked;
        const was = Boolean(copy.thesis);
        copy.thesis = on;
        await saveAmadeus();
        if (on && !was) {
            void noteFactionEvent(copy, 'thesis');
        }
        updateAmadeusPrompts();
    });
    ui.querySelectorAll('[data-restore]').forEach((el) => el.addEventListener('click', async () => {
        const id = String(el.getAttribute('data-restore'));
        const b = copy?.backups.find((x) => x.id === id);
        if (copy && b && window.confirm(`Restore ${copy.name} to the backup from ${backupLine(b)}?\n\nIt forgets everything since then, talks with you included. The old talks stay in its file.`)) {
            await restoreBackup(copy, id);
            a.render();
        }
    }));
    // The form
    ui.querySelector('[data-act="backup"]')?.addEventListener('click', () => void submitForm(a));
    ui.querySelectorAll('input[name="pt-ama-mode"]').forEach((el) => el.addEventListener('change', () => {
        form.mode = /** @type {HTMLInputElement} */ (el).value === 'text' ? 'text' : 'message';
        a.render();
    }));
    ui.querySelectorAll('[data-f]').forEach((el) => el.addEventListener('input', () => {
        const f = String(el.getAttribute('data-f'));
        const v = /** @type {HTMLInputElement} */ (el).value;
        if (f === 'index') {
            form.index = Number(v);
        } else if (f === 'card' || f === 'text' || f === 'date') {
            form[f] = v;
        }
    }));
}

/** Your history with it: story setup, so anyone can set it (no story log). */
function bindHistory(ui, a, copy) {
    if (!copy) {
        return;
    }
    ui.querySelector('[data-act="histedit"]')?.addEventListener('click', () => {
        edit.history = true;
        a.render();
    });
    ui.querySelector('[data-act="histcancel"]')?.addEventListener('click', () => {
        edit.history = false;
        a.render();
    });
    ui.querySelector('[data-act="histclear"]')?.addEventListener('click', async () => {
        edit.history = false;
        copy.history = '';
        copy.lastSeen = '';
        await saveAmadeus();
        a.render();
    });
    ui.querySelector('[data-act="histsave"]')?.addEventListener('click', async () => {
        const val = (k) => (/** @type {HTMLInputElement | null} */ (ui.querySelector(`[data-hist="${k}"]`))?.value || '').trim();
        copy.history = val('text').slice(0, 2000);
        copy.lastSeen = val('since').slice(0, 80);
        edit.history = false;
        await saveAmadeus();
        toast('Its history with you is set', 'success', 'Amadeus');
        a.render();
    });
}

/** Editing what it learned and what's on its mind (administrators, on the copy page). */
function bindCopyEdits(ui, a, copy) {
    if (!copy) {
        return;
    }
    const done = async (what) => {
        await saveAmadeus();
        updateAmadeusPrompts();
        if (what) {
            logStory('amadeus', `An administrator ${what} (${copy.name}'s Amadeus copy)`, copy.key);
        }
        a.render();
    };
    const listOf = (el) => (el.getAttribute('data-list') === 'claims' ? 'claims' : 'learned');
    ui.querySelectorAll('[data-learn-edit]').forEach((el) => el.addEventListener('click', () => {
        edit.learned = String(el.getAttribute('data-learn-edit'));
        edit.list = listOf(el);
        openSecs.add(edit.list);
        a.render();
        /** @type {HTMLTextAreaElement | null} */ (ui.querySelector('[data-learn-text]'))?.focus();
    }));
    ui.querySelectorAll('[data-learn-cancel]').forEach((el) => el.addEventListener('click', () => {
        edit.learned = '';
        a.render();
    }));
    ui.querySelectorAll('[data-learn-save]').forEach((el) => el.addEventListener('click', async () => {
        const id = String(el.getAttribute('data-learn-save'));
        const text = (/** @type {HTMLTextAreaElement | null} */ (ui.querySelector('[data-learn-text]'))?.value || '').trim();
        edit.learned = '';
        if (!text) {
            a.render();
            return;
        }
        const list = listOf(el);
        const claims = list === 'claims';
        if (id === 'new') {
            copy[list].push({ id: `ln_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, text, at: storyNow(), ms: Date.now(), from: 'admin', backupId: copy.activeBackupId });
            await done(claims ? 'made it believe you told it something' : 'taught it something');
            return;
        }
        const l = copy[list].find((x) => x.id === id);
        if (l) {
            l.text = text;
        }
        await done(claims ? 'edited what it believes you told it' : 'edited what it learned');
    }));
    ui.querySelectorAll('[data-learn-del]').forEach((el) => el.addEventListener('click', async () => {
        const id = String(el.getAttribute('data-learn-del'));
        const list = listOf(el);
        copy[list] = copy[list].filter((x) => x.id !== id);
        await done(list === 'claims' ? 'made it forget something you told it' : 'deleted something it learned');
    }));
    ui.querySelectorAll('[data-talk-del]').forEach((el) => el.addEventListener('click', async () => {
        const id = String(el.getAttribute('data-talk-del'));
        if (!window.confirm('Wipe this talk from its memory? It will not remember it happened.')) {
            return;
        }
        copy.talks = copy.talks.filter((t) => t.id !== id);
        copy.lastTalkAt = liveTalks(copy).map((t) => t.endedAt).sort().pop() || '';
        await done('wiped a talk from its memory');
    }));
    ui.querySelector('[data-act="mindedit"]')?.addEventListener('click', () => {
        edit.mind = true;
        a.render();
    });
    ui.querySelector('[data-act="mindcancel"]')?.addEventListener('click', () => {
        edit.mind = false;
        a.render();
    });
    ui.querySelector('[data-act="mindsave"]')?.addEventListener('click', async () => {
        const about = (/** @type {HTMLTextAreaElement | null} */ (ui.querySelector('[data-mind="about"]'))?.value || '').trim();
        const question = (/** @type {HTMLTextAreaElement | null} */ (ui.querySelector('[data-mind="question"]'))?.value || '').trim();
        edit.mind = false;
        copy.thinking = about || question ? { ...(copy.thinking || {}), about, question, at: storyNow() } : null;
        await done('changed what is on its mind');
    });
    ui.querySelector('[data-act="mindclear"]')?.addEventListener('click', async () => {
        edit.mind = false;
        copy.thinking = null;
        await done('cleared what is on its mind');
    });
}

/** @type {any} */
let lastApi = null;

/** Opening the app plays the boot sequence, unless it was closed only moments ago. */
const REOPEN_MS = 30 * 1000;
let lastActiveAt = 0;
let activeTimer = 0;
function markActive() {
    lastActiveAt = Date.now();
    if (!activeTimer) {
        activeTimer = window.setInterval(() => {
            if (lastApi?.isActive()) {
                lastActiveAt = Date.now();
            } else {
                clearInterval(activeTimer);
                activeTimer = 0;
            }
        }, 1000);
    }
}

registerPhoneApp('amadeus', {
    title: 'Amadeus',
    icon: '△',
    menuIcon: 'amadeus',
    home: () => amadeusOn() && personaRole() !== 'none' && !isWiped(),
    followsCall: true,
    ownsCall: (call) => isCopyContact(call?.contact),
    ringAlert: (call) => {
        if (isPhoneOpen()) {
            return false;
        }
        showRingAlert(call);
        return true;
    },
    render(view, a) {
        lastApi = a;
        const fresh = Date.now() - lastActiveAt > REOPEN_MS;
        markActive();
        renderApp(view, a);
        if (fresh && !liveCall() && !ended && !isBooting() && page !== 'login' && !amadeusHolder()) {
            a.setSoftLabels('', '');
            playBoot(view, () => {
                if (a.isActive()) {
                    a.render();
                    view.querySelector('.pt-amx')?.classList.add('pt-amx-fadein');
                }
            });
        }
    },
    softLeft() {
        const call = liveCall();
        if (call?.status === 'ringing') {
            answerIncomingCall();
            return;
        }
        if (call?.status === 'connected') {
            /** @type {HTMLElement | null} */ (document.querySelector('.pt-ama-say button'))?.click();
            return;
        }
        if (call || ended) {
            return;
        }
        if (page === 'login') {
            /** @type {HTMLFormElement | null} */ (document.querySelector('.pt-amx-form'))?.requestSubmit();
            return;
        }
        if (amadeusHolder()) {
            if (page === 'hack') {
                /** @type {HTMLFormElement | null} */ (document.querySelector('.pt-amx-hack-form'))?.requestSubmit();
                return;
            }
            if (page !== 'breach') {
                page = holderState()?.breached ? 'breach' : 'hack';
            }
            lastApi?.render();
            return;
        }
        if (page === 'list') {
            if (adminReady()) {
                openForm();
            } else if (canAdmin()) {
                asAdmin('list');
            }
        } else if (page === 'copy') {
            const copy = getCopy(copyId);
            if (copy) {
                void callCopy(copy);
                return;
            }
        }
        lastApi?.render();
    },
    back: () => {
        if (liveCall()) {
            endCall();
            return 'stay';
        }
        if (ended) {
            ended = null;
            page = getCopy(copyId) ? 'copy' : 'list';
            return 'stay';
        }
        if (page === 'new') {
            page = form.forCopy ? 'copy' : 'list';
            return 'stay';
        }
        if (page === 'login') {
            page = login.next === 'copy' && getCopy(copyId) ? 'copy' : 'list';
            return 'stay';
        }
        if (page === 'hack' || page === 'breach') {
            page = 'list';
            hackNote = '';
            return 'stay';
        }
        if (page === 'copy' || page === 'logs' || page === 'role') {
            page = 'list';
            return 'stay';
        }
        if (page === 'access') {
            page = 'list';
            return 'stay';
        }
        return undefined;
    },
});

/**
 * Turn Amadeus on or off everywhere (the wand menu's switch, or the tick in its settings).
 * Off: a call with a copy ends, speaker mode stops, and the app leaves the phone.
 * @param {boolean} on
 */
export function setAmadeusEnabled(on) {
    const s = getSettings();
    s.amadeusEnabled = Boolean(on);
    saveSettings();
    const box = /** @type {HTMLInputElement | null} */ (document.getElementById('pt_ama_on'));
    if (box) {
        box.checked = s.amadeusEnabled;
    }
    if (!s.amadeusEnabled) {
        dismissToast(RING_KEY);
        try {
            if (amadeusData().speaker) {
                stopSpeaker();
            }
        } catch {
            // no chat open
        }
        if (liveCall()) {
            endCall({ silent: true });
        }
        leavePhoneApp('amadeus');
    }
    updateAmadeusPrompts();
    refreshIfOpen();
    document.dispatchEvent(new CustomEvent('pt:amadeus-toggle', { detail: { on: s.amadeusEnabled } }));
}

/** The settings panel (Extensions → Phone Trigger → Amadeus). */
export function initAmadeusUi() {
    bindToggle('#pt_ama_on', 'amadeusEnabled', (s) => setAmadeusEnabled(s.amadeusEnabled));
    bindToggle('#pt_ama_peek', 'amadeusPeek');
    bindToggle('#pt_ama_preset', 'amadeusChatPreset');
    bindToggle('#pt_ama_cardfeed', 'amadeusCardFeed');
    document.getElementById('pt_ama_reset_login')?.addEventListener('click', async () => {
        if (!hasAccount()) {
            toast('No administrator account in this chat', 'info', 'Amadeus');
            return;
        }
        if (window.confirm('Forget the Amadeus administrator account in this chat? The next login sets up a new one.')) {
            await resetAccount();
            lastApi?.isActive() && lastApi.render();
            toast('Administrator account cleared', 'success', 'Amadeus');
        }
    });
    const roleSel = /** @type {HTMLSelectElement | null} */ (document.getElementById('pt_ama_role'));
    if (roleSel) {
        syncRoleSelect();
        roleSel.addEventListener('change', () => void setRole(/** @type {any} */ (roleSel.value)));
    }
    document.getElementById('pt_ama_title')?.addEventListener('change', (e) => {
        access().title = /** @type {HTMLInputElement} */ (e.currentTarget).value.trim().slice(0, 40);
        void saveAmadeus();
        updateAmadeusPrompts();
    });
    bindToggle('#pt_ama_survive', 'amadeusMemoriesSurviveShift');
    bindToggle('#pt_ama_factions', 'amadeusFactions', () => updateAmadeusPrompts());
    renderFactionPanels();
    bindToggle('#pt_ama_tragedy', 'amadeusTragedy', () => {
        const first = listCopies()[0];
        if (first) {
            void maybePlaceTragedy(first);
        }
    });
    document.getElementById('pt_ama_release')?.addEventListener('click', async () => {
        if (!amadeusHolder()) {
            toast(factionsOn() ? 'Nobody holds Amadeus' : 'Factions are off', 'info', 'Amadeus');
            return;
        }
        await releaseAmadeus();
        toast('Amadeus is yours again', 'success', 'Amadeus');
    });
    bindToggle('#pt_ama_init', 'amadeusInitiative');
    bindToggle('#pt_ama_about', 'amadeusRingAbout');
    bindNumber('#pt_ama_hour', 'amadeusRingPerHour', { min: 0, max: 20, fallback: 2, int: true });
    bindNumber('#pt_ama_day', 'amadeusRingPerDay', { min: 0, max: 100, fallback: 6, int: true });
    document.getElementById('pt_ama_ring_now')?.addEventListener('click', () => {
        const copy = listCopies().find((c) => activeBackup(c) && !(c.holder && amadeusHolder()));
        if (!copy) {
            toast('No memory copy in this chat', 'warning', 'Amadeus');
            return;
        }
        void ringFromCopy(copy, copy.thinking?.question ? `you wanted to ask: ${copy.thinking.question}` : 'you wanted to talk to them');
    });
}
