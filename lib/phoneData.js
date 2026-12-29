/**
 * Character phones — what is on someone else's handset.
 *
 * Stored per chat in `phone_trigger.phones[ownerKey]` (so Time Leap branches carry and
 * prune it like your own mail). Their mail with you is never copied: it is mirrored live
 * from your mailbox with the direction flipped. Everything else (threads with other people,
 * call log) is generated once from their card and the story, then kept.
 */
import { getSettings, getContext, toast } from './settings.js';
import { getMailStore, persistMailStore, getPersonaName, listMailContacts, getEmails, extractMailKeywords } from './store.js';
import { isPhoneWaveContact, getWorldlineFacts } from './dmail.js';
import { generateMailText, generateCharacterMail, buildChatSummary, buildMailReplyPrompt } from './generate.js';
import { receiveEmail, parseGeneratedEmail, writeCharacterMail } from './email.js';
import { extractJson } from './phoneSpec.js';
import { listRineChats, rineOn } from './rineStore.js';
import { storyStamp, isStoryClockActive, getStoryDate, toLocalInput, fromLocalInput, formatStoryTime, storyNowText } from './storyClock.js';

/** Whether this phone shows story time (the story clock runs and the phone follows it). */
function onStoryClock() {
    return getSettings().storyClockOnPhone !== false && isStoryClockActive();
}

/**
 * When a mail or call happened, in ms: its story time when the phone shows story time,
 * otherwise the real time it was made. Sorting and labels both use this.
 * @param {{ storyTime?: string, timestamp?: number, at?: number }} item
 */
export function ownerWhenMs(item) {
    if (item?.storyTime && getSettings().storyClockOnPhone !== false) {
        const d = fromLocalInput(item.storyTime);
        if (d) {
            return d.getTime();
        }
    }
    return Number(item?.timestamp ?? item?.at) || 0;
}

/**
 * "Aug 13, 19:56" for a mail or call on someone's phone.
 * @param {{ storyTime?: string, timestamp?: number, at?: number }} item
 */
export function ownerWhenText(item) {
    if (item?.storyTime && getSettings().storyClockOnPhone !== false) {
        return formatStoryTime(item.storyTime);
    }
    const ts = Number(item?.timestamp ?? item?.at);
    try {
        return ts ? new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    } catch {
        return '';
    }
}

/**
 * The recent story for a prompt that writes someone's phone. On a story clock each line carries
 * when it happened, and the model is told to date what it writes after the moments it mentions.
 * @param {number} n
 */
function storySummary(n) {
    const stamped = onStoryClock();
    const text = buildChatSummary(n, { stamps: stamped });
    if (!text) {
        return '';
    }
    return stamped && /^\[/m.test(text)
        ? `Recent story (each line starts with when it happened):\n${text}\nAnything on the phone that mentions one of these moments must be dated AFTER it; anything dated before a moment knows nothing about it.`
        : `Recent story:\n${text}`;
}

/**
 * The story time some hours before now ('' without a story clock).
 * @param {number} hours
 */
function storyHoursAgo(hours) {
    return onStoryClock() ? toLocalInput(new Date(getStoryDate().getTime() - hours * 3600000)) : undefined;
}

/**
 * @typedef {{
 *   id: string,
 *   direction: 'in' | 'out',
 *   from: string,
 *   to: string,
 *   subject: string,
 *   body: string,
 *   timestamp: number,
 *   read: boolean,
 *   mirror?: boolean,
 *   byUser?: boolean,
 *   shown?: boolean,
 *   edited?: boolean,
 * }} OwnerMail
 * @typedef {{ id: string, with: string, kind: 'in' | 'out' | 'missed', at: number, seconds: number, note: string }} OwnerCall
 * @typedef {{ t: number, kind: 'read' | 'sent' | 'shown' | 'opened' | 'edited' | 'deleted' | 'called', text: string }} SnoopEntry
 * @typedef {{ id: string, from: string, text: string, at: number, storyTime?: string, byUser?: boolean }} OwnerRineMsg
 * @typedef {{ id: string, name: string, group: boolean, members: string[], messages: OwnerRineMsg[], unread: number, mirror?: boolean, shown?: boolean }} OwnerRineChat
 *   name = the other person (one-on-one) or the group's name; members = everyone but the owner;
 *   from = a member's name, or the owner's
 * @typedef {{
 *   mails: OwnerMail[],
 *   calls: OwnerCall[],
 *   seededAt: number,
 *   log: SnoopEntry[],
 *   hidden: string[],
 *   edits: Record<string, { subject: string, body: string }>,
 * }} OwnerPhone
 * hidden / edits apply to mirrored mail (your own mail with them): changed on their phone only.
 */

export const SNOOP_PROMPT_KEY = 'phone_trigger_snoop';

/** @param {string} prefix */
function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** @param {unknown} v @param {number} max */
function clip(v, max) {
    return String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * Key for someone who may not be a chat character (e.g. "FB").
 * @param {string} name
 */
export function npcKey(name) {
    return `npc:${String(name || '').trim().toLowerCase()}`;
}

/**
 * Resolve a name or key to a phone owner. Unknown names become story-only owners.
 * @param {string} nameOrKey
 * @returns {{ key: string, name: string } | null}
 */
export function resolveOwner(nameOrKey) {
    const needle = String(nameOrKey || '').trim();
    if (!needle || isPhoneWaveContact(needle)) {
        return null;
    }
    const persona = getPersonaName();
    if (needle.toLowerCase() === persona.toLowerCase()) {
        return null; // that's your own phone
    }
    const contacts = listMailContacts().filter((c) => !isPhoneWaveContact(c.key));
    const hit = contacts.find((c) => c.key === needle)
        || contacts.find((c) => c.name.toLowerCase() === needle.toLowerCase())
        || contacts.find((c) => c.name.toLowerCase().split(/\s+/)[0] === needle.toLowerCase());
    if (hit) {
        return { key: hit.key, name: hit.name };
    }
    if (needle.startsWith('npc:')) {
        return { key: needle, name: needle.slice(4).replace(/^\w/, (m) => m.toUpperCase()) };
    }
    return { key: npcKey(needle), name: needle.slice(0, 40) };
}

/**
 * @param {string} key
 * @returns {OwnerPhone}
 */
function book(key) {
    const meta = getMailStore();
    if (!meta.phones || typeof meta.phones !== 'object') {
        meta.phones = {};
    }
    if (!meta.phones[key]) {
        meta.phones[key] = { mails: [], calls: [], seededAt: 0, log: [], hidden: [], edits: {}, rine: [], rineSeededAt: 0 };
    }
    const b = meta.phones[key];
    b.mails = Array.isArray(b.mails) ? b.mails : [];
    b.calls = Array.isArray(b.calls) ? b.calls : [];
    b.log = Array.isArray(b.log) ? b.log : [];
    b.hidden = Array.isArray(b.hidden) ? b.hidden : [];
    b.edits = b.edits && typeof b.edits === 'object' ? b.edits : {};
    b.rine = Array.isArray(b.rine) ? b.rine : [];
    // Corrected times of what is mirrored from your own phone (their side only): id → patch
    b.times = b.times && typeof b.times === 'object' ? b.times : {};
    return b;
}

// —— Their RINE ——

/**
 * Your own RINE chats with them, seen from their side: one-on-one chats and groups they're in.
 * @param {string} key
 * @param {string} name
 * @returns {OwnerRineChat[]}
 */
function mirroredRine(key, name) {
    const persona = getPersonaName() || 'You';
    const { times } = book(key);
    /** @type {OwnerRineChat[]} */
    const out = [];
    let chats = [];
    try {
        chats = listRineChats();
    } catch {
        return out;
    }
    for (const c of chats) {
        if (c.kind === 'phonewave' || !c.members?.includes(key) || !c.messages?.length) {
            continue;
        }
        const group = c.kind === 'group';
        const others = [persona, ...c.members.filter((k) => k !== key).map((k) => c.memberNames?.[k] || k)];
        out.push({
            id: `mirror:${c.id}`,
            name: group ? c.name : (c.title ? `${persona} · ${c.title}` : persona),
            group,
            members: others,
            messages: c.messages.map((m) => ({
                id: m.id,
                from: m.from === 'user' ? persona : m.from === key ? name : (m.name || c.memberNames?.[m.from] || '?'),
                text: m.kind === 'stamp' ? '(a stamp)' : String(m.text || ''),
                at: m.at,
                storyTime: m.storyTime,
                ...(times[`rine:${m.id}`] || {}),
            })).sort((x, y) => ownerWhenMs(x) - ownerWhenMs(y)),
            unread: 0,
            mirror: true,
        });
    }
    return out;
}

/** @param {OwnerRineChat} c */
function lastRineMs(c) {
    const m = c.messages[c.messages.length - 1];
    return m ? ownerWhenMs(m) : 0;
}

/**
 * Their RINE chats, newest first: what's on their phone plus their chats with you.
 * @param {string} key
 * @param {string} name
 * @returns {OwnerRineChat[]}
 */
export function listOwnerRine(key, name) {
    return [...book(key).rine, ...mirroredRine(key, name)].sort((a, b) => lastRineMs(b) - lastRineMs(a));
}

/** @param {string} key @param {string} name @param {string} id */
export function getOwnerRine(key, name, id) {
    return listOwnerRine(key, name).find((c) => c.id === id) || null;
}

/** RINE is in this story and they have it filled in. @param {string} key */
export function isRineSeeded(key) {
    return Boolean(book(key).rineSeededAt);
}

/**
 * Open one of their RINE chats: mark it read and remember what you saw.
 * @param {string} key
 * @param {string} name
 * @param {string} id
 */
export async function readOwnerRine(key, name, id) {
    const chat = getOwnerRine(key, name, id);
    if (!chat) {
        return null;
    }
    const stored = book(key).rine.find((c) => c.id === id);
    if (stored) {
        stored.unread = 0;
    }
    if (chat.mirror) {
        await persistMailStore();
        return chat;
    }
    const gist = chat.messages.slice(-4).map((m) => `${m.from}: ${clip(m.text, 70)}`).join(' / ');
    await logSnoop(key, 'read', `read ${name}'s RINE ${chat.group ? `group "${chat.name}"` : `chat with ${chat.name}`} — ${clip(gist, 200)}`);
    return chat;
}

/**
 * Turn the model's RINE chats into stored ones.
 * @param {string} key
 * @param {string} name
 * @param {any[]} list [{ with?, group?, members?, messages: [{ from, text, minutesAgo? }] }]
 * @param {{ shown?: boolean }} [opts]
 * @returns {string[]} ids of the chats added or extended
 */
function storeRineChats(key, name, list, opts = {}) {
    const b = book(key);
    const persona = (getPersonaName() || '').toLowerCase();
    const now = Date.now();
    const ids = [];
    for (const c of list.slice(0, 8)) {
        const group = Boolean(c?.group);
        const title = clip(group ? (c.group === true ? c.name : c.group) || c.name || c.with : c.with || c.name, 40);
        if (!title || (!group && title.toLowerCase() === persona)) {
            continue;
        }
        const raw = Array.isArray(c?.messages) ? c.messages.slice(-30) : [];
        const n = raw.length;
        /** @type {OwnerRineMsg[]} */
        const messages = [];
        raw.forEach((m, i) => {
            const text = String(m?.text ?? '').trim().slice(0, 600);
            const from = clip(m?.from, 40) || (i % 2 ? name : title);
            if (!text) {
                return;
            }
            // Shown right now: the last message is just now. Otherwise minutesAgo, or spread out.
            const mins = Number.isFinite(Number(m?.minutesAgo))
                ? Math.max(0, Math.min(60 * 24 * 60, Number(m.minutesAgo)))
                : opts.shown ? (n - 1 - i) * 2 : (n - i) * 7 + 30;
            messages.push({ id: uid('or'), from: from.toLowerCase() === name.toLowerCase() ? name : from, text, at: now - mins * 60000, storyTime: storyHoursAgo(mins / 60) });
        });
        if (!messages.length) {
            continue;
        }
        messages.sort((x, y) => x.at - y.at);
        const members = group
            ? [...new Set([...(Array.isArray(c.members) ? c.members.map((x) => clip(x, 40)).filter(Boolean) : []), ...messages.map((m) => m.from)])].filter((x) => x && x !== name)
            : [title];
        const same = b.rine.find((x) => x.group === group && x.name.toLowerCase() === title.toLowerCase());
        if (same) {
            // The same chat again (shown again, or more of it): add what's new.
            const have = new Set(same.messages.map((m) => `${m.from}|${m.text}`));
            const fresh = messages.filter((m) => !have.has(`${m.from}|${m.text}`));
            same.messages.push(...fresh);
            same.messages.sort((x, y) => x.at - y.at);
            same.members = [...new Set([...same.members, ...members])];
            same.unread = Math.min(99, (same.unread || 0) + fresh.filter((m) => m.from !== name).length);
            same.shown = same.shown || opts.shown;
            ids.push(same.id);
            continue;
        }
        const id = uid('orc');
        const lastIn = [...messages].reverse().findIndex((m) => m.from === name);
        b.rine.push({
            id,
            name: title,
            group,
            members,
            messages,
            unread: opts.shown ? 0 : Math.max(0, lastIn < 0 ? Math.min(3, messages.length) : Math.min(3, lastIn)),
            ...(opts.shown ? { shown: true } : {}),
        });
        ids.push(id);
    }
    return ids;
}

/** What the model is told about writing someone's RINE. @param {string} name @param {string} persona */
function rineSeedRules(name, persona) {
    return [
        `RINE is the messenger app everyone uses: short, casual chat messages, often several in a row, emoji-free unless it fits ${name}.`,
        `Do NOT write RINE chats between ${name} and ${persona}; those already exist.`,
    ].join(' ');
}

const RINE_JSON = '"rine":[{"with":"other person" (or "group":"group name","members":["names"]),"messages":[{"from":"name","text":"...","minutesAgo":number}]}]';

/**
 * Fill their RINE (a phone filled before RINE was on, or before it had RINE).
 * @param {string} key
 * @param {string} name
 * @param {{ more?: boolean }} [opts]
 * @returns {Promise<number>} chats added
 */
export async function seedOwnerRine(key, name, opts = {}) {
    const b = book(key);
    const persona = getPersonaName();
    const cast = listMailContacts().filter((c) => !isPhoneWaveContact(c.key) && c.key !== key).map((c) => c.name);
    const known = b.rine.slice(-8).map((c) => `- ${c.group ? `group "${c.name}"` : `with ${c.name}`}: ${c.messages.slice(-2).map((m) => `${m.from}: ${clip(m.text, 60)}`).join(' / ')}`);
    const facts = getWorldlineFacts().slice(0, 6).map((f) => `- ${f.text}`);
    const prompt = [
        `Write the RINE chats on ${name}'s phone, as they would really be right now.`,
        onStoryClock() ? `It is now ${storyNowText()}.` : '',
        ownerCard(key) ? `About ${name}:\n${ownerCard(key)}` : `${name} is a person in this story.`,
        `People in the story: ${[persona, ...cast].join(', ')}. ${name} may also talk with people never seen in the story (family, friends, coworkers, a group).`,
        storySummary(14),
        facts.length ? `Facts true on this worldline:\n${facts.join('\n')}` : '',
        known.length ? `Already on the phone (continue or add others, don't repeat):\n${known.join('\n')}` : '',
        rineSeedRules(name, persona),
        '',
        `Write ${opts.more ? '1-2' : '3-5'} chats (one-on-one, and maybe a group), each 4-12 messages, revealing personality, relationships and maybe a secret.`,
        'minutesAgo counts back from now; nothing is from the future, and nothing mentions what has not happened yet.',
        'A message can only mention what had already happened when it was sent: a message about something in the recent story must be more recent than that moment (a small minutesAgo), and older messages know nothing about it.',
        'Reply with ONLY JSON:',
        `{${RINE_JSON}}`,
    ].filter((l) => l !== '').join('\n');
    let data = null;
    try {
        data = extractJson(String(await generateMailText(prompt) || ''));
    } catch (err) {
        console.warn('[Phone Trigger] RINE contents generation failed', err);
    }
    const ids = storeRineChats(key, name, Array.isArray(data?.rine) ? data.rine : []);
    b.rineSeededAt = Date.now();
    await persistMailStore();
    return ids.length;
}

/**
 * Write in one of their RINE chats, as them.
 * Their chat with you → it lands in your own RINE as from them (in a group, the others may
 * answer as usual). A chat with anyone else → it's stored on their phone, and the other side
 * answers after RINE's usual wait.
 * @param {string} key
 * @param {string} name
 * @param {string} chatId
 * @param {string} text
 * @param {{ onReply?: () => void }} [hooks]
 * @returns {Promise<boolean>} sent
 */
export async function sendRineAsOwner(key, name, chatId, text, hooks = {}) {
    const body = String(text || '').trim().slice(0, 600);
    const chat = getOwnerRine(key, name, chatId);
    if (!body || !chat) {
        return false;
    }
    if (chat.mirror) {
        const realId = chatId.slice('mirror:'.length);
        const { addRineMessage, saveRine } = await import('./rineStore.js');
        const msg = addRineMessage(realId, { from: key, name, kind: 'text', text: body, via: 'player' });
        if (!msg) {
            return false;
        }
        await saveRine();
        const rine = await import('./rine.js');
        rine.notifyRine(realId, msg);
        if (chat.group) {
            rine.scheduleReply(realId); // the others may answer "them"
        }
        await logSnoop(key, 'sent', `used ${name}'s phone to RINE ${chat.group ? `the group "${chat.name}"` : 'themselves'}, posing as ${name}: ${clip(body, 160)}`);
        return true;
    }
    const stored = book(key).rine.find((c) => c.id === chatId);
    if (!stored) {
        return false;
    }
    stored.messages.push({ id: uid('or'), from: name, text: body, at: Date.now(), storyTime: storyStamp(), byUser: true });
    stored.unread = 0;
    await persistMailStore();
    await logSnoop(key, 'sent', `sent a RINE as ${name} from ${name}'s phone ${stored.group ? `to the group "${stored.name}"` : `to ${stored.name}`}: ${clip(body, 160)}`);
    scheduleOwnerRineReply(key, name, chatId, hooks.onReply);
    return true;
}

/** Replies being written on someone's phone: chatId → timer (more messages push it back). */
const rineReplyTimers = new Map();

/**
 * The other side of one of their chats answers (after RINE's usual wait).
 * @param {string} key
 * @param {string} name
 * @param {string} chatId
 * @param {() => void} [onReply]
 */
function scheduleOwnerRineReply(key, name, chatId, onReply) {
    clearTimeout(rineReplyTimers.get(chatId));
    const sec = Number(getSettings().rineReplyDelay ?? 3);
    const ms = Math.max(1, Number.isFinite(sec) ? sec : 3) * 1000 * (1 + Math.random());
    const stChat = getContext().getCurrentChatId?.();
    rineReplyTimers.set(chatId, setTimeout(() => {
        rineReplyTimers.delete(chatId);
        if (getContext().getCurrentChatId?.() !== stChat) {
            return; // a different story now: the reply would land in the wrong place
        }
        void writeOwnerRineReply(key, name, chatId).then((n) => {
            if (n) {
                toast(`${name}'s phone: RINE`, 'info', 'PHONE');
            }
            onReply?.(); // answered or not: stop showing "typing"
        });
    }, ms));
}

/**
 * @param {string} key
 * @param {string} name
 * @param {string} chatId
 * @returns {Promise<number>} messages added
 */
async function writeOwnerRineReply(key, name, chatId) {
    const chat = book(key).rine.find((c) => c.id === chatId);
    if (!chat) {
        return 0;
    }
    const persona = getPersonaName() || 'You';
    const people = chat.group ? chat.members : [chat.name];
    const cards = people.slice(0, 4).map((who) => {
        const c = listMailContacts().find((x) => x.name.toLowerCase() === who.toLowerCase());
        return c ? `About ${c.name}:\n${ownerCard(c.key)}` : '';
    }).filter(Boolean);
    const facts = getWorldlineFacts().slice(0, 6).map((f) => `- ${f.text}`);
    const prompt = [
        chat.group
            ? `A RINE (messenger app) group chat "${chat.name}" on ${name}'s phone. Members: ${name}, ${people.join(', ')}.`
            : `A RINE (messenger app) chat between ${name} and ${chat.name}, on ${name}'s phone.`,
        onStoryClock() ? `It is now ${storyNowText()}.` : '',
        ownerCard(key) ? `About ${name}:\n${ownerCard(key)}` : '',
        ...cards,
        buildChatSummary(10) ? `Recent story (background):\n${buildChatSummary(10)}` : '',
        facts.length ? `Facts true on this worldline:\n${facts.join('\n')}` : '',
        '',
        'The chat so far (oldest first):',
        ...chat.messages.slice(-24).map((m) => `${m.from}: ${m.text}`),
        '',
        `${name}'s last message${chat.messages.filter((m) => m.from === name).length > 1 ? 's were' : ' was'} really typed by ${persona} on ${name}'s phone, but nobody in the chat knows that: to them it came from ${name}. They may find it odd if it doesn't sound like ${name}.`,
        chat.group
            ? `Write the next messages: one or two members who would answer (not ${name}), 1-3 short casual messages each.`
            : `Write ${chat.name}'s answer: 1-3 short, casual messages in their own voice.`,
        'Answer with only lines "Name: message", one message per line.',
    ].filter((l) => l !== '').join('\n');
    let raw = '';
    try {
        raw = String(await generateMailText(prompt) || '');
    } catch (err) {
        console.warn('[Phone Trigger] RINE reply on their phone failed', err);
        return 0;
    }
    const allowed = new Map(people.map((p) => [p.toLowerCase(), p]));
    let added = 0;
    for (const line of raw.split('\n')) {
        const m = line.trim().match(/^\**([^:*]{1,40}?)\**\s*:\s*(.+)$/);
        const who = m ? allowed.get(m[1].trim().toLowerCase()) : null;
        const text = (m ? m[2] : line).trim().replace(/^["“]|["”]$/g, '');
        if (!text || (m && !who && m[1].trim().toLowerCase() === name.toLowerCase())) {
            continue;
        }
        chat.messages.push({ id: uid('or'), from: who || people[0], text: text.slice(0, 600), at: Date.now() + added, storyTime: storyStamp() });
        added++;
        if (added >= 6) {
            break;
        }
    }
    if (added) {
        chat.unread = Math.min(99, (chat.unread || 0) + added);
        await persistMailStore();
    }
    return added;
}

/**
 * A character shows you a RINE chat on their phone (the <phone> tag).
 * @param {string} key
 * @param {string} name
 * @param {Array<{ with?: string, group?: string, lines: Array<{ from?: string, text: string }> }>} chats
 * @returns {Promise<string[]>} ids of the chats shown
 */
export async function addShownRine(key, name, chats) {
    const ids = storeRineChats(key, name, chats.map((c) => ({
        with: c.with,
        group: c.group || false,
        messages: c.lines.map((l) => ({ from: l.from, text: l.text })),
    })), { shown: true });
    await persistMailStore();
    return ids;
}

/** @param {string} key */
export function isSeeded(key) {
    return Boolean(book(key).seededAt);
}

/**
 * Your own mail with them, seen from their side.
 * @param {string} key
 * @param {string} name
 * @returns {OwnerMail[]}
 */
function mirrored(key, name) {
    const lower = name.toLowerCase();
    const { hidden, edits, times } = book(key);
    return getEmails()
        .filter((e) => !e.isDmail && (e.characterKey === key
            || String(e.from || '').toLowerCase() === lower
            || String(e.to || '').toLowerCase() === lower))
        .map((e) => ({
            id: `mirror:${e.id}`,
            direction: /** @type {'in' | 'out'} */ (e.direction === 'in' ? 'out' : 'in'),
            from: e.direction === 'in' ? name : e.from,
            to: e.direction === 'in' ? e.to : name,
            subject: e.subject,
            body: e.body,
            timestamp: e.timestamp,
            storyTime: e.storyTime,
            read: true,
            mirror: true,
        }))
        .filter((m) => !hidden.includes(m.id))
        .map((m) => (edits[m.id] ? { ...m, ...edits[m.id], edited: true } : m))
        .map((m) => (times[m.id] ? { ...m, ...times[m.id] } : m));
}

/**
 * Everything in their mailbox, newest first.
 * @param {string} key
 * @param {string} name
 * @returns {OwnerMail[]}
 */
export function listOwnerMails(key, name) {
    return [...book(key).mails, ...mirrored(key, name)].sort((a, b) => ownerWhenMs(b) - ownerWhenMs(a));
}

/** @param {string} key @param {string} name @param {string} id */
export function getOwnerMail(key, name, id) {
    return listOwnerMails(key, name).find((m) => m.id === id) || null;
}

/** @param {string} key */
export function listOwnerCalls(key) {
    return [...book(key).calls].sort((a, b) => ownerWhenMs(b) - ownerWhenMs(a));
}

/**
 * Note what you did on their phone (feeds the main-chat inject).
 * @param {string} key
 * @param {SnoopEntry['kind']} kind
 * @param {string} text
 */
export async function logSnoop(key, kind, text) {
    const b = book(key);
    b.log.push({ t: Date.now(), kind, text: clip(text, 260) });
    if (b.log.length > 40) {
        b.log.splice(0, b.log.length - 40);
    }
    await persistMailStore();
    updateSnoopPrompt();
}

/**
 * You called someone from their phone, posing as them: it goes in their call log.
 * @param {string} key
 * @param {string} name
 * @param {{ with: string, seconds: number, lines: string[] }} call
 */
export async function logOwnerCall(key, name, call) {
    const b = book(key);
    const who = clip(call.with, 40) || 'Unknown';
    b.calls.push({ id: uid('oc'), with: who, kind: 'out', at: Date.now(), storyTime: storyStamp(), seconds: Math.max(0, Math.round(Number(call.seconds) || 0)), note: 'made by you' });
    if (b.calls.length > 60) {
        b.calls.splice(0, b.calls.length - 60);
    }
    const gist = clip((call.lines || []).join(' / '), 240);
    await logSnoop(key, 'called', `called ${who} from ${name}'s phone, pretending to be ${name}${gist ? ` — ${gist}` : ''}`);
}

/**
 * Open a mail: mark it read and remember you saw it.
 * @param {string} key
 * @param {string} name
 * @param {string} id
 */
export async function readOwnerMail(key, name, id) {
    const mail = getOwnerMail(key, name, id);
    if (!mail) {
        return null;
    }
    const stored = book(key).mails.find((m) => m.id === id);
    if (stored && !stored.read) {
        stored.read = true;
    }
    if (!mail.mirror && !mail.byUser) {
        await logSnoop(key, 'read', `read mail ${mailWho(mail, name)}: "${mail.subject}" — ${clip(mail.body, 160)}`);
    } else {
        await persistMailStore();
    }
    return mail;
}

/** @param {OwnerMail} mail @param {string} name */
function mailWho(mail, name) {
    return mail.direction === 'in' ? `from ${mail.from}` : `${name} sent to ${mail.to}`;
}

/**
 * Change a mail on their phone. Mail you exchanged with them changes on their phone only.
 * @param {string} key
 * @param {string} name
 * @param {string} id
 * @param {{ subject: string, body: string }} next
 * @param {{ tell?: boolean }} [opts] tell = note it for the chat (otherwise a hidden action)
 */
export async function editOwnerMail(key, name, id, next, opts = {}) {
    const mail = getOwnerMail(key, name, id);
    const subject = clip(next.subject, 120) || '(no subject)';
    const body = String(next.body ?? '').trim().slice(0, 4000);
    if (!mail || !body) {
        return null;
    }
    const b = book(key);
    if (mail.mirror) {
        b.edits[id] = { subject, body };
    } else {
        const stored = b.mails.find((m) => m.id === id);
        if (!stored) {
            return null;
        }
        Object.assign(stored, { subject, body, edited: true });
    }
    if (opts.tell) {
        const renamed = subject !== mail.subject ? ` (was "${mail.subject}")` : '';
        await logSnoop(key, 'edited', `edited a mail on ${name}'s phone (${mailWho(mail, name)}); it now reads "${subject}"${renamed} — ${clip(body, 140)}`);
    } else {
        await persistMailStore();
    }
    return getOwnerMail(key, name, id);
}

// —— Correcting times (setup, not something done in the story: no one finds out) ——

/**
 * What a time field shows for an item: its story time when the phone shows story time,
 * otherwise the real time (local).
 * @param {{ storyTime?: string, timestamp?: number, at?: number }} item
 */
export function ownerTimeValue(item) {
    const ms = ownerWhenMs(item);
    return ms ? toLocalInput(new Date(ms)) : '';
}

/**
 * The fields that put an item at `ms`: story time on a story clock, otherwise real time
 * (its story time cleared, so the real time shows).
 * @param {number} ms
 * @param {'timestamp' | 'at'} realField
 */
function timePatch(ms, realField) {
    return onStoryClock() ? { storyTime: toLocalInput(new Date(ms)) } : { [realField]: ms, storyTime: '' };
}

/**
 * Move a mail on their phone to another time.
 * @param {string} key
 * @param {string} name
 * @param {string} id
 * @param {string} value a datetime-local value
 */
export async function setOwnerMailTime(key, name, id, value) {
    const d = fromLocalInput(value);
    const mail = getOwnerMail(key, name, id);
    if (!d || !mail) {
        return false;
    }
    const b = book(key);
    const patch = timePatch(d.getTime(), 'timestamp');
    if (mail.mirror) {
        b.times[id] = { ...(b.times[id] || {}), ...patch };
    } else {
        const stored = b.mails.find((m) => m.id === id);
        if (!stored) {
            return false;
        }
        Object.assign(stored, patch);
    }
    await persistMailStore();
    return true;
}

/**
 * Move a call in their log to another time.
 * @param {string} key
 * @param {string} id
 * @param {string} value
 */
export async function setOwnerCallTime(key, id, value) {
    const d = fromLocalInput(value);
    const call = book(key).calls.find((c) => c.id === id);
    if (!d || !call) {
        return false;
    }
    Object.assign(call, timePatch(d.getTime(), 'at'));
    await persistMailStore();
    return true;
}

/**
 * Move a RINE message on their phone to another time; with `later`, the messages after it in
 * that chat move by as much (to move a whole conversation, move its first message).
 * @param {string} key
 * @param {string} name
 * @param {string} chatId
 * @param {string} msgId
 * @param {string} value
 * @param {{ later?: boolean }} [opts]
 */
export async function setOwnerRineTime(key, name, chatId, msgId, value, opts = {}) {
    const d = fromLocalInput(value);
    const chat = getOwnerRine(key, name, chatId);
    const i = chat ? chat.messages.findIndex((m) => m.id === msgId) : -1;
    if (!d || !chat || i < 0) {
        return false;
    }
    const b = book(key);
    const delta = d.getTime() - ownerWhenMs(chat.messages[i]);
    const moving = opts.later ? chat.messages.slice(i) : [chat.messages[i]];
    for (const m of moving) {
        const patch = timePatch(ownerWhenMs(m) + delta, 'at');
        if (chat.mirror) {
            b.times[`rine:${m.id}`] = { ...(b.times[`rine:${m.id}`] || {}), ...patch };
        } else {
            Object.assign(m, patch);
        }
    }
    if (!chat.mirror) {
        chat.messages.sort((x, y) => ownerWhenMs(x) - ownerWhenMs(y));
    }
    await persistMailStore();
    return true;
}

/**
 * Remove a mail from their phone. Mail you exchanged with them stays in your own mailbox.
 * @param {string} key
 * @param {string} name
 * @param {string} id
 * @param {{ tell?: boolean }} [opts] tell = note it for the chat (otherwise a hidden action)
 */
export async function deleteOwnerMail(key, name, id, opts = {}) {
    const mail = getOwnerMail(key, name, id);
    if (!mail) {
        return false;
    }
    const b = book(key);
    if (mail.mirror) {
        if (!b.hidden.includes(id)) {
            b.hidden.push(id);
        }
        delete b.edits[id];
    } else {
        const at = b.mails.findIndex((m) => m.id === id);
        if (at < 0) {
            return false;
        }
        b.mails.splice(at, 1);
    }
    if (opts.tell) {
        await logSnoop(key, 'deleted', `deleted a mail from ${name}'s phone (${mailWho(mail, name)}): "${mail.subject}" — ${clip(mail.body, 140)}`);
    } else {
        await persistMailStore();
    }
    return true;
}

/** Contacts their phone knows: chat cast, you, and anyone in their mail or call log. */
export function ownerContacts(key, name) {
    const names = new Set([getPersonaName()]);
    for (const c of listMailContacts()) {
        if (!isPhoneWaveContact(c.key) && c.name !== name) {
            names.add(c.name);
        }
    }
    for (const m of listOwnerMails(key, name)) {
        names.add(m.direction === 'in' ? m.from : m.to);
    }
    for (const c of book(key).calls) {
        names.add(c.with);
    }
    names.delete(name);
    return [...names].filter(Boolean);
}

// —— Generation ——

/** @param {string} key */
function ownerCard(key) {
    const c = listMailContacts().find((x) => x.key === key);
    if (!c) {
        return '';
    }
    return [c.description, c.personality ? `Personality: ${c.personality}` : '', c.scenario ? `Scenario: ${c.scenario}` : '']
        .filter(Boolean).join('\n').slice(0, 2000);
}

/**
 * Fill their phone with mail threads and calls that fit who they are.
 * @param {string} key
 * @param {string} name
 * @param {{ more?: boolean }} [opts] more = add new items on top of what is there
 * @returns {Promise<number>} items added
 */
export async function seedOwnerPhone(key, name, opts = {}) {
    const b = book(key);
    // RINE comes with the first fill (a "check for new" adds to it once it has been filled).
    const withRine = rineOn() && (!opts.more || Boolean(b.rineSeededAt));
    const persona = getPersonaName();
    const cast = listMailContacts().filter((c) => !isPhoneWaveContact(c.key) && c.key !== key).map((c) => c.name);
    const known = listOwnerMails(key, name).slice(0, 12)
        .map((m) => `- ${m.direction === 'in' ? `from ${m.from}` : `to ${m.to}`}: "${m.subject}"`);
    const facts = getWorldlineFacts().slice(0, 6).map((f) => `- ${f.text}`);
    const prompt = [
        `Fill ${name}'s mobile phone with what would really be on it right now.`,
        onStoryClock() ? `It is now ${storyNowText()}.` : '',
        ownerCard(key) ? `About ${name}:\n${ownerCard(key)}` : `${name} is a person in this story.`,
        `People in the story: ${[persona, ...cast].join(', ')}. ${name} may also know people never seen in the story (family, coworkers, shops, mysterious senders).`,
        storySummary(14),
        facts.length ? `Facts true on this worldline:\n${facts.join('\n')}` : '',
        known.length ? `Already on the phone (do not repeat):\n${known.join('\n')}` : '',
        `Do NOT write mail between ${name} and ${persona}; those already exist.`,
        withRine ? rineSeedRules(name, persona) : '',
        '',
        `Write ${opts.more ? '2-4' : '6-9'} mails (mix of received and sent, some forming short threads) and ${opts.more ? '0-2' : '3-5'} call-log entries${withRine ? `, and ${opts.more ? '0-1' : '3-4'} RINE chats (one-on-one, maybe a group; 4-12 short messages each)` : ''}.`,
        `Mails are short, in ${name}'s and the sender's own voices, revealing personality, relationships and maybe a secret.`,
        'hoursAgo counts back from now, and nothing is from the future. A mail or call can only mention what had already happened when it was sent: anything about the recent story must be more recent than the event it mentions, and nothing can ask about or refer to something that has not happened yet.',
        'Reply with ONLY JSON:',
        '{"mails":[{"dir":"in"|"out","with":"other person","subject":"...","body":"...","hoursAgo":number}],',
        ` "calls":[{"with":"name","kind":"in"|"out"|"missed","hoursAgo":number,"seconds":number,"note":"few words"}]${withRine ? `,\n ${RINE_JSON}` : ''}}`,
        withRine ? 'In RINE, minutesAgo counts back from now too.' : '',
    ].filter((l) => l !== '').join('\n');

    let data = null;
    try {
        data = extractJson(String(await generateMailText(prompt) || ''));
    } catch (err) {
        console.warn('[Phone Trigger] phone contents generation failed', err);
    }
    const now = Date.now();
    let added = 0;
    for (const m of Array.isArray(data?.mails) ? data.mails.slice(0, 12) : []) {
        const other = clip(m?.with, 40);
        const body = String(m?.body ?? '').trim().slice(0, 1600);
        if (!other || !body || other.toLowerCase() === persona.toLowerCase()) {
            continue;
        }
        const out = String(m?.dir).toLowerCase() === 'out';
        const hours = Math.max(0.05, Math.min(24 * 60, Number(m?.hoursAgo) || 1 + Math.random() * 48));
        b.mails.push({
            id: uid('om'),
            direction: out ? 'out' : 'in',
            from: out ? name : other,
            to: out ? other : name,
            subject: clip(m?.subject, 80) || '(no subject)',
            body,
            timestamp: now - hours * 3600000,
            storyTime: storyHoursAgo(hours),
            read: out || Math.random() < 0.6,
        });
        added++;
    }
    for (const c of Array.isArray(data?.calls) ? data.calls.slice(0, 8) : []) {
        const other = clip(c?.with, 40);
        if (!other) {
            continue;
        }
        const kind = ['in', 'out', 'missed'].includes(String(c?.kind)) ? c.kind : 'in';
        const callHours = Math.max(0.05, Math.min(24 * 60, Number(c?.hoursAgo) || 2));
        b.calls.push({
            id: uid('oc'),
            with: other,
            kind,
            at: now - callHours * 3600000,
            storyTime: storyHoursAgo(callHours),
            seconds: kind === 'missed' ? 0 : Math.max(0, Math.min(7200, Math.round(Number(c?.seconds) || 60))),
            note: clip(c?.note, 80),
        });
        added++;
    }
    if (withRine) {
        added += storeRineChats(key, name, Array.isArray(data?.rine) ? data.rine : []).length;
        b.rineSeededAt = now;
    }
    b.seededAt = now;
    await persistMailStore();
    return added;
}

// —— Acting as them ——

/**
 * Send a mail from their phone, written by you.
 * To you → lands in your inbox as from them. To anyone else → stored in their Sent,
 * and the recipient's reply arrives in their inbox after the usual delay.
 * @param {string} key
 * @param {string} name
 * @param {{ to: string, subject: string, body: string }} mail
 * @param {{ onReply?: (m: OwnerMail) => void }} [hooks]
 */
export async function sendAsOwner(key, name, mail, hooks = {}) {
    const persona = getPersonaName();
    const to = clip(mail.to, 40);
    const subject = clip(mail.subject, 120) || '(no subject)';
    const body = String(mail.body || '').trim().slice(0, 4000);
    if (!to || !body) {
        return null;
    }
    if (to.toLowerCase() === persona.toLowerCase()) {
        await receiveEmail({ from: name, subject, body, characterKey: key.startsWith('npc:') ? undefined : key, silent: true });
        await logSnoop(key, 'sent', `used ${name}'s phone to mail themselves, posing as ${name}: "${subject}" — ${clip(body, 140)}`);
        return null; // it now lives in your mailbox and mirrors back here
    }
    const b = book(key);
    /** @type {OwnerMail} */
    const out = {
        id: uid('om'),
        direction: 'out',
        from: name,
        to,
        subject,
        body,
        timestamp: Date.now(),
        storyTime: storyStamp(),
        read: true,
        byUser: true,
    };
    b.mails.push(out);
    await persistMailStore();
    await logSnoop(key, 'sent', `sent ${to} a mail as ${name} from ${name}'s phone: "${subject}" — ${clip(body, 140)}`);
    scheduleOwnerReply(key, name, out, hooks.onReply);
    return out;
}

/**
 * @param {string} key
 * @param {string} name
 * @param {OwnerMail} out
 * @param {(m: OwnerMail) => void} [onReply]
 */
function scheduleOwnerReply(key, name, out, onReply) {
    const s = getSettings();
    const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const lo = Math.max(0, num(s.mailReplyDelayMin, 3));
    const hi = Math.max(lo, num(s.mailReplyDelayMax, 8));
    const delay = (lo + Math.random() * (hi - lo)) * 1000;
    const chatId = getContext().getCurrentChatId?.();
    setTimeout(async () => {
        if (getContext().getCurrentChatId?.() !== chatId) {
            return; // chat changed; the reply would land in the wrong place
        }
        const contact = listMailContacts().find((c) => c.name.toLowerCase() === out.to.toLowerCase()) || { name: out.to };
        const prompt = buildMailReplyPrompt({ subject: out.subject, body: out.body, from: name, to: out.to }, contact);
        try {
            const parsed = await writeCharacterMail(prompt, contact, out.subject);
            if (!parsed) {
                return;
            }
            /** @type {OwnerMail} */
            const reply = {
                id: uid('om'),
                direction: 'in',
                from: out.to,
                to: name,
                subject: clip(parsed.subject, 120),
                body: extractMailKeywords(String(parsed.body)).body.slice(0, 4000),
                timestamp: Date.now(),
                storyTime: storyStamp(),
                read: false,
            };
            book(key).mails.push(reply);
            await persistMailStore();
            toast(`${name}'s phone: mail from ${out.to}`, 'info', 'PHONE');
            onReply?.(reply);
        } catch (err) {
            console.warn('[Phone Trigger] reply on character phone failed', err);
        }
    }, delay);
}

/**
 * A character shows you their phone (the <phone> tag): add any inline mails.
 * @param {string} key
 * @param {string} name
 * @param {Array<{ from?: string, to?: string, subject?: string, body?: string }>} mails
 * @returns {Promise<string[]>} ids of the added mails
 */
export async function addShownMails(key, name, mails) {
    const b = book(key);
    const ids = [];
    for (const m of mails.slice(0, 6)) {
        const body = String(m.body || '').trim().slice(0, 4000);
        if (!body) {
            continue;
        }
        const from = clip(m.from, 40) || 'Unknown';
        const out = from.toLowerCase() === name.toLowerCase();
        const id = uid('om');
        b.mails.push({
            id,
            direction: out ? 'out' : 'in',
            from: out ? name : from,
            to: out ? (clip(m.to, 40) || 'Unknown') : name,
            subject: clip(m.subject, 120) || '(no subject)',
            body,
            timestamp: Date.now(),
            storyTime: storyStamp(),
            read: false,
            shown: true,
        });
        ids.push(id);
    }
    await persistMailStore();
    return ids;
}

/** @param {string} key */
export async function clearOwnerPhone(key) {
    const meta = getMailStore();
    if (meta.phones) {
        delete meta.phones[key];
    }
    await persistMailStore();
    updateSnoopPrompt();
}

/**
 * Drop everything that had not happened yet at `anchorTs` (Time Leap).
 * @param {any} meta phone_trigger metadata
 * @param {number} anchorTs
 */
export function prunePhonesAfter(meta, anchorTs) {
    if (!meta?.phones || typeof meta.phones !== 'object') {
        return;
    }
    for (const b of Object.values(meta.phones)) {
        if (!b || typeof b !== 'object') {
            continue;
        }
        b.mails = (b.mails || []).filter((m) => (m.timestamp || 0) <= anchorTs);
        b.calls = (b.calls || []).filter((c) => (c.at || 0) <= anchorTs);
        b.rine = (b.rine || []).map((c) => ({ ...c, messages: (c.messages || []).filter((m) => (m.at || 0) <= anchorTs) })).filter((c) => c.messages.length);
        b.log = (b.log || []).filter((l) => (l.t || 0) <= anchorTs);
    }
}

// —— Main-chat awareness ——

/**
 * What you have seen and done on other people's phones, plus how characters can show theirs.
 */
export function buildSnoopPrompt() {
    const s = getSettings();
    if (s.enabled === false) {
        return '';
    }
    const persona = getPersonaName();
    const blocks = [];
    if (s.snoopInject !== false) {
        const meta = getMailStore();
        const max = Math.max(1, Math.min(20, Number(s.snoopInjectMax) || 8));
        const lines = [];
        for (const [key, b] of Object.entries(meta.phones || {})) {
            const owner = resolveOwner(key)?.name || key;
            for (const e of (b?.log || []).slice(-max)) {
                lines.push({ t: e.t, text: `- ${owner}'s phone: ${persona} ${e.text}` });
            }
        }
        lines.sort((a, b) => a.t - b.t);
        if (lines.length) {
            blocks.push([
                `[Phone Trigger — other people's phones]`,
                `What ${persona} has seen or done on other characters' phones. The owners do not know unless they saw it happen, were shown it, or find out in the story.`,
                ...lines.slice(-max).map((l) => l.text),
            ].join('\n'));
        }
    }
    if (s.phoneShowTag !== false) {
        blocks.push([
            `[Phone Trigger — showing a phone]`,
            `When a character shows ${persona} their phone (or ${persona} sees its screen), you may add this tag after the narration:`,
            '<phone owner="Name"><mail from="Sender" subject="Subject">What the mail says</mail></phone>',
            ...(rineOn() ? [
                'or, for a RINE chat (the messenger) on their screen, one "Name: message" per line:',
                '<phone owner="Name"><rine with="Other person">Other person: message\nName: reply</rine></phone>',
                '(a group chat: <rine group="Group name">…</rine>)',
            ] : []),
            `Use <phone owner="Name" show="latest"/> to open their newest mail instead${rineOn() ? ', or show="rine" for their RINE' : ''}. Only use it when the story actually shows the phone.`,
        ].join('\n'));
    }
    return blocks.join('\n\n');
}

export function updateSnoopPrompt() {
    const ctx = getContext();
    if (typeof ctx.setExtensionPrompt !== 'function') {
        return;
    }
    const s = getSettings();
    const depth = Number.isFinite(Number(s.snoopPromptDepth)) ? Math.max(0, Math.floor(Number(s.snoopPromptDepth))) : 3;
    let value = '';
    try {
        value = buildSnoopPrompt();
    } catch (err) {
        console.warn('[Phone Trigger] snoop prompt failed', err);
    }
    try {
        ctx.setExtensionPrompt(SNOOP_PROMPT_KEY, value, ctx.extension_prompt_types?.IN_CHAT ?? 1, depth);
    } catch (err) {
        console.warn('[Phone Trigger] snoop setExtensionPrompt failed', err);
    }
}
