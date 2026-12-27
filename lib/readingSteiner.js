/**
 * Reading Steiner, per character.
 *
 * {{user}} always keeps their memories across worldline shifts. Each character in the chat can
 * have a Reading Steiner of their own, at one of four levels:
 *   0 none      — they live in the new worldline and remember nothing else (the default);
 *   1 déjà vu   — now and then a vague wrongness or familiarity, never a clear memory;
 *   2 flashes   — fragments from other worldlines that surface when the scene echoes them;
 *   3 full      — they remember the worldline before the shift, as {{user}} does.
 *
 * Every shift (D-Mail, undone D-Mail, time leap, shift by hand) leaves a "residue": what was
 * true on the worldline that was left behind. Who could sense it is fixed when it happens
 * (raising someone's level later does not hand them old memories). The speaking character's
 * residues go into the prompt, worded for their level.
 */
import { getSettings, saveSettings, getContext, timeTravelOn } from './settings.js';
import { getMailStore, persistMailStore, getPersonaName, listMailContacts } from './store.js';
import { isPhoneWaveContact, updateWorldlinePrompt } from './dmail.js';
import { onWorldlineLogged, getAllFacts } from './worldline.js';
import { esc, setPrompt, emit, bindToggle, bindNumber } from './ui.js';

export const STEINER_PROMPT_KEY = 'phone_trigger_reading_steiner';

export const STEINER_LEVELS = /** @type {const} */ ([
    { level: 0, name: 'None', short: '—' },
    { level: 1, name: 'Déjà vu', short: 'déjà vu' },
    { level: 2, name: 'Flashes', short: 'flashes' },
    { level: 3, name: 'Full', short: 'full' },
]);

/** Residues kept per chat (newest last). */
const MAX_RESIDUES = 40;

/**
 * @typedef {{
 *   id: string,
 *   eventId: string,
 *   kind: 'dmail' | 'cancel' | 'leap' | 'shift',
 *   at: number,
 *   storyTime?: string,
 *   text: string,
 *   factId?: string,
 *   leaper?: string,
 *   seenBy: Record<string, number>,
 * }} Residue
 */

function meta() {
    const m = getMailStore();
    if (!m.readingSteiner || typeof m.readingSteiner !== 'object') {
        m.readingSteiner = { levels: {}, residues: [] };
    }
    const rs = m.readingSteiner;
    if (!rs.levels || typeof rs.levels !== 'object') {
        rs.levels = {};
    }
    if (!Array.isArray(rs.residues)) {
        rs.residues = [];
    }
    return /** @type {{ levels: Record<string, number>, residues: Residue[] }} */ (rs);
}

function clampLevel(n) {
    const v = Math.round(Number(n));
    return Number.isFinite(v) ? Math.max(0, Math.min(3, v)) : 0;
}

export function steinerOn() {
    const s = getSettings();
    return s.enabled !== false && s.readingSteinerEnabled !== false && timeTravelOn();
}

/** The chat's cast (never PhoneWave). */
export function listSteinerCast() {
    return listMailContacts().filter((c) => c && !isPhoneWaveContact(c.key));
}

/** Level everyone without their own setting gets (Menu → Time Leap). */
export function defaultLevel() {
    return clampLevel(getSettings().readingSteinerDefault ?? 0);
}

/**
 * A character's level in this chat.
 * @param {string} key
 */
export function getSteinerLevel(key) {
    const own = meta().levels[key];
    return own == null ? defaultLevel() : clampLevel(own);
}

/** Whether the character's level is their own (not the default). @param {string} key */
export function hasOwnLevel(key) {
    return meta().levels[key] != null;
}

/**
 * @param {string} key
 * @param {number | null} level null = back to the default
 */
export async function setSteinerLevel(key, level) {
    if (!key) {
        return;
    }
    const rs = meta();
    if (level == null) {
        delete rs.levels[key];
    } else {
        rs.levels[key] = clampLevel(level);
    }
    await persistMailStore();
    emit('steiner');
    refreshSteinerPrompts();
}

/** The speaker's note and the worldline note's "who remembers" line. */
function refreshSteinerPrompts() {
    updateReadingSteinerPrompt();
    if (getSettings().dmailWorldline !== false) {
        updateWorldlinePrompt();
    }
}

/** @param {string} keyOrName */
export function resolveSteinerCharacter(keyOrName) {
    const needle = String(keyOrName || '').trim().toLowerCase();
    if (!needle) {
        return null;
    }
    const all = listSteinerCast();
    return all.find((c) => c.key.toLowerCase() === needle)
        || all.find((c) => c.name.toLowerCase() === needle)
        || all.find((c) => c.name.toLowerCase().split(/\s+/)[0] === needle)
        || null;
}

/** @param {string} raw "Full", "3", "deja vu"… @returns {number | null} */
export function parseSteinerLevel(raw) {
    const t = String(raw || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!t) {
        return null;
    }
    if (/^[0-3]$/.test(t)) {
        return Number(t);
    }
    if (/^(none|off|no)$/.test(t)) {
        return 0;
    }
    if (/^deja/.test(t)) {
        return 1;
    }
    if (/^flash/.test(t)) {
        return 2;
    }
    if (/^(full|strong|all)$/.test(t)) {
        return 3;
    }
    return null;
}

// —— Residues ——

function uid() {
    return `rs_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

function clip(text, n) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

/**
 * What the abandoned side of a worldline event was, in words for a prompt.
 * @param {any} ev a stored WorldlineEvent
 * @returns {{ kind: Residue['kind'], text: string, factId?: string, leaper?: string } | null}
 */
export function residueFor(ev, facts = getAllFacts(), leaps = []) {
    if (!ev || ev.legacy) {
        return null;
    }
    if (ev.type === 'dmail') {
        const text = clip(ev.text, 400);
        return text ? { kind: 'dmail', text, factId: ev.factId } : null;
    }
    if (ev.type === 'cancel') {
        const undone = (Array.isArray(ev.cancels) ? ev.cancels : [])
            .map((id) => facts.find((f) => f.id === id)?.text)
            .filter(Boolean);
        const text = clip(undone.length ? undone.join(' / ') : String(ev.text || '').replace(/^Undid:\s*/i, ''), 400);
        return text ? { kind: 'cancel', text } : null;
    }
    if (ev.type === 'leap') {
        const leap = leaps.find((l) => l.id === ev.leapId);
        const text = clip(leap?.memory || ev.text, 900);
        return text ? { kind: 'leap', text, leaper: String(ev.leaper || leap?.leaper?.name || '') } : null;
    }
    if (ev.type === 'set' && ev.manual && !ev.past && ev.from !== ev.to) {
        const note = String(ev.text || '');
        const text = /^Shift added by hand$/i.test(note) ? '' : clip(note, 300);
        return { kind: 'shift', text };
    }
    return null;
}

/**
 * Who could sense a residue: everyone in the cast with a level above 0, at the level they
 * have now. A leaper already remembers their own leap.
 * @param {Residue['kind']} kind
 * @param {string} [leaper]
 */
function snapshotWitnesses(kind, leaper) {
    /** @type {Record<string, number>} */
    const seen = {};
    for (const c of listSteinerCast()) {
        const lv = getSteinerLevel(c.key);
        if (lv > 0 && !(kind === 'leap' && leaper && c.name === leaper)) {
            seen[c.key] = lv;
        }
    }
    return seen;
}

/** @param {any} ev */
function captureResidue(ev) {
    if (!steinerOn()) {
        return;
    }
    const leaps = Array.isArray(getMailStore().leaps) ? getMailStore().leaps : [];
    const r = residueFor(ev, getAllFacts(), leaps);
    if (!r) {
        return;
    }
    const seenBy = snapshotWitnesses(r.kind, r.leaper);
    const rs = meta();
    // An undone D-Mail: the memory of it being different is replaced by the cancel's own.
    if (Array.isArray(ev.cancels) && ev.cancels.length) {
        rs.residues = rs.residues.filter((x) => !x.factId || !ev.cancels.includes(x.factId));
    }
    rs.residues.push({
        id: uid(),
        eventId: String(ev.id || ''),
        kind: r.kind,
        at: Number(ev.at) || Date.now(),
        storyTime: ev.storyTime || undefined,
        text: r.text,
        ...(r.factId ? { factId: r.factId } : {}),
        ...(r.leaper ? { leaper: r.leaper } : {}),
        seenBy,
    });
    if (rs.residues.length > MAX_RESIDUES) {
        rs.residues.splice(0, rs.residues.length - MAX_RESIDUES);
    }
    // The caller persists the store right after logging.
    emit('steiner');
}

/** All residues in this chat, oldest first. */
export function getResidues() {
    return [...meta().residues];
}

/**
 * Residues a character can sense now: theirs, still standing (a D-Mail fact forgotten by hand
 * takes its residue along), newest last, faded past the limit. Lowering someone's level
 * dulls what they have; raising it doesn't hand them traces from before.
 * @param {string} key
 * @param {{ facts?: any[], fade?: number, residues?: Residue[] }} [opts]
 * @returns {{ residue: Residue, level: number }[]}
 */
export function residuesFor(key, opts = {}) {
    const facts = opts.facts || getAllFacts();
    const fade = Math.max(1, Math.round(Number(opts.fade ?? getSettings().readingSteinerFadeShifts) || 3));
    const all = (opts.residues || meta().residues)
        .filter((r) => r.kind !== 'dmail' || !r.factId || facts.some((f) => f.id === r.factId));
    const out = [];
    for (let i = all.length - 1; i >= 0; i--) {
        const r = all[i];
        // Witnessed at the level they had then, never more than they have now.
        const level = Math.min(clampLevel(r.seenBy?.[key] ?? 0), getSteinerLevel(key));
        if (!level) {
            continue;
        }
        const age = all.length - 1 - i; // shifts since
        // A full Reading Steiner keeps far more; déjà vu and flashes fade.
        if (age >= (level >= 3 ? fade * 4 : fade)) {
            continue;
        }
        out.push({ residue: r, level });
    }
    return out.reverse();
}

/** Names who sensed a worldline event (for the map). @param {string} eventId */
export function witnessesOf(eventId) {
    const r = meta().residues.find((x) => x.eventId === eventId);
    if (!r) {
        return [];
    }
    const cast = listSteinerCast();
    return Object.entries(r.seenBy || {})
        .filter(([, lv]) => lv > 0)
        .map(([key, lv]) => ({ key, level: clampLevel(lv), name: cast.find((c) => c.key === key)?.name || key }));
}

/** Forget every residue in this chat. */
export async function clearResidues() {
    meta().residues = [];
    await persistMailStore();
    emit('steiner');
    updateReadingSteinerPrompt();
}

// —— Prompt ——

/** @param {Residue} r */
function residueLine(r, level) {
    const when = r.storyTime ? ` (${String(r.storyTime).replace('T', ' ').slice(0, 16)})` : '';
    switch (r.kind) {
        case 'dmail':
            return level >= 3
                ? `• The past was rewritten${when}: now "${r.text}" — they remember how it was before.`
                : `• Something about this was different on another worldline${when}: "${r.text}"`;
        case 'cancel':
            return level >= 3
                ? `• A change to the past was undone${when}; they remember when this was true: "${r.text}"`
                : `• On another worldline${when}, this was true: "${r.text}"`;
        case 'leap':
            return level >= 3
                ? `• ${r.leaper || 'Someone'} leapt back in time${when}; they remember the future that was erased:\n${r.text}`
                : `• A future that never happened${when}:\n${r.text}`;
        default:
            return `• The worldline shifted${when}${r.text ? `: ${r.text}` : ''}.`;
    }
}

/**
 * The note for the speaking character, if they sense anything.
 * @param {{ key?: string, name?: string } | null} [speaker]
 * @param {{ roll?: () => number }} [opts] roll = random source (tests)
 */
export function buildReadingSteinerPrompt(speaker = null, opts = {}) {
    if (!steinerOn()) {
        return '';
    }
    const cast = listSteinerCast();
    const ctx = getContext();
    const who = (speaker?.key && cast.find((c) => c.key === speaker.key))
        || (!ctx.groupId ? cast.find((c) => c.isActive) || (cast.length === 1 ? cast[0] : null) : null);
    if (!who) {
        return '';
    }
    const items = residuesFor(who.key);
    if (!items.length) {
        return '';
    }
    const level = Math.max(...items.map((i) => i.level));
    const roll = opts.roll || Math.random;
    if (level === 1) {
        const chance = Math.max(0, Math.min(100, Number(getSettings().dejaVuChance ?? 25))) / 100;
        if (roll() >= chance) {
            return '';
        }
    }
    const name = who.name;
    const persona = getPersonaName();
    const lines = items.slice(-(level >= 3 ? 8 : 3)).map((i) => residueLine(i.residue, i.level));
    const head = {
        1: [
            `${name} may feel a faint déjà vu in this reply: a passing sense that something should be different, or that this moment has happened before.`,
            'Never a clear memory and never details: at most a line or two of unease or odd familiarity, and only if something in the scene echoes it. They do not know why.',
            'It comes from another worldline they cannot remember:',
        ],
        2: [
            `${name} sometimes catches fragments of memories from other worldlines: brief, vivid flashes they cannot place (a scene, a feeling, a word someone never said on this worldline).`,
            'They surface only when something in the scene echoes them, often at emotional moments, and can be dismissed as a dream or a headache. They do not understand what they are.',
            'The fragments come from:',
        ],
        3: [
            `${name} has a strong Reading Steiner: like ${persona}, they keep their memories when the worldline shifts.`,
            `They remember what is listed below, even though nobody else (apart from ${persona}) does. They may be shaken by it, act on it, hide it, or tell someone, in character.`,
        ],
    }[level];
    return [
        `[Phone Trigger — Reading Steiner: ${name}]`,
        ...head,
        ...lines,
        'Do not narrate reading a system note. Do not name "Reading Steiner" unless the story already has.',
    ].join('\n');
}

/** @param {{ key?: string, name?: string } | null} [speaker] */
export function updateReadingSteinerPrompt(speaker = null) {
    let value = '';
    try {
        value = buildReadingSteinerPrompt(speaker);
    } catch (err) {
        console.debug('[Phone Trigger] Reading Steiner prompt failed', err);
    }
    const depth = Number.isFinite(Number(getSettings().timeleapPromptDepth)) ? Math.max(0, Math.floor(Number(getSettings().timeleapPromptDepth))) : 2;
    setPrompt(STEINER_PROMPT_KEY, value, depth);
}

/**
 * The worldline note's line on who remembers (lib/dmail.js).
 * @param {string} persona
 */
export function worldlineMemoryLine(persona) {
    const sensing = steinerOn() ? listSteinerCast().filter((c) => getSteinerLevel(c.key) > 0) : [];
    if (!sensing.length) {
        return `Only ${persona} remembers the worldline from before these changes (Reading Steiner). Nobody else does — not even whoever sent a D-Mail remembers sending it or what it said — though a strong enough push can stir faint memories of other worldlines.`;
    }
    return `${persona} remembers the worldline from before these changes (Reading Steiner). Some others may sense traces of earlier worldlines; that is noted separately when they speak. Everyone else remembers nothing — not even whoever sent a D-Mail remembers sending it or what it said.`;
}

// —— UI ——

/**
 * Level chips for the cast: tap to cycle none → déjà vu → flashes → full.
 * @param {HTMLElement | null} host
 */
export function renderSteinerPanel(host) {
    if (!host) {
        return;
    }
    host.dataset.ptSteiner = '1';
    const cast = listSteinerCast();
    const on = steinerOn();
    host.innerHTML = `
        <div class="pp-rs">
            ${!on ? '<div class="pp-rs-empty">Reading Steiner for characters is switched off (Menu → Time Leap).</div>' : ''}
            ${cast.length ? cast.map((c) => {
        const lv = getSteinerLevel(c.key);
        const own = hasOwnLevel(c.key);
        return `
                <div class="pp-rs-row">
                    <span class="pp-rs-name">${esc(c.name)}</span>
                    <span class="pp-rs-levels" role="radiogroup" aria-label="${esc(c.name)}: Reading Steiner">
                        ${STEINER_LEVELS.map((l) => `<button type="button" class="pp-rs-lv pp-rs-lv${l.level} ${lv === l.level ? 'pp-on' : ''}" data-rs-key="${esc(c.key)}" data-rs-level="${l.level}" role="radio" aria-checked="${lv === l.level}">${esc(l.name)}</button>`).join('')}
                    </span>
                    ${own ? `<button type="button" class="pp-rs-reset" data-rs-reset="${esc(c.key)}" title="Back to the default for everyone">default</button>` : ''}
                </div>`;
    }).join('') : '<div class="pp-rs-empty">No characters in this chat.</div>'}
        </div>`;
    host.querySelectorAll('[data-rs-key]').forEach((el) => {
        el.addEventListener('click', () => {
            void setSteinerLevel(el.getAttribute('data-rs-key') || '', Number(el.getAttribute('data-rs-level')));
        });
    });
    host.querySelectorAll('[data-rs-reset]').forEach((el) => {
        el.addEventListener('click', () => void setSteinerLevel(el.getAttribute('data-rs-reset') || '', null));
    });
}

function renderSteinerPanels() {
    document.querySelectorAll('[data-pt-steiner]').forEach((el) => renderSteinerPanel(/** @type {HTMLElement} */ (el)));
}

document.addEventListener('pt:steiner', () => renderSteinerPanels());

/** Bind the Time Leap category's Reading Steiner settings. */
export function initReadingSteinerUi() {
    // Registered here, not at import: worldline.js and this module import each other.
    onWorldlineLogged(captureResidue);
    const after = () => {
        renderSteinerPanels();
        refreshSteinerPrompts();
    };
    bindToggle('#pp_rs_enabled', 'readingSteinerEnabled', after);
    const def = /** @type {HTMLSelectElement | null} */ (document.getElementById('pp_rs_default'));
    if (def) {
        def.value = String(defaultLevel());
        def.addEventListener('change', () => {
            getSettings().readingSteinerDefault = clampLevel(def.value);
            saveSettings();
            after();
        });
    }
    bindNumber('#pp_rs_fade', 'readingSteinerFadeShifts', { min: 1, max: 20, fallback: 3 }, after);
    bindNumber('#pp_rs_dejavu', 'dejaVuChance', { min: 0, max: 100, fallback: 25 }, after);
    document.getElementById('pp_rs_clear')?.addEventListener('click', () => void clearResidues());
    renderSteinerPanel(document.getElementById('pp_rs_panel'));
    document.addEventListener('pt:menu-category', () => renderSteinerPanels());
}

/** Chat changed: panels show this chat's levels. */
export function refreshSteinerPanels() {
    renderSteinerPanels();
}

/**
 * /steiner — list levels, or set one: `/steiner Kurisu full`.
 * @param {string} text
 */
export async function steinerCommand(text) {
    const raw = String(text || '').trim();
    const cast = listSteinerCast();
    if (!raw) {
        if (!cast.length) {
            return 'No characters in this chat.';
        }
        return cast.map((c) => `${c.name}: ${STEINER_LEVELS[getSteinerLevel(c.key)].name}${hasOwnLevel(c.key) ? '' : ' (default)'}`).join('\n');
    }
    const named = resolveSteinerCharacter(raw);
    if (named) {
        return `${named.name}: Reading Steiner ${STEINER_LEVELS[getSteinerLevel(named.key)].name}${hasOwnLevel(named.key) ? '' : ' (default)'}`;
    }
    const parts = raw.split(/\s+/);
    const levelWord = parts.length > 1 && /^(deja|déjà)$/i.test(parts[parts.length - 2]) ? parts.splice(-2).join(' ') : parts.pop();
    const level = parseSteinerLevel(levelWord || '');
    const who = resolveSteinerCharacter(parts.join(' '));
    if (level == null || !who) {
        return 'Usage: /steiner [name none|deja vu|flashes|full]';
    }
    await setSteinerLevel(who.key, level);
    return `${who.name}: Reading Steiner ${STEINER_LEVELS[level].name}`;
}
