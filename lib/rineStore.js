/**
 * RINE (the messenger) data, kept per chat in chat metadata. No UI here, so time leaps and
 * worldline shifts can work on it.
 *
 * meta.rine = { chats: { [id]: RineChat } }
 * RineChat = { id, kind: 'dm'|'group'|'phonewave', name, members: [contactKey], memberNames: { [key]: name },
 *              messages: RineMessage[], unread, lastAt, createdAt, owner?, title? }
 * RineMessage = { id, from: contactKey | 'user', name, kind: 'text'|'stamp', text?, stamp?,
 *                 at, storyTime?, readAt?, via?: 'reply'|'initiative'|'chat'|'player'|'drine', burst?,
 *                 drine?: { group, part, total, to? } }
 * burst = id shared by the bubbles of one reply (regenerating replaces a whole burst).
 * A dm can have several chats with the same person; `title` names one (optional).
 * kind 'phonewave' = the D-RINE chat (id PHONEWAVE_CHAT_ID): D-Mails written in RINE.
 */
import { getMailStore, persistMailStore } from './store.js';
import { getSettings, getContext } from './settings.js';
import { storyStamp } from './storyClock.js';

const MAX_MESSAGES = 400;

/** The PhoneWave chat in RINE (D-RINE). */
export const PHONEWAVE_CHAT_ID = 'rine_phonewave';

/** @typedef {{ id: string, from: string, name: string, kind: 'text'|'stamp', text?: string, stamp?: string, at: number, storyTime?: string, readAt?: number, via?: string, burst?: string, edited?: number, ghostText?: string, drine?: { group: string, part?: number, total?: number, to?: string } }} RineMessage */
/** @typedef {{ id: string, kind: 'dm'|'group'|'phonewave', name: string, members: string[], memberNames: Record<string, string>, messages: RineMessage[], unread: number, lastAt: number, createdAt: number, owner?: string, title?: string, remoteThread?: string }} RineChat */

export function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** @returns {{ chats: Record<string, RineChat> }} */
export function getRineData() {
    const m = getMailStore();
    if (!m.rine || typeof m.rine !== 'object') {
        m.rine = { chats: {} };
    }
    if (!m.rine.chats || typeof m.rine.chats !== 'object') {
        m.rine.chats = {};
    }
    return m.rine;
}

// —— On / off ——

/**
 * RINE is on in this chat: on globally, not switched off here, and not waiting for the
 * new-chat question (store.rineOn: true | false | 'ask'; missing = on).
 */
export function rineOn() {
    try {
        if (getSettings().rineEnabled === false) {
            return false;
        }
        const v = getMailStore().rineOn;
        return v !== false && v !== 'ask';
    } catch {
        return false;
    }
}

/** This chat is waiting for "Does this story have RINE?". */
export function rinePending() {
    try {
        return getSettings().rineEnabled !== false && getMailStore().rineOn === 'ask';
    } catch {
        return false;
    }
}

/**
 * Switch RINE on or off for this chat (its messages are kept either way).
 * @param {boolean} on
 */
export async function setRineOn(on) {
    getMailStore().rineOn = Boolean(on);
    await persistMailStore();
    emit({ kind: 'chat' });
    try {
        document.dispatchEvent(new CustomEvent('pt:features-changed'));
    } catch {
        // no DOM
    }
}

/**
 * A chat was opened: a brand-new one waits for the RINE question (when asking is on).
 * Chats people already have stay as they are (undecided = on).
 */
export function markNewChatForRine() {
    const s = getSettings();
    const store = getMailStore();
    if (store.rineOn !== undefined || s.rineEnabled === false || s.rineAskOnNewChat === false) {
        return false;
    }
    const chatLen = (getContext().chat || []).length;
    const hasPhone = (store.emails || []).length || (store.calls || []).length || Object.keys(store.rine?.chats || {}).length;
    if (chatLen > 2 || hasPhone) {
        return false;
    }
    store.rineOn = 'ask';
    void persistMailStore();
    return true;
}

export async function saveRine() {
    await persistMailStore();
}

function emit(detail) {
    try {
        document.dispatchEvent(new CustomEvent('pt:rine', { detail }));
    } catch {
        // no DOM
    }
}

/** Chats, most recent first. */
export function listRineChats() {
    return Object.values(getRineData().chats).sort((a, b) => (b.lastAt || b.createdAt || 0) - (a.lastAt || a.createdAt || 0));
}

/** @param {string} id */
export function getRineChat(id) {
    return getRineData().chats[id] || null;
}

/** All one-on-one chats with someone, most recent first. @param {string} key */
export function listDms(key) {
    return Object.values(getRineData().chats)
        .filter((c) => c.kind === 'dm' && c.members[0] === key)
        .sort((a, b) => (b.lastAt || b.createdAt || 0) - (a.lastAt || a.createdAt || 0));
}

/** Your latest one-on-one chat with someone, if there is one. @param {string} key */
export function findDm(key) {
    return listDms(key)[0] || null;
}

/**
 * Your latest one-on-one chat with a contact (made if there's none).
 * @param {{ key: string, name: string }} contact
 */
export function ensureDm(contact) {
    const found = findDm(contact.key);
    if (found) {
        if (contact.name && found.memberNames[contact.key] !== contact.name) {
            found.memberNames[contact.key] = contact.name;
            found.name = contact.name;
        }
        return found;
    }
    return createDm(contact);
}

/**
 * A new one-on-one chat with someone (even if you already have one with them).
 * @param {{ key: string, name: string }} contact
 * @param {{ title?: string, id?: string }} [opts]
 */
export function createDm(contact, opts = {}) {
    const id = opts.id || uid('rdm');
    /** @type {RineChat} */
    const chat = {
        id,
        kind: 'dm',
        name: contact.name,
        members: [contact.key],
        memberNames: { [contact.key]: contact.name },
        messages: [],
        unread: 0,
        lastAt: 0,
        createdAt: Date.now(),
    };
    const title = String(opts.title || '').trim().slice(0, 40);
    if (title) {
        chat.title = title;
    }
    getRineData().chats[id] = chat;
    emit({ chatId: id, kind: 'chat' });
    return chat;
}

/** Name a one-on-one chat ('' = just their name). @param {string} id @param {string} title */
export function setChatTitle(id, title) {
    const chat = getRineChat(id);
    if (!chat || chat.kind !== 'dm') {
        return null;
    }
    const t = String(title || '').trim().slice(0, 40);
    if (t) {
        chat.title = t;
    } else {
        delete chat.title;
    }
    emit({ chatId: id, kind: 'chat' });
    return chat;
}

/**
 * The PhoneWave chat (D-RINE), made if needed.
 * @param {{ key: string, name: string }} phonewave
 */
export function ensurePhoneWaveChat(phonewave) {
    const r = getRineData();
    let chat = r.chats[PHONEWAVE_CHAT_ID];
    if (!chat) {
        chat = {
            id: PHONEWAVE_CHAT_ID,
            kind: 'phonewave',
            name: phonewave.name,
            members: [phonewave.key],
            memberNames: { [phonewave.key]: phonewave.name },
            messages: [],
            unread: 0,
            lastAt: 0,
            createdAt: Date.now(),
        };
        r.chats[PHONEWAVE_CHAT_ID] = chat;
    } else if (phonewave.name && chat.memberNames[phonewave.key] !== phonewave.name) {
        chat.memberNames[phonewave.key] = phonewave.name;
        chat.name = phonewave.name;
    }
    return chat;
}

/**
 * A D-RINE someone's character "remembers" (left out of memory and prompts while
 * D-Mail memory is unchecked).
 * @param {RineMessage} m
 */
export function hiddenFromMemory(m) {
    return Boolean(m?.drine) && getSettings().dmailMemoryUnchecked !== false;
}

/**
 * @param {string} name
 * @param {{ key: string, name: string }[]} members
 * @param {{ id?: string, owner?: string }} [opts]
 */
export function createGroup(name, members, opts = {}) {
    const id = opts.id || uid('rgr');
    /** @type {RineChat} */
    const chat = {
        id,
        kind: 'group',
        name: String(name || '').trim().slice(0, 40) || 'Group',
        members: members.map((m) => m.key),
        memberNames: Object.fromEntries(members.map((m) => [m.key, m.name])),
        messages: [],
        unread: 0,
        lastAt: 0,
        createdAt: Date.now(),
    };
    if (opts.owner) {
        chat.owner = opts.owner;
    }
    getRineData().chats[id] = chat;
    emit({ chatId: id, kind: 'chat' });
    return chat;
}

/**
 * @param {string} id
 * @param {{ name?: string, members?: { key: string, name: string }[] }} patch
 */
export function updateGroup(id, patch) {
    const chat = getRineChat(id);
    if (!chat || chat.kind !== 'group') {
        return null;
    }
    if (patch.name != null) {
        chat.name = String(patch.name).trim().slice(0, 40) || chat.name;
    }
    if (patch.members) {
        chat.members = patch.members.map((m) => m.key);
        chat.memberNames = { ...chat.memberNames, ...Object.fromEntries(patch.members.map((m) => [m.key, m.name])) };
    }
    emit({ chatId: id, kind: 'chat' });
    return chat;
}

/** @param {string} id */
export function deleteRineChat(id) {
    delete getRineData().chats[id];
    emit({ chatId: id, kind: 'chat' });
}

/**
 * Add a message to a chat (unread when it isn't yours and the chat isn't open).
 * @param {string} chatId
 * @param {Partial<RineMessage> & { from: string }} data
 * @param {{ open?: boolean }} [opts] open = the chat is on screen (stays read)
 */
export function addRineMessage(chatId, data, opts = {}) {
    const chat = getRineChat(chatId);
    if (!chat) {
        return null;
    }
    /** @type {RineMessage} */
    const msg = {
        id: data.id || uid('rm'),
        from: data.from,
        name: String(data.name || chat.memberNames[data.from] || (data.from === 'user' ? 'You' : 'Someone')),
        kind: data.kind === 'stamp' ? 'stamp' : 'text',
        at: data.at || Date.now(),
        storyTime: data.storyTime || storyStamp(),
    };
    if (msg.kind === 'stamp') {
        msg.stamp = String(data.stamp || '');
    } else {
        // D-RINE parts keep their spaces (a split can end or start with one).
        msg.text = data.drine ? String(data.text || '') : String(data.text || '').trim();
    }
    for (const k of ['via', 'burst', 'readAt', 'drine']) {
        if (data[k] != null) {
            msg[k] = data[k];
        }
    }
    chat.messages.push(msg);
    if (chat.messages.length > MAX_MESSAGES) {
        chat.messages.splice(0, chat.messages.length - MAX_MESSAGES);
    }
    chat.lastAt = msg.at;
    if (msg.from !== 'user' && !opts.open) {
        chat.unread = (chat.unread || 0) + 1;
    }
    emit({ chatId, kind: 'message', message: msg });
    return msg;
}

/** Your messages in a chat count as read from now. @param {string} chatId */
export function markUserMessagesRead(chatId) {
    const chat = getRineChat(chatId);
    if (!chat) {
        return;
    }
    const now = Date.now();
    for (const m of chat.messages) {
        if (m.from === 'user' && !m.readAt) {
            m.readAt = now;
        }
    }
    emit({ chatId, kind: 'read' });
}

/** You opened the chat. @param {string} chatId */
export function markChatRead(chatId) {
    const chat = getRineChat(chatId);
    if (chat && chat.unread) {
        chat.unread = 0;
        emit({ chatId, kind: 'seen' });
    }
}

export function unreadTotal() {
    return Object.values(getRineData().chats).reduce((n, c) => n + (c.unread || 0), 0);
}

/**
 * Change what a message says (yours or anyone's). Stamps can't be edited.
 * @param {string} chatId
 * @param {string} msgId
 * @param {string} text
 * @returns {RineMessage | null} the message, or null when there was nothing to change
 */
export function editRineMessage(chatId, msgId, text) {
    const m = getRineChat(chatId)?.messages.find((x) => x.id === msgId);
    if (!m || m.kind === 'stamp') {
        return null;
    }
    const next = m.drine ? String(text || '') : String(text || '').trim();
    if (!next.trim()) {
        return null;
    }
    if (next !== m.text) {
        m.text = next;
        m.edited = Date.now();
        delete m.ghostText; // the old worldline's wording no longer applies
        emit({ chatId, kind: 'edit', message: m });
    }
    return m;
}

/**
 * Delete one message (yours or anyone's).
 * @param {string} chatId
 * @param {string} msgId
 * @returns {boolean} deleted
 */
export function deleteRineMessage(chatId, msgId) {
    const chat = getRineChat(chatId);
    const i = chat ? chat.messages.findIndex((x) => x.id === msgId) : -1;
    if (!chat || i < 0) {
        return false;
    }
    // Unread = the latest messages from others; one of those going takes the count down.
    if (chat.unread && chat.messages[i].from !== 'user') {
        const othersFromHere = chat.messages.slice(i).filter((x) => x.from !== 'user').length;
        if (othersFromHere <= chat.unread) {
            chat.unread -= 1;
        }
    }
    chat.messages.splice(i, 1);
    chat.lastAt = chat.messages[chat.messages.length - 1]?.at || chat.createdAt;
    emit({ chatId, kind: 'chat' });
    return true;
}

/**
 * Remove one reply burst (to write it again).
 * @param {string} chatId
 * @param {string} burst
 */
export function removeBurst(chatId, burst) {
    const chat = getRineChat(chatId);
    if (!chat || !burst) {
        return [];
    }
    const gone = chat.messages.filter((m) => m.burst === burst);
    chat.messages = chat.messages.filter((m) => m.burst !== burst);
    chat.lastAt = chat.messages[chat.messages.length - 1]?.at || chat.createdAt;
    emit({ chatId, kind: 'chat' });
    return gone;
}

/**
 * A message as one line of text ("Name: text" / "Name: [stamp: heart]").
 * @param {RineMessage} m
 * @param {string} userName
 */
export function rineLine(m, userName) {
    const who = m.from === 'user' ? userName : m.name;
    return `${who}: ${m.kind === 'stamp' ? `[stamp: ${m.stamp}]` : m.text}`;
}

/**
 * Recent RINE lines involving someone (their DM and groups they're in), oldest first.
 * @param {{ key?: string, name?: string } | null} contact
 * @param {number} n
 * @param {string} userName
 */
export function rineLinesWith(contact, n, userName) {
    const key = String(contact?.key || '');
    const name = String(contact?.name || '').toLowerCase();
    const chats = Object.values(getRineData().chats).filter((c) => c.kind !== 'phonewave' && (c.members.includes(key)
        || Object.values(c.memberNames || {}).some((v) => String(v).toLowerCase() === name)));
    /** @type {{ at: number, line: string }[]} */
    const lines = [];
    for (const c of chats) {
        for (const m of c.messages.filter((x) => !hiddenFromMemory(x)).slice(-n)) {
            const where = c.kind === 'group' ? `[${c.name}] ` : '';
            lines.push({ at: m.at, line: `${where}${rineLine(m, userName)}` });
        }
    }
    return lines.sort((a, b) => a.at - b.at).slice(-n).map((l) => l.line);
}

/**
 * Time leap: drop what was written after the leap point.
 * @param {any} metaObj
 * @param {number | null} anchorTs
 * @param {string} [toTime] story time
 */
export function pruneRineAfter(metaObj, anchorTs, toTime) {
    const r = metaObj?.rine;
    if (!r?.chats) {
        return;
    }
    const after = (m) => (m.storyTime && toTime ? String(m.storyTime) > toTime : anchorTs != null && (m.at || 0) > anchorTs);
    for (const [id, chat] of Object.entries(r.chats)) {
        chat.messages = (chat.messages || []).filter((m) => !after(m));
        if (!chat.messages.length && anchorTs != null && (chat.createdAt || 0) > anchorTs) {
            delete r.chats[id];
            continue;
        }
        chat.unread = Math.min(chat.unread || 0, chat.messages.filter((m) => m.from !== 'user').length);
        chat.lastAt = chat.messages[chat.messages.length - 1]?.at || chat.createdAt || 0;
    }
}
