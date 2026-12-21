/**
 * RINE — the messenger app on the phone: chats list, a chat (bubbles, stamps, typing, Read),
 * and the group editor. Writing and delivery live in rine.js, data in rineStore.js.
 */
import { getSettings, toast } from './settings.js';
import { registerPhoneApp, openPhoneApp, presentDmailResult } from './phone.js';
import { esc } from './ui.js';
import {
    listRineChats,
    getRineChat,
    ensureDm,
    findDm,
    createDm,
    setChatTitle,
    listDms,
    createGroup,
    updateGroup,
    deleteRineChat,
    markChatRead,
    saveRine,
    rineOn,
    setRineOn,
    PHONEWAVE_CHAT_ID,
} from './rineStore.js';
import { drineOn, phoneWaveChat, phoneWaveContact, clampDrine, sendDrine } from './drine.js';
import { allStamps, stampHtml } from './rineStamps.js';
import { stampListHtml, addStampFormHtml, bindStampManager } from './rineStampsUi.js';
import {
    rineContacts,
    sendUserRine,
    respondIn,
    regenerateLastBurst,
    lastBurst,
    typingIn,
    isRineBusy,
    setRineView,
    rineChatVisible,
    rineName,
} from './rine.js';

/**
 * level 'group' = the chat settings screen (editing '' = New chat).
 * @type {{ level: 'list' | 'chat' | 'group' | 'stamps', chatId: string, editing: string, stamps: boolean }}
 */
const nav = { level: 'list', chatId: '', editing: '', stamps: false };
/** D-RINE composer: who it's for ('self' | character key | 'none') and, for 'none', their name. */
const drineTo = { key: '', name: '' };
/** A D-RINE is being sent. */
let drineSending = false;
/** @type {import('./phone.js').PhoneAppApi | null} */
let api = null;
/** Who may change a group (multiplayer: its owner); returns '' or why not. */
let groupLock = (/** @type {import('./rineStore.js').RineChat} */ _chat) => '';

/** @param {(chat: import('./rineStore.js').RineChat) => string} fn */
export function setRineGroupLock(fn) {
    groupLock = fn;
}

/** Chats that show in RINE: people in your address book (PhoneWave only with D-RINE). */
function visibleChats() {
    const pw = drineOn();
    return listRineChats().filter((c) => (c.kind === 'phonewave' ? pw : rineChatVisible(c)));
}

/** Text typed in a chat's composer (kept across redraws). */
const drafts = new Map();

function rerender() {
    if (api?.isActive()) {
        api.render();
    }
}

export function chatOpenOnScreen(chatId) {
    return Boolean(api?.isActive() && nav.level === 'chat' && nav.chatId === chatId && document.visibilityState !== 'hidden');
}

/** Open a chat (from the list, a notification, or another feature). @param {string} chatId */
export function openRineChat(chatId) {
    if (!getRineChat(chatId)) {
        return;
    }
    nav.level = 'chat';
    nav.chatId = chatId;
    nav.stamps = false;
    markChatRead(chatId);
    void saveRine();
    if (api?.isActive()) {
        rerender();
    } else {
        openPhoneApp('rine');
    }
}

setRineView(chatOpenOnScreen, openRineChat);

// —— Bits ——

/** "14:05" — story time when the clock runs, else the real time. @param {{ at: number, storyTime?: string }} m */
function timeLabel(m) {
    const st = String(m.storyTime || '');
    if (/T\d\d:\d\d/.test(st)) {
        return st.slice(11, 16);
    }
    const d = new Date(m.at || Date.now());
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function avatar(name, group = false) {
    const ch = Array.from(String(name || '?').trim())[0] || '?';
    let h = 0;
    for (const c of String(name)) {
        h = (h * 31 + c.charCodeAt(0)) % 360;
    }
    return `<span class="pt-rn-av ${group ? 'pt-rn-av-group' : ''}" style="--pt-rn-hue:${h}" aria-hidden="true">${group ? '◎' : esc(ch.toUpperCase())}</span>`;
}

/** The person's name in a one-on-one chat (as saved on your phone). @param {import('./rineStore.js').RineChat} chat */
function dmName(chat) {
    const key = chat.members[0];
    return rineName(key, chat.memberNames[key] || chat.name || '?');
}

/** @param {import('./rineStore.js').RineChat} chat */
function chatTitle(chat) {
    if (chat.kind === 'group') {
        return chat.name;
    }
    return chat.title ? `${dmName(chat)} · ${chat.title}` : dmName(chat);
}

/**
 * Someone typing / writing in a chat, by the name on your phone.
 * @param {import('./rineStore.js').RineChat} chat
 * @param {string} name their real name ('…' = someone)
 */
function shownName(chat, name) {
    if (!name || name === '…') {
        return name;
    }
    const key = Object.keys(chat.memberNames || {}).find((k) => chat.memberNames[k] === name);
    return key ? rineName(key, name) : name;
}

/** @param {import('./rineStore.js').RineChat} chat */
function previewOf(chat) {
    const typingName = typingIn(chat.id);
    if (typingName) {
        return `<i>${esc(chat.kind === 'group' && typingName !== '…' ? `${shownName(chat, typingName)} is typing…` : 'typing…')}</i>`;
    }
    const m = chat.messages[chat.messages.length - 1];
    if (!m) {
        return '<i>No messages yet</i>';
    }
    const who = m.from === 'user' ? (m.drine ? 'D-RINE: ' : 'You: ') : (chat.kind === 'group' ? `${rineName(m.from, m.name)}: ` : '');
    return esc(`${who}${m.kind === 'stamp' ? 'sent a stamp' : m.text}`);
}

function bar(title, right = '', left = '') {
    return `<div class="pt-rn-bar">
        ${left}
        <span class="pt-rn-title">${title}</span>
        ${right}
    </div>`;
}

// —— Screens ——

/** @param {import('./rineStore.js').RineChat} c */
function chatRowHtml(c) {
    const pw = c.kind === 'phonewave';
    return `<li><button type="button" class="pt-rn-chat ${pw ? 'pt-rn-chat-pw' : ''}" data-chat="${esc(c.id)}">
        ${pw ? '<span class="pt-rn-av pt-rn-av-pw" aria-hidden="true">✉</span>' : avatar(c.kind === 'dm' ? dmName(c) : chatTitle(c), c.kind === 'group')}
        <span class="pt-rn-chat-main">
            <span class="pt-rn-chat-name">${esc(chatTitle(c))}${c.kind === 'group' ? ` <small>(${c.members.length + 1})</small>` : ''}${pw ? ' <small class="pt-rn-tag">D-RINE</small>' : ''}</span>
            <span class="pt-rn-chat-prev">${pw && !c.messages.length ? '<i>Send a D-RINE</i>' : previewOf(c)}</span>
        </span>
        <span class="pt-rn-chat-side">
            <span class="pt-rn-chat-time">${c.messages.length ? esc(timeLabel(c.messages[c.messages.length - 1])) : ''}</span>
            ${c.unread ? `<span class="pt-rn-unread">${c.unread > 99 ? '99+' : c.unread}</span>` : ''}
        </span>
    </button></li>`;
}

function renderList(view) {
    api?.setSoftLabels('New', 'Back');
    const chats = visibleChats().filter((c) => c.kind !== 'phonewave');
    // PhoneWave sits on top while D-RINE is on (its chat is made on first use).
    const pw = drineOn() ? (listRineChats().find((c) => c.id === PHONEWAVE_CHAT_ID) || {
        id: PHONEWAVE_CHAT_ID, kind: 'phonewave', name: phoneWaveContact().name, members: [], memberNames: {}, messages: [], unread: 0, lastAt: 0, createdAt: 0,
    }) : null;
    const friends = rineContacts();
    view.innerHTML = `<div class="pt-rn">
        ${bar('<b>RINE</b>', '<button type="button" class="pt-rn-ico" id="pt-rn-newgroup" title="New chat" aria-label="New chat">＋</button>')}
        <div class="pt-rn-scroll">
            ${pw ? `<ul class="pt-rn-chats pt-rn-pinned">${chatRowHtml(pw)}</ul>` : ''}
            ${chats.length ? `<ul class="pt-rn-chats">${chats.map(chatRowHtml).join('')}</ul>` : `<div class="pt-rn-empty">${friends.length ? 'No chats yet. Pick a friend below to start one.' : 'No one in your address book yet.'}</div>`}
            ${friends.length ? `<div class="pt-rn-sec">Friends <small>(your address book)</small></div>
            <ul class="pt-rn-chats pt-rn-friends">${friends.map((c) => {
                const n = listDms(c.key).length;
                return `
                <li><button type="button" class="pt-rn-chat" data-friend="${esc(c.key)}">
                    ${avatar(rineName(c.key, c.name))}
                    <span class="pt-rn-chat-main"><span class="pt-rn-chat-name">${esc(rineName(c.key, c.name))}</span><span class="pt-rn-chat-prev"><i>${n ? `${n} chat${n === 1 ? '' : 's'} · open the latest` : 'Start a chat'}</i></span></span>
                </button></li>`;
            }).join('')}</ul>` : ''}
        </div>
    </div>`;
    view.querySelectorAll('[data-chat]').forEach((b) => b.addEventListener('click', () => {
        const id = b.getAttribute('data-chat') || '';
        if (id === PHONEWAVE_CHAT_ID) {
            phoneWaveChat();
            void saveRine();
        }
        openRineChat(id);
    }));
    view.querySelectorAll('[data-friend]').forEach((b) => b.addEventListener('click', () => {
        const contact = rineContacts().find((c) => c.key === b.getAttribute('data-friend'));
        if (contact) {
            const chat = ensureDm(contact);
            void saveRine();
            openRineChat(chat.id);
        }
    }));
    view.querySelector('#pt-rn-newgroup')?.addEventListener('click', () => openGroupEditor(''));
}

/** @param {import('./rineStore.js').RineChat} chat */
function messagesHtml(chat) {
    const group = chat.kind === 'group';
    const out = [];
    let prevFrom = '';
    let prevDay = '';
    const lastUserIdx = chat.messages.map((m) => m.from === 'user').lastIndexOf(true);
    chat.messages.forEach((m, i) => {
        const day = String(m.storyTime || '').slice(0, 10) || new Date(m.at).toDateString();
        if (day !== prevDay) {
            const label = /^\d{4}-\d\d-\d\d$/.test(day) ? day.slice(5).replace('-', '/') : new Date(m.at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric', weekday: 'short' });
            out.push(`<div class="pt-rn-day"><span>${esc(label)}</span></div>`);
            prevDay = day;
            prevFrom = '';
        }
        const mine = m.from === 'user';
        const first = m.from !== prevFrom;
        prevFrom = m.from;
        const body = m.kind === 'stamp'
            ? `<div class="pt-rn-stampwrap">${stampHtml(m.stamp || '', 'pt-rn-stamp')}</div>`
            : `<div class="pt-rn-bubble ${m.ghostText != null ? 'pt-rn-shifted' : ''} ${m.drine ? 'pt-rn-drine' : ''}" ${m.ghostText != null ? `title="On the old worldline: ${esc(m.ghostText)}"` : ''}>${m.drine ? `<span class="pt-rn-dlabel">${esc(drineLabel(m))}</span>` : ''}${esc(m.text || '')}</div>`;
        const read = mine && m.readAt && (group ? i === lastUserIdx : true) ? '<span class="pt-rn-read">Read</span>' : '';
        out.push(`<div class="pt-rn-msg ${mine ? 'pt-rn-mine' : 'pt-rn-theirs'} ${first ? 'pt-rn-first' : ''} ${m.kind === 'stamp' ? 'pt-rn-is-stamp' : ''}" data-msg="${esc(m.id)}">
            ${!mine ? (first ? (chat.kind === 'phonewave' ? '<span class="pt-rn-av pt-rn-av-pw" aria-hidden="true">✉</span>' : avatar(rineName(m.from, m.name))) : '<span class="pt-rn-av-gap"></span>') : ''}
            <div class="pt-rn-col">
                ${!mine && group && first ? `<div class="pt-rn-from">${esc(rineName(m.from, m.name))}</div>` : ''}
                <div class="pt-rn-row">${body}<span class="pt-rn-meta">${read}<span class="pt-rn-time">${esc(timeLabel(m))}</span></span></div>
            </div>
        </div>`);
    });
    const typingName = typingIn(chat.id);
    if (typingName) {
        out.push(`<div class="pt-rn-msg pt-rn-theirs pt-rn-first pt-rn-typing">
            ${avatar(typingName === '…' ? '?' : shownName(chat, typingName))}
            <div class="pt-rn-col">
                ${group && typingName !== '…' ? `<div class="pt-rn-from">${esc(shownName(chat, typingName))}</div>` : ''}
                <div class="pt-rn-bubble pt-rn-dots" aria-label="typing"><i></i><i></i><i></i></div>
            </div>
        </div>`);
    }
    return out.join('') || `<div class="pt-rn-empty">${chat.kind === 'phonewave' ? 'Write up to 36 characters. It reaches the past in three parts, like a D-Mail.' : 'Say hi!'}</div>`;
}

/** "D-RINE · 2/3", "D-RINE → Kurisu" @param {import('./rineStore.js').RineMessage} m */
function drineLabel(m) {
    const d = m.drine || {};
    if (d.part) {
        return `D-RINE · ${d.part}/${d.total || 3}`;
    }
    const to = String(d.to || '');
    if (to === 'self' || !to) {
        return 'D-RINE → you';
    }
    if (to.startsWith('none:')) {
        return `D-RINE → ${to.slice(5)}`;
    }
    const contact = rineContacts().find((c) => c.key === to);
    return `D-RINE → ${rineName(to, contact?.name || to)}`;
}

function stampDrawerHtml() {
    return `<div class="pt-rn-drawer" id="pt-rn-drawer">${allStamps().map((s) => `
        <button type="button" class="pt-rn-pick" data-stamp="${esc(s.id)}" title="${esc(s.name)}" aria-label="${esc(s.name)}">${stampHtml(s.id, 'pt-rn-pick-img')}</button>`).join('')}
        <button type="button" class="pt-rn-pick pt-rn-pick-add" id="pt-rn-mystamps" title="Your stamps" aria-label="Add your own stamps">＋</button>
    </div>`;
}

function regenButtonHtml(chat) {
    const busy = isRineBusy(chat.id);
    const can = Boolean(lastBurst(chat.id));
    if (!can && !busy) {
        return '';
    }
    return `<button type="button" class="pt-rn-ico pt-rn-regen ${busy ? 'pp-busy' : ''}" id="pt-rn-regen" title="Write again" aria-label="Write the last reply again" ${busy ? 'disabled' : ''}>↻</button>`;
}

function renderChat(view) {
    const chat = getRineChat(nav.chatId);
    if (!chat) {
        nav.level = 'list';
        renderList(view);
        return;
    }
    if (chat.kind === 'phonewave') {
        renderPhoneWaveChat(view, chat);
        return;
    }
    api?.setSoftLabels('Write', 'Back');
    const title = `${esc(chatTitle(chat))}${chat.kind === 'group' ? ` <small>(${chat.members.length + 1})</small>` : ''}`;
    view.innerHTML = `<div class="pt-rn pt-rn-in-chat">
        ${bar(title, `<span class="pt-rn-tools" id="pt-rn-tools">${regenButtonHtml(chat)}</span><button type="button" class="pt-rn-ico" id="pt-rn-info" title="Chat settings" aria-label="Chat settings">≡</button>`,
        '<button type="button" class="pt-rn-ico pt-rn-back" id="pt-rn-back" aria-label="Back">‹</button>')}
        <div class="pt-rn-scroll pt-rn-msgs" id="pt-rn-msgs">${messagesHtml(chat)}</div>
        ${nav.stamps ? stampDrawerHtml() : ''}
        <form class="pt-rn-compose" id="pt-rn-compose" data-chat="${esc(chat.id)}" autocomplete="off">
            <button type="button" class="pt-rn-ico pt-rn-stampbtn ${nav.stamps ? 'pt-on' : ''}" id="pt-rn-stampbtn" title="Stamps" aria-label="Stamps">☺</button>
            <input type="text" id="pt-rn-input" maxlength="600" placeholder="Aa" value="${esc(drafts.get(chat.id) || '')}">
            <button type="submit" class="pt-rn-send" id="pt-rn-send" aria-label="Send">➤</button>
        </form>
    </div>`;
    scrollToEnd(view);
    const input = /** @type {HTMLInputElement | null} */ (view.querySelector('#pt-rn-input'));
    input?.addEventListener('input', () => drafts.set(chat.id, input.value));
    view.querySelector('#pt-rn-compose')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = input?.value.trim() || '';
        if (!text) {
            // Empty send = ask them to answer what's there (e.g. after an error).
            if (chat.messages.length && chat.messages[chat.messages.length - 1].from === 'user') {
                void respondIn(chat.id);
            }
            return;
        }
        drafts.delete(chat.id);
        if (input) {
            input.value = '';
        }
        void sendUserRine(chat.id, { text });
        input?.focus();
    });
    view.querySelector('#pt-rn-stampbtn')?.addEventListener('click', () => {
        nav.stamps = !nav.stamps;
        rerender();
    });
    view.querySelectorAll('[data-stamp]').forEach((b) => b.addEventListener('click', () => {
        nav.stamps = false;
        void sendUserRine(chat.id, { stamp: b.getAttribute('data-stamp') || '' });
        rerender();
    }));
    view.querySelector('#pt-rn-mystamps')?.addEventListener('click', () => {
        nav.level = 'stamps';
        rerender();
    });
    view.querySelector('#pt-rn-back')?.addEventListener('click', () => {
        nav.level = 'list';
        rerender();
    });
    view.querySelector('#pt-rn-info')?.addEventListener('click', () => openGroupEditor(chat.id));
    wireRegen(view, chat.id);
}

/** Characters a D-RINE can go to (people in your address book). */
function drineTargets() {
    return rineContacts().filter((c) => !String(c.key).startsWith('mp:'));
}

/** The PhoneWave chat: write a D-RINE. @param {HTMLElement} view @param {import('./rineStore.js').RineChat} chat */
function renderPhoneWaveChat(view, chat) {
    const s = getSettings();
    const limit = s.dmailLimit36 ? 36 : 600;
    const targets = drineTargets();
    if (!drineTo.key) {
        drineTo.key = String(s.dmailRedirectKey || 'self');
    }
    if (!['self', 'none'].includes(drineTo.key) && !targets.some((c) => c.key === drineTo.key)) {
        drineTo.key = 'self';
    }
    const draft = drafts.get(chat.id) || '';
    api?.setSoftLabels(drineSending ? '' : 'Write', 'Back');
    view.innerHTML = `<div class="pt-rn pt-rn-in-chat pt-rn-pwchat">
        ${bar(`${esc(chat.name)} <small class="pt-rn-tag">D-RINE</small>`, '', '<button type="button" class="pt-rn-ico pt-rn-back" id="pt-rn-back" aria-label="Back">‹</button>')}
        <div class="pt-rn-scroll pt-rn-msgs" id="pt-rn-msgs">${messagesHtml(chat)}</div>
        <form class="pt-rn-compose pt-rn-dform" id="pt-rn-dform" autocomplete="off">
            <div class="pt-rn-dto">
                <label for="pt-rn-dto">To</label>
                <select id="pt-rn-dto" ${drineSending ? 'disabled' : ''}>
                    <option value="self" ${drineTo.key === 'self' ? 'selected' : ''}>Yourself (your phone, in the past)</option>
                    ${targets.map((c) => `<option value="${esc(c.key)}" ${drineTo.key === c.key ? 'selected' : ''}>${esc(rineName(c.key, c.name))}</option>`).join('')}
                    <option value="none" ${drineTo.key === 'none' ? 'selected' : ''}>Someone without a phone</option>
                </select>
                ${drineTo.key === 'none' ? `<input type="text" id="pt-rn-dname" maxlength="60" placeholder="Their name" value="${esc(drineTo.name)}" ${drineSending ? 'disabled' : ''}>` : ''}
            </div>
            <div class="pt-rn-drow">
                <input type="text" id="pt-rn-dinput" maxlength="${limit}" placeholder="D-RINE" value="${esc(draft)}" ${drineSending ? 'disabled' : ''}>
                <span class="pt-rn-dcount" id="pt-rn-dcount">${draft.length}/${limit}</span>
                <button type="submit" class="pt-rn-btn pt-rn-go pt-rn-dsend" id="pt-rn-dsend" ${drineSending ? 'disabled' : ''}>${drineSending ? 'Sending…' : 'Send D-RINE'}</button>
            </div>
        </form>
    </div>`;
    scrollToEnd(view);
    const input = /** @type {HTMLInputElement | null} */ (view.querySelector('#pt-rn-dinput'));
    const count = view.querySelector('#pt-rn-dcount');
    input?.addEventListener('input', () => {
        const clamped = clampDrine(input.value);
        if (clamped !== input.value) {
            input.value = clamped;
        }
        drafts.set(chat.id, input.value);
        if (count) {
            count.textContent = `${input.value.length}/${limit}`;
        }
    });
    view.querySelector('#pt-rn-dto')?.addEventListener('change', (e) => {
        drineTo.key = /** @type {HTMLSelectElement} */ (e.target).value || 'self';
        rerender();
    });
    view.querySelector('#pt-rn-dname')?.addEventListener('input', (e) => {
        drineTo.name = /** @type {HTMLInputElement} */ (e.target).value;
    });
    view.querySelector('#pt-rn-back')?.addEventListener('click', () => {
        nav.level = 'list';
        rerender();
    });
    view.querySelector('#pt-rn-dform')?.addEventListener('submit', (e) => {
        e.preventDefault();
        void sendDrineNow(chat.id, input?.value || '');
    });
}

/** @param {string} chatId @param {string} text */
async function sendDrineNow(chatId, text) {
    const body = clampDrine(text).trim();
    if (!body || drineSending) {
        if (!body) {
            toast('Empty D-RINE', 'warning', 'D-RINE');
        }
        return;
    }
    if (drineTo.key === 'none' && !drineTo.name.trim()) {
        toast('Who gets it? Write their name', 'warning', 'D-RINE');
        return;
    }
    drineSending = true;
    drafts.delete(chatId);
    rerender();
    try {
        const { result, subject } = await sendDrine({ text: body, redirectKey: drineTo.key, recipientName: drineTo.name, open: chatOpenOnScreen(chatId) });
        drineSending = false;
        await presentDmailResult(result, { subject, body, label: 'D-RINE' });
    } catch (err) {
        console.error('[Phone Trigger] D-RINE failed', err);
        drineSending = false;
        drafts.set(chatId, body);
        toast(err?.message || 'D-RINE failed', 'error', 'D-RINE');
        rerender();
    }
}

function wireRegen(view, chatId) {
    view.querySelector('#pt-rn-regen')?.addEventListener('click', () => {
        void regenerateLastBurst(chatId).then((ok) => {
            if (!ok) {
                toast('Nothing to write again yet', 'info', 'RINE');
            }
        });
    });
}

function scrollToEnd(view) {
    const box = view.querySelector('#pt-rn-msgs');
    if (box) {
        box.scrollTop = box.scrollHeight;
    }
}

/** New messages / typing: redraw the bubbles only (keeps what you're typing). */
function refreshChatBody() {
    const view = document.getElementById('pp-view');
    const box = view?.querySelector('#pt-rn-msgs');
    const chat = getRineChat(nav.chatId);
    if (!view || !box || !chat) {
        rerender();
        return;
    }
    const nearEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    box.innerHTML = messagesHtml(chat);
    if (nearEnd) {
        box.scrollTop = box.scrollHeight;
    }
    const tools = view.querySelector('#pt-rn-tools');
    if (tools) {
        tools.innerHTML = regenButtonHtml(chat);
        wireRegen(view, chat.id);
    }
}

function openGroupEditor(chatId) {
    nav.level = 'group';
    nav.editing = chatId;
    rerender();
}

function renderGroupEditor(view) {
    const chat = nav.editing ? getRineChat(nav.editing) : null;
    const isNew = !chat;
    const dm = chat?.kind === 'dm';
    const pw = chat?.kind === 'phonewave';
    const people = rineContacts();
    const picked = new Set(chat?.members || []);
    const locked = chat && chat.kind === 'group' ? groupLock(chat) : '';
    const off = locked ? 'disabled' : '';
    api?.setSoftLabels(pw || locked ? '' : (isNew ? 'Create' : 'Save'), 'Back');
    const memberRow = (key, name, checked, gone = false) => `<label class="pt-rn-member ${gone ? 'pt-rn-gone' : ''}"><input type="checkbox" value="${esc(key)}" ${checked ? 'checked' : ''} ${off}> ${avatar(rineName(key, name))} <span>${esc(rineName(key, name))}</span></label>`;
    let form = '';
    if (pw) {
        form = `<p class="pt-rn-note">D-RINEs you sent · ${chat.messages.length} messages.</p>`;
    } else if (dm) {
        form = `<p class="pt-rn-note">One-on-one chat with ${esc(dmName(chat))} · ${chat.messages.length} messages${listDms(chat.members[0]).length > 1 ? ` · one of ${listDms(chat.members[0]).length} chats with them` : ''}.</p>
            <label class="pt-rn-field">Chat name <small>(optional)</small> <input type="text" id="pt-rn-gname" maxlength="40" value="${esc(chat.title || '')}" placeholder="e.g. Movie night"></label>
            <button type="button" class="pt-rn-btn pt-rn-go" id="pt-rn-gsave">Save</button>
            <button type="button" class="pt-rn-btn" id="pt-rn-another">New chat with ${esc(dmName(chat))}</button>`;
    } else {
        form = `
            <label class="pt-rn-field" id="pt-rn-gname-wrap" ${isNew && picked.size < 2 ? 'hidden' : ''}>${isNew ? 'Chat name' : 'Group name'} <input type="text" id="pt-rn-gname" maxlength="40" value="${esc(chat?.name || '')}" placeholder="${isNew ? 'Optional' : 'e.g. Lab members'}" ${off}></label>
            <div class="pt-rn-sec">${isNew ? 'With <small>(one person = a one-on-one chat, more = a group)</small>' : "Members <small>(you're always in)</small>"}</div>
            <div class="pt-rn-members">
                ${people.map((c) => memberRow(c.key, c.name, picked.has(c.key))).join('') || '<div class="pt-rn-empty">No one in your address book.</div>'}
                ${[...picked].filter((k) => !people.some((c) => c.key === k)).map((k) => memberRow(k, chat?.memberNames[k] || k, true, true)).join('')}
            </div>
            ${locked ? `<p class="pt-rn-note">${esc(locked)}</p>` : `<button type="button" class="pt-rn-btn pt-rn-go" id="pt-rn-gsave">${isNew ? 'Start chat' : 'Save'}</button>`}`;
    }
    view.innerHTML = `<div class="pt-rn">
        ${bar(esc(isNew ? 'New chat' : chat.kind === 'group' ? 'Group' : chatTitle(chat)), '', '<button type="button" class="pt-rn-ico pt-rn-back" id="pt-rn-back" aria-label="Back">‹</button>')}
        <div class="pt-rn-scroll pt-rn-form">
            ${form}
            ${!isNew ? `<button type="button" class="pt-rn-btn pt-rn-danger" id="pt-rn-delete">${chat.kind !== 'group' ? 'Delete this chat' : locked ? 'Leave group (delete it here)' : 'Delete group'}</button>` : ''}
        </div>
    </div>`;
    view.querySelector('#pt-rn-back')?.addEventListener('click', () => {
        backFromEditor();
        rerender();
    });
    if (isNew) {
        // The name field is for groups.
        view.querySelector('.pt-rn-members')?.addEventListener('change', () => {
            const n = view.querySelectorAll('.pt-rn-members input:checked').length;
            const wrap = /** @type {HTMLElement | null} */ (view.querySelector('#pt-rn-gname-wrap'));
            if (wrap) {
                wrap.hidden = n < 2;
            }
        });
    }
    view.querySelector('#pt-rn-gsave')?.addEventListener('click', () => saveGroup(view));
    view.querySelector('#pt-rn-another')?.addEventListener('click', () => {
        if (!chat) {
            return;
        }
        const key = chat.members[0];
        const fresh = createDm(people.find((c) => c.key === key) || { key, name: chat.memberNames[key] || key });
        void saveRine();
        nav.editing = '';
        openRineChat(fresh.id);
    });
    view.querySelector('#pt-rn-delete')?.addEventListener('click', () => {
        if (!chat || !window.confirm(`Delete "${chatTitle(chat)}" and all its messages?`)) {
            return;
        }
        deleteRineChat(chat.id);
        void saveRine();
        nav.level = 'list';
        nav.chatId = '';
        rerender();
    });
}

function backFromEditor() {
    nav.level = nav.editing && getRineChat(nav.editing) ? 'chat' : 'list';
    nav.editing = '';
}

function saveGroup(view) {
    const name = String(/** @type {HTMLInputElement | null} */ (view.querySelector('#pt-rn-gname'))?.value || '').trim();
    const chat = nav.editing ? getRineChat(nav.editing) : null;
    if (chat?.kind === 'dm') {
        setChatTitle(chat.id, name);
        void saveRine();
        nav.level = 'chat';
        nav.chatId = chat.id;
        nav.editing = '';
        rerender();
        return;
    }
    const keys = [...view.querySelectorAll('.pt-rn-members input:checked')].map((i) => /** @type {HTMLInputElement} */ (i).value);
    const people = rineContacts();
    const members = keys.map((k) => people.find((c) => c.key === k) || { key: k, name: chat?.memberNames[k] || k });
    if (!members.length) {
        toast(chat ? 'Pick at least one member' : 'Pick who to chat with', 'warning', 'RINE');
        return;
    }
    if (!chat && members.length === 1) {
        // One person: always a new one-on-one chat (even if you have one with them already).
        const created = createDm(members[0], { title: name });
        void saveRine();
        nav.editing = '';
        openRineChat(created.id);
        return;
    }
    const groupName = name || members.map((m) => rineName(m.key, m.name).split(/\s+/)[0]).join(', ').slice(0, 40);
    if (chat) {
        updateGroup(chat.id, { name: groupName, members });
        void saveRine();
        nav.level = 'chat';
        nav.chatId = chat.id;
        nav.editing = '';
        rerender();
        return;
    }
    const created = createGroup(groupName, members);
    void saveRine();
    nav.editing = '';
    openRineChat(created.id);
}

/** RINE is switched off in this chat (or everywhere). */
function renderOff(view) {
    const everywhere = getSettings().rineEnabled === false;
    api?.setSoftLabels(everywhere ? '' : 'Turn on', 'Back');
    view.innerHTML = `<div class="pt-rn">
        ${bar('<b>RINE</b>')}
        <div class="pt-rn-scroll pt-rn-form">
            <p class="pt-rn-note">${everywhere ? 'RINE is off in every chat (Menu → RINE).' : 'RINE is off in this chat. Messages from before are kept and come back if you turn it on.'}</p>
            ${everywhere ? '' : '<button type="button" class="pt-rn-btn pt-rn-go" id="pt-rn-turnon">Use RINE in this chat</button>'}
        </div>
    </div>`;
    view.querySelector('#pt-rn-turnon')?.addEventListener('click', () => void turnOn());
}

async function turnOn() {
    await setRineOn(true);
    toast('RINE on in this chat', 'info', 'RINE');
    rerender();
}

/** Your own stamps: list + upload. */
function renderStamps(view) {
    api?.setSoftLabels('', 'Back');
    view.innerHTML = `<div class="pt-rn">
        ${bar('Your stamps', '', '<button type="button" class="pt-rn-ico pt-rn-back" id="pt-rn-back" aria-label="Back">‹</button>')}
        <div class="pt-rn-scroll pt-rn-form">
            ${stampListHtml('pt-rn-sf')}
            <div class="pt-rn-sec">Add a stamp <small>(PNG, up to 2 MB)</small></div>
            ${addStampFormHtml('pt-rn-sf')}
        </div>
    </div>`;
    view.querySelector('#pt-rn-back')?.addEventListener('click', () => {
        backFromStamps();
        rerender();
    });
    bindStampManager(view, 'pt-rn-sf', rerender);
}

function backFromStamps() {
    nav.level = nav.chatId && getRineChat(nav.chatId) ? 'chat' : 'list';
    nav.stamps = nav.level === 'chat';
}

/**
 * @param {HTMLElement} view
 * @param {import('./phone.js').PhoneAppApi} a
 */
function renderRineApp(view, a) {
    api = a;
    if (!rineOn()) {
        renderOff(view);
        return;
    }
    if (nav.level === 'chat') {
        markChatRead(nav.chatId);
        renderChat(view);
    } else if (nav.level === 'group') {
        renderGroupEditor(view);
    } else if (nav.level === 'stamps') {
        renderStamps(view);
    } else {
        renderList(view);
    }
}

document.addEventListener('pt:rine', (e) => {
    if (!api?.isActive()) {
        return;
    }
    const d = /** @type {CustomEvent} */ (e).detail || {};
    if (!rineOn()) {
        if (d.kind === 'chat') {
            rerender();
        }
        return;
    }
    if (nav.level === 'chat') {
        if (!d.chatId || d.chatId === nav.chatId) {
            if (d.kind === 'chat' && !getRineChat(nav.chatId)) {
                nav.level = 'list';
                rerender();
                return;
            }
            refreshChatBody();
        }
    } else if (nav.level === 'list') {
        rerender();
    }
});

registerPhoneApp('rine', {
    title: 'RINE',
    icon: '◖',
    menuIcon: 'rine',
    home: () => rineOn(),
    badge: () => visibleChats().reduce((n, c) => n + (c.unread || 0), 0),
    render(view, a) {
        renderRineApp(view, a);
    },
    back() {
        if (nav.level === 'chat') {
            nav.level = 'list';
            nav.stamps = false;
            return 'stay';
        }
        if (nav.level === 'group') {
            backFromEditor();
            return 'stay';
        }
        if (nav.level === 'stamps') {
            backFromStamps();
            return 'stay';
        }
        return undefined;
    },
    softLeft() {
        if (!rineOn()) {
            if (getSettings().rineEnabled !== false) {
                void turnOn();
            }
            return;
        }
        if (nav.level === 'list') {
            openGroupEditor('');
            return;
        }
        if (nav.level === 'chat') {
            const input = /** @type {HTMLInputElement | null} */ (document.getElementById('pt-rn-input') || document.getElementById('pt-rn-dinput'));
            input?.focus();
            return;
        }
        if (nav.level === 'group') {
            document.getElementById('pt-rn-gsave')?.click();
        }
    },
});

/** A different SillyTavern chat: back to the chats list. */
export function resetRineNav() {
    nav.level = 'list';
    nav.chatId = '';
    nav.editing = '';
    nav.stamps = false;
    drafts.clear();
    drineTo.key = '';
    drineTo.name = '';
    drineSending = false;
}

/** Open the DM with someone (e.g. from the Address book). @param {{ key: string, name: string }} contact */
export function openRineWith(contact) {
    const chat = findDm(contact.key) || ensureDm(contact);
    void saveRine();
    openRineChat(chat.id);
}
