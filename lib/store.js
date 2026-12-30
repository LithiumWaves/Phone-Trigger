import { META_KEY, LEGACY_META_KEY } from './constants.js';
import { getContext, getSettings, dmailOn } from './settings.js';
import { getPhoneWaveContact, isPhoneWaveContact, PHONEWAVE_KEY } from './dmail.js';
import { storyStamp, logStory } from './storyClock.js';
import { findPlayerContact, isPlayerContact } from './mpLink.js';

/**
 * @typedef {Object} EmailMessage
 * @property {string} id
 * @property {'in'|'out'} direction
 * @property {string} from
 * @property {string} to
 * @property {string} subject
 * @property {string} body
 * @property {number} timestamp
 * @property {boolean} read
 * @property {string[]} [replyOptions]
 * @property {string} [characterKey]
 * @property {string} [inReplyTo]
 * @property {boolean} [isDmail]
 * @property {string} [dmailRedirectKey]
 * @property {string} [dmailRedirectName]
 * @property {string} [dmailSenderName] a character who sent this D-Mail (not you)
 * @property {number} [dmailPart]
 * @property {number} [dmailPartTotal]
 * @property {string} [dmailGroupId]
 * @property {string} [storyTime] story clock when it was sent/received
 * @property {{ word: string }[]} [keywords] tappable topic words (Phone Trigger)
 * @property {string} [photo] attached photo (data URL or URL)
 * @property {string} [photoDesc] what the photo shows
 * @property {{ subject: string, body: string }} [ghostOf] the version from before a worldline shift
 */

function emptyStore() {
    return {
        emails: [],
        memorySelections: {},
        dmails: [],
        worldlineFacts: [],
        calls: [],
        initiative: { lastFireAt: 0, fires: [], lastByContact: {} },
        version: 3,
    };
}

export function getMailStore() {
    const { chatMetadata } = getContext();
    if (!chatMetadata[META_KEY] && chatMetadata[LEGACY_META_KEY]) {
        chatMetadata[META_KEY] = chatMetadata[LEGACY_META_KEY];
    }
    if (!chatMetadata[META_KEY]) {
        chatMetadata[META_KEY] = emptyStore();
    }
    if (!Array.isArray(chatMetadata[META_KEY].emails)) {
        chatMetadata[META_KEY].emails = [];
    }
    if (!chatMetadata[META_KEY].memorySelections
        || typeof chatMetadata[META_KEY].memorySelections !== 'object') {
        chatMetadata[META_KEY].memorySelections = {};
    }
    if (!Array.isArray(chatMetadata[META_KEY].dmails)) {
        chatMetadata[META_KEY].dmails = [];
    }
    if (!Array.isArray(chatMetadata[META_KEY].worldlineFacts)) {
        chatMetadata[META_KEY].worldlineFacts = [];
    }
    if (!Array.isArray(chatMetadata[META_KEY].calls)) {
        chatMetadata[META_KEY].calls = [];
    }
    if (!chatMetadata[META_KEY].initiative || typeof chatMetadata[META_KEY].initiative !== 'object') {
        chatMetadata[META_KEY].initiative = { lastFireAt: 0, fires: [], lastByContact: {} };
    }
    return chatMetadata[META_KEY];
}

export async function persistMailStore() {
    const { saveMetadata } = getContext();
    if (typeof saveMetadata === 'function') {
        await saveMetadata();
    }
}

function uid() {
    return `mail_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * @param {Partial<EmailMessage> & { direction: 'in'|'out', from: string, to: string, subject: string, body: string }} data
 * @returns {Promise<EmailMessage>}
 */
/**
 * Pull [[keyword]] markers out of a mail body (the VN's tappable Phone Trigger words).
 * @param {string} body
 * @returns {{ body: string, keywords: { word: string }[] }}
 */
export function extractMailKeywords(body) {
    const keywords = [];
    const seen = new Set();
    const clean = String(body ?? '').replace(/\[\[([^\[\]\n]{1,60})\]\]/g, (_, word) => {
        const w = String(word).trim();
        if (w && !seen.has(w.toLowerCase()) && keywords.length < 5) {
            seen.add(w.toLowerCase());
            keywords.push({ word: w });
        }
        return w;
    });
    return { body: clean, keywords };
}

export async function addEmail(data) {
    const store = getMailStore();
    if (String(data.body || '').includes('[[')) {
        const k = extractMailKeywords(String(data.body));
        data = { ...data, body: k.body, keywords: k.keywords.length ? k.keywords : data.keywords };
    }
    /** @type {EmailMessage} */
    const email = {
        id: data.id || uid(),
        direction: data.direction,
        from: String(data.from || '').trim() || 'Unknown',
        to: String(data.to || '').trim() || 'Unknown',
        subject: String(data.subject || '').trim() || '(no subject)',
        body: data.preserveBody ? String(data.body ?? '') : String(data.body || '').trim(),
        timestamp: data.timestamp ?? Date.now(),
        read: data.read ?? data.direction === 'out',
        replyOptions: Array.isArray(data.replyOptions) ? data.replyOptions.filter(Boolean) : undefined,
        characterKey: data.characterKey,
        inReplyTo: data.inReplyTo,
        isDmail: data.isDmail === true ? true : undefined,
        dmailRedirectKey: data.dmailRedirectKey,
        dmailRedirectName: data.dmailRedirectName,
        dmailSenderName: data.dmailSenderName ? String(data.dmailSenderName) : undefined,
        dmailPart: Number.isFinite(Number(data.dmailPart)) ? Number(data.dmailPart) : undefined,
        dmailPartTotal: Number.isFinite(Number(data.dmailPartTotal)) ? Number(data.dmailPartTotal) : undefined,
        dmailGroupId: data.dmailGroupId ? String(data.dmailGroupId) : undefined,
        storyTime: data.storyTime || storyStamp(),
    };
    for (const k of ['keywords', 'photo', 'photoDesc', 'ghostOf', 'tone', 'gen']) {
        if (data[k] != null) {
            email[k] = data[k];
        }
    }
    store.emails.unshift(email);
    try {
        document.dispatchEvent(new CustomEvent('pt:mail-added', { detail: { email } }));
    } catch {
        // no DOM
    }
    if (!email.isDmail && !data.noLog) {
        logStory(email.direction === 'in' ? 'mail-in' : 'mail-out',
            email.direction === 'in' ? `Mail from ${email.from}: ${email.subject}` : `Mail to ${email.to}: ${email.subject}`,
            email.id);
    }
    await persistMailStore();
    return email;
}

/** Mail on this worldline (mail that vanished in a worldline shift is left out). */
export function getEmails() {
    return getMailStore().emails.filter((e) => !e.vanished);
}

export function getInbox() {
    return getEmails().filter((e) => e.direction === 'in');
}

export function getOutbox() {
    const showDmail = getSettings().dmailShowInOutbox === true;
    return getEmails().filter((e) => {
        if (e.direction !== 'out') {
            return false;
        }
        if (e.isDmail && !showDmail) {
            return false;
        }
        return true;
    });
}

export function getEmailById(id) {
    return getMailStore().emails.find((e) => e.id === id) || null;
}

export async function markRead(id) {
    const store = getMailStore();
    const email = store.emails.find((e) => e.id === id);
    if (!email || email.read) {
        return email;
    }
    email.read = true;
    await persistMailStore();
    try {
        document.dispatchEvent(new CustomEvent('pt:mail-read', { detail: { id } }));
    } catch {
        // no DOM
    }
    return email;
}

export function getUnreadCount() {
    return getInbox().filter((e) => !e.read).length;
}

export async function clearAllMail() {
    const store = getMailStore();
    store.emails = [];
    store.memorySelections = {};
    await persistMailStore();
}

/** Fields that make up one written version of a mail. */
const VERSION_FIELDS = ['subject', 'body', 'keywords', 'replyOptions', 'photo', 'photoDesc', 'tone', 'edited'];

/** @param {any} email */
function snapshotVersion(email) {
    /** @type {Record<string, any>} */
    const v = {};
    for (const k of VERSION_FIELDS) {
        if (email[k] != null) {
            v[k] = Array.isArray(email[k]) ? email[k].map((x) => (x && typeof x === 'object' ? { ...x } : x)) : email[k];
        }
    }
    return v;
}

/** @param {any} email @param {Record<string, any>} v */
function applyVersion(email, v) {
    for (const k of VERSION_FIELDS) {
        if (v[k] != null) {
            email[k] = v[k];
        } else {
            delete email[k];
        }
    }
}

function emitMailChange(email, kind) {
    try {
        document.dispatchEvent(new CustomEvent('pt:mail-edited', { detail: { email, kind } }));
    } catch {
        // no DOM
    }
}

/**
 * Edit a mail's subject / body (yours or a character's). Underlined words that are still in
 * the text stay; new [[words]] become underlined. The shown version is what gets changed.
 * @param {string} id
 * @param {{ subject?: string, body?: string }} patch
 */
export async function updateEmail(id, patch) {
    const email = getEmailById(id);
    if (!email) {
        return null;
    }
    if (patch.subject != null) {
        email.subject = String(patch.subject).trim() || '(no subject)';
    }
    if (patch.body != null) {
        const k = extractMailKeywords(String(patch.body));
        const text = k.body.toLowerCase();
        const kept = (email.keywords || []).filter((w) => text.includes(String(w.word || '').toLowerCase()));
        const seen = new Set(kept.map((w) => String(w.word).toLowerCase()));
        email.body = k.body.trim();
        const keywords = [...kept, ...k.keywords.filter((w) => !seen.has(w.word.toLowerCase()))];
        if (keywords.length) {
            email.keywords = keywords;
        } else {
            delete email.keywords;
        }
    }
    email.edited = true;
    if (Array.isArray(email.versions) && email.versions[email.versionIndex ?? 0]) {
        email.versions[email.versionIndex ?? 0] = snapshotVersion(email);
    }
    await persistMailStore();
    emitMailChange(email, 'edit');
    return email;
}

/**
 * Add a newly written version of a mail and show it (the first call keeps the original as v1).
 * @param {string} id
 * @param {Record<string, any>} version subject, body, keywords, replyOptions, photoDesc, tone
 */
export async function addMailVersion(id, version) {
    const email = getEmailById(id);
    if (!email) {
        return null;
    }
    if (!Array.isArray(email.versions) || !email.versions.length) {
        email.versions = [snapshotVersion(email)];
    }
    email.versions.push({ ...version });
    email.versionIndex = email.versions.length - 1;
    applyVersion(email, email.versions[email.versionIndex]);
    await persistMailStore();
    emitMailChange(email, 'version');
    return email;
}

/**
 * Show another written version of a mail (what's shown is what the character remembers).
 * @param {string} id
 * @param {number} index
 */
export async function selectMailVersion(id, index) {
    const email = getEmailById(id);
    if (!email || !Array.isArray(email.versions) || !email.versions[index]) {
        return null;
    }
    // Keep a photo that was developed for the version being left.
    email.versions[email.versionIndex ?? 0] = snapshotVersion(email);
    email.versionIndex = index;
    applyVersion(email, email.versions[index]);
    await persistMailStore();
    emitMailChange(email, 'version');
    return email;
}

/**
 * @param {string} id
 * @returns {Promise<boolean>}
 */
export async function deleteEmail(id) {
    const store = getMailStore();
    const before = store.emails.length;
    const needle = String(id || '');
    store.emails = store.emails.filter((e) => e.id !== needle);
    if (store.emails.length === before) {
        return false;
    }
    // Drop deleted ids from per-character memory picks
    for (const key of Object.keys(store.memorySelections || {})) {
        const sel = store.memorySelections[key];
        if (sel && Array.isArray(sel.ids)) {
            sel.ids = sel.ids.filter((x) => x !== needle);
        }
    }
    await persistMailStore();
    return true;
}

/**
 * @typedef {Object} MailMemorySelection
 * @property {'auto'|'manual'} mode
 * @property {string[]} ids
 */

/**
 * @param {string} characterKey
 * @returns {MailMemorySelection}
 */
export function getMemorySelection(characterKey) {
    const key = String(characterKey || '').trim();
    const store = getMailStore();
    const raw = key ? store.memorySelections[key] : null;
    if (!raw || typeof raw !== 'object') {
        return { mode: 'auto', ids: [] };
    }
    const mode = raw.mode === 'manual' ? 'manual' : 'auto';
    const ids = Array.isArray(raw.ids)
        ? raw.ids.map((id) => String(id)).filter(Boolean)
        : [];
    return { mode, ids };
}

/**
 * @param {string} characterKey
 * @param {Partial<MailMemorySelection>} selection
 */
export async function setMemorySelection(characterKey, selection) {
    const key = String(characterKey || '').trim();
    if (!key) {
        return getMemorySelection(key);
    }
    const store = getMailStore();
    const next = {
        mode: selection.mode === 'manual' ? 'manual' : 'auto',
        ids: Array.isArray(selection.ids)
            ? [...new Set(selection.ids.map((id) => String(id)).filter(Boolean))]
            : [],
    };
    if (next.mode === 'auto') {
        delete store.memorySelections[key];
    } else {
        store.memorySelections[key] = next;
    }
    await persistMailStore();
    return next;
}

/**
 * Auto candidates for a contact: mail to/from them (or all if scope is all).
 * @param {MailContact | { key?: string, name?: string } | null} contact
 * @param {'speaker'|'all'} [scope]
 * @returns {EmailMessage[]}
 */
export function listAutoMemoryEmails(contact, scope = 'speaker') {
    const all = getEmails();
    if (scope === 'all' || !contact) {
        return all;
    }
    return all.filter((e) => emailInvolvesContact(e, contact));
}

/**
 * Emails that will actually be injected for this character.
 * Manual picker overrides auto to/from filtering.
 * @param {MailContact | { key?: string, name?: string } | null} contact
 * @param {{ scope?: 'speaker'|'all', max?: number }} [opts]
 * @returns {EmailMessage[]}
 */
export function getEmailsForCharacterMemory(contact, opts = {}) {
    const scope = opts.scope === 'all' ? 'all' : 'speaker';
    const max = Number.isFinite(opts.max) ? Math.max(1, Math.min(80, opts.max)) : 40;
    const key = contact?.key ? String(contact.key) : '';
    const selection = key ? getMemorySelection(key) : { mode: 'auto', ids: [] };

    /** @type {EmailMessage[]} */
    let list;
    if (selection.mode === 'manual') {
        const byId = new Map(getEmails().map((e) => [e.id, e]));
        list = selection.ids.map((id) => byId.get(id)).filter(Boolean);
    } else {
        list = listAutoMemoryEmails(contact, scope);
    }

    return [...list]
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
        .slice(0, max);
}

/**
 * Toggle one mail in a character's manual memory set.
 * Switching from auto seeds the selection with current auto ids first.
 * @param {MailContact | { key?: string, name?: string }} contact
 * @param {string} emailId
 * @param {boolean} enabled
 * @param {'speaker'|'all'} [scope]
 */
export async function toggleCharacterMemoryEmail(contact, emailId, enabled, scope = 'speaker') {
    const key = String(contact?.key || '').trim();
    if (!key || !emailId) {
        return getMemorySelection(key);
    }
    const current = getMemorySelection(key);
    let ids;
    if (current.mode === 'manual') {
        ids = [...current.ids];
    } else {
        ids = listAutoMemoryEmails(contact, scope).map((e) => e.id);
    }
    if (enabled) {
        if (!ids.includes(emailId)) {
            ids.push(emailId);
        }
    } else {
        ids = ids.filter((id) => id !== emailId);
    }
    return setMemorySelection(key, { mode: 'manual', ids });
}

export function getPersonaName() {
    const ctx = getContext();
    return ctx.name1 || ctx.user?.name || 'User';
}

export function getActiveCharacterName() {
    const ctx = getContext();
    if (ctx.groupId) {
        return 'Group';
    }
    const ch = ctx.characters?.[ctx.characterId];
    return ch?.name || ctx.name2 || 'Character';
}

export function getActiveCharacterKey() {
    const ctx = getContext();
    if (ctx.groupId) {
        return `group:${ctx.groupId}`;
    }
    const ch = ctx.characters?.[ctx.characterId];
    return ch?.avatar || ch?.name || String(ctx.characterId ?? 'unknown');
}

/**
 * @typedef {Object} MailContact
 * @property {string} key
 * @property {string} name
 * @property {number} [characterIndex]
 * @property {boolean} [isActive]
 * @property {string} [description]
 * @property {string} [personality]
 * @property {string} [scenario]
 * @property {string} [examples] the card's example dialogue (mes_example)
 */

/** How much of each card field goes into mail / call prompts (characters). */
export const CARD_FIELD_LIMITS = Object.freeze({
    description: 12000,
    personality: 4000,
    scenario: 4000,
    examples: 8000,
});

/**
 * Trim card text to a budget, ending on a sentence (or line) instead of mid-word.
 * @param {unknown} text
 * @param {number} max
 */
export function clipCardText(text, max) {
    const s = String(text || '').trim();
    if (s.length <= max) {
        return s;
    }
    const cut = s.slice(0, max);
    const end = Math.max(
        cut.lastIndexOf('\n'),
        cut.lastIndexOf('. '),
        cut.lastIndexOf('! '),
        cut.lastIndexOf('? '),
        cut.lastIndexOf('."'),
    );
    // Only back up to a boundary when it keeps most of the budget.
    return (end > max * 0.7 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '')).trim();
}

/**
 * The card's example dialogue, tidied for a prompt (<START> separators become blank lines).
 * @param {unknown} raw
 */
function cleanExamples(raw) {
    const text = String(raw || '')
        .replace(/^\s*<START>\s*$/gim, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    return clipCardText(text, CARD_FIELD_LIMITS.examples);
}

function contactFromCharacter(ch, index, isActive = false) {
    if (!ch) {
        return null;
    }
    const data = ch.data || {};
    return {
        key: ch.avatar || ch.name || String(index),
        name: ch.name || data.name || `Character ${index}`,
        characterIndex: index,
        isActive,
        description: clipCardText(data.description || ch.description, CARD_FIELD_LIMITS.description),
        personality: clipCardText(data.personality || ch.personality, CARD_FIELD_LIMITS.personality),
        scenario: clipCardText(data.scenario || ch.scenario, CARD_FIELD_LIMITS.scenario),
        examples: cleanExamples(data.mes_example || ch.mes_example),
    };
}

/**
 * Find a character index for a group-member id (avatar filename, name, or index).
 * @param {any[]} characters
 * @param {string|number} memberId
 */
function findCharacterIndex(characters, memberId) {
    const needle = String(memberId ?? '').trim();
    if (!needle) {
        return -1;
    }
    let index = characters.findIndex((c) => c?.avatar === needle);
    if (index >= 0) {
        return index;
    }
    index = characters.findIndex((c) => c?.name === needle);
    if (index >= 0) {
        return index;
    }
    const asNum = Number(needle);
    if (Number.isInteger(asNum) && asNum >= 0 && asNum < characters.length) {
        return asNum;
    }
    return -1;
}

/**
 * Contacts for the To: picker — optional PhoneWave (D-Mail) plus active-chat characters.
 * Group chat → group members. Solo chat → the active character only.
 * PhoneWave appears first when D-Mail is on (dmailOn) (exact name: "PhoneWave (name subject to change)").
 */
export function listMailContacts() {
    const ctx = getContext();
    const characters = ctx.characters || [];
    /** @type {MailContact[]} */
    const contacts = [];
    const seen = new Set();

    const push = (contact) => {
        if (!contact?.key || seen.has(contact.key)) {
            return;
        }
        seen.add(contact.key);
        contacts.push(contact);
    };

    if (dmailOn()) {
        push(getPhoneWaveContact());
    }

    if (ctx.groupId) {
        const group = (ctx.groups || []).find((g) => g.id === ctx.groupId);
        const members = group?.members || [];
        for (const memberId of members) {
            const index = findCharacterIndex(characters, memberId);
            if (index >= 0) {
                const isActive = Number(ctx.characterId) === index;
                push(contactFromCharacter(characters[index], index, isActive));
            }
        }
    } else if (ctx.characterId != null && characters[ctx.characterId]) {
        push(contactFromCharacter(characters[ctx.characterId], Number(ctx.characterId), true));
    }

    const phoneWave = contacts.filter((c) => c.key === PHONEWAVE_KEY);
    const rest = contacts.filter((c) => c.key !== PHONEWAVE_KEY);
    rest.sort((a, b) => {
        if (a.isActive && !b.isActive) return -1;
        if (!a.isActive && b.isActive) return 1;
        return a.name.localeCompare(b.name);
    });

    return [...phoneWave, ...rest];
}

/**
 * Whether an email belongs to a given contact (for per-character chat injection).
 * @param {EmailMessage} email
 * @param {MailContact | { key?: string, name?: string } | null} contact
 */
export function emailInvolvesContact(email, contact) {
    if (!email || !contact) {
        return false;
    }
    const key = String(contact.key || '').trim();
    const name = String(contact.name || '').trim().toLowerCase();
    if (key && email.characterKey && email.characterKey === key) {
        return true;
    }
    if (name) {
        if (String(email.from || '').trim().toLowerCase() === name) {
            return true;
        }
        if (String(email.to || '').trim().toLowerCase() === name) {
            return true;
        }
    }
    if (key && (email.from === key || email.to === key)) {
        return true;
    }
    return false;
}

export function resolveMailContact(keyOrName) {
    if (isPhoneWaveContact(keyOrName)) {
        return getPhoneWaveContact();
    }
    const needle = String(keyOrName || '').trim();
    const contacts = listMailContacts();
    if (!needle) {
        // Prefer active chat character — never default To: to PhoneWave
        return contacts.find((c) => c.isActive && c.key !== PHONEWAVE_KEY)
            || contacts.find((c) => c.key !== PHONEWAVE_KEY)
            || contacts[0]
            || null;
    }
    if (isPlayerContact(needle)) {
        return findPlayerContact(needle);
    }
    return contacts.find((c) => c.key === needle)
        || contacts.find((c) => c.name.toLowerCase() === needle.toLowerCase())
        || findPlayerContact(needle)
        || null;
}

/** @typedef {'mailToCall' | 'callToMail' | 'callToCall'} CtxPickKind */

/**
 * Inject context: ids you ticked by hand for one feed (per chat).
 * @param {CtxPickKind} kind
 * @returns {string[]}
 */
export function getCtxPicks(kind) {
    const store = getMailStore();
    const picks = store.ctxPicks && typeof store.ctxPicks === 'object' ? store.ctxPicks : {};
    return Array.isArray(picks[kind]) ? [...picks[kind]] : [];
}

/**
 * Replace one feed's ticked ids.
 * @param {CtxPickKind} kind
 * @param {string[]} ids
 */
export async function setCtxPicks(kind, ids) {
    const store = getMailStore();
    if (!store.ctxPicks || typeof store.ctxPicks !== 'object') {
        store.ctxPicks = {};
    }
    store.ctxPicks[kind] = [...new Set(ids.map(String).filter(Boolean))];
    await persistMailStore();
}

/**
 * Tick or untick one item for a feed.
 * @param {CtxPickKind} kind
 * @param {string} id
 * @param {boolean} on
 */
export async function toggleCtxPick(kind, id, on) {
    const ids = new Set(getCtxPicks(kind));
    if (on) {
        ids.add(String(id));
    } else {
        ids.delete(String(id));
    }
    await setCtxPicks(kind, [...ids]);
}
