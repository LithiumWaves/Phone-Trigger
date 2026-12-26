/**
 * RINE between players in a Multiplayer room.
 *
 * - One-on-one: a line you send to a player goes to their phone (channel pt.rine); each side keeps
 *   its own copy of the chat. You can have several chats with the same player: each message carries
 *   its chat's id (thread) and, once known, the other side's id for it (reThread).
 * - Groups with players in them are shared: whoever created the group owns it. Every message carries
 *   the group (id, name, members, owner), so players who missed its creation still get it. Only the
 *   owner's client writes the characters' replies, then sends them on, so characters never answer twice.
 * - Read receipts (pt.rine.read) and typing dots (pt.rine.typing) travel too.
 * - Your own stamps travel as a small picture (data URL) with the message.
 * - With RINE off in this chat (or waiting for the new-chat question), other players' RINE is ignored.
 */
import { toast } from './settings.js';
import { mpOn, mpSend, isPlayerContact, contactForPeer, peerIdFor, mpSelfName, playerKeyForName } from './mpLink.js';
import { getRineData, getRineChat, ensureDm, createDm, listDms, createGroup, updateGroup, addRineMessage, markUserMessagesRead, saveRine, rineOn } from './rineStore.js';
import { setRineReplyGate, setRemoteTyping, scheduleReply, typingIn, notifyRine, isRineBusy } from './rine.js';
import { setRineGroupLock, chatOpenOnScreen } from './rineApp.js';
import { customStamps, isStamp } from './rineStamps.js';

/** @typedef {import('./rineStore.js').RineChat} RineChat */

const MAX_STAMP_DATA = 350000;

const selfKey = () => playerKeyForName(mpSelfName());

/** @param {RineChat} chat */
const playerMembers = (chat) => chat.members.filter((k) => isPlayerContact(k));

/** A group with other players in it. @param {RineChat} chat */
export function isSharedGroup(chat) {
    return chat?.kind === 'group' && playerMembers(chat).length > 0;
}

/** You own it (or it isn't shared). @param {RineChat} chat */
function iOwn(chat) {
    return !isSharedGroup(chat) || !chat.owner || chat.owner === selfKey();
}

/** The one-on-one chat with another player. @param {RineChat} chat */
function playerDmPeer(chat) {
    return chat?.kind === 'dm' && isPlayerContact(chat.members[0]) ? peerIdFor(chat.members[0]) : null;
}

/** @param {RineChat} chat */
function peersOf(chat) {
    return playerMembers(chat).map((k) => peerIdFor(k)).filter(Boolean);
}

/** The group as everyone else sees it (you included, as a player). @param {RineChat} chat */
function groupPayload(chat) {
    const me = selfKey();
    const members = chat.members.map((k) => ({ key: k, name: chat.memberNames[k] || k }));
    if (!members.some((m) => m.key === me)) {
        members.push({ key: me, name: mpSelfName() || 'Player' });
    }
    return { id: chat.id, name: chat.name, owner: chat.owner || me, ownerName: chat.owner && chat.owner !== me ? (chat.memberNames[chat.owner] || '') : mpSelfName(), members };
}

/** @param {RineChat} chat @param {string} channel @param {Record<string, any>} data */
async function sendToChat(chat, channel, data) {
    const peer = playerDmPeer(chat);
    if (peer) {
        // Which of your chats with them this is (and theirs, once known).
        return mpSend(channel, { ...data, thread: chat.id, ...(chat.remoteThread ? { reThread: chat.remoteThread } : {}) }, peer);
    }
    const peers = peersOf(chat);
    const results = await Promise.all(peers.map((p) => mpSend(channel, { ...data, group: groupPayload(chat) }, p)));
    return results.some(Boolean);
}

// —— Who writes, who edits ——

setRineReplyGate((chat) => iOwn(chat));
setRineGroupLock((chat) => (iOwn(chat) ? '' : `Only ${chat.memberNames[chat.owner || ''] || "the group's creator"} can change this group; their phone writes the characters' replies here.`));

// —— Stamps as pictures ——

/** @type {Map<string, string>} */
const stampDataCache = new Map();

/** A picture of one of your stamps, small enough to send (or '' if it isn't). @param {string} id */
async function stampData(id) {
    if (stampDataCache.has(id)) {
        return stampDataCache.get(id) || '';
    }
    const own = customStamps().find((s) => s.id === id);
    let data = '';
    if (own) {
        try {
            const blob = await (await fetch(own.url)).blob();
            if (blob.size <= MAX_STAMP_DATA * 0.74) {
                data = await new Promise((resolve, reject) => {
                    const r = new FileReader();
                    r.onload = () => resolve(String(r.result || ''));
                    r.onerror = () => reject(r.error);
                    r.readAsDataURL(blob);
                });
            }
        } catch (err) {
            console.warn('[Phone Trigger] stamp picture not sent', err);
        }
    }
    stampDataCache.set(id, data);
    return data;
}

/** @param {import('./rineStore.js').RineMessage} m */
async function messagePayload(m) {
    const out = { id: m.id, kind: m.kind, at: m.at, storyTime: m.storyTime };
    if (m.kind === 'stamp') {
        out.stamp = m.stamp;
        const own = customStamps().find((s) => s.id === m.stamp);
        if (own) {
            out.stampName = own.name;
            out.stampData = await stampData(own.id);
        }
    } else {
        out.text = m.text;
    }
    return out;
}

// —— Outgoing ——

/** @param {RineChat} chat @param {import('./rineStore.js').RineMessage} m */
async function onLocalMessage(chat, m) {
    if (!m || m.via === 'player') {
        return; // it came from another player
    }
    const dmPeer = playerDmPeer(chat);
    if (chat.kind === 'dm' && !dmPeer && isPlayerContact(chat.members[0])) {
        if (m.from === 'user') {
            toast(`${chat.memberNames[chat.members[0]] || 'They'} isn't in the room right now`, 'warning', 'RINE');
        }
        return;
    }
    if (!dmPeer && !isSharedGroup(chat)) {
        return;
    }
    if (m.from !== 'user' && !(isSharedGroup(chat) && iOwn(chat))) {
        return; // only the owner sends the characters' lines on
    }
    const data = {
        ...(await messagePayload(m)),
        fromKey: m.from === 'user' ? selfKey() : m.from,
        name: m.from === 'user' ? (mpSelfName() || m.name) : m.name,
    };
    const ok = await sendToChat(chat, 'pt.rine', data);
    if (!ok && m.from === 'user') {
        toast("Couldn't reach the other player(s)", 'error', 'RINE');
    }
}

/** You own a shared group that changed: everyone gets the new version. @param {RineChat} chat */
function onChatChanged(chat) {
    if (!isSharedGroup(chat)) {
        return;
    }
    if (!chat.owner) {
        chat.owner = selfKey();
        void saveRine();
    }
    if (chat.owner === selfKey()) {
        for (const p of peersOf(chat)) {
            void mpSend('pt.rine.group', { group: groupPayload(chat) }, p);
        }
    }
}

/** @param {RineChat} chat */
function sendRead(chat) {
    if (playerDmPeer(chat) || isSharedGroup(chat)) {
        void sendToChat(chat, 'pt.rine.read', {});
    }
}

/** The owner's characters are typing (or stopped). @param {RineChat} chat */
function onTyping(chat) {
    if (isSharedGroup(chat) && chat.owner === selfKey()) {
        void sendToChat(chat, 'pt.rine.typing', { name: isRineBusy(chat.id) ? typingIn(chat.id) : '' });
    }
}

document.addEventListener('pt:rine', (e) => {
    const d = /** @type {CustomEvent} */ (e).detail || {};
    const chat = d.chatId ? getRineChat(d.chatId) : null;
    if (!chat) {
        return;
    }
    if (d.kind === 'message') {
        void onLocalMessage(chat, d.message);
    } else if (d.kind === 'chat') {
        onChatChanged(chat);
    } else if (d.kind === 'typing') {
        onTyping(chat);
    } else if (d.kind === 'seen') {
        sendRead(chat);
    } else if (d.kind === 'read' && isSharedGroup(chat) && chat.owner === selfKey()) {
        sendRead(chat); // the characters read it
    }
});

// You're typing to a player: they see the dots (at most every 2.5 s).
let lastTypingSent = 0;
document.addEventListener('input', (e) => {
    const input = /** @type {HTMLElement} */ (e.target);
    if (!input || input.id !== 'pt-rn-input' || Date.now() - lastTypingSent < 2500) {
        return;
    }
    const chat = getRineChat(input.closest('form')?.getAttribute('data-chat') || '');
    if (chat && (playerDmPeer(chat) || isSharedGroup(chat))) {
        lastTypingSent = Date.now();
        void sendToChat(chat, 'pt.rine.typing', { name: mpSelfName() || 'Player' });
    }
}, true);

// —— Incoming ——

/**
 * Your one-on-one chat with a player that a message belongs to.
 * @param {{ key: string, name: string }} sender
 * @param {any} data
 * @param {boolean} create make one if there's none (a new message), not for read receipts / typing
 */
function dmFor(sender, data, create) {
    const dms = listDms(sender.key);
    const thread = typeof data.thread === 'string' ? data.thread.slice(0, 80) : '';
    const reThread = typeof data.reThread === 'string' ? data.reThread : '';
    let chat = (reThread && dms.find((c) => c.id === reThread))
        || (thread && dms.find((c) => c.remoteThread === thread))
        || null;
    if (!chat && !thread) {
        // From a phone without chat threads: the latest chat.
        return create ? ensureDm(sender) : (dms[0] || null);
    }
    if (!chat) {
        // A chat from before threads existed (it has their messages but no thread yet).
        chat = dms.find((c) => !c.remoteThread && c.messages.some((m) => m.from === sender.key)) || null;
    }
    if (!chat) {
        if (!create) {
            return null;
        }
        chat = createDm(sender);
    }
    if (thread && chat.remoteThread !== thread) {
        chat.remoteThread = thread;
    }
    return chat;
}

/**
 * The shared group a message belongs to (created or updated from what the sender sent).
 * @param {any} g
 * @param {{ key: string }} sender
 */
function upsertGroup(g, sender) {
    if (!g || typeof g.id !== 'string' || !/^rgr_[a-z0-9]+$/i.test(g.id)) {
        return null;
    }
    const me = selfKey();
    const members = (Array.isArray(g.members) ? g.members : [])
        .filter((m) => m && typeof m.key === 'string' && m.key !== me)
        .slice(0, 20)
        .map((m) => ({ key: String(m.key).slice(0, 200), name: String(m.name || m.key).slice(0, 60) }));
    const existing = getRineChat(g.id);
    const owner = String(g.owner || '');
    if (existing) {
        // Only the owner renames or changes members.
        if (owner && existing.owner === owner && sender.key === owner) {
            updateGroup(g.id, { name: String(g.name || existing.name), members });
        }
        return existing;
    }
    if (!members.length) {
        return null;
    }
    return createGroup(String(g.name || 'Group').slice(0, 40), members, { id: g.id, owner: owner || sender.key });
}

mpOn('pt.rine', async (data, msg) => {
    if (!rineOn()) {
        return; // no RINE in this chat's story
    }
    const sender = contactForPeer(msg.from, msg.name);
    const chat = data.group ? upsertGroup(data.group, sender) : dmFor(sender, data, true);
    if (!chat || typeof data.id !== 'string' || chat.messages.some((x) => x.id === data.id)) {
        return;
    }
    const fromKey = data.group ? String(data.fromKey || sender.key) : sender.key;
    // A character's line in a group only counts from the group's owner.
    if (data.group && !isPlayerContact(fromKey) && sender.key !== chat.owner) {
        return;
    }
    if (fromKey === selfKey()) {
        return;
    }
    const kind = data.kind === 'stamp' ? 'stamp' : 'text';
    let stamp = '';
    if (kind === 'stamp') {
        stamp = String(data.stamp || '').slice(0, 60);
        const pic = String(data.stampData || '');
        if (!isStamp(stamp) && pic.length <= MAX_STAMP_DATA && /^data:image\/(png|gif|webp);base64,/i.test(pic)) {
            const r = getRineData();
            r.remoteStamps = r.remoteStamps || {};
            r.remoteStamps[stamp] = { name: String(data.stampName || 'stamp').slice(0, 40), data: pic };
        }
    }
    const text = kind === 'text' ? String(data.text || '').slice(0, 600) : '';
    if (kind === 'text' && !text.trim()) {
        return;
    }
    setRemoteTyping(chat.id, '');
    const open = chatOpenOnScreen(chat.id);
    const m = addRineMessage(chat.id, {
        id: data.id,
        from: fromKey,
        name: String(data.name || chat.memberNames[fromKey] || sender.name).slice(0, 60),
        kind,
        text,
        stamp,
        storyTime: typeof data.storyTime === 'string' ? data.storyTime.slice(0, 20) : undefined,
        via: 'player',
    }, { open });
    await saveRine();
    if (!m) {
        return;
    }
    if (open) {
        sendRead(chat);
    } else {
        notifyRine(chat.id, m);
    }
    // Another player wrote in a group you own: your phone has the characters answer (after the
    // same wait as for your own bubbles, so they can send several).
    if (isSharedGroup(chat) && chat.owner === selfKey() && isPlayerContact(fromKey)) {
        scheduleReply(chat.id);
    }
});

mpOn('pt.rine.group', (data, msg) => {
    if (!rineOn()) {
        return; // no RINE in this chat's story
    }
    const sender = contactForPeer(msg.from, msg.name);
    if (data.group && String(data.group.owner || '') === sender.key) {
        upsertGroup(data.group, sender);
        void saveRine();
    }
});

mpOn('pt.rine.read', (data, msg) => {
    if (!rineOn()) {
        return; // no RINE in this chat's story
    }
    const sender = contactForPeer(msg.from, msg.name);
    const chat = data.group ? getRineChat(String(data.group.id || '')) : dmFor(sender, data, false);
    if (chat) {
        markUserMessagesRead(chat.id);
        void saveRine();
    }
});

/** @type {Map<string, number>} */
const typingTimers = new Map();
mpOn('pt.rine.typing', (data, msg) => {
    if (!rineOn()) {
        return; // no RINE in this chat's story
    }
    const sender = contactForPeer(msg.from, msg.name);
    const chat = data.group ? getRineChat(String(data.group.id || '')) : dmFor(sender, data, false);
    if (!chat) {
        return;
    }
    const name = String(data.name || '').slice(0, 60);
    setRemoteTyping(chat.id, name);
    clearTimeout(typingTimers.get(chat.id));
    if (name) {
        // Characters type for as long as the owner says; a player's dots fade after a few seconds.
        typingTimers.set(chat.id, window.setTimeout(() => setRemoteTyping(chat.id, ''), data.group && sender.key === chat.owner ? 30000 : 4500));
    }
});
