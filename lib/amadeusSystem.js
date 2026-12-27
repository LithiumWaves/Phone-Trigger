/**
 * The Amadeus system's look, after its login screen: black screen, a faint grid, binary
 * readouts, gold serif lettering and black fields with grey rims, under an engraved title bar.
 * Here too: the administrator login (an account per chat, flair rather than security), the
 * boot sequence after logging in, and the neuro-visualizer a caller without sprites is shown as.
 *
 * The lettering is Sawarabi Mincho's ASCII (OFL, assets/fonts). The photo is the supplied
 * login screen's (assets/amadeus/login-photo.webp); the neon outline of the logo used in the
 * boot sequence was traced from the supplied lettering (assets/amadeus/logo-outline.webp).
 */
import { amadeusData, saveAmadeus } from './amadeusStore.js';
import { esc } from './ui.js';

const asset = (p) => new URL(`../assets/${p}`, import.meta.url).href;
export const SYS_LOGO = asset('amadeus/logo.webp');
const OUTLINE = asset('amadeus/logo-outline.webp');
const PHOTO = asset('amadeus/login-photo.webp');

export const SYS_FONT = '"PT Sawarabi Mincho", "Sawarabi Mincho", "Yu Mincho", "MS Mincho", "Hiragino Mincho ProN", serif';
let fontState = 'idle';
/** Loads the screen's serif lettering once. */
export function loadSysFont() {
    if (fontState !== 'idle' || typeof FontFace === 'undefined' || !document.fonts) {
        return;
    }
    fontState = 'loading';
    new FontFace('PT Sawarabi Mincho', `url(${asset('fonts/sawarabi-mincho-ascii.woff2')})`).load()
        .then((f) => {
            document.fonts.add(f);
            fontState = 'ready';
        })
        .catch(() => {
            fontState = 'failed';
        });
}

// —— A little seeded randomness, so a copy's visuals stay the same between renders ——

function hashStr(s) {
    let h = 1779033703 ^ s.length;
    for (let i = 0; i < s.length; i++) {
        h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    return h >>> 0;
}

function rng(seed) {
    let a = hashStr(String(seed));
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Rows of the screen's binary readouts ("/1100011111011", dashed rules, "/////"). */
function binaryRows(seed, n) {
    const r = rng(seed);
    const rows = [];
    for (let i = 0; i < n; i++) {
        const k = r();
        if (k < 0.08) {
            rows.push('- - - - - - - - - - - - - -');
        } else if (k < 0.12) {
            rows.push('/////');
        } else {
            let s = '/';
            const len = 10 + Math.floor(r() * 16);
            const run = r() < 0.5;
            for (let j = 0; j < len; j++) {
                s += run && j < len * 0.5 ? (j < len * 0.3 ? '1' : '0') : (r() < 0.5 ? '1' : '0');
            }
            rows.push(s);
        }
    }
    return rows;
}

/** The faint binary columns behind a screen. */
export function binaryHtml(seed = 'amadeus', n = 26) {
    return `<div class="pt-amx-bin" aria-hidden="true">${binaryRows(seed, n).map((t) => `<span>${t}</span>`).join('')}</div>`;
}

/**
 * A page of the system: the engraved title bar ("Amadeus system — …"), then the screen.
 * @param {string} title
 * @param {string} body
 * @param {{ seed?: string, cls?: string, scroll?: boolean }} [o]
 */
export function sysPage(title, body, o = {}) {
    loadSysFont();
    return `<div class="pt-amx${o.cls ? ` ${o.cls}` : ''}">
        <div class="pt-amx-title"><span>Amadeus system — ${esc(title)}</span><button type="button" class="pt-amx-signal" title="" aria-label="Signal"></button></div>
        <div class="pt-amx-screen">
            ${binaryHtml(o.seed || title)}
            <div class="pt-amx-body${o.scroll === false ? '' : ' pp-scroll'}">${body}</div>
        </div>
    </div>`;
}

// —— The administrator's account ——

/**
 * @returns {{ id: string, hash: string, salt: string, remember: boolean } | null}
 */
function account() {
    const a = amadeusData();
    const l = a.access?.login;
    return l && typeof l === 'object' && l.id && l.hash ? l : null;
}

/** Not security (it lives in the chat file): a stamp so the password isn't sitting there in plain text. */
function digest(salt, pw) {
    const s = `${salt}:${pw}`;
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
        const ch = s.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

/** Logged in this session (until the chat changes or you log out); "remember me" keeps it in the chat. */
let session = false;

export function hasAccount() {
    return Boolean(account());
}

export function accountId() {
    return account()?.id || '';
}

export function isLoggedIn() {
    const acc = account();
    return Boolean(acc && (session || acc.remember));
}

/** A new chat: the session ends (a remembered login stays). */
export function endSession() {
    session = false;
}

/**
 * @param {string} id
 * @param {string} pw
 * @param {boolean} remember
 */
export async function createAccount(id, pw, remember) {
    const access = amadeusData().access || (amadeusData().access = { role: '', admins: [], users: [] });
    const salt = Math.random().toString(36).slice(2, 10);
    access.login = { id: id.trim(), salt, hash: digest(salt, pw), remember: Boolean(remember) };
    session = true;
    await saveAmadeus();
}

/**
 * @returns {Promise<boolean>}
 */
export async function logIn(id, pw, remember) {
    const acc = account();
    if (!acc || acc.id.toLowerCase() !== String(id).trim().toLowerCase() || acc.hash !== digest(acc.salt, pw)) {
        return false;
    }
    session = true;
    if (acc.remember !== Boolean(remember)) {
        acc.remember = Boolean(remember);
        await saveAmadeus();
    }
    return true;
}

export async function logOut() {
    session = false;
    const acc = account();
    if (acc?.remember) {
        acc.remember = false;
        await saveAmadeus();
    }
}

/** Forgot the password: the account goes (the role stays); the next login sets a new one. */
export async function resetAccount() {
    session = false;
    if (amadeusData().access) {
        delete amadeusData().access.login;
        await saveAmadeus();
    }
}

// —— The login screen ——

/**
 * The login screen: the photo, the logo, USER ID / PASSWORD and the round arrow; for a new
 * account a CONFIRM line too.
 * @param {{ setup: boolean, id?: string, error?: string, remember?: boolean, why?: string }} o
 */
export function loginHtml(o) {
    loadSysFont();
    const field = (label, name, type, value = '') => `<label class="pt-amx-field">
            <span>${label}</span>
            <input type="${type}" data-login="${name}" value="${esc(value)}" autocomplete="off" spellcheck="false"${type === 'password' ? '' : ' autocapitalize="off"'}/>
        </label>`;
    return `<div class="pt-amx pt-amx-login">
        <div class="pt-amx-title"><span>Amadeus system — ${o.setup ? 'Setup' : 'Login'}</span></div>
        <div class="pt-amx-screen">
            ${binaryHtml('login', 30)}
            <img class="pt-amx-photo" src="${esc(PHOTO)}" alt=""/>
            <img class="pt-amx-logo" src="${esc(SYS_LOGO)}" alt="Amadeus"/>
            <form class="pt-amx-form" autocomplete="off">
                ${o.why ? `<p class="pt-amx-why">${esc(o.why)}</p>` : ''}
                ${field('USER ID', 'id', 'text', o.id || '')}
                <div class="pt-amx-pwrow">
                    ${field('PASSWORD', 'pw', 'password')}
                    ${o.setup ? '' : '<button type="submit" class="pt-amx-go" title="Log in" aria-label="Log in"></button>'}
                </div>
                ${o.setup ? `<div class="pt-amx-pwrow">${field('CONFIRM', 'pw2', 'password')}<button type="submit" class="pt-amx-go" title="Create the account" aria-label="Create the account"></button></div>` : ''}
                <label class="pt-amx-check"><input type="checkbox" data-login="remember"${o.remember ? ' checked' : ''}/><i></i><span>Remember me</span></label>
                ${o.error ? `<p class="pt-amx-err">${esc(o.error)}</p>` : ''}
            </form>
        </div>
    </div>`;
}

// —— After logging in: the boot sequence ——

/**
 * Where the neon outline comes in, piece by piece (fractions of the logo), and the sparks that
 * trace each piece. Timed off the game's login: a dot, a blip of white, sparks, the outline,
 * a white-hot flash with streaks, the gold logo, black.
 */
const PIECES = [
    { at: 0.50, box: [0.50, 0.74, 0.76, 1.00], sparks: [[0.681, 0.772], [0.579, 0.853]] },
    { at: 0.55, box: [0.18, 0.56, 0.46, 0.80], sparks: [[0.418, 0.765], [0.276, 0.598]] },
    { at: 0.59, box: [0.46, 0.56, 0.70, 0.80], sparks: [[0.677, 0.667], [0.546, 0.784]] },
    { at: 0.63, box: [0.70, 0.52, 1.00, 0.80], sparks: [[0.929, 0.716], [0.738, 0.753]] },
    { at: 0.67, box: [0.62, 0.40, 1.00, 0.58], sparks: [[0.64, 0.49]] },
    { at: 0.71, box: [0.00, 0.00, 0.56, 0.80], sparks: [[0.12, 0.617], [0.30, 0.415]] },
    { at: 0.75, box: [0.30, 0.22, 0.60, 0.56], sparks: [[0.48, 0.379]] },
    { at: 0.79, box: [0.56, 0.00, 0.72, 0.56], sparks: [[0.577, 0.159], [0.667, 0.132]] },
];
const BOOT_MS = 1800;

function bootHtml() {
    const pct = (v) => `${(v * 100).toFixed(1)}%`;
    const pieces = PIECES.map((p) => {
        const [x0, y0, x1, y1] = p.box;
        return `<img class="pt-amx-b-piece" src="${esc(OUTLINE)}" alt="" style="clip-path:inset(${pct(y0)} ${pct(1 - x1)} ${pct(1 - y1)} ${pct(x0)});animation-delay:${p.at}s"/>`;
    }).join('');
    const sparks = PIECES.flatMap((p) => p.sparks.map(([x, y], i) => `<i class="pt-amx-b-spark" style="left:${pct(x)};top:${pct(y)};animation-delay:${(p.at - 0.07 + i * 0.04).toFixed(2)}s"></i>`)).join('');
    return `<div class="pt-amx-boot" aria-hidden="true">
        <i class="pt-amx-b-dot"></i>
        <i class="pt-amx-b-blip"></i>
        <div class="pt-amx-b-logo">
            <i class="pt-amx-b-line"></i>
            <div class="pt-amx-b-outline">${pieces}</div>
            ${sparks}
            <img class="pt-amx-b-gold" src="${esc(SYS_LOGO)}" alt=""/>
            <i class="pt-amx-b-streak"></i><i class="pt-amx-b-streak pt-amx-b-streak2"></i>
        </div>
        <i class="pt-amx-b-out"></i>
    </div>`;
}

/** Whether the boot sequence is on screen now. */
let booting = false;
export function isBooting() {
    return booting;
}

/**
 * Plays the boot sequence over `host`, then calls `done`.
 * @param {HTMLElement} host
 * @param {() => void} done
 */
export function playBoot(host, done) {
    const quick = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    host.insertAdjacentHTML('beforeend', bootHtml());
    const el = host.querySelector('.pt-amx-boot');
    if (quick) {
        el?.classList.add('pt-amx-boot-quick');
    }
    booting = true;
    setTimeout(() => {
        booting = false;
        el?.remove();
        done();
    }, quick ? 400 : BOOT_MS);
}

// —— The neuro-visualizer ——

/**
 * How the visualizer runs for an expression: its colour, and how big and fast its waves are.
 * @param {string} label
 */
function neuroMood(label) {
    const l = String(label || '').toLowerCase();
    const is = (...xs) => xs.some((x) => l.startsWith(x));
    if (is('anger', 'annoy', 'disgust', 'disapprov')) {
        return { color: '#ff4a26', amp: 1.7, speed: 0.55, jag: 0.8 };
    }
    if (is('sad', 'grief', 'disappoint', 'remorse')) {
        return { color: '#4f86ff', amp: 0.55, speed: 1.9, jag: 0 };
    }
    if (is('fear', 'nervous', 'embarrass')) {
        return { color: '#b483ff', amp: 1.25, speed: 0.7, jag: 0.6 };
    }
    if (is('surprise', 'realiz', 'confus', 'curio')) {
        return { color: '#bff0ff', amp: 1.5, speed: 0.8, jag: 0.3 };
    }
    if (is('joy', 'amuse', 'love', 'excite', 'admir', 'gratit', 'pride', 'relief', 'approv', 'caring', 'optim', 'desire')) {
        return { color: '#ffc73a', amp: 1.25, speed: 0.85, jag: 0.15 };
    }
    return { color: '#f2a92a', amp: 1, speed: 1, jag: 0.1 };
}

/** Inside a side-on brain (two ellipses: cerebrum, cerebellum), in a unit box. */
function inBrain(x, y) {
    const e = (cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
    return e(0.5, 0.4, 0.43, 0.34) || e(0.74, 0.72, 0.15, 0.09);
}

const BRAIN_D = 'M0.09 0.5C0.04 0.3 0.2 0.08 0.45 0.06C0.66 0.03 0.9 0.14 0.93 0.38C0.95 0.52 0.92 0.62 0.86 0.67C0.9 0.77 0.8 0.84 0.7 0.81C0.66 0.84 0.62 0.84 0.6 0.82L0.6 0.98L0.52 0.98L0.52 0.78C0.4 0.79 0.24 0.77 0.16 0.68C0.11 0.63 0.1 0.57 0.09 0.5Z';

/**
 * Neural activity in place of a face: a brain mapped as a network whose signals run along its
 * links, a scan line, and three waves below — all in the expression's colour, larger and
 * faster when it's agitated, slow when it's sad.
 * @param {string} uid
 * @param {{ x: number, y: number, w: number, h: number }} box
 * @param {string} expr
 * @param {string} seed
 */
export function neuroSvg(uid, box, expr, seed) {
    const { x, y, w, h } = box;
    const mood = neuroMood(expr);
    const r = rng(`neuro:${seed}`);
    // The brain, in the upper part of the window.
    const bw = w * 0.86;
    const bh = h * 0.56;
    const bx = x + (w - bw) / 2;
    const by = y + h * 0.1;
    const P = (u, v) => [bx + u * bw, by + v * bh];
    const nodes = [];
    for (let tries = 0; nodes.length < 70 && tries < 4000; tries++) {
        const u = r();
        const v = r();
        if (inBrain(u, v) && nodes.every(([a, b]) => Math.hypot(a - u, (b - v) * 0.8) > 0.065)) {
            nodes.push([u, v]);
        }
    }
    const pts = nodes.map(([u, v]) => P(u, v));
    const links = [];
    const seen = new Set();
    pts.forEach((p, i) => {
        const near = pts.map((q, j) => [j, Math.hypot(q[0] - p[0], q[1] - p[1])]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, 3);
        for (const [j] of near) {
            const k = i < j ? `${i}-${j}` : `${j}-${i}`;
            if (!seen.has(k)) {
                seen.add(k);
                links.push([i, j]);
            }
        }
    });
    const f = (n) => n.toFixed(1);
    const linkD = links.map(([i, j]) => `M${f(pts[i][0])} ${f(pts[i][1])}L${f(pts[j][0])} ${f(pts[j][1])}`).join('');
    const signals = links.filter(() => r() < 0.4).map(([i, j]) => {
        const len = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]);
        const dur = (0.9 + r() * 1.6) * mood.speed;
        return `<path class="pt-amx-n-sig" d="M${f(pts[i][0])} ${f(pts[i][1])}L${f(pts[j][0])} ${f(pts[j][1])}" stroke-dasharray="7 ${f(len + 7)}" style="--len:${f(len + 14)};animation-duration:${dur.toFixed(2)}s;animation-delay:${(-r() * 3).toFixed(2)}s"/>`;
    }).join('');
    const dots = pts.map(([px, py]) => `<circle class="pt-amx-n-node" cx="${f(px)}" cy="${f(py)}" r="${(2.2 + r() * 2.4).toFixed(1)}" style="animation-delay:${(-r() * 4).toFixed(2)}s;animation-duration:${((1.6 + r() * 2.4) * mood.speed).toFixed(2)}s"/>`).join('');
    const brainT = `translate(${f(bx)} ${f(by)}) scale(${f(bw)} ${f(bh)})`;
    // Folds: a few wavy lines across the cerebrum.
    const folds = [0.22, 0.34, 0.46, 0.58].map((v, n) => {
        let d = '';
        for (let u = 0.12; u <= 0.88; u += 0.04) {
            const vv = v + Math.sin(u * (14 + n * 3) + n) * 0.025;
            if (!inBrain(u, vv)) {
                continue;
            }
            const [px, py] = P(u, vv);
            d += `${d ? 'L' : 'M'}${f(px)} ${f(py)}`;
        }
        return d;
    }).join('');
    // The waves: each one period-exact over w, drawn twice as wide and slid one w to the left forever.
    const waveTop = y + h * 0.71;
    const lane = h * 0.085;
    const waves = [0, 1, 2].map((n) => {
        const cy = waveTop + lane * (n + 0.5);
        const cycles = [5, 11, 3][n] * (mood.jag > 0.5 ? 1.6 : 1);
        const amp = lane * 0.38 * mood.amp * [1, 0.6, 1.1][n];
        let d = '';
        const steps = 220;
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const px = x + t * w * 2;
            const ph = t * 2 * Math.PI * 2;
            let v = Math.sin(ph * cycles + n) * 0.7 + Math.sin(ph * cycles * 2.3 + n * 2) * 0.3 * (n === 1 ? 1 : 0.5);
            if (mood.jag) {
                v += Math.sin(ph * cycles * 7) * 0.35 * mood.jag;
            }
            d += `${s ? 'L' : 'M'}${f(px)} ${f(cy - v * amp)}`;
        }
        const dur = ([5, 3.2, 7][n] * mood.speed).toFixed(2);
        return `<path class="pt-amx-n-wave" d="${d}" style="--w:${f(w)}px;animation-duration:${dur}s" opacity="${[0.95, 0.7, 0.55][n]}"/>
            <text x="${f(x + 6)}" y="${f(cy + 4)}" class="pt-amx-n-lbl">${['α', 'β', 'θ'][n]}</text>`;
    }).join('');
    const grid = [];
    for (let gx = x; gx <= x + w; gx += 20) {
        grid.push(`M${f(gx)} ${y}V${y + h}`);
    }
    for (let gy = y; gy <= y + h; gy += 20) {
        grid.push(`M${x} ${f(gy)}H${x + w}`);
    }
    return `<g class="pt-amx-neuro" style="--n:${mood.color}" data-expr="${esc(expr)}">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#040506"/>
        <path d="${grid.join('')}" stroke="#141a1e" stroke-width="0.8" fill="none"/>
        <g class="pt-amx-n-brain">
            <path d="${BRAIN_D}" transform="${brainT}" fill="${mood.color}" fill-opacity="0.04" stroke="${mood.color}" stroke-opacity="0.5" stroke-width="1.4" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>
            <path d="${folds}" stroke="${mood.color}" stroke-opacity="0.16" stroke-width="1.2" fill="none"/>
            <path d="${linkD}" stroke="${mood.color}" stroke-opacity="0.28" stroke-width="1.1" fill="none"/>
            <g stroke="${mood.color}" stroke-width="2.6" stroke-linecap="round" fill="none" filter="url(#${uid}-ng)">${signals}</g>
            <g fill="${mood.color}">${dots}</g>
        </g>
        <rect class="pt-amx-n-scan" x="${x}" y="${y}" width="${w}" height="3" fill="${mood.color}" opacity="0.22" style="--h:${f(h - 3)}px"/>
        <path d="M${x} ${f(waveTop - 6)}H${x + w}" stroke="#3a3d40" stroke-dasharray="4 4"/>
        <g clip-path="url(#${uid}-fw)" stroke="${mood.color}" stroke-width="1.6" fill="none">${waves}</g>
        <text x="${f(x + w - 8)}" y="${f(waveTop - 12)}" text-anchor="end" class="pt-amx-n-lbl">NEURAL ACTIVITY</text>
        <defs><filter id="${uid}-ng" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    </g>`;
}
