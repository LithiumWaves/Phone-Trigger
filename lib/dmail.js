import { stGenerateRaw } from './stApi.js';
import {
    EXTENSION_FOLDER,
    LEGACY_EXTENSION_FOLDER,
    WORLDLINE_CARD_START,
    WORLDLINE_CARD_END,
    WORLDLINE_LOREBOOK_NAME,
    WORLDLINE_LOREBOOK_COMMENT,
    META_KEY,
    LEGACY_META_KEY,
} from './constants.js';
import { runVertigo } from './vertigoFx.js';
import { getContext, getSettings, saveSettings, reduceFlashing, timeTravelOn } from './settings.js';
import { playDmailFxAudio } from './audio.js';
import { DIVMETER_DURATION, formatDivergence, runDivergenceScene } from './divmeter.js';
import { logStory, storyStamp, formatAgo, formatStoryLong, storyNowText, fromLocalInput } from './storyClock.js';
import { worldlinePromptExtras, logWorldline, activeFactsForPrompt, forgetFactInLog, forgetAllShiftsInLog, bandOf } from './worldline.js';
import { writeCharacterDescription } from './cardHistory.js';
import { worldlineMemoryLine } from './readingSteiner.js';
import { restoreChatRewrites } from './chatRewrite.js';

/** Exact display name — non-negotiable. */
export const PHONEWAVE_NAME = 'PhoneWave (name subject to change)';
export const PHONEWAVE_KEY = 'phonewave-nstc';

export const WORLDLINE_PROMPT_KEY = 'phone_trigger_worldline';

/**
 * @returns {{ spectacle: boolean, worldline: boolean, propose: boolean, apply: boolean }}
 */
/**
 * What shifted the worldline. Records without a cause were D-Mails (everything before this
 * existed, and every D-Mail since).
 * @typedef {{ kind: 'dmail' } | { kind: 'other', note?: string }} ShiftCause
 */

/**
 * Normalise a cause from a form or a message.
 * @param {any} cause
 * @returns {ShiftCause}
 */
export function shiftCause(cause) {
    if (cause?.kind === 'other') {
        const note = String(cause.note || '').replace(/\s+/g, ' ').trim().slice(0, 200);
        return note ? { kind: 'other', note } : { kind: 'other' };
    }
    return { kind: 'dmail' };
}

/**
 * The cause fields stored on a D-Mail entry, fact or log event (nothing for a D-Mail).
 * @param {ShiftCause | undefined} cause
 */
export function causeFields(cause) {
    return cause?.kind === 'other' ? { cause: 'other', causeNote: cause.note || undefined } : {};
}

/**
 * Whether a stored record (D-Mail entry, fact, log event) came from something other than a D-Mail.
 * @param {{ cause?: string } | null | undefined} rec
 */
export function notByDmail(rec) {
    return rec?.cause === 'other';
}

/**
 * Whether a stored record (D-Mail entry, fact, log event) is a D-RINE: sent through RINE,
 * which ECHELON doesn't watch. Older D-RINEs are known by their id.
 * @param {{ via?: string, id?: string, dmailId?: string } | null | undefined} rec
 */
export function isDrine(rec) {
    return rec?.via === 'drine' || /^drine/.test(String(rec?.dmailId || rec?.id || ''));
}

/**
 * Plain words for a stored record's cause ('' for a D-Mail).
 * @param {{ cause?: string, causeNote?: string } | null | undefined} rec
 */
export function causeWords(rec) {
    return notByDmail(rec) ? (String(rec?.causeNote || '').trim() || 'unknown cause') : '';
}

/**
 * The first lines of a prompt about a change to the past, for its cause.
 * @param {ShiftCause | undefined} cause
 */
function causeIntro(cause) {
    if (cause?.kind !== 'other') {
        return '';
    }
    return cause.note
        ? `The worldline is shifting — not because of a D-Mail, but because of: ${cause.note}.`
        : 'The worldline is shifting — not because of a D-Mail; the cause is unknown.';
}

/** @typedef {'spectacle'|'soft'|'hard'} DmailMode */
export const DMAIL_MODES = /** @type {const} */ (['spectacle', 'soft', 'hard']);

/**
 * What a D-Mail does — one choice:
 * - spectacle: the cutscene plays; nothing in the story changes.
 * - soft: the past changes, and you approve each step (the change and its reading, the
 *   lorebook, the character card).
 * - hard: the past changes and everything is written straight away, without asking.
 * Settings from before the choice existed (separate Spectacle / Worldline / Propose / Apply
 * switches) become Spectacle when nothing but the cutscene was on, otherwise soft.
 * @returns {DmailMode}
 */
export function getDmailMode() {
    const s = getSettings();
    if (DMAIL_MODES.includes(s.dmailMode)) {
        return s.dmailMode;
    }
    s.dmailMode = (s.dmailWorldline === false && s.dmailPropose !== true && s.dmailApply !== true) ? 'spectacle' : 'soft';
    // The worldline always reaches the AI now: Spectacle simply makes no new facts.
    s.dmailWorldline = true;
    s.injectWorldline = true;
    saveSettings();
    return s.dmailMode;
}

/** @param {DmailMode} mode */
export function setDmailMode(mode) {
    const s = getSettings();
    s.dmailMode = DMAIL_MODES.includes(mode) ? mode : 'soft';
    saveSettings();
}

/**
 * The mode as the flags the D-Mail pipeline reads.
 * spectacle = the cutscene (always); worldline/apply = the past changes; propose = ask first
 * (soft); auto = write the lorebook and card without asking (hard).
 */
export function getDmailTiers(mode = getDmailMode()) {
    const changes = mode !== 'spectacle';
    return {
        spectacle: true,
        worldline: changes,
        propose: mode === 'soft',
        apply: changes,
        auto: mode === 'hard',
    };
}

/** The lorebook is kept in step with the facts (a change mode with the lorebook ticked). */
function lorebookFollows() {
    return getDmailMode() !== 'spectacle' && getSettings().dmailApplyLorebook !== false;
}

/**
 * @returns {import('./store.js').MailContact}
 */
export function getPhoneWaveContact() {
    return {
        key: PHONEWAVE_KEY,
        name: PHONEWAVE_NAME,
        isActive: false,
        description: 'Special transmission channel. Mail sent here becomes a D-Mail.',
        personality: '',
        scenario: '',
    };
}

/**
 * @param {string} [keyOrName]
 */
export function isPhoneWaveContact(keyOrName) {
    const s = String(keyOrName || '').trim();
    if (!s) {
        return false;
    }
    if (s === PHONEWAVE_KEY || s === PHONEWAVE_NAME) {
        return true;
    }
    return s.toLowerCase() === PHONEWAVE_NAME.toLowerCase();
}

function getMeta() {
    const { chatMetadata } = getContext();
    if (!chatMetadata[META_KEY] && chatMetadata[LEGACY_META_KEY]) {
        chatMetadata[META_KEY] = chatMetadata[LEGACY_META_KEY];
    }
    if (!chatMetadata[META_KEY]) {
        chatMetadata[META_KEY] = { emails: [], memorySelections: {}, dmails: [], worldlineFacts: [], version: 3 };
    }
    if (!Array.isArray(chatMetadata[META_KEY].dmails)) {
        chatMetadata[META_KEY].dmails = [];
    }
    if (!Array.isArray(chatMetadata[META_KEY].worldlineFacts)) {
        chatMetadata[META_KEY].worldlineFacts = [];
    }
    return chatMetadata[META_KEY];
}

async function persist() {
    const { saveMetadata } = getContext();
    if (typeof saveMetadata === 'function') {
        await saveMetadata();
    }
}

/** @type {((entry: any) => void)[]} */
const recordedListeners = [];

/**
 * Run for every D-Mail archived (before it is saved). @param {(entry: any) => void} fn
 */
export function onDmailRecorded(fn) {
    recordedListeners.push(fn);
}

/**
 * Archive a sent D-Mail. Worldline facts are opt-in via `recordWorldline`
 * (Spectacle-only must not create facts).
 * @param {{ subject: string, body: string, id?: string }} mail
 * @param {string} [fact]
 * @param {{ recordWorldline?: boolean, sender?: string, divergenceFrom?: string, divergenceTo?: string, cause?: ShiftCause, via?: 'drine' }} [opts]
 *   cause = what shifted the worldline (a D-Mail unless told otherwise): kept on the entry and fact
 */
export async function recordDmail(mail, fact, opts = {}) {
    const meta = getMeta();
    const factText = String(fact || '').trim();
    const entry = {
        id: mail.id || `dmail_${Date.now().toString(36)}`,
        subject: String(mail.subject || '').trim() || '(no subject)',
        body: String(mail.body || '').trim(),
        fact: factText,
        sender: String(opts.sender || '').trim(),
        timestamp: Date.now(),
        ...causeFields(opts.cause),
        ...(opts.via === 'drine' ? { via: 'drine' } : {}),
        ...(opts.arrivesAt ? { arrivesAt: String(opts.arrivesAt) } : {}),
    };
    meta.dmails.unshift(entry);
    for (const fn of recordedListeners) {
        try {
            fn(entry);
        } catch (err) {
            console.warn('[Phone Trigger] D-Mail listener failed', err);
        }
    }
    if (notByDmail(entry)) {
        logStory('shift', `Worldline shift (${causeWords(entry)}): ${entry.body.slice(0, 40)}`, entry.id);
    } else {
        logStory('dmail', `${entry.sender || 'D-Mail'} → past: ${entry.body.slice(0, 40)}`, entry.id);
    }
    if (opts.recordWorldline && factText) {
        meta.worldlineFacts.unshift({
            id: `wl_${entry.id}`,
            text: factText,
            dmailId: entry.id,
            timestamp: entry.timestamp,
            sender: entry.sender || undefined,
            divergenceFrom: opts.divergenceFrom || undefined,
            divergenceTo: opts.divergenceTo || undefined,
            storyTime: storyStamp(),
            arrivesAt: entry.arrivesAt,
            ...causeFields(opts.cause),
        });
    }
    await persist();
    return entry;
}

/** Reading for a chat that has sent no D-Mails yet (the clip's opening value). */
export const DEFAULT_DIVERGENCE = '1.130426';

/** Current divergence for this chat, "d.dddddd". */
export function getDivergence() {
    return formatDivergence(getMeta().divergence) || DEFAULT_DIVERGENCE;
}

/**
 * @param {string | number} value
 * @returns {Promise<string | null>} the stored value, or null when unparseable
 */
export async function setDivergence(value) {
    const v = formatDivergence(value);
    if (!v) {
        return null;
    }
    getMeta().divergence = v;
    await persist();
    return v;
}

/**
 * Ask the model where the worldline landed after this D-Mail.
 * Magnitude follows how much reality changed; only drastic changes cross attractor fields.
 * @param {{ subject: string, body: string }} mail
 * @param {string} fact
 * @param {string} [current]
 * @param {ShiftCause} [cause] what shifted it (a D-Mail unless told otherwise)
 * @param {{ field?: 'alpha' | 'omega', why?: string }} [must] the reading must land in this field
 *   (alpha 0.x: the first D-Mail ECHELON catches; omega, negative: too many drastic D-Mails)
 * @returns {Promise<string>}
 */
export async function pickDivergence(mail, fact, current = getDivergence(), cause = undefined, must = {}) {
    const other = cause?.kind === 'other';
    const inOmega = Number(current) < 0;
    const rule = must.field === 'alpha'
        ? [`- ${must.why || 'This shift must'} land in the alpha attractor field: 0.000000–0.999999 (leading digit 0).`]
        : must.field === 'omega'
            ? [`- ${must.why || 'This shift must'} fall into the Omega attractor field: a NEGATIVE reading, -0.000001 to -0.999999 (e.g. -0.275349).`]
            : inOmega
                ? ['- The current reading lies in the Omega attractor field (negative readings). Stay negative (-0.dddddd) unless the change is drastic enough to escape it.']
                : ['- Never choose a negative reading.'];
    const prompt = [
        other ? `You are the divergence meter from Steins;Gate. ${causeIntro(cause)}` : 'You are the divergence meter from Steins;Gate. A D-Mail just changed the past.',
        `Current divergence: ${current}`,
        `What changed: ${String(fact || mail.body || '').trim() || '(unspecified)'}`,
        other ? '' : `D-Mail subject: ${mail.subject}`,
        other ? '' : `D-Mail message: ${mail.body}`,
        '',
        'Choose the new divergence value.',
        '- Format: one digit, a dot, six digits (e.g. 0.571024). Range 0.000000–9.999999 (the Omega field: -0.999999 to -0.000001).',
        '- Scale the shift to the change: a trivial personal change moves only the last three or four digits;',
        '  a meaningful change moves the first decimal places; only a drastic, history-altering change',
        '  crosses into another attractor field (a different leading digit, e.g. 0.x ↔ 1.x).',
        '- It must differ from the current value.',
        ...rule,
        'Output ONLY the number.',
    ].join('\n');

    const ctx = getContext();
    let raw = '';
    try {
        if (typeof ctx.generateRaw === 'function') {
            raw = await stGenerateRaw(prompt);
        }
    } catch (err) {
        console.warn('[Phone Trigger] divergence gen failed', err);
    }
    const match = String(raw || '').match(/-?\d\.\d{6}/);
    const picked = match ? formatDivergence(match[0]) : null;
    const seed = `${mail.subject}|${mail.body}|${fact}`;
    return fitReading(picked, current, must.field, seed);
}

/**
 * Make a picked reading obey the rules: differ from the current one, land in the field it must,
 * and never wander below zero on its own. Pure (tests).
 * @param {string | null} picked
 * @param {string} current
 * @param {'alpha' | 'omega' | undefined} field
 * @param {string} seed
 */
export function fitReading(picked, current, field, seed) {
    const n = picked == null ? NaN : Number(picked);
    if (field === 'alpha') {
        if (picked && n >= 0 && n < 1 && picked !== current) {
            return picked;
        }
        // Already in alpha: a small shift there; otherwise canon's first alpha reading.
        const c = Number(current);
        return c >= 0 && c < 1 ? fallbackDivergence(current, seed) : '0.571024';
    }
    if (field === 'omega') {
        if (picked && n < 0 && picked !== current) {
            return picked;
        }
        return Number(current) < 0 ? fallbackDivergence(current, seed) : omegaReading(seed);
    }
    if (picked && picked !== current) {
        // Only a field rule (or the Omega field itself) makes a reading negative.
        return n < 0 && Number(current) >= 0 ? formatDivergence(-n) || current : picked;
    }
    return fallbackDivergence(current, seed);
}

/** A repeatable Omega reading (-0.1… to -0.9…) for when the model gives nothing usable. @param {string} seed */
export function omegaReading(seed) {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    const unit = (h >>> 0) / 4294967296;
    return formatDivergence(-(0.1 + unit * 0.85)) || '-0.275349';
}

/** Deterministic small shift within the current attractor field. */
function fallbackDivergence(current, seedText) {
    let h = 2166136261;
    for (let i = 0; i < seedText.length; i++) {
        h ^= seedText.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    const unit = (h >>> 0) / 4294967296;
    const base = Number(current) || 0;
    const field = Math.floor(base);
    const delta = (0.0005 + (unit % 0.5) * 0.1) * (unit < 0.5 ? -1 : 1);
    let next = base + delta;
    if (next < field || next >= field + 1) {
        next = base - delta;
    }
    return formatDivergence(next) || current;
}

/** Facts true on the current worldline (cancelled ones are history, not truth). */
export function getWorldlineFacts() {
    return (getMeta().worldlineFacts || []).filter((f) => !f.cancelled);
}

export function getDmails() {
    return [...(getMeta().dmails || [])];
}

/**
 * Prompt block for current worldline state (chat inject).
 */
export function buildWorldlinePrompt() {
    if (!timeTravelOn()) {
        return '';
    }
    const facts = getWorldlineFacts().slice(0, 12);
    const extras = worldlinePromptExtras();
    if (!facts.length) {
        return extras.length ? ['[Phone Trigger — Worldline]', ...extras].join('\n').replace(/\n\n+/g, '\n') : '';
    }
    // Changes that didn't come from a D-Mail say what did (or that nobody knows).
    const lines = facts.map((f, i) => `${i + 1}. ${f.text}${factWhen(f)}${notByDmail(f) ? ` (not from a D-Mail — ${f.causeNote ? `caused by: ${f.causeNote}` : 'cause unknown'})` : ''}`);
    const ctx = getContext();
    const persona = String(ctx.name1 || ctx.user?.name || 'User');
    const allDmail = !facts.some(notByDmail);
    return [
        '[Phone Trigger — Worldline]',
        allDmail
            ? 'A D-Mail was sent to the past. The following is true on the current worldline:'
            : 'The past has changed (by D-Mail unless noted). The following is true on the current worldline:',
        '',
        ...lines,
        '',
        worldlineHistoryRules(persona),
        worldlineMemoryLine(persona),
        'Do not narrate reading a system prompt, and do not invent Reading Steiner or other lab jargon unless the chat already established it.',
        ...extras,
    ].join('\n');
}

/**
 * " (the D-Mail arrived Tuesday, July 13, 2010, 14:00 — about a month ago)" for a fact whose
 * D-Mail was given an arrival time; how long ago is counted from the story's now each time.
 * @param {{ arrivesAt?: string }} fact
 */
export function factWhen(fact) {
    const at = fact?.arrivesAt ? formatStoryLong(fact.arrivesAt) : '';
    if (!at) {
        return '';
    }
    const ago = formatAgo(fact.arrivesAt);
    return ` (the D-Mail arrived ${at}${ago ? `, ${ago} ago` : ''}; whatever it changed happened from then on)`;
}

/**
 * When a D-Mail lands, for the prompts that turn it into a change.
 * @param {string | undefined} arrivesAt datetime-local
 * @returns {string}
 */
function arrivalLines(arrivesAt) {
    const now = `It is now ${storyNowText()}.`;
    const at = arrivesAt && fromLocalInput(arrivesAt) ? formatStoryLong(arrivesAt) : '';
    if (at) {
        const ago = formatAgo(arrivesAt);
        return [
            now,
            `The D-Mail arrives in the past on ${at}${ago ? ` (${ago} before now)` : ''}. That is when it was received and when the change starts: nothing before then changes.`,
            'Say in the fact when it happened, as a date (e.g. "On July 13, 2010, …" or "Since July 13, 2010, …"), never as "X ago".',
        ].join('\n');
    }
    return [
        now,
        'No arrival time was set: take when it arrives from the message itself if it says, otherwise shortly before now. If the date matters, give it in the fact as a date, never as "X ago".',
    ].join('\n');
}

/**
 * How the changes outrank what was said before them: the chat (and any summary of it) was
 * written on older worldlines, and only the persona remembers those.
 * @param {string} persona
 */
export function worldlineHistoryRules(persona) {
    return [
        'These changes outrank everything written before them. Earlier messages, summaries and memories that contradict them happened on an older worldline: on this worldline those events never happened.',
        `If the current scene itself contradicts the latest change (people together who never met, a project that was never started, a place that no longer exists), the world has already shifted around ${persona}: continue from how things stand on the new worldline, with everyone where and who they now are, and let ${persona} find out.`,
        'Characters act only on the new past — who they know, what they did, how close they are — and do not refer to events that were erased.',
    ].join(' ');
}

/**
 * The worldline for prompts outside the chat (calls, mail, RINE): the same facts and rules,
 * and the chat context given with them is from before the changes where it disagrees.
 * Empty when nothing has changed.
 */
export function worldlineBlockForPhone() {
    if (!timeTravelOn() || !getWorldlineFacts().length) {
        return '';
    }
    return [
        buildWorldlinePrompt(),
        'Any story or chat context, call memory or earlier mail given here was written before these changes where it disagrees with them: follow the changes.',
    ].join('\n');
}

export function updateWorldlinePrompt() {
    const ctx = getContext();
    if (typeof ctx.setExtensionPrompt !== 'function') {
        return;
    }
    const settings = getSettings();
    const depth = Number.isFinite(Number(settings.worldlinePromptDepth))
        ? Math.max(0, Math.floor(Number(settings.worldlinePromptDepth)))
        : 2;
    const value = buildWorldlinePrompt();
    try {
        ctx.setExtensionPrompt(WORLDLINE_PROMPT_KEY, value, 1, depth);
    } catch {
        try {
            ctx.setExtensionPrompt(WORLDLINE_PROMPT_KEY, value, ctx.extension_prompt_types?.IN_CHAT ?? 1, depth);
        } catch (err) {
            console.warn('[Phone Trigger] worldline setExtensionPrompt failed', err);
        }
    }
}

export function clearWorldlinePrompt() {
    const ctx = getContext();
    if (typeof ctx.setExtensionPrompt !== 'function') {
        return;
    }
    try {
        ctx.setExtensionPrompt(WORLDLINE_PROMPT_KEY, '', 1, 0);
    } catch {
        try {
            ctx.setExtensionPrompt(WORLDLINE_PROMPT_KEY, '', ctx.extension_prompt_types?.IN_CHAT ?? 1, 0);
        } catch {
            /* ignore */
        }
    }
}

/**
 * Accept a worldline fact: optional soft prompt inject.
 * Hard Apply writers (lorebook / card) are confirm-gated by the phone UI — never auto-written here.
 * @param {string} fact
 * @param {{ worldline?: boolean, apply?: boolean, dmailId?: string, divergenceFrom?: string, divergenceTo?: string }} [opts]
 * @returns {Promise<{
 *   worldline: boolean,
 *   lorebook: boolean,
 *   applied: boolean,
 *   needLoreConfirm: boolean,
 *   needCardConfirm: boolean,
 *   cardPreview: null,
 * }>}
 */
export async function acceptWorldlineFact(fact, opts = {}) {
    const tiers = getDmailTiers();
    const settings = getSettings();
    const doWorldline = opts.worldline ?? tiers.worldline;
    const doApply = opts.apply ?? tiers.apply;
    const text = String(fact || '').trim();
    if (!text) {
        return {
            worldline: false,
            lorebook: false,
            applied: false,
            needLoreConfirm: false,
            needCardConfirm: false,
            cardPreview: null,
        };
    }

    const meta = getMeta();
    // The fact belongs to this D-Mail (the latest one unless told otherwise): update it if it
    // was already recorded, otherwise record it now (Propose records on Continue).
    const dmailId = opts.dmailId || meta.dmails?.[0]?.id || null;
    const linkedDmail = dmailId ? meta.dmails?.find((d) => d.id === dmailId) : null;
    const existing = dmailId ? meta.worldlineFacts.find((f) => f.dmailId === dmailId) : null;
    if (existing) {
        if (existing.text !== text) {
            existing.text = text;
            if (linkedDmail) {
                linkedDmail.fact = text;
            }
            await persist();
        }
    } else {
        meta.worldlineFacts.unshift({
            id: `wl_${dmailId || Date.now().toString(36)}`,
            text,
            dmailId,
            timestamp: Date.now(),
            sender: linkedDmail?.sender || undefined,
            divergenceFrom: opts.divergenceFrom || undefined,
            divergenceTo: opts.divergenceTo || undefined,
            storyTime: storyStamp(),
            arrivesAt: linkedDmail?.arrivesAt,
            ...(notByDmail(linkedDmail) ? { cause: 'other', causeNote: linkedDmail.causeNote || undefined } : {}),
        });
        if (linkedDmail) {
            linkedDmail.fact = text;
        }
        await persist();
    }

    if (doWorldline) {
        updateWorldlinePrompt();
    }

    const needLoreConfirm = Boolean(doApply && settings.dmailApplyLorebook !== false);
    const needCardConfirm = Boolean(doApply && settings.dmailApplyCard !== false);

    return {
        worldline: doWorldline,
        lorebook: false,
        applied: false,
        needLoreConfirm,
        needCardConfirm,
        cardPreview: null,
    };
}

/**
 * Strong Apply helper — lorebook write only when explicitly requested.
 * @param {string} [_fact]
 * @returns {Promise<boolean>}
 */
export async function applyWorldlineStrong(_fact) {
    const loreOk = await applyWorldlineToLorebook();
    updateWorldlinePrompt();
    return loreOk;
}

function stripWorldlineCardBlock(desc) {
    const raw = String(desc || '');
    const re = new RegExp(
        `\\n*${escapeRegExp(WORLDLINE_CARD_START)}[\\s\\S]*?${escapeRegExp(WORLDLINE_CARD_END)}\\n*`,
        'g',
    );
    return raw.replace(re, '\n').trimEnd();
}

function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildWorldlineLoreContent() {
    const facts = getWorldlineFacts().slice(0, 12);
    if (!facts.length) {
        return '';
    }
    const lines = facts.map((f, i) => `${i + 1}. ${f.text}`);
    return [
        facts.some(notByDmail) ? 'Worldline state (changes to the past). Treat as true for this chat.' : 'Worldline state (from D-Mail). Treat as true for this chat.',
        'Do not narrate reading a lorebook. Characters simply live where these hold.',
        '',
        ...lines,
    ].join('\n');
}

/**
 * Active character description with any legacy worldline block removed.
 * @returns {{ characterName: string, index: number, base: string } | null}
 */
export function getActiveCharacterDescriptionBase() {
    const ctx = getContext();
    const characters = ctx.characters || [];
    const index = Number(ctx.characterId);
    if (!Number.isInteger(index) || index < 0 || !characters[index]) {
        return null;
    }
    const ch = characters[index];
    const base = stripWorldlineCardBlock(ch.description || ch.data?.description || '');
    return {
        characterName: String(ch.name || ch.data?.name || 'Character'),
        index,
        base,
    };
}

/**
 * LLM-smooth rewrite: weave worldline facts into the existing card prose in-place
 * (e.g. change hair color where it is already described — no appended block).
 * @param {{ fact?: string }} [opts]
 * @returns {Promise<{ characterName: string, base: string, next: string, index: number } | null>}
 */
export async function rewriteCharacterCardForWorldline(opts = {}) {
    const info = getActiveCharacterDescriptionBase();
    if (!info) {
        return null;
    }
    const facts = getWorldlineFacts().slice(0, 12);
    const focus = String(opts.fact || facts[0]?.text || '').trim();
    const factLines = facts.length
        ? facts.map((f, i) => `${i + 1}. ${f.text}`).join('\n')
        : focus;

    if (!factLines) {
        return { ...info, next: info.base };
    }

    const prompt = [
        'You edit a SillyTavern character card description to match a new worldline.',
        'Rewrite the description so the facts below are true — smoothly, in place.',
        'Examples: if hair color changes, edit the existing hair sentence; do not append a "Worldline" section.',
        'Keep the author\'s voice, length, and unrelated details. Do not add meta commentary.',
        'Do not wrap the output in markdown fences or quotes.',
        'Output ONLY the full updated description text.',
        '',
        `Character: ${info.characterName}`,
        '',
        'Worldline facts to integrate:',
        factLines,
        '',
        'Current description:',
        info.base || '(empty description — write a short natural description that includes the facts)',
    ].join('\n');

    const ctx = getContext();
    let next = '';
    try {
        if (typeof ctx.generateRaw === 'function') {
            next = String(await stGenerateRaw(prompt) || '').trim();
        }
    } catch (err) {
        console.warn('[Phone Trigger] smooth card rewrite failed', err);
    }

    next = next
        .replace(/^```[a-z]*\n?/i, '')
        .replace(/\n?```$/i, '')
        .replace(/^["']|["']$/g, '')
        .trim();

    if (!next) {
        // Deterministic fallback: light inline note only if rewrite unavailable
        next = info.base
            ? `${info.base}\n\n(${focus || factLines})`
            : String(focus || factLines);
    }

    // Never reintroduce legacy block markers
    next = stripWorldlineCardBlock(next);
    return { ...info, next };
}

/**
 * @deprecated Prefer rewriteCharacterCardForWorldline — kept for callers expecting a sync preview.
 * @returns {{ characterName: string, block: string, next: string, base: string } | null}
 */
export function previewWorldlineCharacterCard() {
    const info = getActiveCharacterDescriptionBase();
    if (!info) {
        return null;
    }
    return {
        characterName: info.characterName,
        block: '',
        next: info.base,
        base: info.base,
    };
}

/**
 * Write a confirmed description onto the active character card. A copy of the card from before
 * is kept in card history (extension settings), so it can be rolled back or copied.
 * @param {string} [description] If omitted, no-op (callers must pass the confirmed rewrite).
 * @param {{ factId?: string, factText?: string, via?: string }} [meta] the worldline fact this rewrite applies; via = 'D-Mail' / 'D-RINE'
 * @returns {Promise<boolean>}
 */
export async function applyWorldlineToCharacterCard(description, meta = {}) {
    const ctx = getContext();
    const index = Number(ctx.characterId);
    if (!Number.isInteger(index) || index < 0 || !(ctx.characters || [])[index] || description == null) {
        return false;
    }
    const next = stripWorldlineCardBlock(String(description));
    const latest = getWorldlineFacts()[0];
    return writeCharacterDescription(index, next, {
        reason: 'rewrite',
        via: meta.via,
        factId: meta.factId || latest?.id,
        factText: meta.factText || latest?.text,
    });
}

/**
 * List available World Info / lorebook names for the Apply picker.
 * @returns {string[]}
 */
export function listWorldInfoBookNames() {
    const ctx = getContext();
    try {
        if (typeof ctx.getWorldInfoNames === 'function') {
            const names = ctx.getWorldInfoNames();
            if (Array.isArray(names)) {
                return names.map((n) => String(n)).filter(Boolean);
            }
        }
    } catch (err) {
        console.warn('[Phone Trigger] getWorldInfoNames failed', err);
    }
    return [];
}

/**
 * Resolved lorebook name from settings (falls back to default).
 * @returns {string}
 */
export function getConfiguredLorebookName() {
    const s = getSettings();
    const name = String(s.dmailLorebookName || '').trim();
    return name || WORLDLINE_LOREBOOK_NAME;
}

/**
 * Ensure the configured lorebook exists and return its data.
 * @param {string} [bookName]
 * @returns {Promise<{ name: string, data: { entries: Record<string|number, any> } } | null>}
 */
async function ensureWorldlineLorebook(bookName) {
    const ctx = getContext();
    if (typeof ctx.loadWorldInfo !== 'function' || typeof ctx.saveWorldInfo !== 'function') {
        console.warn('[Phone Trigger] World Info API unavailable — cannot write lorebook');
        return null;
    }

    const name = String(bookName || getConfiguredLorebookName()).trim() || WORLDLINE_LOREBOOK_NAME;
    let data = await ctx.loadWorldInfo(name);
    if (!data) {
        try {
            if (typeof ctx.createWorldBook === 'function') {
                await ctx.createWorldBook(name, { interactive: false });
            } else if (typeof ctx.createNewWorldInfo === 'function') {
                await ctx.createNewWorldInfo(name);
            }
        } catch (err) {
            console.warn('[Phone Trigger] create lorebook failed', err);
        }
        data = await ctx.loadWorldInfo(name);
        if (!data) {
            data = { entries: {} };
            try {
                await ctx.saveWorldInfo(name, data, true);
                if (typeof ctx.updateWorldInfoList === 'function') {
                    await ctx.updateWorldInfoList();
                }
                data = (await ctx.loadWorldInfo(name)) || data;
            } catch (err) {
                console.warn('[Phone Trigger] seed lorebook failed', err);
                return null;
            }
        }
    }
    if (!data.entries || typeof data.entries !== 'object') {
        data.entries = {};
    }
    return { name, data };
}

/**
 * Bind the worldline lorebook to the current chat (or global selection as fallback).
 * @param {string} name
 */
async function bindWorldlineLorebook(name) {
    const ctx = getContext();
    try {
        if (ctx.chatWorldInfo && typeof ctx.chatWorldInfo.setSelection === 'function') {
            const current = typeof ctx.chatWorldInfo.getNames === 'function'
                ? ctx.chatWorldInfo.getNames()
                : [];
            const list = Array.isArray(current) ? [...current] : [];
            if (!list.includes(name)) {
                list.push(name);
                ctx.chatWorldInfo.setSelection(list);
                if (typeof ctx.saveMetadata === 'function') {
                    await ctx.saveMetadata();
                } else if (typeof ctx.saveMetadataDebounced === 'function') {
                    ctx.saveMetadataDebounced();
                }
            }
            return;
        }
    } catch (err) {
        console.warn('[Phone Trigger] chatWorldInfo bind failed', err);
    }

    try {
        if (ctx.worldInfoEntry && typeof ctx.worldInfoEntry.setGlobalSelection === 'function') {
            await ctx.worldInfoEntry.setGlobalSelection(name, true);
        }
    } catch (err) {
        console.warn('[Phone Trigger] global WI bind failed', err);
    }
}

/**
 * Create or update the always-on worldline lorebook entry from current facts.
 * @param {{ bookName?: string }} [opts]
 * @returns {Promise<boolean>}
 */
export async function applyWorldlineToLorebook(opts = {}) {
    const bookName = String(opts.bookName || getConfiguredLorebookName()).trim();
    if (bookName) {
        const s = getSettings();
        if (s.dmailLorebookName !== bookName) {
            s.dmailLorebookName = bookName;
            saveSettings();
        }
    }
    const ensured = await ensureWorldlineLorebook(bookName);
    if (!ensured) {
        return false;
    }
    const { name, data } = ensured;
    const ctx = getContext();
    const content = buildWorldlineLoreContent();
    const facts = getWorldlineFacts();

    /** @type {any} */
    let entry = Object.values(data.entries).find(
        (e) => e
            && (e.comment === WORLDLINE_LOREBOOK_COMMENT
                || (Array.isArray(e.key) && e.key.includes('phone_trigger_worldline'))),
    );

    if (!entry) {
        try {
            if (ctx.worldInfoEntry && typeof ctx.worldInfoEntry.create === 'function') {
                entry = ctx.worldInfoEntry.create(name, data);
            } else if (typeof ctx.createWorldInfoEntry === 'function') {
                entry = ctx.createWorldInfoEntry(name, data);
            }
        } catch (err) {
            console.warn('[Phone Trigger] create WI entry helper failed', err);
        }
    }

    if (!entry) {
        const uids = Object.keys(data.entries).map(Number).filter((n) => Number.isFinite(n));
        const uid = (uids.length ? Math.max(...uids) : -1) + 1;
        entry = {
            uid,
            key: ['phone_trigger_worldline'],
            keysecondary: [],
            comment: WORLDLINE_LOREBOOK_COMMENT,
            content: '',
            constant: true,
            selective: false,
            selectiveLogic: 0,
            addMemo: false,
            order: 100,
            position: 0,
            disable: false,
            excludeRecursion: false,
            probability: 100,
            useProbability: true,
            depth: 4,
            group: '',
            groupOverride: false,
            groupWeight: 100,
            scanDepth: null,
            caseSensitive: null,
            matchWholeWords: null,
            useGroupScoring: false,
            automationId: '',
            role: null,
            vectorized: false,
            displayIndex: uid,
        };
        data.entries[uid] = entry;
    }

    entry.comment = WORLDLINE_LOREBOOK_COMMENT;
    entry.key = Array.isArray(entry.key) && entry.key.length
        ? entry.key
        : ['phone_trigger_worldline'];
    if (!entry.key.includes('phone_trigger_worldline')) {
        entry.key = [...entry.key, 'phone_trigger_worldline'];
    }
    entry.content = content;
    entry.constant = true;
    entry.disable = !facts.length || !content;
    entry.selective = false;
    entry.probability = 100;
    entry.useProbability = true;
    if (entry.order == null) {
        entry.order = 100;
    }
    if (entry.position == null) {
        entry.position = 0;
    }

    try {
        await ctx.saveWorldInfo(name, data, true, { refreshEditor: true });
        if (typeof ctx.updateWorldInfoList === 'function') {
            await ctx.updateWorldInfoList();
        }
        if (typeof ctx.reloadWorldInfoEditor === 'function') {
            try {
                ctx.reloadWorldInfoEditor(name, true);
            } catch {
                /* ignore */
            }
        }
        await bindWorldlineLorebook(name);
        return true;
    } catch (err) {
        console.warn('[Phone Trigger] applyWorldlineToLorebook failed', err);
        return false;
    }
}

/**
 * @param {string} factId
 */
export async function removeWorldlineFact(factId) {
    const meta = getMeta();
    const id = String(factId || '');
    // A fact that never happened takes its chat rewrites with it.
    restoreChatRewrites((meta.worldlineFacts || []).find((f) => f.id === id));
    forgetFactInLog(id);
    meta.worldlineFacts = (meta.worldlineFacts || []).filter((f) => f.id !== id);
    await persist();
    updateWorldlinePrompt();
    if (lorebookFollows()) {
        await applyWorldlineToLorebook();
    }
}

export async function clearAllWorldlineFacts() {
    const meta = getMeta();
    for (const f of meta.worldlineFacts || []) {
        restoreChatRewrites(f);
    }
    forgetAllShiftsInLog();
    meta.worldlineFacts = [];
    await persist();
    clearWorldlinePrompt();
    if (lorebookFollows()) {
        await applyWorldlineToLorebook();
    }
}

export function dmailVideoUrl() {
    return `/${EXTENSION_FOLDER}/lib/vid/divmeter.mp4`;
}

/** Alternate path if the clip is copied under assets/ */
export function dmailVideoUrlFallback() {
    return `/${EXTENSION_FOLDER}/assets/divmeter.mp4`;
}

export function dmailVideoUrlLegacy() {
    return `/${LEGACY_EXTENSION_FOLDER}/lib/vid/divmeter.mp4`;
}

/**
 * Live meter: canvas remake of divmeter.mp4 that lands on `to`.
 * The clip's soundtrack still plays (audio only); the scene starts on its first played frame.
 * @param {{ from: string, to: string }} opts
 * @returns {Promise<void>}
 */
function playLiveDivergence({ from, to }) {
    return new Promise((resolve) => {
        document.getElementById('pp-dmail-fx')?.remove();

        /** @type {HTMLDialogElement} */
        const root = document.createElement('dialog');
        root.id = 'pp-dmail-fx';
        root.className = `pp-dmail-fx${reduceFlashing() ? ' pp-calm' : ''}`;
        root.setAttribute('aria-label', `Divergence meter ${to}`);
        root.innerHTML = `
            <canvas class="pp-divmeter-canvas" aria-hidden="true"></canvas>
        `;
        document.body.appendChild(root);
        try {
            root.showModal();
        } catch {
            root.setAttribute('open', '');
        }
        requestAnimationFrame(() => root.classList.add('pp-dmail-on'));

        const canvas = /** @type {HTMLCanvasElement} */ (root.querySelector('canvas'));
        const settings = getSettings();
        const wantSound = settings.soundEnabled !== false && settings.dmailSpectacleSound !== false;
        /** @type {HTMLAudioElement | null} */
        const audio = wantSound ? new Audio() : null;
        /** @type {(() => void) | null} */
        let stopSynth = null;
        /** @type {(() => void) | null} */
        let stopScene = null;
        let finished = false;
        /** @type {Promise<void> | null} */
        let vertigo = null;

        const finish = async () => {
            if (finished) {
                return;
            }
            finished = true;
            // The vertigo outlasts the meter: hold its last frame until the spell is over.
            await vertigo;
            stopScene?.();
            root.classList.add('pp-dmail-out');
            window.setTimeout(() => {
                audio?.pause();
                stopSynth?.();
                try {
                    if (root.open) {
                        root.close();
                    }
                } catch {
                    /* ignore */
                }
                root.remove();
                resolve();
            }, 520);
        };

        let started = false;
        const start = () => {
            if (started || finished) {
                return;
            }
            started = true;
            stopScene = runDivergenceScene(canvas, {
                from,
                to,
                crossing: getSettings().divergenceMilestones === true
                    && bandOf(from) !== bandOf(to),
                onArmDistort: () => {
                    vertigo = vertigo || runVertigo(root, canvas);
                },
                onDone: finish,
            });
        };

        if (audio) {
            const sources = [dmailVideoUrl(), dmailVideoUrlFallback(), dmailVideoUrlLegacy()];
            const useSynth = () => {
                if (!stopSynth && !finished && !started) {
                    stopSynth = playDmailFxAudio(DIVMETER_DURATION * 1000) || null;
                }
                start();
            };
            audio.addEventListener('playing', () => {
                if (started) {
                    audio.pause(); // too late to sync; the scene is already running
                } else {
                    start();
                }
            }, { once: true });
            const tryPlay = () => {
                audio.play().catch((err) => {
                    // Missing files surface via 'error' below; a blocked autoplay lands here.
                    if (err?.name === 'NotAllowedError') {
                        useSynth();
                    }
                });
            };
            audio.addEventListener('error', () => {
                sources.shift();
                if (sources.length) {
                    audio.src = sources[0];
                    tryPlay();
                } else {
                    useSynth();
                }
            });
            audio.src = sources[0];
            tryPlay();
            // Don't hold the scene hostage to a slow load.
            window.setTimeout(start, 1500);
        } else {
            start();
        }
        window.setTimeout(finish, 15000);
    });
}

/**
 * Full-viewport D-Mail / divergence sequence with end distortion.
 * Shown via dialog.showModal() so it sits in the browser top layer
 * (above the phone dialog) — required for mobile visibility.
 * Progressive mode renders the meter landing on `to`; original mode (default) plays
 * lib/vid/divmeter.mp4 as-is, with a CSS meter fallback.
 * @param {{ from?: string, to?: string }} [opts]
 * @returns {Promise<void>}
 */
export function playDmailSequence(opts = {}) {
    if (getSettings().dmailCutscene === 'progressive') {
        const from = formatDivergence(opts.from) || getDivergence();
        return playLiveDivergence({ from, to: formatDivergence(opts.to) || from });
    }
    return new Promise((resolve) => {
        const existing = document.getElementById('pp-dmail-fx');
        if (existing) {
            try {
                if (typeof /** @type {HTMLDialogElement} */ (existing).close === 'function'
                    && /** @type {HTMLDialogElement} */ (existing).open) {
                    /** @type {HTMLDialogElement} */ (existing).close();
                }
            } catch (_err) {
                // ignore
            }
            existing.remove();
        }

        /** @type {HTMLDialogElement} */
        const root = document.createElement('dialog');
        root.id = 'pp-dmail-fx';
        root.className = `pp-dmail-fx${reduceFlashing() ? ' pp-calm' : ''}`;
        root.setAttribute('aria-label', 'Divergence meter');
        root.innerHTML = `
            <video class="pp-dmail-video" id="pp-dmail-video" playsinline preload="auto"></video>
            <div class="pp-dmail-fallback" id="pp-dmail-fallback" hidden>
                <div class="pp-dmail-meter">
                    <div class="pp-dmail-meter-label">DIVERGENCE</div>
                    <div class="pp-dmail-meter-value" id="pp-dmail-meter-value">0.000000</div>
                </div>
            </div>
        `;
        document.body.appendChild(root);

        const wantSound = getSettings().soundEnabled !== false
            && getSettings().dmailSpectacleSound !== false;
        /** @type {(() => void) | null} */
        let stopFxAudio = null;

        const openTopLayer = () => {
            try {
                if (typeof root.showModal === 'function') {
                    root.showModal();
                } else {
                    root.setAttribute('open', '');
                }
            } catch (_err) {
                root.setAttribute('open', '');
            }
            requestAnimationFrame(() => root.classList.add('pp-dmail-on'));
        };
        openTopLayer();

        const video = /** @type {HTMLVideoElement} */ (root.querySelector('#pp-dmail-video'));
        const fallback = root.querySelector('#pp-dmail-fallback');
        let finished = false;
        /** @type {Promise<void> | null} */
        let vertigo = null;

        const removeRoot = () => {
            try {
                stopFxAudio?.();
            } catch (_err) {
                // ignore
            }
            stopFxAudio = null;
            try {
                video.pause();
            } catch (_err) {
                // ignore
            }
            try {
                if (root.open && typeof root.close === 'function') {
                    root.close();
                }
            } catch (_err) {
                // ignore
            }
            root.remove();
            resolve();
        };

        const cleanup = () => {
            if (finished) {
                return;
            }
            finished = true;
            root.classList.add('pp-dmail-out');
            window.setTimeout(removeRoot, 520);
        };

        /** The worldline vertigo on whatever is showing (the clip, or the CSS meter). */
        const armDistort = () => {
            if (!vertigo) {
                const target = video.style.display === 'none' && fallback ? /** @type {HTMLElement} */ (fallback) : video;
                vertigo = runVertigo(root, target);
            }
            return vertigo;
        };

        const startFallback = () => {
            video.style.display = 'none';
            fallback?.removeAttribute('hidden');
            // CSS meter has no clip audio — optional synth bed only here.
            if (wantSound && !stopFxAudio) {
                stopFxAudio = playDmailFxAudio(2800) || null;
            }
            const valueEl = root.querySelector('#pp-dmail-meter-value');
            const start = performance.now();
            const duration = 2800;
            const tick = (now) => {
                const t = Math.min(1, (now - start) / duration);
                const n = (0.3 + t * 0.2 + Math.sin(t * 40) * 0.002).toFixed(6);
                if (valueEl) {
                    valueEl.textContent = n;
                }
                if (t >= 0.72) {
                    armDistort();
                }
                if (t < 1) {
                    requestAnimationFrame(tick);
                } else {
                    void armDistort().then(cleanup);
                }
            };
            requestAnimationFrame(tick);
        };

        video.src = dmailVideoUrl();
        // Real mp4 audio: start unmuted (Send D-Mail is a user gesture).
        video.muted = !wantSound;
        video.defaultMuted = !wantSound;
        video.playsInline = true;
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
        if (!wantSound) {
            video.setAttribute('muted', '');
        } else {
            video.removeAttribute('muted');
            video.volume = 1;
        }

        video.addEventListener('timeupdate', () => {
            if (!Number.isFinite(video.duration) || video.duration <= 0) {
                return;
            }
            const left = video.duration - video.currentTime;
            if (left <= 1.3) {
                void armDistort();
            }
        });

        video.addEventListener('ended', () => {
            // The clip holds its last frame while the vertigo finishes.
            void armDistort().then(cleanup);
        });

        let triedFallbackSrc = 0;
        let usingCssFallback = false;
        let playAttempted = false;
        let mutedFallbackTried = false;

        const tryPlay = () => {
            if (usingCssFallback || playAttempted) {
                return;
            }
            playAttempted = true;
            // Re-assert unmuted right before play (some browsers reset muted on load).
            if (wantSound) {
                video.muted = false;
                video.removeAttribute('muted');
                video.volume = 1;
            }
            const playPromise = video.play();
            if (playPromise && typeof playPromise.catch === 'function') {
                playPromise.catch((err) => {
                    playAttempted = false;
                    console.debug('[Phone Trigger] D-Mail video play deferred', err?.name || err);
                    // Last resort: mute video so the picture still plays.
                    if (wantSound && !mutedFallbackTried && !video.muted) {
                        mutedFallbackTried = true;
                        video.muted = true;
                        video.setAttribute('muted', '');
                        window.setTimeout(() => {
                            if (!finished && !usingCssFallback) {
                                tryPlay();
                            }
                        }, 60);
                        return;
                    }
                    window.setTimeout(() => {
                        if (finished || usingCssFallback || playAttempted) {
                            return;
                        }
                        playAttempted = true;
                        const retry = video.play();
                        if (retry && typeof retry.catch === 'function') {
                            retry.catch(() => {
                                playAttempted = false;
                                if (!finished && !usingCssFallback) {
                                    usingCssFallback = true;
                                    startFallback();
                                }
                            });
                        }
                    }, 120);
                });
            }
        };

        video.addEventListener('loadeddata', tryPlay);
        video.addEventListener('canplay', tryPlay);

        video.addEventListener('error', () => {
            if (usingCssFallback) {
                return;
            }
            if (triedFallbackSrc === 0) {
                triedFallbackSrc = 1;
                playAttempted = false;
                video.src = dmailVideoUrlFallback();
                video.load();
                return;
            }
            if (triedFallbackSrc === 1) {
                triedFallbackSrc = 2;
                playAttempted = false;
                video.src = dmailVideoUrlLegacy();
                video.load();
                return;
            }
            usingCssFallback = true;
            startFallback();
        });

        // Kick load; play when data is ready (avoids racing software decode)
        video.load();
        tryPlay();

        window.setTimeout(() => {
            if (!finished && !usingCssFallback && video.readyState < 2) {
                usingCssFallback = true;
                startFallback();
            }
        }, 20000);
        window.setTimeout(() => {
            if (!finished) {
                armDistort();
                cleanup();
            }
        }, 45000);
    });
}

/**
 * Recent non-system chat lines the user can attach as D-Mail derive context.
 * @param {number} [limit]
 * @returns {Array<{ id: string, name: string, text: string, index: number }>}
 */
export function listDmailChatContext(limit = 24) {
    const ctx = getContext();
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    const persona = String(ctx.name1 || ctx.user?.name || 'User');
    const max = Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), 40) : 24;
    /** @type {Array<{ id: string, name: string, text: string, index: number }>} */
    const out = [];
    for (let i = chat.length - 1; i >= 0 && out.length < max; i--) {
        const msg = chat[i];
        if (!msg || msg.is_system) {
            continue;
        }
        const text = String(msg.mes || '')
            .replace(/<email\b[^>]*>[\s\S]*?<\/email>/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 220);
        if (!text) {
            continue;
        }
        const name = msg.name || (msg.is_user ? persona : 'Character');
        out.push({
            id: `chat_${i}`,
            index: i,
            name,
            text,
        });
    }
    return out.reverse();
}

/**
 * Names of people on this chat (persona + active character / group members).
 * @returns {string[]}
 */
export function listDmailParticipants() {
    const ctx = getContext();
    const names = new Set();
    const persona = String(ctx.name1 || ctx.user?.name || '').trim();
    if (persona) {
        names.add(persona);
    }
    const characters = ctx.characters || [];
    if (ctx.groupId && Array.isArray(ctx.groups)) {
        const group = ctx.groups.find((g) => g?.id === ctx.groupId) || ctx.groups.find((g) => String(g?.id) === String(ctx.groupId));
        const members = group?.members || [];
        for (const memberId of members) {
            const needle = String(memberId ?? '');
            const ch = characters.find((c) => c?.avatar === needle || c?.name === needle)
                || (Number.isInteger(Number(needle)) ? characters[Number(needle)] : null);
            const n = String(ch?.name || '').trim();
            if (n) {
                names.add(n);
            }
        }
    } else {
        const ch = characters[ctx.characterId];
        const n = String(ch?.name || ctx.name2 || '').trim();
        if (n) {
            names.add(n);
        }
    }
    return [...names];
}

/**
 * Turn a D-Mail into a short worldline fact (sender, participants, optional chat context).
 * @param {{ subject: string, body: string }} mail
 * @param {{
 *   sender?: string,
 *   participants?: string[],
 *   contextLines?: string[],
 * }} [opts]
 * @returns {Promise<string>}
 */
/**
 * Work out what a D-Mail changes — and which earlier changes it undoes.
 * @param {{ subject: string, body: string }} mail
 * @param {{ sender?: string, participants?: string[], contextLines?: string[] }} [opts]
 * @returns {Promise<{ fact: string, cancels: string[] }>}
 */
export async function deriveWorldlineChange(mail, opts = {}) {
    const active = getSettings().dmailCancels !== false ? activeFactsForPrompt() : [];
    if (!active.length) {
        return { fact: await deriveWorldlineFact(mail, opts), cancels: [] };
    }
    const ctx = getContext();
    const sender = String(opts.sender || ctx.name1 || ctx.user?.name || 'User').trim() || 'User';
    const contextLines = Array.isArray(opts.contextLines)
        ? opts.contextLines.map((l) => String(l).trim()).filter(Boolean).slice(0, 24)
        : [];
    const other = opts.cause?.kind === 'other';
    const prompt = [
        ...(other ? [causeIntro(opts.cause), 'Below is what changes.'] : [
            'A person is sending a short D-Mail into the past to change the worldline.',
            `Sender: ${sender}`,
            opts.recipient ? `Received in the past by: ${String(opts.recipient).slice(0, 80)}` : '',
            arrivalLines(opts.arrivesAt),
        ]),
        contextLines.length ? ['Selected recent chat context:', ...contextLines.map((l) => `- ${l}`)].join('\n') : '',
        '',
        'Earlier changes already made these true on the current worldline:',
        ...active.map((f) => `[${f.id}] ${f.text}`),
        '',
        other
            ? 'A change that contradicts or prevents an earlier one UNDOES it. Undone changes stop being true.'
            : 'A D-Mail that contradicts or prevents an earlier one UNDOES it — e.g. telling the past not to\ndo what an earlier D-Mail asked. Undone changes stop being true.',
        '',
        other ? '' : `Subject: ${mail.subject}`,
        other ? `What changes: ${mail.body}` : `Message: ${mail.body}`,
        '',
        'Answer with JSON only:',
        `{"cancels": [ids of earlier changes this ${other ? 'shift' : 'D-Mail'} undoes, or empty], "fact": "the NEW change it makes, in one or two plain present-tense sentences — or empty if it only undoes"}`,
        other ? 'Do not mention D-Mails, microwaves or Reading Steiner.' : 'Do not mention D-Mails, microwaves or Reading Steiner unless the mail itself does.',
    ].filter((l) => l !== null).join('\n');
    try {
        const raw = await generateRawText(prompt);
        const json = parseLooseJson(raw);
        if (json && typeof json === 'object') {
            const ids = new Set(active.map((f) => f.id));
            const cancels = (Array.isArray(json.cancels) ? json.cancels : []).map(String).filter((id) => ids.has(id));
            const fact = String(json.fact || '').trim().replace(/^["']|["']$/g, '').slice(0, 400);
            if (fact || cancels.length) {
                return { fact, cancels };
            }
        }
    } catch (err) {
        console.warn('[Phone Trigger] worldline change gen failed', err);
    }
    return { fact: await deriveWorldlineFact(mail, opts), cancels: [] };
}

async function generateRawText(prompt) {
    const ctx = getContext();
    if (typeof ctx.generateRaw !== 'function') {
        return '';
    }
    return stGenerateRaw(prompt);
}

/**
 * Make up a worldline shift for the map's Shift form: what changed, and (not a D-Mail) what
 * caused it. Nothing happens yet: it fills the form for you to read, edit and approve.
 * @param {{ kind: 'dmail' | 'other', objective?: string }} o objective = what the shift should
 *   do (diverge the story, bring back peace…); empty = anything at all
 * @returns {Promise<{ change: string, cause: string }>}
 */
export async function generateShiftIdea(o) {
    const ctx = getContext();
    const persona = String(ctx.name1 || ctx.user?.name || 'User').trim() || 'User';
    const other = o.kind === 'other';
    const objective = String(o.objective || '').trim();
    const lines = listDmailChatContext(14).map((l) => `${l.name}: ${l.text}`);
    const facts = getWorldlineFacts().slice(0, 8).map((f) => `- ${f.text}`);
    const prompt = [
        `You are writing a worldline shift for a Steins;Gate-style roleplay: the past changed, and the present is now different.`,
        other
            ? `This shift was NOT caused by a D-Mail. Invent its cause: something that fits the story and its world (a time leap, someone else's interference with the past, an experiment gone wrong, a strange phenomenon…).`
            : `This shift was caused by a D-Mail: a short text message ${persona} sent to the past, which changed what happened.`,
        `It is now ${storyNowText()}. The worldline reads ${getDivergence()}.`,
        facts.length ? `Already true on this worldline (D-Mails and shifts so far):\n${facts.join('\n')}` : '',
        lines.length ? `The story so far (latest last):\n${lines.join('\n')}` : '',
        objective
            ? `The shift must serve this aim: ${objective}. Find a change in the past that would bring it about.`
            : 'No particular aim: pick a change that is surprising but fits the story and its people, and makes for interesting consequences.',
        `Write what is different now: one or two plain sentences about the past and what it leads to today, naming who it concerns (e.g. "Mayuri never lost her metal Upa, so she never came to the lab that day."). Not a story, no narration of the moment it happened.`,
        'Reply with ONLY JSON:',
        other ? '{"change":"what is different now","cause":"what caused the shift, a few words"}' : '{"change":"what is different now"}',
    ].filter(Boolean).join('\n\n');
    const raw = await generateRawText(prompt);
    const data = parseLooseJson(raw);
    const change = String(data?.change || (data ? '' : raw) || '').replace(/\s+/g, ' ').trim().slice(0, 600);
    return { change, cause: other ? String(data?.cause || '').replace(/\s+/g, ' ').trim().slice(0, 200) : '' };
}

function parseLooseJson(raw) {
    const text = String(raw || '').replace(/```(?:json)?/gi, '');
    const a = text.indexOf('{');
    const b = text.lastIndexOf('}');
    if (a < 0 || b <= a) {
        return null;
    }
    try {
        return JSON.parse(text.slice(a, b + 1));
    } catch {
        return null;
    }
}

export async function deriveWorldlineFact(mail, opts = {}) {
    const ctx = getContext();
    const sender = String(
        opts.sender || ctx.name1 || ctx.user?.name || 'User',
    ).trim() || 'User';
    const participants = Array.isArray(opts.participants) && opts.participants.length
        ? opts.participants.map((p) => String(p).trim()).filter(Boolean)
        : listDmailParticipants();
    const contextLines = Array.isArray(opts.contextLines)
        ? opts.contextLines.map((l) => String(l).trim()).filter(Boolean).slice(0, 24)
        : [];

    const other = opts.cause?.kind === 'other';
    const prompt = [
        ...(other ? [causeIntro(opts.cause)] : [
            'A person is sending a short D-Mail into the past to change the worldline.',
            `Sender (who is transmitting the D-Mail): ${sender}`,
            opts.recipient ? `Received in the past by: ${String(opts.recipient).slice(0, 80)}` : '',
            arrivalLines(opts.arrivesAt),
        ]),
        participants.length
            ? `Chat participants who exist on this worldline: ${participants.join(', ')}`
            : 'Chat participants: (unknown)',
        contextLines.length
            ? [
                'Selected recent chat context (use only to understand what should change):',
                ...contextLines.map((l) => `- ${l}`),
            ].join('\n')
            : 'No chat context was selected for this transmission.',
        '',
        'Summarize the intended change to reality in ONE or TWO plain sentences.',
        'Write as a worldline fact, present tense, no spoilers, no lecture.',
        'Make the change concrete enough that a lorebook entry and character card can adopt it.',
        other ? 'Do not mention D-Mails, microwaves, SERN, or Reading Steiner.' : 'Do not mention D-Mails, microwaves, SERN, or Reading Steiner unless the mail itself does.',
        other ? '' : 'Do not invent who sent it — the Sender line is authoritative.',
        'Output ONLY the fact text.',
        '',
        other ? '' : `Subject: ${mail.subject}`,
        other ? `What changes: ${mail.body}` : `Message: ${mail.body}`,
    ].join('\n');

    try {
        if (typeof ctx.generateRaw === 'function') {
            const raw = await stGenerateRaw(prompt);
            if (raw && String(raw).trim()) {
                return String(raw).trim().replace(/^["']|["']$/g, '').slice(0, 400);
            }
        }
    } catch (err) {
        console.warn('[Phone Trigger] worldline fact gen failed', err);
    }

    // Deterministic fallback — the mail itself is the directive
    const body = String(mail.body || '').replace(/\s+/g, ' ').trim();
    if (!body) {
        return `${sender} changed something small about the past; this worldline no longer matches what everyone remembered.`;
    }
    return `On this worldline (${sender}'s change): ${body.slice(0, 260)}`;
}
