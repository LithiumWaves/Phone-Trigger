/**
 * RINE — writing and delivering characters' messages.
 *
 * You send → the chat's members "read" it and type → their reply arrives as 1–N short bubbles,
 * one after another. Lines you send meanwhile are answered together afterwards. Characters can
 * also start a conversation (initiative, or a <rine> tag from the main chat).
 */
import { getSettings, toast } from './settings.js';
import { resolveMailContact, getPersonaName, clipCardText } from './store.js';
import { listAddressBook, isRegistered, displayName } from './contacts.js';
import { isPhoneWaveContact } from './dmail.js';
import { buildCharCard, generateCharacterMail, buildChatSummary } from './generate.js';
import { mailContextForCall, callContextForMail } from './genContext.js';
import { parseJsonLoose } from './ui.js';
import { looksLikePromptEcho } from './email.js';
import { playAlertSound } from './audio.js';
import {
    getRineChat,
    addRineMessage,
    markUserMessagesRead,
    removeBurst,
    saveRine,
    ensureDm,
    listDms,
    rineLine,
    hiddenFromMemory,
    uid,
} from './rineStore.js';
import { allStamps, resolveStampId, stampListForPrompt } from './rineStamps.js';

/** @typedef {import('./rineStore.js').RineChat} RineChat */
/** @typedef {{ from: string, name: string, kind: 'text'|'stamp', text?: string, stamp?: string }} RineItem */

/** Chats a reply loop is running for. */
const responding = new Set();
/** chatId → name of who is typing (for the dots). */
const typing = new Map();

/** @type {(chatId: string) => boolean} */
let isChatOpen = () => false;
/** @type {(chatId: string) => void} */
let openChat = () => {};

/**
 * The app tells us which chat is on screen, and how to open one (from a notification).
 * @param {(chatId: string) => boolean} isOpen
 * @param {(chatId: string) => void} open
 */
export function setRineView(isOpen, open) {
    isChatOpen = isOpen;
    openChat = open;
}

/** Whether this client writes the characters' replies in a chat (multiplayer: the group's owner). */
let replyGate = (/** @type {RineChat} */ _chat) => true;

/** @param {(chat: RineChat) => boolean} fn */
export function setRineReplyGate(fn) {
    replyGate = fn;
}

/**
 * Someone else is typing (another player, or characters answered on another client).
 * @param {string} chatId
 * @param {string} name '' = stopped
 */
export function setRemoteTyping(chatId, name) {
    if (responding.has(chatId)) {
        return; // our own reply loop owns the dots
    }
    if (name) {
        typing.set(chatId, name);
    } else {
        typing.delete(chatId);
    }
    emitTyping(chatId);
}

/** Who is typing in a chat ('' = nobody). @param {string} chatId */
export function typingIn(chatId) {
    return typing.get(chatId) || '';
}

/** @param {string} chatId */
export function isRineBusy(chatId) {
    return responding.has(chatId);
}

function emitTyping(chatId) {
    try {
        document.dispatchEvent(new CustomEvent('pt:rine', { detail: { chatId, kind: 'typing' } }));
    } catch {
        // no DOM
    }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * People you can RINE: your address book (never PhoneWave; in a Multiplayer room, the other
 * players too). Characters who aren't in it aren't on your RINE.
 */
export function rineContacts() {
    return listAddressBook().filter((c) => c && !isPhoneWaveContact(c.key));
}

/** Someone in a chat is still on your phone (players always are while in the room). @param {string} key */
function onPhone(key) {
    return String(key).startsWith('mp:') || isRegistered(key);
}

/**
 * Whether a chat shows in RINE: one-on-one = that person is in your address book;
 * group = anyone in it is. (The PhoneWave chat is the app's business.)
 * @param {RineChat} chat
 */
export function rineChatVisible(chat) {
    if (!chat) {
        return false;
    }
    if (chat.kind === 'phonewave') {
        return true;
    }
    return chat.members.some((k) => onPhone(k));
}

/**
 * How a person shows on your phone (the name you saved them under).
 * @param {string} key
 * @param {string} [realName]
 */
export function rineName(key, realName = '') {
    return key === 'user' ? (realName || 'You') : displayName(key, realName) || realName || key;
}

/**
 * A chat member as a full contact (card fields), or a bare one if they left the chat.
 * @param {RineChat} chat
 * @param {string} key
 */
function memberContact(chat, key) {
    return resolveMailContact(key) || { key, name: chat.memberNames[key] || key };
}

/** Members who are characters (players, PhoneWave and you excluded). @param {RineChat} chat */
function characterMembers(chat) {
    if (chat.kind === 'phonewave') {
        return [];
    }
    return chat.members.filter((k) => !String(k).startsWith('mp:') && !isPhoneWaveContact(k)).map((k) => memberContact(chat, k));
}

/**
 * Lines from your other one-on-one chats with this person (a new conversation still knows them).
 * @param {RineChat} chat
 * @param {string} user
 */
function otherChatsBackground(chat, user) {
    if (chat.kind !== 'dm') {
        return [];
    }
    return listDms(chat.members[0])
        .filter((c) => c.id !== chat.id)
        .flatMap((c) => c.messages.filter((m) => !hiddenFromMemory(m)).map((m) => ({ at: m.at, line: rineLine(m, user) })))
        .sort((a, b) => a.at - b.at)
        .slice(-6)
        .map((l) => l.line);
}

/**
 * One member's card for the prompt; shorter in groups.
 * @param {any} contact
 * @param {boolean} group
 */
function memberCard(contact, group) {
    const c = group ? {
        ...contact,
        description: clipCardText(contact.description, 1800),
        personality: clipCardText(contact.personality, 600),
        scenario: '',
        examples: clipCardText(contact.examples, 900),
    } : contact;
    const card = buildCharCard(c, contact.name).charCard || '(no card)';
    // Each member's own name (a group prompt has several {{char}}s).
    return card.replace(/\{\{char\}\}/gi, contact.name).replace(/\{\{user\}\}/gi, getPersonaName());
}

/**
 * The prompt for the members' next messages.
 * @param {RineChat} chat
 * @param {{ mode?: 'reply' | 'start', guidance?: string, starter?: any }} [opts]
 *   start = a character opens the conversation (starter = who)
 */
export function buildRineReplyPrompt(chat, opts = {}) {
    const s = getSettings();
    const user = getPersonaName();
    const members = characterMembers(chat);
    const group = chat.kind === 'group';
    const max = Math.max(1, Math.min(8, Number(s.rineMaxBubbles) || 4));
    const names = members.map((m) => m.name);
    // D-RINEs they "received" stay out while D-Mail memory is unchecked.
    const msgs = chat.messages.filter((m) => !hiddenFromMemory(m));
    const lastReplyAt = msgs.map((m) => m.from !== 'user').lastIndexOf(true);
    const start = opts.mode === 'start';
    // Your lines since their last reply are listed once, as the thing to answer.
    const cut = start ? msgs.length : lastReplyAt + 1;
    const history = msgs.slice(0, cut).slice(-30).map((m) => rineLine(m, user));
    const unanswered = start ? [] : msgs.slice(cut).map((m) => rineLine(m, user));
    const earlier = otherChatsBackground(chat, user);

    const context = [];
    if (s.injectChatIntoMail) {
        const summary = buildChatSummary();
        if (summary) {
            context.push(`Recent story (context only — don't narrate it):\n${summary}`);
        }
    }
    if (!group && members[0]) {
        const mails = mailContextForCall(members[0]);
        const calls = callContextForMail(members[0]);
        for (const block of [mails, calls]) {
            if (block) {
                context.push(block);
            }
        }
    }

    const who = start ? (opts.starter?.name || names[0] || 'Someone') : names.join(', ');
    const task = start
        ? `${who} decides on their own to message ${group ? `the group "${chat.name}"` : user} now. Write what they send: 1–${Math.min(max, 3)} bubbles.${opts.guidance ? ` Topic / mood (don't quote it): ${opts.guidance}` : ' Something that fits them and the current situation.'}`
        : group
            ? `Write the group's next messages: only members who would plausibly answer reply (not everyone has to), and they may react to each other. ${max + 2} bubbles at most in total.`
            : `Write ${who}'s reply: 1–${max} bubbles. Answer what ${user} actually wrote.`;

    return [
        `You write RINE messages — RINE is a chat messenger on ${user}'s phone — for ${group ? `the group chat "${chat.name}" (members: ${names.join(', ')} and ${user})` : `${who}, chatting one-on-one with ${user}`}.`,
        'This is texting: short bubbles, casual, in each sender\'s own voice, speech patterns and attitude (slang, kaomoji or emoji only if it fits them). One thought per bubble. No narration, no actions in asterisks, no quotation marks around the message.',
        '',
        ...members.flatMap((m) => [`## ${m.name}`, memberCard(m, group), '']),
        ...context.flatMap((c) => [c, '']),
        ...(earlier.length ? [`From earlier RINE conversations between ${user} and ${who} (background — this is a separate, newer chat; don't repeat these):`, earlier.join('\n'), ''] : []),
        'Stamps (stickers) anyone may send instead of a text bubble — sparingly, most bubbles are text:',
        stampListForPrompt(),
        '',
        'The RINE conversation so far (oldest first):',
        history.length ? history.join('\n') : '(no messages yet)',
        '',
        ...(unanswered.length ? [`${user}'s new message${unanswered.length > 1 ? 's' : ''} to answer:`, unanswered.join('\n'), ''] : []),
        task,
        `Output ONLY a JSON array, e.g. [{"from":"${names[0] || 'Name'}","text":"…"},{"from":"${names[0] || 'Name'}","stamp":"heart"}] — "from" is the sender's exact name${group ? ` (one of: ${names.join(', ')})` : ''}.`,
    ].join('\n');
}

/**
 * Turn a model answer into bubbles from real members (unknown senders / stamps dropped).
 * @param {string} raw
 * @param {{ key: string, name: string }[]} members
 * @param {number} limit
 * @returns {{ items: RineItem[], echo: boolean }}
 */
export function parseRineReply(raw, members, limit) {
    const text = String(raw ?? '').replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, '').trim();
    if (looksLikePromptEcho(text) || /You write RINE messages/i.test(text)) {
        return { items: [], echo: true };
    }
    const find = (name) => {
        const n = String(name || '').trim().toLowerCase();
        if (!n) {
            return members.length === 1 ? members[0] : null;
        }
        return members.find((m) => m.name.toLowerCase() === n)
            || members.find((m) => m.name.toLowerCase().split(/\s+/)[0] === n.split(/\s+/)[0])
            || null;
    };
    /** @type {RineItem[]} */
    const items = [];
    const push = (who, body, stamp) => {
        if (!who) {
            return;
        }
        const st = stamp ? resolveStampId(stamp) : '';
        if (st) {
            items.push({ from: who.key, name: who.name, kind: 'stamp', stamp: st });
            return;
        }
        const t = String(body || '').replace(/^["“]|["”]$/g, '').trim().slice(0, 600);
        if (t) {
            items.push({ from: who.key, name: who.name, kind: 'text', text: t });
        }
    };
    let arr = parseJsonLoose(text);
    if (arr && !Array.isArray(arr)) {
        arr = Array.isArray(arr.messages) ? arr.messages : [arr];
    }
    if (Array.isArray(arr)) {
        for (const o of arr) {
            if (typeof o === 'string') {
                push(members.length === 1 ? members[0] : null, o, '');
            } else if (o && typeof o === 'object') {
                push(find(o.from || o.name || o.sender), o.text ?? o.message ?? o.body, o.stamp || o.sticker);
            }
        }
    } else {
        // Fallback: "Name: text" lines (a lone sender may skip the name).
        for (const line of text.split('\n')) {
            const m = line.match(/^\s*([^:\n]{1,40}):\s*(.+)$/);
            const who = m ? find(m[1]) : null;
            const body = who ? m[2] : (members.length === 1 && line.trim() ? line : '');
            const stamp = String(body).match(/^\[\s*stamp:\s*([^\]]+)\]$/i)?.[1] || '';
            push(who || (members.length === 1 ? members[0] : null), stamp ? '' : body, stamp);
        }
    }
    return { items: items.slice(0, limit), echo: false };
}

/**
 * Write the members' next bubbles (no delivery). Retries once on an echo or empty answer.
 * @param {RineChat} chat
 * @param {{ mode?: 'reply' | 'start', guidance?: string, starter?: any }} [opts]
 */
async function writeRine(chat, opts = {}) {
    const members = characterMembers(chat);
    if (!members.length) {
        return [];
    }
    const max = Math.max(1, Math.min(8, Number(getSettings().rineMaxBubbles) || 4));
    const limit = chat.kind === 'group' ? max + 2 : max;
    const prompt = buildRineReplyPrompt(chat, opts);
    const writer = opts.starter || members[0];
    let echoed = false;
    for (let attempt = 0; attempt < 2; attempt++) {
        const raw = await generateCharacterMail(prompt, writer, { what: 'rine' });
        const { items, echo } = parseRineReply(raw, members, limit);
        if (echo) {
            echoed = true;
            continue;
        }
        if (items.length) {
            return items;
        }
    }
    if (echoed) {
        throw new Error('The model repeated the RINE prompt instead of writing messages. Try again (or another model).');
    }
    return [];
}

/** How long a bubble takes to "type". @param {RineItem} item */
function typingMs(item) {
    const speed = Number(getSettings().rineTypingSpeed ?? 1);
    if (!Number.isFinite(speed) || speed <= 0) {
        return 0;
    }
    const base = item.kind === 'stamp' ? 700 : Math.min(4200, 650 + String(item.text || '').length * 45);
    return Math.round(base / speed);
}

/**
 * Bubbles arrive one after another, each after its typing time.
 * @param {string} chatId
 * @param {RineItem[]} items
 * @param {string} via
 */
async function deliver(chatId, items, via) {
    const burst = uid('rb');
    let alerted = false;
    for (const item of items) {
        if (!getRineChat(chatId)) {
            break; // chat deleted meanwhile
        }
        typing.set(chatId, item.name);
        emitTyping(chatId);
        await sleep(typingMs(item));
        const open = isChatOpen(chatId);
        const msg = addRineMessage(chatId, { ...item, via, burst }, { open });
        if (msg && !open) {
            notifyRine(chatId, msg, !alerted);
            alerted = true;
        }
    }
    typing.delete(chatId);
    emitTyping(chatId);
    await saveRine();
}

/**
 * A message arrived while its chat isn't on screen.
 * @param {string} chatId
 * @param {import('./rineStore.js').RineMessage} msg
 * @param {boolean} withSound
 */
export function notifyRine(chatId, msg, withSound = true) {
    const chat = getRineChat(chatId);
    if (!chat) {
        return;
    }
    const name = rineName(msg.from, msg.name);
    const where = chat.kind === 'group' ? `${chat.name} · ${name}` : chat.title ? `${name} · ${chat.title}` : name;
    const preview = msg.kind === 'stamp' ? 'sent a stamp' : String(msg.text || '');
    toast(preview, 'rine', `RINE · ${where}`, { onClick: () => openChat(chatId) });
    if (withSound) {
        void playAlertSound(String(getSettings().rineToneId || 'blip'), msg.from);
    }
}

/**
 * Answer the chat (looping while you keep writing).
 * @param {string} chatId
 */
export async function respondIn(chatId) {
    if (responding.has(chatId)) {
        return; // the running loop picks up new lines
    }
    responding.add(chatId);
    try {
        for (let round = 0; round < 3; round++) {
            const chat = getRineChat(chatId);
            if (!chat || !characterMembers(chat).length || !replyGate(chat)) {
                return;
            }
            const userCount = chat.messages.filter((m) => m.from === 'user').length;
            // They've read it and are typing.
            markUserMessagesRead(chatId);
            typing.set(chatId, chat.kind === 'dm' ? (characterMembers(chat)[0]?.name || '…') : '…');
            emitTyping(chatId);
            let items = [];
            try {
                items = await writeRine(chat);
            } catch (err) {
                console.error('[Phone Trigger] RINE reply failed', err);
                toast(err?.message || 'RINE reply failed', 'error', 'RINE');
            }
            typing.delete(chatId);
            emitTyping(chatId);
            if (items.length) {
                await deliver(chatId, items, 'reply');
            }
            const now = getRineChat(chatId);
            if (!now || now.messages.filter((m) => m.from === 'user').length === userCount) {
                return;
            }
        }
    } finally {
        responding.delete(chatId);
        typing.delete(chatId);
        emitTyping(chatId);
    }
}

/**
 * You send a text or a stamp; the members answer.
 * @param {string} chatId
 * @param {{ text?: string, stamp?: string }} what
 */
export async function sendUserRine(chatId, what) {
    const text = String(what.text || '').trim();
    const stamp = what.stamp ? resolveStampId(what.stamp) : '';
    if (!text && !stamp) {
        return null;
    }
    const msg = addRineMessage(chatId, stamp
        ? { from: 'user', name: getPersonaName(), kind: 'stamp', stamp }
        : { from: 'user', name: getPersonaName(), kind: 'text', text }, { open: true });
    await saveRine();
    const chat = getRineChat(chatId);
    if (chat && characterMembers(chat).length && replyGate(chat)) {
        void respondIn(chatId);
    }
    return msg;
}

/** The latest reply burst that can be written again (it is the last thing in the chat). @param {string} chatId */
export function lastBurst(chatId) {
    const chat = getRineChat(chatId);
    if (!chat || chat.kind === 'phonewave' || !replyGate(chat)) {
        return '';
    }
    const last = chat.messages[chat.messages.length - 1];
    return last && last.from !== 'user' && last.burst && !String(last.from).startsWith('mp:') ? last.burst : '';
}

/**
 * Write the last reply burst again.
 * @param {string} chatId
 */
export async function regenerateLastBurst(chatId) {
    const burst = lastBurst(chatId);
    if (!burst || responding.has(chatId)) {
        return false;
    }
    const gone = removeBurst(chatId, burst);
    const via = gone[0]?.via || 'reply';
    const chat = getRineChat(chatId);
    if (!chat) {
        return false;
    }
    if (via === 'reply') {
        await respondIn(chatId);
        return true;
    }
    responding.add(chatId);
    try {
        const starter = memberContact(chat, gone[0].from);
        typing.set(chatId, starter.name);
        emitTyping(chatId);
        const items = await writeRine(chat, { mode: 'start', starter });
        typing.delete(chatId);
        if (items.length) {
            await deliver(chatId, items, via);
        }
    } catch (err) {
        toast(err?.message || 'RINE failed', 'error', 'RINE');
    } finally {
        responding.delete(chatId);
        typing.delete(chatId);
        emitTyping(chatId);
    }
    return true;
}

/**
 * A character starts a conversation on their own (initiative), one-on-one.
 * @param {{ key: string, name: string }} contact
 * @param {{ guidance?: string }} [opts]
 */
export async function deliverInitiativeRine(contact, opts = {}) {
    const chat = ensureDm(contact);
    if (responding.has(chat.id)) {
        return null;
    }
    responding.add(chat.id);
    try {
        const items = await writeRine(chat, { mode: 'start', guidance: opts.guidance, starter: memberContact(chat, contact.key) });
        if (!items.length) {
            return null;
        }
        await deliver(chat.id, items, 'initiative');
        return chat;
    } finally {
        responding.delete(chat.id);
    }
}

/**
 * Force a RINE: a character messages you now, about what you guide them to.
 * @param {{ key: string, name: string }} contact who writes
 * @param {{ chatId?: string, guidance?: string }} [opts] chatId = that chat (a group, or one of
 *   your one-on-one chats with them); none = your latest one-on-one chat with them
 * @returns {Promise<RineChat>}
 */
export async function forceRine(contact, opts = {}) {
    const chat = opts.chatId ? getRineChat(opts.chatId) : ensureDm(contact);
    if (!chat || chat.kind === 'phonewave') {
        throw new Error('That chat is gone');
    }
    if (!chat.members.includes(contact.key)) {
        throw new Error(`${rineName(contact.key, contact.name)} isn't in that chat`);
    }
    if (!replyGate(chat)) {
        throw new Error("Only the group's owner can make its members write");
    }
    if (responding.has(chat.id)) {
        throw new Error('Someone is already typing there');
    }
    responding.add(chat.id);
    try {
        const starter = memberContact(chat, contact.key);
        typing.set(chat.id, starter.name);
        emitTyping(chat.id);
        const items = await writeRine(chat, { mode: 'start', guidance: String(opts.guidance || '').trim(), starter });
        typing.delete(chat.id);
        emitTyping(chat.id);
        if (!items.length) {
            throw new Error('Nothing came back — try again');
        }
        await deliver(chat.id, items, 'initiative');
        return chat;
    } finally {
        responding.delete(chat.id);
        typing.delete(chat.id);
        emitTyping(chat.id);
    }
}

/**
 * A message from the main chat (<rine> tag): delivered as-is.
 * @param {string} chatId
 * @param {RineItem} item
 */
export async function deliverFromChat(chatId, item) {
    const open = isChatOpen(chatId);
    const msg = addRineMessage(chatId, { ...item, via: 'chat' }, { open });
    await saveRine();
    if (msg && !open) {
        notifyRine(chatId, msg);
    }
    return msg;
}

export { allStamps };
