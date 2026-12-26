/**
 * RINE — the messenger app on the phone: chats list, a chat (bubbles, stamps, typing, Read),
 * and the group editor. Writing and delivery live in rine.js, data in rineStore.js.
 */
import { getSettings, toast } from './settings.js';
import { getPersonaName } from './store.js';
import { registerPhoneApp, openPhoneApp, presentDmailResult, phoneWallpaperCss } from './phone.js';
import { RINE_WALLS, chatWallCss, wallCss, wallIsDark, defaultRineWall, setDefaultRineWall, uploadRineWall, RINE_WALL_MAX_BYTES } from './rineWallpaper.js';
import { listDataPhotos } from './dataFolder.js';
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
    editRineMessage,
    deleteRineMessage,
    markChatRead,
    saveRine,
    rineOn,
    setRineOn,
    PHONEWAVE_CHAT_ID,
} from './rineStore.js';
import { drineOn, phoneWaveChat, phoneWaveContact, clampDrine, sendDrine } from './drine.js';
import { shownStamps, stampHtml } from './rineStamps.js';
import { stampListHtml, addStampFormHtml, bindStampManager, stopPickingStamps, isPickingStamps } from './rineStampsUi.js';
import {
    rineContacts,
    sendUserRine,
    respondIn,
    regenerateLastBurst,
    lastBurst,
    typingIn,
    isRineBusy,
    isRineWaiting,
    stopRine,
    noteUserTyping,
    setRineView,
    rineChatVisible,
    rineName,
    forceRine,
} from './rine.js';
import {
    rineAvatarHtml,
    getRineAvatar,
    setRineAvatar,
    cardImageUrl,
    circleHtml,
    cleanCrop,
    defaultCrop,
    mountCropEditor,
    uploadAvatarFile,
    onHold,
    AVATAR_MAX_BYTES,
} from './rineAvatars.js';

/**
 * level 'group' = the chat settings screen (editing '' = New chat); 'avatar' = someone's profile
 * picture (avatarKey), opened from `avatarFrom`.
 * @type {{ level: 'list' | 'chat' | 'group' | 'stamps' | 'avatar', chatId: string, editing: string, stamps: boolean, avatarKey: string, avatarFrom: 'list' | 'chat' | 'group' }}
 */
const nav = { level: 'list', chatId: '', editing: '', stamps: false, avatarKey: '', avatarFrom: 'list' };
/**
 * The profile picture being picked (saved on Save).
 * @type {null | { key: string, mode: 'letter'|'card'|'custom', card: import('./rineAvatars.js').Crop, custom: (import('./rineAvatars.js').Crop & { url: string }) | null, file: File | null, preview: string, saving: boolean }}
 */
let avDraft = null;
/**
 * Force a RINE (the quiet signal bars, as in Mail and Call): who writes, about what.
 * open = '' (closed), 'list' (on the chats list: their latest one-on-one chat) or the open chat's id.
 */
const force = { open: '', key: '', guide: '', busy: false };
/**
 * Hold a message or a chat for what you can do with it.
 * kind '' = closed; confirm = the Delete button was pressed once (asks before deleting);
 * level = the screen it belongs to (it closes when you leave it).
 */
const sheet = { kind: /** @type {'' | 'msg' | 'chat'} */ (''), id: '', confirm: false, level: '' };
/** The message being edited in place, and what it says so far. */
const editing = { id: '', chatId: '', draft: '' };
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
    if (force.open !== chatId) {
        force.open = '';
    }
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

/**
 * A round picture: someone's RINE profile picture (or their letter), or a group's ◎.
 * @param {string} name the name shown
 * @param {boolean} [group]
 * @param {string} [key] their contact key (for the picture they've been given)
 */
function avatar(name, group = false, key = '') {
    if (group) {
        return '<span class="pt-rn-av pt-rn-av-group" aria-hidden="true">◎</span>';
    }
    return rineAvatarHtml(key, name);
}

/** Contact key of the member whose display/real name this is. @param {import('./rineStore.js').RineChat} chat @param {string} name */
function keyByName(chat, name) {
    return Object.keys(chat.memberNames || {}).find((k) => chat.memberNames[k] === name) || '';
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

/** The "add someone" person icon of the in-game RINE header. */
const PERSON_ICON = '<svg class="pt-rn-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="8" r="4.2"/><path d="M2.5 21c0-4.6 3.4-7.4 7.5-7.4s7.5 2.8 7.5 7.4z"/><path d="M19.5 6.5v7M16 10h7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
/** Round stamp (smiley) and send icons of the input bar. */
const STAMP_ICON = '<svg class="pt-rn-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="10" r="1.3"/><circle cx="15" cy="10" r="1.3"/><path d="M7.8 14c1 1.8 2.4 2.7 4.2 2.7s3.2-.9 4.2-2.7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
const SEND_ICON = '<svg class="pt-rn-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.2 20.5 3.6c.6-.3 1.2.3.9.9L13.8 22c-.3.6-1.1.5-1.3-.1l-2-7.4-7.4-2c-.6-.2-.7-1-.1-1.3z"/></svg>';

/** The RINE wordmark (header and footer). */
const LOGO = '<span class="pt-rn-logo">RINE</span>';
/** The footer: RINE, made by Daru. */
const FOOT = `<div class="pt-rn-foot" aria-hidden="true">${LOGO}<span class="pt-rn-daru">DARU <i>◎◎</i> Application</span></div>`;

/** The message area, on the conversation's wallpaper. @param {import('./rineStore.js').RineChat} chat */
function msgsBoxHtml(chat) {
    const value = chat.wallpaper || defaultRineWall();
    return `<div class="pt-rn-scroll pt-rn-msgs" id="pt-rn-msgs" ${wallIsDark(value) ? 'data-dark="1"' : ''} style="background:${esc(chatWallCss(chat, phoneWallpaperCss))}">${messagesHtml(chat)}</div>`;
}

/** Small square pictures of a chat's other members, for the header. @param {import('./rineStore.js').RineChat} chat */
function headAvatars(chat) {
    if (chat.kind === 'phonewave') {
        return '<span class="pt-rn-heads"><span class="pt-rn-av pt-rn-av-pw" aria-hidden="true">✉</span></span>';
    }
    const keys = chat.members.slice(0, 3);
    return `<span class="pt-rn-heads">${keys.map((k) => avatar(rineName(k, chat.memberNames[k] || k), false, k)).join('')}${chat.members.length > 3 ? `<span class="pt-rn-heads-more">+${chat.members.length - 3}</span>` : ''}</span>`;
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
        ${pw ? '<span class="pt-rn-av pt-rn-av-pw" aria-hidden="true">✉</span>' : avatar(c.kind === 'dm' ? dmName(c) : chatTitle(c), c.kind === 'group', c.kind === 'dm' ? c.members[0] : '')}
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
        ${bar(`<b class="pt-rn-holdtitle">${LOGO}</b>`, `${signalHtml()}<button type="button" class="pt-rn-ico" id="pt-rn-newgroup" title="New chat" aria-label="New chat">${PERSON_ICON}</button>`)}
        ${force.open === 'list' ? forcePanelHtml(forceWriters(null)) : ''}
        <div class="pt-rn-scroll">
            ${pw ? `<ul class="pt-rn-chats pt-rn-pinned">${chatRowHtml(pw)}</ul>` : ''}
            ${chats.length ? `<ul class="pt-rn-chats">${chats.map(chatRowHtml).join('')}</ul>` : `<div class="pt-rn-empty">${friends.length ? 'No chats yet. Pick a friend below to start one.' : 'No one in your address book yet.'}</div>`}
            ${friends.length ? `<div class="pt-rn-sec">Friends <small>(your address book)</small></div>
            <ul class="pt-rn-chats pt-rn-friends">${friends.map((c) => {
                const n = listDms(c.key).length;
                return `
                <li><button type="button" class="pt-rn-chat" data-friend="${esc(c.key)}" data-hold="${esc(c.key)}">
                    ${avatar(rineName(c.key, c.name), false, c.key)}
                    <span class="pt-rn-chat-main"><span class="pt-rn-chat-name">${esc(rineName(c.key, c.name))}</span><span class="pt-rn-chat-prev"><i>${n ? `${n} chat${n === 1 ? '' : 's'} · open the latest` : 'Start a chat'}</i></span></span>
                </button></li>`;
            }).join('')}</ul>` : ''}
        </div>
        ${FOOT}
    </div>`;
    const held = wireHolds(view, 'list');
    view.querySelectorAll('[data-chat]').forEach((b) => {
        // Hold a chat: profile picture, settings, delete.
        const chatHeld = onHold(b, () => openSheet('chat', b.getAttribute('data-chat') || ''));
        b.addEventListener('click', () => {
            if (chatHeld()) {
                return;
            }
            const id = b.getAttribute('data-chat') || '';
            if (id === PHONEWAVE_CHAT_ID) {
                phoneWaveChat();
                void saveRine();
            }
            openRineChat(id);
        });
    });
    view.querySelectorAll('[data-friend]').forEach((b) => b.addEventListener('click', () => {
        if (held(b)) {
            return;
        }
        const contact = rineContacts().find((c) => c.key === b.getAttribute('data-friend'));
        if (contact) {
            const chat = ensureDm(contact);
            void saveRine();
            openRineChat(chat.id);
        }
    }));
    view.querySelector('#pt-rn-newgroup')?.addEventListener('click', () => openGroupEditor(''));
    wireForce(view, 'list', null);
    paintSheet();
}

// —— Hold a contact: their profile picture ——

/**
 * Hold (or right-click) anything with data-hold="<contact key>" to change that person's picture.
 * Returns a check for the elements' click handlers (true = that press was a hold).
 * @param {HTMLElement} view
 * @param {'list' | 'chat' | 'group'} from
 */
function wireHolds(view, from) {
    /** @type {Map<Element, () => boolean>} */
    const checks = new Map();
    view.querySelectorAll('[data-hold]').forEach((el) => {
        const key = el.getAttribute('data-hold') || '';
        if (!key) {
            return;
        }
        checks.set(el, onHold(el, () => openAvatarEditor(key, from)));
    });
    return (/** @type {Element} */ el) => Boolean(checks.get(el)?.());
}

/** The person a key belongs to, as shown on your phone. @param {string} key */
function personName(key) {
    if (key === 'user') {
        return getPersonaName() || 'You';
    }
    const c = rineContacts().find((x) => x.key === key);
    if (c) {
        return rineName(key, c.name);
    }
    for (const chat of listRineChats()) {
        if (chat.memberNames?.[key]) {
            return rineName(key, chat.memberNames[key]);
        }
    }
    return rineName(key, key.replace(/\.[a-z0-9]{2,4}$/i, ''));
}

/** @param {string} key @param {'list' | 'chat' | 'group'} from */
function openAvatarEditor(key, from) {
    const rec = getRineAvatar(key);
    avDraft = {
        key,
        mode: rec.mode === 'card' && !cardImageUrl(key) ? 'letter' : rec.mode,
        card: cleanCrop(rec.card, defaultCrop('card')),
        custom: rec.custom?.url ? { ...cleanCrop(rec.custom, defaultCrop('custom')), url: rec.custom.url } : null,
        file: null,
        preview: '',
        saving: false,
    };
    nav.avatarKey = key;
    nav.avatarFrom = from;
    nav.level = 'avatar';
    rerender();
}

function closeAvatarEditor() {
    if (avDraft?.preview) {
        URL.revokeObjectURL(avDraft.preview);
    }
    avDraft = null;
    const from = nav.avatarFrom;
    nav.avatarKey = '';
    nav.level = from === 'chat' && getRineChat(nav.chatId) ? 'chat' : from === 'group' && (!nav.editing || getRineChat(nav.editing)) ? 'group' : 'list';
}

/** The custom picture's link: the new pick (not uploaded yet) or the saved one. */
function customSrc() {
    return avDraft?.preview || avDraft?.custom?.url || '';
}

function renderAvatarEditor(view) {
    const d = avDraft;
    if (!d || d.key !== nav.avatarKey) {
        closeAvatarEditor();
        rerender();
        return;
    }
    const name = personName(d.key);
    const cardSrc = cardImageUrl(d.key);
    const custom = customSrc();
    api?.setSoftLabels(d.saving ? '' : 'Save', 'Back');
    const src = d.mode === 'card' ? cardSrc : d.mode === 'custom' ? custom : '';
    const crop = d.mode === 'card' ? d.card : d.custom;
    const option = (mode, label, circle, disabled = false, note = '') => `
        <button type="button" class="pt-rn-avopt ${d.mode === mode ? 'pt-on' : ''}" data-avmode="${mode}" ${disabled ? 'disabled' : ''} aria-pressed="${d.mode === mode}">
            ${circle}
            <span>${label}</span>
            ${note ? `<small>${note}</small>` : ''}
        </button>`;
    view.innerHTML = `<div class="pt-rn">
        ${bar('Profile picture', '', '<button type="button" class="pt-rn-ico pt-rn-back" id="pt-rn-back" aria-label="Back">‹</button>')}
        <div class="pt-rn-scroll pt-rn-form">
            <p class="pt-rn-note">${d.key === 'user' ? `<b>${esc(name)}</b> (you) — how you show on RINE.` : `<b>${esc(name)}</b> on your RINE.`}</p>
            <div class="pt-rn-avopts">
                ${option('card', d.key === 'user' ? 'Persona picture' : 'Card picture', circleHtml({ name, src: cardSrc, crop: d.card }), !cardSrc, cardSrc ? '' : 'none')}
                ${option('letter', 'Letter', circleHtml({ name }))}
                ${option('custom', 'Your picture', custom ? circleHtml({ name, src: custom, crop: d.custom || defaultCrop('custom') }) : '<span class="pt-rn-av pt-rn-av-add" aria-hidden="true">＋</span>', false, custom ? '' : 'upload')}
            </div>
            ${src && crop ? '<div id="pt-rn-crop"></div>' : ''}
            ${d.mode === 'custom' ? `<label class="pt-rn-btn pt-rn-upload">${custom ? 'Use another picture…' : 'Upload a picture…'}<input type="file" id="pt-rn-avfile" accept="image/*" hidden></label>` : ''}
            <button type="button" class="pt-rn-btn pt-rn-go" id="pt-rn-avsave" ${d.saving ? 'disabled' : ''}>${d.saving ? 'Saving…' : 'Save'}</button>
        </div>
    </div>`;
    view.querySelector('#pt-rn-back')?.addEventListener('click', () => {
        closeAvatarEditor();
        rerender();
    });
    const file = /** @type {HTMLInputElement | null} */ (view.querySelector('#pt-rn-avfile'));
    view.querySelectorAll('[data-avmode]').forEach((b) => b.addEventListener('click', () => {
        const mode = /** @type {'letter'|'card'|'custom'} */ (b.getAttribute('data-avmode'));
        d.mode = mode;
        rerender();
        if (mode === 'custom' && !customSrc()) {
            // Nothing uploaded yet: straight to the file picker.
            /** @type {HTMLInputElement | null} */ (document.getElementById('pt-rn-avfile'))?.click();
        }
    }));
    file?.addEventListener('change', () => {
        const f = file.files?.[0];
        if (!f) {
            return;
        }
        if (f.type && !f.type.startsWith('image/')) {
            toast('That is not a picture', 'warning', 'RINE');
            return;
        }
        if (f.size > AVATAR_MAX_BYTES) {
            toast(`The picture is ${(f.size / 1048576).toFixed(1)} MB — the limit is ${AVATAR_MAX_BYTES / 1048576} MB`, 'warning', 'RINE');
            return;
        }
        if (d.preview) {
            URL.revokeObjectURL(d.preview);
        }
        d.file = f;
        d.preview = URL.createObjectURL(f);
        // A new picture starts centred and unzoomed (its shape is measured by the editor).
        d.custom = { ...defaultCrop('custom'), url: d.custom?.url || '' };
        d.mode = 'custom';
        rerender();
    });
    const cropHost = /** @type {HTMLElement | null} */ (view.querySelector('#pt-rn-crop'));
    if (cropHost && src && crop) {
        mountCropEditor(cropHost, {
            src,
            crop,
            name,
            onChange: (next) => {
                if (d.mode === 'card') {
                    d.card = next;
                } else if (d.custom) {
                    d.custom = { ...d.custom, ...next };
                }
                // Keep the option's little circle in step.
                const small = view.querySelector(`[data-avmode="${d.mode}"] .pt-rn-av img`);
                const big = cropHost.querySelector('img');
                if (small && big) {
                    small.setAttribute('style', big.getAttribute('style') || '');
                }
            },
        });
    }
    view.querySelector('#pt-rn-avsave')?.addEventListener('click', () => void saveAvatar());
}

async function saveAvatar() {
    const d = avDraft;
    if (!d || d.saving) {
        return;
    }
    if (d.mode === 'custom' && !customSrc()) {
        toast('Upload a picture first', 'warning', 'RINE');
        return;
    }
    if (d.file) {
        d.saving = true;
        rerender();
        try {
            const url = await uploadAvatarFile(d.file, personName(d.key));
            d.custom = { ...(d.custom || defaultCrop('custom')), url };
            d.file = null;
        } catch (err) {
            d.saving = false;
            toast(`Couldn't upload the picture: ${err?.message || err}`, 'error', 'RINE');
            rerender();
            return;
        }
        d.saving = false;
    }
    setRineAvatar(d.key, {
        mode: d.mode,
        card: d.card,
        custom: d.custom?.url ? d.custom : undefined,
    });
    toast(`${personName(d.key)}'s picture saved`, 'success', 'RINE');
    closeAvatarEditor();
    rerender();
}

// —— Force a RINE (the signal bars) ——

function signalHtml() {
    return '<button type="button" class="pp-signal-hotspot pt-rn-signal" id="pt-rn-force-toggle" title="" aria-label="Signal"></button>';
}

/**
 * Who can be made to write: on the list, anyone on your RINE; in a chat, its character members.
 * @param {import('./rineStore.js').RineChat | null} chat
 */
function forceWriters(chat) {
    const people = rineContacts().filter((c) => !String(c.key).startsWith('mp:'));
    if (!chat) {
        return people;
    }
    return chat.members
        .filter((k) => !String(k).startsWith('mp:'))
        .map((k) => people.find((c) => c.key === k) || { key: k, name: chat.memberNames[k] || k });
}

/** @param {{ key: string, name: string }[]} writers */
function forcePanelHtml(writers) {
    if (!writers.some((c) => c.key === force.key)) {
        force.key = writers[0]?.key || '';
    }
    return `<div class="pt-rn-force" id="pt-rn-force">
        <label class="pt-rn-field">From
            <select id="pt-rn-force-from" ${force.busy || !writers.length ? 'disabled' : ''}>
                ${writers.map((c) => `<option value="${esc(c.key)}" ${c.key === force.key ? 'selected' : ''}>${esc(rineName(c.key, c.name))}</option>`).join('') || '<option value="">No one</option>'}
            </select>
        </label>
        <label class="pt-rn-field">Guide <textarea id="pt-rn-force-guide" rows="2" maxlength="400" placeholder="What they should write about (optional)…" ${force.busy ? 'disabled' : ''}>${esc(force.guide)}</textarea></label>
        <button type="button" class="pt-rn-btn pt-rn-go" id="pt-rn-force-go" ${force.busy || !writers.length ? 'disabled' : ''}>${force.busy ? 'Writing…' : 'Receive'}</button>
    </div>`;
}

/**
 * @param {HTMLElement} view
 * @param {string} where 'list' or the open chat's id
 * @param {import('./rineStore.js').RineChat | null} chat
 */
function wireForce(view, where, chat) {
    const toggle = () => {
        force.open = force.open === where ? '' : where;
        rerender();
    };
    view.querySelector('#pt-rn-force-toggle')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle();
    });
    // Holding the title is the second quiet way in (as in Mail and Call).
    const title = view.querySelector('.pt-rn-bar .pt-rn-title');
    if (title) {
        onHold(title, () => {
            if (force.open !== where) {
                toggle();
            }
        }, 650);
    }
    if (force.open !== where) {
        return;
    }
    const from = /** @type {HTMLSelectElement | null} */ (view.querySelector('#pt-rn-force-from'));
    const guide = /** @type {HTMLTextAreaElement | null} */ (view.querySelector('#pt-rn-force-guide'));
    from?.addEventListener('change', () => {
        force.key = from.value;
    });
    guide?.addEventListener('input', () => {
        force.guide = guide.value;
    });
    view.querySelector('#pt-rn-force-go')?.addEventListener('click', () => {
        const writer = forceWriters(chat).find((c) => c.key === (from?.value || force.key));
        if (!writer) {
            toast('Pick who writes', 'warning', 'RINE');
            return;
        }
        void runForce(writer, chat?.id || '', guide?.value ?? force.guide);
    });
}

/** @param {{ key: string, name: string }} writer @param {string} chatId @param {string} guidance */
async function runForce(writer, chatId, guidance) {
    if (force.busy) {
        return;
    }
    force.busy = true;
    force.open = '';
    rerender();
    try {
        await forceRine(writer, { chatId: chatId || undefined, guidance });
        force.guide = '';
    } catch (err) {
        console.error('[Phone Trigger] forced RINE failed', err);
        toast(err?.message || 'RINE failed', 'error', 'RINE');
    } finally {
        force.busy = false;
        rerender();
    }
}

/**
 * How far each member has read in a chat: up to the last message they wrote, or the last of your
 * messages they've read (reading your latest means reading everything before it).
 * @param {import('./rineStore.js').RineChat} chat
 * @returns {Map<string, number>} member key → index of the last message they've seen
 */
function readMarks(chat) {
    let readMine = -1;
    /** @type {Map<string, number>} */
    const wrote = new Map();
    chat.messages.forEach((m, i) => {
        if (m.from === 'user') {
            if (m.readAt) {
                readMine = i;
            }
        } else {
            wrote.set(m.from, i);
        }
    });
    return new Map(chat.members.map((k) => [k, Math.max(readMine, wrote.get(k) ?? -1)]));
}

/**
 * Who has read a message: the reader thumbnails under it (as in the game). In a group, a
 * character's message shows you and every other member who has read on past it.
 * @param {import('./rineStore.js').RineChat} chat
 * @param {import('./rineStore.js').RineMessage} m
 * @param {number} i its index in the chat
 * @param {Map<string, number>} marks from readMarks
 */
function readersHtml(chat, m, i, marks) {
    /** @type {string[]} */
    let who = [];
    if (m.from === 'user') {
        if (m.readAt) {
            who = chat.members.slice(0, 4);
        }
    } else if (chat.kind !== 'phonewave') {
        const others = chat.kind === 'group' ? chat.members.filter((k) => k !== m.from && (marks.get(k) ?? -1) > i) : [];
        who = ['user', ...others.slice(0, 4)];
    }
    return who.map((k) => avatar(k === 'user' ? getPersonaName() : rineName(k, chat.memberNames[k] || k), false, k).replace('class="pt-rn-av', 'class="pt-rn-av pt-rn-av-mini')).join('');
}

/** @param {import('./rineStore.js').RineChat} chat */
function messagesHtml(chat) {
    const out = [];
    let prevFrom = '';
    let prevDay = '';
    const me = getPersonaName() || 'You';
    const marks = readMarks(chat);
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
        const pw = chat.kind === 'phonewave' && !mine;
        const name = mine ? me : rineName(m.from, m.name);
        const body = editing.id === m.id && editing.chatId === chat.id && m.kind !== 'stamp'
            ? editFormHtml()
            : m.kind === 'stamp'
            ? `<div class="pt-rn-stampwrap">${stampHtml(m.stamp || '', 'pt-rn-stamp')}</div>`
            : `<div class="pt-rn-bubble ${m.ghostText != null ? 'pt-rn-shifted' : ''} ${m.drine ? 'pt-rn-drine' : ''}" ${m.ghostText != null ? `title="On the old worldline: ${esc(m.ghostText)}"` : ''}>${m.drine ? `<span class="pt-rn-dlabel">${esc(drineLabel(m))}</span>` : ''}${esc(m.text || '')}</div>`;
        const pic = pw
            ? '<span class="pt-rn-av pt-rn-av-pw" aria-hidden="true">✉</span>'
            : `<span class="pt-rn-avhold" data-hold="${esc(m.from)}">${avatar(name, false, m.from)}</span>`;
        out.push(`<div class="pt-rn-msg ${mine ? 'pt-rn-mine' : 'pt-rn-theirs'} ${first ? 'pt-rn-first' : ''} ${m.kind === 'stamp' ? 'pt-rn-is-stamp' : ''}" data-msg="${esc(m.id)}">
            ${first ? pic : '<span class="pt-rn-av-gap"></span>'}
            <div class="pt-rn-col">
                ${first ? `<div class="pt-rn-from">${esc(name)}</div>` : ''}
                <div class="pt-rn-row">${body}</div>
                <div class="pt-rn-reads"><span class="pt-rn-time">${esc(timeLabel(m))}${m.edited ? ' · edited' : ''}</span>${readersHtml(chat, m, i, marks)}</div>
            </div>
        </div>`);
    });
    const typingName = typingIn(chat.id);
    if (typingName) {
        const shown = typingName === '…' ? '…' : shownName(chat, typingName);
        out.push(`<div class="pt-rn-msg pt-rn-theirs pt-rn-first pt-rn-typing">
            ${avatar(typingName === '…' ? '?' : shown, false, typingName === '…' ? '' : keyByName(chat, typingName))}
            <div class="pt-rn-col">
                ${typingName !== '…' ? `<div class="pt-rn-from">${esc(shown)}</div>` : ''}
                <div class="pt-rn-row"><div class="pt-rn-bubble pt-rn-dots" aria-label="typing"><i></i><i></i><i></i></div></div>
            </div>
        </div>`);
    }
    return out.join('') || `<div class="pt-rn-empty">${chat.kind === 'phonewave' ? 'Write up to 36 characters. It reaches the past in three parts, like a D-Mail.' : 'Say hi!'}</div>`;
}

// —— Editing and deleting (hold a message or a chat) ——

function editFormHtml() {
    return `<form class="pt-rn-editform" id="pt-rn-editform" autocomplete="off">
        <textarea id="pt-rn-edittext" rows="2" maxlength="600" aria-label="Edit message">${esc(editing.draft)}</textarea>
        <div class="pt-rn-editbtns">
            <button type="button" class="pt-rn-editbtn" id="pt-rn-editcancel">Cancel</button>
            <button type="submit" class="pt-rn-editbtn pt-rn-editsave">Save</button>
        </div>
    </form>`;
}

/**
 * Hold (or right-click) a bubble for Edit / Delete; wire the edit form if one is open.
 * @param {ParentNode} root
 * @param {import('./rineStore.js').RineChat} chat
 */
function wireMessages(root, chat) {
    root.querySelectorAll('.pt-rn-msg[data-msg] .pt-rn-row').forEach((row) => {
        const id = row.closest('[data-msg]')?.getAttribute('data-msg') || '';
        if (id && id !== editing.id) {
            onHold(row, () => openSheet('msg', id));
        }
    });
    const form = /** @type {HTMLFormElement | null} */ (root.querySelector('#pt-rn-editform'));
    const ta = /** @type {HTMLTextAreaElement | null} */ (form?.querySelector('#pt-rn-edittext'));
    if (!form || !ta) {
        return;
    }
    const fit = () => {
        ta.style.height = 'auto';
        ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
    };
    ta.addEventListener('input', () => {
        editing.draft = ta.value;
        fit();
    });
    ta.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            stopEditing();
        } else if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            form.requestSubmit();
        }
    });
    form.querySelector('#pt-rn-editcancel')?.addEventListener('click', () => stopEditing());
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const { id, draft } = editing;
        if (!draft.trim()) {
            toast('Write something, or delete the message instead', 'warning', 'RINE');
            return;
        }
        editing.id = '';
        if (editRineMessage(chat.id, id, draft)) {
            void saveRine();
        }
        refreshChatBody();
    });
    fit();
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
}

function stopEditing() {
    editing.id = '';
    refreshChatBody();
}

/** @param {'msg' | 'chat'} kind @param {string} id */
function openSheet(kind, id) {
    Object.assign(sheet, { kind, id, confirm: false, level: nav.level });
    paintSheet();
}

function closeSheet() {
    sheet.kind = '';
    paintSheet();
}

/** Draw (or take away) the sheet over the current screen, without redrawing the screen. */
function paintSheet() {
    const root = document.getElementById('pp-view')?.querySelector('.pt-rn');
    if (!root) {
        return;
    }
    root.querySelector('.pt-rn-sheetwrap')?.remove();
    const html = sheetHtml();
    if (!html) {
        return;
    }
    root.insertAdjacentHTML('beforeend', html);
    wireSheet(/** @type {HTMLElement} */ (root));
    /** @type {HTMLElement | null} */ (root.querySelector('.pt-rn-sheet button'))?.focus();
}

/** One line of a message for the sheet's header. @param {import('./rineStore.js').RineMessage} m */
function sheetQuote(m) {
    if (m.kind === 'stamp') {
        return 'A stamp';
    }
    const t = String(m.text || '').replace(/\s+/g, ' ').trim();
    return `“${t.length > 60 ? `${t.slice(0, 59)}…` : t}”`;
}

function sheetHtml() {
    if (!sheet.kind || sheet.level !== nav.level) {
        sheet.kind = '';
        return '';
    }
    const btn = (act, label, cls = '') => `<button type="button" class="pt-rn-sheet-btn ${cls}" data-sheet="${act}">${label}</button>`;
    let head = '';
    let body = '';
    if (sheet.kind === 'msg') {
        const chat = getRineChat(nav.chatId);
        const m = chat?.messages.find((x) => x.id === sheet.id);
        if (!chat || !m) {
            sheet.kind = '';
            return '';
        }
        const who = m.from === 'user' ? (getPersonaName() || 'You') : rineName(m.from, m.name);
        head = `<div class="pt-rn-sheet-head"><b>${esc(who)}</b><span>${esc(sheetQuote(m))}</span></div>`;
        body = sheet.confirm
            ? `<p class="pt-rn-sheet-ask">Delete this message? It disappears from the chat and from what the characters remember.</p>${btn('delete', 'Delete', 'pt-rn-sheet-danger')}`
            : `${m.kind !== 'stamp' ? btn('edit', 'Edit') : ''}${btn('delete', 'Delete', 'pt-rn-sheet-danger')}`;
    } else {
        const chat = getRineChat(sheet.id);
        if (!chat) {
            sheet.kind = '';
            return '';
        }
        const locked = chat.kind === 'group' ? groupLock(chat) : '';
        const what = chat.kind === 'group' ? (locked ? 'Leave group' : 'Delete group') : 'Delete chat';
        head = `<div class="pt-rn-sheet-head"><b>${esc(chatTitle(chat))}</b><span>${chat.messages.length} message${chat.messages.length === 1 ? '' : 's'}</span></div>`;
        body = sheet.confirm
            ? `<p class="pt-rn-sheet-ask">${locked ? 'Leave the group and delete it from your phone?' : `Delete “${esc(chatTitle(chat))}” and all its messages?`}</p>${btn('delete', what, 'pt-rn-sheet-danger')}`
            : `${chat.kind === 'dm' ? btn('avatar', 'Profile picture…') : ''}${btn('settings', chat.kind === 'phonewave' ? 'Chat settings' : chat.kind === 'group' ? 'Group settings' : 'Chat settings')}${btn('delete', what, 'pt-rn-sheet-danger')}`;
    }
    return `<div class="pt-rn-sheetwrap" data-sheet-wrap>
        <div class="pt-rn-sheet" role="dialog" aria-modal="true" aria-label="${sheet.kind === 'msg' ? 'Message' : 'Chat'}">
            <div class="pt-rn-sheet-group">${head}${body}</div>
            ${btn('cancel', 'Cancel', 'pt-rn-sheet-cancel')}
        </div>
    </div>`;
}

/** @param {HTMLElement} root */
function wireSheet(root) {
    const wrap = root.querySelector('[data-sheet-wrap]');
    wrap?.addEventListener('click', (e) => {
        if (e.target === wrap) {
            closeSheet();
        }
    });
    wrap?.addEventListener('keydown', (e) => {
        if (/** @type {KeyboardEvent} */ (e).key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeSheet();
        }
    });
    root.querySelectorAll('[data-sheet]').forEach((b) => b.addEventListener('click', () => sheetAct(b.getAttribute('data-sheet') || '')));
}

/** @param {string} act */
function sheetAct(act) {
    const { kind, id } = sheet;
    if (act === 'cancel') {
        closeSheet();
        return;
    }
    if (kind === 'msg') {
        const chat = getRineChat(nav.chatId);
        const m = chat?.messages.find((x) => x.id === id);
        if (!chat || !m) {
            closeSheet();
            return;
        }
        if (act === 'edit') {
            Object.assign(editing, { id, chatId: chat.id, draft: m.text || '' });
            sheet.kind = '';
            paintSheet();
            refreshChatBody();
        } else if (act === 'delete' && !sheet.confirm) {
            sheet.confirm = true;
            paintSheet();
        } else if (act === 'delete') {
            sheet.kind = '';
            if (editing.id === id) {
                editing.id = '';
            }
            paintSheet();
            if (deleteRineMessage(chat.id, id)) {
                void saveRine();
                toast('Message deleted', 'info', 'RINE');
            }
        }
        return;
    }
    const chat = getRineChat(id);
    if (!chat) {
        closeSheet();
        return;
    }
    if (act === 'avatar') {
        sheet.kind = '';
        openAvatarEditor(chat.members[0], 'list');
    } else if (act === 'settings') {
        sheet.kind = '';
        openGroupEditor(chat.id);
    } else if (act === 'delete' && !sheet.confirm) {
        sheet.confirm = true;
        paintSheet();
    } else if (act === 'delete') {
        sheet.kind = '';
        deleteRineChat(chat.id);
        void saveRine();
        if (nav.chatId === chat.id) {
            nav.chatId = '';
        }
        toast(`“${chatTitle(chat)}” deleted`, 'info', 'RINE');
        rerender();
    }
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
    return `<div class="pt-rn-drawer" id="pt-rn-drawer">${shownStamps().map((s) => `
        <button type="button" class="pt-rn-pick" data-stamp="${esc(s.id)}" title="${esc(s.name)}" aria-label="${esc(s.name)}">${stampHtml(s.id, 'pt-rn-pick-img')}</button>`).join('')}
        <button type="button" class="pt-rn-pick pt-rn-pick-add" id="pt-rn-mystamps" title="Your stamps" aria-label="Add your own stamps">＋</button>
    </div>`;
}

/** ↻ writes the last reply again; while a reply waits or is being written, ■ stops it. */
function regenButtonHtml(chat) {
    if (isRineBusy(chat.id) || isRineWaiting(chat.id)) {
        const waiting = !isRineBusy(chat.id);
        return `<button type="button" class="pt-rn-ico pt-rn-stop" id="pt-rn-stop" title="${waiting ? "Don't answer yet" : 'Stop the reply'}" aria-label="${waiting ? 'Stop the reply before it starts' : 'Stop the reply'}"><i aria-hidden="true"></i></button>`;
    }
    if (!lastBurst(chat.id)) {
        return '';
    }
    return '<button type="button" class="pt-rn-ico pt-rn-regen" id="pt-rn-regen" title="Write again" aria-label="Write the last reply again">↻</button>';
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
    const title = `${headAvatars(chat)}<span class="pt-rn-title-text">${esc(chatTitle(chat))}${chat.kind === 'group' ? ` <small>(${chat.members.length + 1})</small>` : ''}</span>`;
    view.innerHTML = `<div class="pt-rn pt-rn-in-chat">
        ${bar(title, `<span class="pt-rn-tools" id="pt-rn-tools">${regenButtonHtml(chat)}</span>${signalHtml()}<button type="button" class="pt-rn-ico pt-rn-info" id="pt-rn-info" title="Chat settings: members, name, wallpaper" aria-label="Chat settings">${PERSON_ICON}</button>`,
        '<button type="button" class="pt-rn-ico pt-rn-back" id="pt-rn-back" aria-label="Back">‹</button>')}
        ${force.open === chat.id ? forcePanelHtml(forceWriters(chat)) : ''}
        ${msgsBoxHtml(chat)}
        ${nav.stamps ? stampDrawerHtml() : ''}
        <form class="pt-rn-compose" id="pt-rn-compose" data-chat="${esc(chat.id)}" autocomplete="off">
            <button type="button" class="pt-rn-round pt-rn-stampbtn ${nav.stamps ? 'pt-on' : ''}" id="pt-rn-stampbtn" title="Stamps" aria-label="Stamps">${STAMP_ICON}</button>
            <input type="text" id="pt-rn-input" maxlength="600" placeholder="Aa" value="${esc(drafts.get(chat.id) || '')}">
            <button type="submit" class="pt-rn-round pt-rn-send" id="pt-rn-send" aria-label="Send">${SEND_ICON}</button>
        </form>
    </div>`;
    scrollToEnd(view);
    const input = /** @type {HTMLInputElement | null} */ (view.querySelector('#pt-rn-input'));
    input?.addEventListener('input', () => {
        drafts.set(chat.id, input.value);
        noteUserTyping(chat.id); // still writing: a waiting reply waits on
    });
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
    wireHolds(view, 'chat');
    wireMessages(view, chat);
    wireForce(view, chat.id, chat);
    paintSheet();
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
        ${bar(`${headAvatars(chat)}<span class="pt-rn-title-text">${esc(chat.name)} <small class="pt-rn-tag">D-RINE</small></span>`, '<button type="button" class="pt-rn-ico pt-rn-info" id="pt-rn-info" title="Chat settings: wallpaper" aria-label="Chat settings">≡</button>', '<button type="button" class="pt-rn-ico pt-rn-back" id="pt-rn-back" aria-label="Back">‹</button>')}
        ${msgsBoxHtml(chat)}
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
    view.querySelector('#pt-rn-info')?.addEventListener('click', () => openGroupEditor(chat.id));
    view.querySelector('#pt-rn-back')?.addEventListener('click', () => {
        nav.level = 'list';
        rerender();
    });
    view.querySelector('#pt-rn-dform')?.addEventListener('submit', (e) => {
        e.preventDefault();
        void sendDrineNow(chat.id, input?.value || '');
    });
    wireMessages(view, chat);
    paintSheet();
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
    view.querySelector('#pt-rn-stop')?.addEventListener('click', () => {
        if (stopRine(chatId)) {
            toast('Reply stopped', 'info', 'RINE');
        }
        refreshChatBody();
    });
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
    wireHolds(/** @type {HTMLElement} */ (box), 'chat');
    wireMessages(box, chat);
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
    const memberRow = (key, name, checked, gone = false) => `<label class="pt-rn-member ${gone ? 'pt-rn-gone' : ''}"><input type="checkbox" value="${esc(key)}" ${checked ? 'checked' : ''} ${off}> ${avatar(rineName(key, name), false, key)} <span>${esc(rineName(key, name))}</span></label>`;
    let form = '';
    if (pw) {
        form = `<p class="pt-rn-note">D-RINEs you sent · ${chat.messages.length} messages.</p>`;
    } else if (dm) {
        form = `<p class="pt-rn-note">One-on-one chat with ${esc(dmName(chat))} · ${chat.messages.length} messages${listDms(chat.members[0]).length > 1 ? ` · one of ${listDms(chat.members[0]).length} chats with them` : ''}.</p>
            <label class="pt-rn-field">Chat name <small>(optional)</small> <input type="text" id="pt-rn-gname" maxlength="40" value="${esc(chat.title || '')}" placeholder="e.g. Movie night"></label>
            <button type="button" class="pt-rn-btn pt-rn-go" id="pt-rn-gsave">Save</button>
            <button type="button" class="pt-rn-btn" id="pt-rn-another">New chat with ${esc(dmName(chat))}</button>
            <button type="button" class="pt-rn-btn pt-rn-avbtn" id="pt-rn-avedit">${avatar(dmName(chat), false, chat.members[0])} Profile picture…</button>`;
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
            ${!isNew ? wallSectionHtml(chat) : ''}
            ${!isNew ? `<button type="button" class="pt-rn-btn pt-rn-danger" id="pt-rn-delete">${chat.kind !== 'group' ? 'Delete this chat' : locked ? 'Leave group (delete it here)' : 'Delete group'}</button>` : ''}
        </div>
    </div>`;
    view.querySelector('#pt-rn-back')?.addEventListener('click', () => {
        backFromEditor();
        rerender();
    });
    if (chat) {
        wireWallSection(view, chat);
    }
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
    view.querySelector('#pt-rn-avedit')?.addEventListener('click', () => chat && openAvatarEditor(chat.members[0], 'group'));
    // Hold a member to change their picture.
    view.querySelectorAll('.pt-rn-member input').forEach((i) => i.closest('.pt-rn-member')?.setAttribute('data-hold', /** @type {HTMLInputElement} */ (i).value));
    wireHolds(view, 'group');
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

// —— Wallpaper (per conversation) ——

/** @param {string} value @param {string} label @param {boolean} on @param {string} [title] */
function wallSwatch(value, label, on, title = '') {
    return `<button type="button" class="pt-rn-wall ${on ? 'pt-on' : ''}" data-wall="${esc(value)}" aria-pressed="${on}" title="${esc(title || label)}" style="background:${esc(wallCss(value || defaultRineWall(), phoneWallpaperCss))}"><span>${esc(label)}</span></button>`;
}

/** @param {import('./rineStore.js').RineChat} chat */
function wallSectionHtml(chat) {
    const cur = String(chat.wallpaper || '');
    const photos = listDataPhotos().filter((p) => p.src).slice(0, 8);
    const photoVals = new Set(photos.map((p) => `url:${p.src}`));
    const own = cur.startsWith('url:') && !photoVals.has(cur);
    return `<div class="pt-rn-sec">Wallpaper <small>(this conversation)</small></div>
        <div class="pt-rn-walls">
            ${wallSwatch('', 'Default', !cur, 'The wallpaper every chat uses')}
            ${RINE_WALLS.map((w) => wallSwatch(w.id, w.name, cur === w.id)).join('')}
            ${wallSwatch('phone', 'Phone', cur === 'phone', "The phone's own wallpaper")}
            ${own ? wallSwatch(cur, 'Yours', true) : ''}
            ${photos.map((p) => wallSwatch(`url:${p.src}`, 'Photo', cur === `url:${p.src}`, p.desc || `Photo from ${p.from}`)).join('')}
            <label class="pt-rn-wall pt-rn-wall-add" title="Upload a picture">＋<span>Upload</span><input type="file" id="pt-rn-wallfile" accept="image/*" hidden></label>
        </div>
        <button type="button" class="pt-rn-btn" id="pt-rn-wall-all" ${cur ? '' : 'disabled'}>Use this wallpaper in every chat</button>`;
}

/** @param {HTMLElement} view @param {import('./rineStore.js').RineChat} chat */
function wireWallSection(view, chat) {
    const set = (value) => {
        chat.wallpaper = value || undefined;
        if (!value) {
            delete chat.wallpaper;
        }
        void saveRine();
        rerender();
    };
    view.querySelectorAll('[data-wall]').forEach((b) => b.addEventListener('click', () => set(b.getAttribute('data-wall') || '')));
    const file = /** @type {HTMLInputElement | null} */ (view.querySelector('#pt-rn-wallfile'));
    file?.addEventListener('change', async () => {
        const f = file.files?.[0];
        if (!f) {
            return;
        }
        if (f.size > RINE_WALL_MAX_BYTES) {
            toast(`The picture is ${(f.size / 1048576).toFixed(1)} MB — the limit is ${RINE_WALL_MAX_BYTES / 1048576} MB`, 'warning', 'RINE');
            return;
        }
        try {
            toast('Uploading…', 'info', 'RINE');
            set(await uploadRineWall(f));
        } catch (err) {
            toast(`Couldn't upload the picture: ${err?.message || err}`, 'error', 'RINE');
        }
    });
    view.querySelector('#pt-rn-wall-all')?.addEventListener('click', () => {
        if (!chat.wallpaper) {
            return;
        }
        setDefaultRineWall(chat.wallpaper);
        delete chat.wallpaper;
        void saveRine();
        toast('Every chat uses this wallpaper now (unless it has its own)', 'success', 'RINE');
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
    stopPickingStamps('pt-rn-sf');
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
    } else if (nav.level === 'avatar') {
        renderAvatarEditor(view);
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
        if (sheet.kind) {
            closeSheet();
            return 'stay';
        }
        if (editing.id && nav.level === 'chat') {
            editing.id = '';
            return 'stay';
        }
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
            if (isPickingStamps('pt-rn-sf')) {
                stopPickingStamps('pt-rn-sf'); // Back drops the picking first
            } else {
                backFromStamps();
            }
            return 'stay';
        }
        if (nav.level === 'avatar') {
            closeAvatarEditor();
            return 'stay';
        }
        if (force.open) {
            force.open = '';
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
        if (nav.level === 'avatar') {
            void saveAvatar();
        }
    },
});

/** A different SillyTavern chat: back to the chats list. */
export function resetRineNav() {
    nav.level = 'list';
    nav.chatId = '';
    nav.editing = '';
    nav.stamps = false;
    nav.avatarKey = '';
    if (avDraft?.preview) {
        URL.revokeObjectURL(avDraft.preview);
    }
    avDraft = null;
    force.open = '';
    force.guide = '';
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
