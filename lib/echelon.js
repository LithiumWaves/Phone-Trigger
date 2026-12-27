/**
 * SERN / ECHELON (optional, off by default).
 *
 * D-Mails travel as ordinary text mail, so ECHELON can intercept them, and SERN keeps what it
 * catches. Each D-Mail sent (from any phone, or as a D-RINE) may be intercepted. The more
 * intercepts SERN still holds, the more it notices: a narrator-only note tells the AI, by
 * stages, that SERN has logged anomalous mails, is investigating, and finally is acting.
 *
 * A hacker (you or anyone in the chat) can delete an intercept from SERN's database in the
 * SERN DB app, if the lab has a way to read its legacy format (per chat: an IBN 5100 or
 * the like). Deleting one can shift the worldline through the map's ⚡ Shift.
 *
 * An undone D-Mail was never sent, so its intercept is gone too (worked out when read).
 *
 * As in canon, the first D-Mail is always caught, and SERN's knowing it drags the worldline into
 * the alpha attractor field (lib/email.js). Hold enough, and SERN sends its Rounders (lib/rounders.js).
 */
import { getSettings } from './settings.js';
import { getMailStore, persistMailStore, getPersonaName, listMailContacts } from './store.js';
import { isPhoneWaveContact, getDmails, notByDmail, onDmailRecorded, isDrine } from './dmail.js';
import { getAllFacts } from './worldline.js';
import { logStory, storyStamp } from './storyClock.js';
import { setPrompt, emit, bindToggle, bindNumber } from './ui.js';
import { bindEchelon, checkRaid, buildRaidPrompt, sleeperLine, renderRounderPanel, renderRounderPanels, raidPhase, raidThreshold } from './rounders.js';

export const SERN_PROMPT_KEY = 'phone_trigger_sern';

/** Live intercepts needed for each awareness stage. */
export const AWARENESS_STEPS = [1, 3, 6];

/**
 * @typedef {{
 *   id: string,
 *   dmailId: string,
 *   at: number,
 *   storyTime?: string,
 *   subject: string,
 *   text: string,
 *   sender: string,
 *   deleted?: boolean,
 *   deletedBy?: string,
 *   deletedAt?: number,
 * }} Intercept
 */

export function echelonOn() {
    const s = getSettings();
    return s.enabled !== false && s.echelonEnabled === true && s.timeTravelEnabled !== false;
}

function meta() {
    const m = getMailStore();
    if (!m.echelon || typeof m.echelon !== 'object') {
        m.echelon = { intercepts: [], ibn: false };
    }
    if (!Array.isArray(m.echelon.intercepts)) {
        m.echelon.intercepts = [];
    }
    return /** @type {{ intercepts: Intercept[], ibn: boolean }} */ (m.echelon);
}

function uid() {
    return `ech_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

/**
 * Whether an intercept's D-Mail still exists on this worldline: its record is kept and it
 * wasn't undone by a later D-Mail. Pure (tests).
 * @param {Intercept} it
 * @param {{ id: string }[]} dmails
 * @param {{ dmailId?: string, cancelled?: boolean }[]} facts
 */
export function stillSent(it, dmails, facts) {
    if (!dmails.some((d) => d.id === it.dmailId)) {
        return false;
    }
    const fact = facts.find((f) => f.dmailId === it.dmailId);
    return !fact?.cancelled;
}

/** Intercepts on this worldline (deleted ones included, marked), oldest first. */
export function listIntercepts() {
    const dmails = getDmails();
    const facts = getAllFacts();
    return meta().intercepts.filter((it) => stillSent(it, dmails, facts));
}

/** What SERN still holds. */
export function liveIntercepts() {
    return listIntercepts().filter((it) => !it.deleted);
}

/** 0 nothing, 1 logged, 2 investigating, 3 acting. @param {number} [n] live intercepts */
export function awarenessStage(n = liveIntercepts().length) {
    return AWARENESS_STEPS.filter((step) => n >= step).length;
}

export const STAGE_NAMES = ['clear', 'logged', 'investigating', 'acting'];

/** The lab can read SERN's legacy database (this chat). */
export function hasDecoder() {
    return Boolean(meta().ibn);
}

export async function setDecoder(on) {
    meta().ibn = Boolean(on);
    await persistMailStore();
    emit('echelon');
}

/**
 * No D-Mail has shifted this chat's worldline yet: the next one is "the first D-Mail".
 * (Shifts from other causes don't count.)
 */
export function noDmailShiftYet() {
    const m = getMailStore();
    const log = Array.isArray(m.worldlineLog) ? m.worldlineLog : [];
    // D-RINEs slip past ECHELON: the first D-Mail it catches is still to come.
    if (log.some((e) => e && e.type === 'dmail' && !notByDmail(e) && !isDrine(e) && e.from && e.to && e.from !== e.to)) {
        return false;
    }
    return !getAllFacts().some((f) => f && f.dmailId && !notByDmail(f) && !isDrine(f));
}

/** SERN tab: away from alpha, D-Mails land in alpha unless they reach a new field. */
export function alphaPullOn() {
    return echelonOn() && getSettings().echelonAlphaPull === true;
}

/** With ECHELON on, the first D-Mail is caught and lands the worldline in the alpha field. */
export function firstDmailLandsInAlpha() {
    return echelonOn() && noDmailShiftYet();
}

/**
 * A D-Mail was sent: maybe ECHELON caught it (the first one always is).
 * @param {{ id: string, subject?: string, body?: string, sender?: string, cause?: string }} entry
 * @param {() => number} [roll]
 * @returns {Intercept | null}
 */
export function noteDmailSent(entry, roll = Math.random) {
    if (!echelonOn() || !entry?.id || notByDmail(entry) || isDrine(entry)) {
        return null; // D-RINEs go through RINE, which ECHELON doesn't watch
    }
    const chance = Math.max(0, Math.min(100, Number(getSettings().echelonInterceptChance ?? 100))) / 100;
    const first = noDmailShiftYet() && !meta().intercepts.some((it) => it.first);
    if (!first && roll() >= chance) {
        return null;
    }
    const m = meta();
    if (m.intercepts.some((it) => it.dmailId === entry.id)) {
        return null;
    }
    /** @type {Intercept} */
    const it = {
        id: uid(),
        dmailId: entry.id,
        at: Date.now(),
        storyTime: storyStamp(),
        subject: String(entry.subject || '').slice(0, 80),
        text: String(entry.body || '').slice(0, 300),
        sender: String(entry.sender || getPersonaName()).slice(0, 60),
        ...(first ? { first: true } : {}),
    };
    m.intercepts.push(it);
    if (m.intercepts.length > 200) {
        m.intercepts.splice(0, m.intercepts.length - 200);
    }
    // The caller (recordDmail) saves the store right after.
    emit('echelon');
    updateSernPrompt();
    return it;
}

/**
 * Delete an intercept from SERN's database.
 * @param {string} id
 * @param {string} hacker who did it
 * @returns {Promise<{ ok: true, intercept: Intercept } | { ok: false, reason: string }>}
 */
export async function deleteIntercept(id, hacker) {
    if (!hasDecoder()) {
        return { ok: false, reason: 'The record is in a legacy format nobody here can read.' };
    }
    const it = meta().intercepts.find((x) => x.id === id);
    if (!it || it.deleted) {
        return { ok: false, reason: 'No such record.' };
    }
    it.deleted = true;
    it.deletedBy = String(hacker || getPersonaName()).slice(0, 60);
    it.deletedAt = Date.now();
    logStory('sern', `${it.deletedBy} deleted a D-Mail ("${it.subject || it.text.slice(0, 30)}") from SERN's database`, it.id);
    await persistMailStore();
    emit('echelon');
    updateSernPrompt();
    return { ok: true, intercept: it };
}

/** Put a deleted record back (undo). @param {string} id */
export async function restoreIntercept(id) {
    const it = meta().intercepts.find((x) => x.id === id);
    if (!it?.deleted) {
        return;
    }
    delete it.deleted;
    delete it.deletedBy;
    delete it.deletedAt;
    await persistMailStore();
    emit('echelon');
    updateSernPrompt();
}

/** Who can hack: you and the chat's cast. */
export function listHackers() {
    return [
        { key: '__user', name: getPersonaName() },
        ...listMailContacts().filter((c) => c && !isPhoneWaveContact(c.key)).map((c) => ({ key: c.key, name: c.name })),
    ];
}

// —— Prompt ——

export function buildSernPrompt() {
    if (!echelonOn()) {
        return '';
    }
    const raid = buildRaidPrompt();
    const notes = buildAwarenessNote();
    if (!raid && !notes) {
        return '';
    }
    return [
        '[Phone Trigger — SERN]',
        notes,
        raid,
        'This is narrator knowledge. Characters only know if the story has shown them; let it surface as signs, not explanations.',
    ].filter(Boolean).join('\n');
}

/** How far SERN's attention has gone ('' when it hasn't noticed, or the notes are off). */
function buildAwarenessNote() {
    const s = getSettings();
    if (s.echelonAwarenessNotes === false) {
        return '';
    }
    const live = liveIntercepts();
    const stage = awarenessStage(live.length);
    if (!stage) {
        return '';
    }
    const persona = getPersonaName();
    const n = live.length;
    const what = {
        1: `ECHELON has intercepted ${n} D-Mail${n === 1 ? '' : 's'} and SERN's database holds ${n === 1 ? 'it' : 'them'}, flagged as anomalous (messages that arrived before they were sent). Nobody at SERN has acted on ${n === 1 ? 'it' : 'them'} yet.`,
        2: `SERN has noticed: its researchers are investigating the ${n} anomalous mails in its database and tracing where they came from. People around ${persona} may notice small signs: someone asking odd questions, a car that's always there, a phone line that clicks.`,
        3: `SERN is acting: it has traced the ${n} anomalous mails in its database to their source and is moving against whoever is sending them (surveillance, agents, pressure on people close to them). This can intrude on the story when it fits.`,
    }[stage];
    const sleepers = stage >= 2 && raidPhase() === 'none' ? sleeperLine() : '';
    return [what, sleepers].filter(Boolean).join('\n');
}

export function updateSernPrompt() {
    let value = '';
    try {
        checkRaid();
        value = buildSernPrompt();
    } catch (err) {
        console.debug('[Phone Trigger] SERN prompt failed', err);
    }
    setPrompt(SERN_PROMPT_KEY, value, 3);
}

/** A line for @channel when its threads follow the story. */
export function sernRumorLine() {
    if (!echelonOn() || awarenessStage() < 2) {
        return '';
    }
    return 'Some posters trade rumors that SERN is reading people\'s mail and quietly chasing something in Akihabara.';
}

// —— Settings ——

function syncDecoderBox() {
    const box = /** @type {HTMLInputElement | null} */ (document.getElementById('pp_echelon_ibn'));
    if (box) {
        box.checked = hasDecoder();
    }
    const count = document.getElementById('pp_echelon_count');
    if (count) {
        const live = liveIntercepts().length;
        const phase = raidPhase();
        count.textContent = echelonOn()
            ? `${live} held · ${STAGE_NAMES[awarenessStage(live)]}${phase !== 'none' ? ` · raid ${phase}` : ` · Rounders at ${raidThreshold()}`}`
            : 'off';
    }
}

/** Bind Menu → SERN. */
export function initEchelonUi() {
    // Registered here, not at import: dmail.js and this module import each other.
    bindEchelon({ echelonOn, liveIntercepts });
    onDmailRecorded((entry) => {
        noteDmailSent(entry);
    });
    const after = () => {
        updateSernPrompt();
        syncDecoderBox();
        emit('echelon');
    };
    bindToggle('#pp_echelon_enabled', 'echelonEnabled', after);
    bindNumber('#pp_echelon_chance', 'echelonInterceptChance', { min: 0, max: 100, fallback: 100 }, after);
    bindToggle('#pp_echelon_notes', 'echelonAwarenessNotes', after);
    bindToggle('#pp_echelon_shift', 'echelonDeleteShifts');
    bindToggle('#pp_echelon_alpha', 'echelonAlphaPull');
    bindToggle('#pp_raid_enabled', 'sernRaidEnabled', after);
    bindNumber('#pp_raid_at', 'sernRaidAt', { min: 1, max: 50, fallback: 8 }, after);
    bindNumber('#pp_raid_warn', 'sernRaidWarnReplies', { min: 0, max: 10, fallback: 2 }, after);
    bindNumber('#pp_raid_len', 'sernRaidReplies', { min: 1, max: 20, fallback: 4 }, after);
    bindToggle('#pp_raid_convergence', 'sernRaidConvergence');
    renderRounderPanel(document.getElementById('pp_rounders_panel'));
    document.addEventListener('pt:rounders', () => updateSernPrompt());
    document.getElementById('pp_echelon_ibn')?.addEventListener('change', (e) => {
        void setDecoder(/** @type {HTMLInputElement} */ (e.currentTarget).checked).then(syncDecoderBox);
    });
    document.getElementById('pp_echelon_open')?.addEventListener('click', () => {
        void import('./phone.js').then((m) => m.openPhoneApp('sern'));
    });
    document.addEventListener('pt:echelon', syncDecoderBox);
    document.addEventListener('pt:worldline', () => updateSernPrompt()); // undone D-Mails leave SERN's records
    document.addEventListener('pt:menu-category', () => {
        syncDecoderBox();
        renderRounderPanels();
    });
    syncDecoderBox();
}

/** Chat changed. */
export function refreshEchelon() {
    updateSernPrompt();
    syncDecoderBox();
    renderRounderPanels();
}

