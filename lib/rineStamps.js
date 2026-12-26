/**
 * RINE stamps: a set drawn from the phone's sticker art, plus your own uploaded images
 * (settings.rineStamps = [{ id: 'us_…', name, description, url }]).
 * Model output only ever picks a stamp by id; it never reaches the SVG or the image URL.
 */
import { getSettings, saveSettings } from './settings.js';
import { STICKER_KINDS, stickerSvg } from './stickers.js';
import { getRineData } from './rineStore.js';

/** Built-in stamps: sticker kind, colours, and what it says (for the model and the picker). */
const BUILT_IN = [
    { id: 'heart', kind: 'heart', color: '#ff5f7e', color2: '#ffd1dc', description: 'love, thanks, aww' },
    { id: 'heartbreak', kind: 'broken-heart', color: '#c9354f', color2: '#ffd1dc', description: 'heartbroken, so sad' },
    { id: 'star', kind: 'star', color: '#ffcf3a', color2: '#fff3b0', description: 'great job, amazing' },
    { id: 'sparkle', kind: 'sparkle', color: '#8fd8ff', color2: '#ffffff', description: 'yay, excited, sparkly' },
    { id: 'skull', kind: 'skull', color: '#e9e4da', color2: '#2a2a2a', description: "I'm dead, that's it for me" },
    { id: 'ufo', kind: 'ufo', color: '#7be0b0', color2: '#c9f5e2', description: 'weird, conspiracy, aliens' },
    { id: 'planet', kind: 'planet', color: '#b48cff', color2: '#ffd37a', description: 'spacing out, cosmic' },
    { id: 'eyeball', kind: 'eyeball', color: '#5aa0ff', color2: '#ff6b6b', description: 'I see you, suspicious' },
    { id: 'dino', kind: 'dino', color: '#7ccf6a', color2: '#ff9f43', description: 'rawr, playful, angry-cute' },
    { id: 'cupcake', kind: 'cupcake', color: '#ff9ed2', color2: '#ffd9a0', description: 'treat, celebrating' },
    { id: 'controller', kind: 'controller', color: '#6c7a89', color2: '#ff5f7e', description: 'gaming, want to play?' },
    { id: 'dice', kind: 'dice', color: '#ffffff', color2: '#ff5f7e', description: 'leave it to chance, gamble' },
    { id: 'angel', kind: 'angel', color: '#ffffff', color2: '#ffd34d', description: 'innocent, who, me?' },
    { id: 'lt3', kind: 'lt3', color: '#ff5f7e', color2: '#7a1430', description: '<3' },
    { id: 'xd', kind: 'xd', color: '#ffcf3a', color2: '#7a5a00', description: 'XD, laughing' },
    { id: 'baka', kind: 'baka', color: '#ff6b4a', color2: '#5a1000', description: 'idiot!, tsundere scolding' },
    { id: 'kawaii', kind: 'kawaii', color: '#ff9ed2', color2: '#7a2050', description: 'so cute' },
    { id: 'meh', kind: 'meh', color: '#9aa4b0', color2: '#2a3038', description: 'meh, unimpressed' },
].filter((s) => STICKER_KINDS.includes(s.kind));

/**
 * Your own stamps (hidden = kept, but not in the stamp drawer and never picked by characters).
 * @returns {{ id: string, name: string, description: string, url: string, hidden?: boolean }[]}
 */
export function customStamps() {
    const list = getSettings().rineStamps;
    return (Array.isArray(list) ? list : []).filter((s) => s && s.id && s.url);
}

/** Every stamp, built-in first (hidden ones included: messages that used them still show). */
export function allStamps() {
    return [
        ...BUILT_IN.map((s) => ({ id: s.id, name: s.id, description: s.description, builtIn: true, hidden: false })),
        ...customStamps().map((s) => ({ id: s.id, name: s.name, description: s.description || s.name, builtIn: false, hidden: Boolean(s.hidden) })),
    ];
}

/** The stamps you can send and characters can pick: all but the hidden ones. */
export function shownStamps() {
    return allStamps().filter((s) => !s.hidden);
}

/**
 * Hide your stamps from chats, or show them again.
 * @param {string[]} ids
 * @param {boolean} hidden
 */
export function setStampsHidden(ids, hidden) {
    const want = new Set(ids);
    const s = getSettings();
    s.rineStamps = customStamps().map((x) => {
        if (!want.has(x.id)) {
            return x;
        }
        const { hidden: _drop, ...rest } = x;
        return hidden ? { ...rest, hidden: true } : rest;
    });
    saveSettings();
}

/** @param {string} id */
export function isStamp(id) {
    return allStamps().some((s) => s.id === id);
}

/**
 * Find a stamp by id, or by its name (models sometimes answer with the name).
 * @param {string} idOrName
 */
export function resolveStampId(idOrName) {
    const needle = String(idOrName || '').trim().toLowerCase();
    if (!needle) {
        return '';
    }
    const all = allStamps();
    return (all.find((s) => s.id.toLowerCase() === needle) || all.find((s) => s.name.toLowerCase() === needle))?.id || '';
}

/** The list a model picks from: "id — what it means". */
export function stampListForPrompt() {
    return shownStamps().map((s) => `${s.id} — ${s.builtIn ? s.description : `${s.name}: ${s.description}`}`).join('\n');
}

/**
 * Markup for a stamp (escaping is done here: names and URLs are user input).
 * @param {string} id
 * @param {string} [cls]
 */
export function stampHtml(id, cls = 'pt-rine-stamp') {
    const b = BUILT_IN.find((s) => s.id === id);
    if (b) {
        return stickerSvg(b, `class="${cls}" role="img"`);
    }
    const c = customStamps().find((s) => s.id === id);
    if (c) {
        const alt = String(c.name).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
        const src = String(c.url).replace(/"/g, '%22');
        return `<img class="${cls}" src="${src}" alt="${alt}" title="${alt}" loading="lazy" draggable="false">`;
    }
    // A stamp another player made (multiplayer): its picture came with the message.
    const remote = getRineData().remoteStamps?.[id];
    if (remote && /^data:image\/(png|gif|webp);base64,/i.test(String(remote.data || ''))) {
        const alt = String(remote.name || 'stamp').replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
        return `<img class="${cls}" src="${remote.data}" alt="${alt}" title="${alt}" draggable="false">`;
    }
    return `<span class="${cls} pt-rine-stamp-missing" title="Stamp removed">?</span>`;
}

/**
 * Add one of your stamps.
 * @param {{ name: string, description?: string, url: string }} stamp
 */
export function addCustomStamp(stamp) {
    const s = getSettings();
    if (!Array.isArray(s.rineStamps)) {
        s.rineStamps = [];
    }
    const entry = {
        id: `us_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        name: String(stamp.name || '').trim().slice(0, 40) || 'Stamp',
        description: String(stamp.description || '').trim().slice(0, 120),
        url: String(stamp.url || '').trim(),
    };
    s.rineStamps.push(entry);
    saveSettings();
    return entry;
}

/** @param {string} id */
export function removeCustomStamp(id) {
    const s = getSettings();
    s.rineStamps = customStamps().filter((x) => x.id !== id);
    saveSettings();
}
