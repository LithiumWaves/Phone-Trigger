/**
 * RINE profile pictures — chosen per person by holding their contact in RINE:
 *  - card:   their character card picture (your persona's, for you), moved / zoomed inside the
 *            frame — the default, as in the game;
 *  - letter: the first letter of their name on a colour (also what shows without a picture);
 *  - custom: a picture you upload (kept in SillyTavern's user files), moved / zoomed the same way.
 *
 * settings.rineAvatars = {
 *   [key]: { mode: 'letter'|'card'|'custom', card?: Crop, custom?: Crop & { url } }
 * }
 * Crop = { x, y, zoom, aspect }: x / y = the point of the picture at the circle's centre (0–1),
 * zoom ≥ 1 (1 = the picture just covers the circle), aspect = width / height.
 * Global, like each contact's ringtone: a picture follows the character across chats.
 */
import { getSettings, saveSettings, getContext } from './settings.js';
import { esc } from './ui.js';
import { uploadUserFile } from './userFiles.js';

export const AVATAR_MAX_BYTES = 6 * 1024 * 1024;
const ZOOM_MAX = 5;
/** Card art is usually a 2:3 portrait with the face in the upper part. */
const CARD_DEFAULT = { x: 0.5, y: 0.3, zoom: 1, aspect: 2 / 3 };
const CUSTOM_DEFAULT = { x: 0.5, y: 0.5, zoom: 1, aspect: 1 };

/** SillyTavern's persona module (for your own picture), loaded once. */
let personas = null;
try {
    import(new URL('../../../../personas.js', import.meta.url).href).then((m) => {
        personas = m;
    }).catch(() => {});
} catch {
    // older SillyTavern: you get the letter
}

/** Your persona's picture ('' if there's none or it can't be found). */
function personaImageUrl() {
    const file = String(personas?.user_avatar || '');
    return file && file !== 'none' ? `/User%20Avatars/${encodeURIComponent(file)}` : '';
}

/** @typedef {{ x: number, y: number, zoom: number, aspect: number }} Crop */
/** @typedef {{ mode: 'letter'|'card'|'custom', card?: Crop, custom?: Crop & { url: string } }} AvatarRec */

function all() {
    const s = getSettings();
    if (!s.rineAvatars || typeof s.rineAvatars !== 'object' || Array.isArray(s.rineAvatars)) {
        s.rineAvatars = {};
    }
    return s.rineAvatars;
}

/** @param {string} key @returns {AvatarRec} */
export function getRineAvatar(key) {
    const rec = all()[key];
    return rec && typeof rec === 'object' ? rec : { mode: 'card' };
}

/** @param {string} key @param {AvatarRec} rec */
export function setRineAvatar(key, rec) {
    if (!key) {
        return;
    }
    const clean = { mode: rec.mode };
    if (rec.card) {
        clean.card = cleanCrop(rec.card, CARD_DEFAULT);
    }
    if (rec.custom?.url) {
        clean.custom = { ...cleanCrop(rec.custom, CUSTOM_DEFAULT), url: String(rec.custom.url) };
    }
    all()[key] = clean;
    saveSettings();
    try {
        document.dispatchEvent(new CustomEvent('pt:rine', { detail: { kind: 'avatar', key } }));
    } catch {
        // no DOM
    }
}

/** @param {any} c @param {Crop} def @returns {Crop} */
export function cleanCrop(c, def) {
    const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
    return {
        x: Math.min(1, Math.max(0, num(c?.x, def.x))),
        y: Math.min(1, Math.max(0, num(c?.y, def.y))),
        zoom: Math.min(ZOOM_MAX, Math.max(1, num(c?.zoom, def.zoom))),
        aspect: num(c?.aspect, def.aspect) > 0 ? num(c?.aspect, def.aspect) : def.aspect,
    };
}

export function defaultCrop(mode) {
    return { ...(mode === 'card' ? CARD_DEFAULT : CUSTOM_DEFAULT) };
}

/**
 * The character card's picture for a contact key (characters are keyed by their avatar file);
 * for 'user' (you), your persona's picture. '' for players, PhoneWave and no picture.
 * @param {string} key
 */
export function cardImageUrl(key) {
    const k = String(key || '');
    if (k === 'user') {
        return personaImageUrl();
    }
    if (!k || k.startsWith('mp:')) {
        return '';
    }
    const chars = getContext().characters || [];
    const ch = chars.find((c) => c?.avatar === k);
    if (!ch?.avatar || ch.avatar === 'none') {
        return '';
    }
    return `/characters/${encodeURIComponent(ch.avatar)}`;
}

/** Where the picture sits inside the circle (all in % of the circle). @param {Crop} crop */
export function cropBox(crop) {
    const a = crop.aspect > 0 ? crop.aspect : 1;
    const z = Math.min(ZOOM_MAX, Math.max(1, crop.zoom || 1));
    const w = 100 * z * Math.max(a, 1);
    const h = 100 * z * Math.max(1 / a, 1);
    // The centre can't go so far that the circle shows past the picture's edge.
    const clampC = (c, size) => {
        const half = 50 / size;
        return Math.min(1 - half, Math.max(half, c));
    };
    const x = clampC(crop.x, w);
    const y = clampC(crop.y, h);
    return { w, h, left: 50 - x * w, top: 50 - y * h, x, y, zoom: z };
}

/** @param {Crop} crop */
export function cropStyle(crop) {
    const b = cropBox(crop);
    const f = (n) => n.toFixed(2);
    return `width:${f(b.w)}%;height:${f(b.h)}%;left:${f(b.left)}%;top:${f(b.top)}%`;
}

/** The picture and crop a contact shows with (null = the letter). @param {string} key */
export function avatarImage(key) {
    const rec = getRineAvatar(key);
    if (rec.mode === 'card') {
        const src = cardImageUrl(key);
        return src ? { src, crop: cleanCrop(rec.card, CARD_DEFAULT) } : null;
    }
    if (rec.mode === 'custom' && rec.custom?.url) {
        return { src: rec.custom.url, crop: cleanCrop(rec.custom, CUSTOM_DEFAULT) };
    }
    return null;
}

/** The letter circle's colour, from the name. @param {string} name */
export function hueOf(name) {
    let h = 0;
    for (const c of String(name)) {
        h = (h * 31 + c.charCodeAt(0)) % 360;
    }
    return h;
}

/** @param {string} name */
export function letterOf(name) {
    return (Array.from(String(name || '?').trim())[0] || '?').toUpperCase();
}

/**
 * A round picture: the crop of `src`, or the letter.
 * @param {{ src?: string, crop?: Crop, name: string, cls?: string }} o
 */
export function circleHtml(o) {
    const cls = `pt-rn-av ${o.cls || ''}`;
    if (o.src && o.crop) {
        return `<span class="${cls} pt-rn-av-img" style="--pt-rn-hue:${hueOf(o.name)}" aria-hidden="true"><img src="${esc(o.src)}" alt="" draggable="false" loading="lazy" style="${cropStyle(o.crop)}"></span>`;
    }
    return `<span class="${cls}" style="--pt-rn-hue:${hueOf(o.name)}" aria-hidden="true">${esc(letterOf(o.name))}</span>`;
}

/**
 * Someone's RINE picture.
 * @param {string} key their contact key ('' = unknown: the letter)
 * @param {string} name the name shown (for the letter and its colour)
 * @param {string} [cls]
 */
export function rineAvatarHtml(key, name, cls = '') {
    const img = key ? avatarImage(key) : null;
    return circleHtml({ name, cls, src: img?.src, crop: img?.crop });
}

/**
 * Upload a picture for a contact; returns its link.
 * @param {File} file
 * @param {string} name
 */
export function uploadAvatarFile(file, name) {
    return uploadUserFile(file, {
        name: `avatar_${name}`,
        maxBytes: AVATAR_MAX_BYTES,
        types: ['image/'],
        typeError: 'that is not a picture',
        fallbackExt: 'png',
    });
}

/** Width / height of a picture (0 if it doesn't load). @param {string} src */
export function measureImage(src) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0);
        img.onerror = () => resolve(0);
        img.src = src;
    });
}

/**
 * The move / zoom editor: drag the picture, zoom with the slider, the mouse wheel or a pinch.
 * @param {HTMLElement} host
 * @param {{ src: string, crop: Crop, name: string, onChange: (crop: Crop) => void }} o
 */
export function mountCropEditor(host, o) {
    let crop = { ...o.crop };
    host.innerHTML = `
        <div class="pt-rn-crop">
            <div class="pt-rn-crop-stage">
                <span class="pt-rn-av pt-rn-av-img pt-rn-crop-ring" style="--pt-rn-hue:${hueOf(o.name)}"><img src="${esc(o.src)}" alt="" draggable="false" style="${cropStyle(crop)}"></span>
            </div>
            <label class="pt-rn-crop-zoom"><span aria-hidden="true">－</span><input type="range" min="1" max="${ZOOM_MAX}" step="0.01" value="${crop.zoom}" aria-label="Zoom"><span aria-hidden="true">＋</span></label>
            <div class="pt-rn-crop-hint">Drag to move it inside the frame · zoom with the slider, wheel or a pinch</div>
        </div>`;
    const ring = /** @type {HTMLElement} */ (host.querySelector('.pt-rn-crop-ring'));
    const img = /** @type {HTMLImageElement} */ (host.querySelector('.pt-rn-crop-ring img'));
    const zoom = /** @type {HTMLInputElement} */ (host.querySelector('.pt-rn-crop-zoom input'));

    const apply = (emit = true) => {
        const b = cropBox(crop);
        crop = { ...crop, x: b.x, y: b.y, zoom: b.zoom };
        img.setAttribute('style', cropStyle(crop));
        zoom.value = String(crop.zoom);
        if (emit) {
            o.onChange({ ...crop });
        }
    };

    // The real shape of the picture (saved crops may predate it, or it's a new upload).
    void measureImage(o.src).then((aspect) => {
        if (aspect && Math.abs(aspect - crop.aspect) > 0.001) {
            crop.aspect = aspect;
            apply();
        }
    });

    zoom.addEventListener('input', () => {
        crop.zoom = Number(zoom.value) || 1;
        apply();
    });
    ring.addEventListener('wheel', (e) => {
        e.preventDefault();
        crop.zoom = Math.min(ZOOM_MAX, Math.max(1, crop.zoom * Math.exp(-e.deltaY * 0.0015)));
        apply();
    }, { passive: false });

    /** pointerId → last position */
    const pts = new Map();
    let pinch = 0;
    const spread = () => {
        const [a, b] = [...pts.values()];
        return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    ring.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        ring.setPointerCapture?.(e.pointerId);
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        pinch = spread();
    });
    ring.addEventListener('pointermove', (e) => {
        const prev = pts.get(e.pointerId);
        if (!prev) {
            return;
        }
        const now = { x: e.clientX, y: e.clientY };
        pts.set(e.pointerId, now);
        if (pts.size > 1) {
            const d = spread();
            if (pinch && d) {
                crop.zoom = Math.min(ZOOM_MAX, Math.max(1, crop.zoom * (d / pinch)));
            }
            pinch = d;
            apply();
            return;
        }
        const size = ring.getBoundingClientRect().width || 1;
        const b = cropBox(crop);
        crop.x -= (now.x - prev.x) / ((b.w / 100) * size);
        crop.y -= (now.y - prev.y) / ((b.h / 100) * size);
        apply();
    });
    const up = (e) => {
        pts.delete(e.pointerId);
        pinch = spread();
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => ring.addEventListener(ev, up));
    apply(false);
}

/**
 * Hold (long-press) or right-click an element. Returns a check for click handlers:
 * true while the press that just ended was a hold (so the click is skipped).
 * @param {Element} el
 * @param {() => void} fn
 * @param {number} [ms]
 */
export function onHold(el, fn, ms = 550) {
    /** @type {ReturnType<typeof setTimeout> | null} */
    let timer = null;
    let start = { x: 0, y: 0 };
    let heldAt = 0;
    const fire = () => {
        if (Date.now() - heldAt < 900) {
            return;
        }
        heldAt = Date.now();
        try {
            navigator.vibrate?.(15);
        } catch {
            // not supported
        }
        fn();
    };
    const clear = () => {
        if (timer) {
            clearTimeout(timer);
            timer = null;
        }
    };
    el.addEventListener('pointerdown', (e) => {
        const pe = /** @type {PointerEvent} */ (e);
        if (pe.button > 0) {
            return;
        }
        start = { x: pe.clientX, y: pe.clientY };
        clear();
        timer = setTimeout(() => {
            timer = null;
            fire();
        }, ms);
    });
    el.addEventListener('pointermove', (e) => {
        const pe = /** @type {PointerEvent} */ (e);
        if (timer && Math.hypot(pe.clientX - start.x, pe.clientY - start.y) > 8) {
            clear();
        }
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => el.addEventListener(ev, clear));
    el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        clear();
        fire();
    });
    return () => Date.now() - heldAt < 900;
}
