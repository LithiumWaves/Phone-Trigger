/**
 * Someone else's phone, on screen: their inbox, sent mail and call log, a compose
 * screen that sends as them, and a dialer that calls as them. PhoneWave works from here too:
 * mail it for a D-Mail, call it for the Time Leap Machine (when those are switched on). Rendered inside lib/phone.js's view (screen 'xphone'),
 * wearing the owner's own chassis.
 */
import { toast, getSettings, dmailOn, timeleapOn, timeTravelOn } from './settings.js';
import { drawStaticMeter } from './divmeter.js';
import { getDivergence, PHONEWAVE_NAME } from './dmail.js';
import { getPersonaName, listMailContacts } from './store.js';
import { getPhoneSpec } from './phoneSpec.js';
import { specWallpaperCss } from './chassis.js';
import {
    isSeeded,
    seedOwnerPhone,
    listOwnerMails,
    listOwnerCalls,
    readOwnerMail,
    ownerContacts,
    sendAsOwner,
    logSnoop,
    editOwnerMail,
    deleteOwnerMail,
    ownerWhenText,
    ownerWhenMs,
    listOwnerRine,
    getOwnerRine,
    readOwnerRine,
    isRineSeeded,
    seedOwnerRine,
    sendRineAsOwner,
    ownerTimeValue,
    setOwnerMailTime,
    setOwnerCallTime,
    setOwnerRineTime,
} from './phoneData.js';
import { rineOn } from './rineStore.js';
import { rineAvatarHtml } from './rineAvatars.js';
import { appTileHtml } from './smartphone.js';
import { iconSvg } from './menuIcons.js';
import { isStoryClockActive, getStoryDate, storyNowText } from './storyClock.js';

/** Their phone's clock: story time when the chat keeps one (like your own phone). */
function phoneClockText() {
    const d = getSettings().storyClockOnPhone !== false && isStoryClockActive() ? getStoryDate() : new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * @typedef {{
 *   setSoftLabels: (left: string, right: string, center?: string) => void,
 *   escapeHtml: (s: unknown) => string,
 *   render: () => void,
 *   exit: () => void,
 *   isActive: () => boolean,
 *   call?: (name: string) => void,
 *   dmail?: (mail: { subject: string, body: string }) => Promise<void>,
 *   timeleap?: () => void,
 * }} XHost
 */

/** "Someone else…" in the To list. */
const OTHER = '__other__';

/** PhoneWave in the To list (D-Mail) — same switch as on yours. */
function phoneWaveOn() {
    return dmailOn();
}

/** @param {string} to */
function isPhoneWave(to) {
    return String(to || '').trim().toLowerCase() === PHONEWAVE_NAME.toLowerCase();
}

const st = {
    key: '',
    name: '',
    /** @type {'home' | 'menu' | 'mail' | 'inbox' | 'outbox' | 'read' | 'compose' | 'calls' | 'edit' | 'confirm' | 'rine' | 'rinechat' | 'time'} */
    sub: 'home',
    mailId: '',
    /** the RINE chat open on their phone */
    rineId: '',
    /** filling their RINE (a phone filled before it had RINE) */
    rineSeeding: false,
    /** what you're typing in one of their RINE chats: chatId → text */
    rineDrafts: new Map(),
    /** chats waiting on an answer (the other side is "typing") */
    rineWaiting: new Set(),
    /** the highlighted cell of an older phone's menu */
    menuIndex: 0,
    to: '',
    /** typing a name that is not in the contact list */
    toOther: false,
    subject: '',
    body: '',
    seeding: false,
    sending: false,
    editSubject: '',
    editBody: '',
    /** @type {{ kind: 'edit' | 'delete', id: string, subject: string, body: string } | null} */
    pending: null,
    busy: false,
    /** @type {Set<string>} mails already opened this session (logged once) */
    seen: new Set(),
    /** dialer: who to call (a name, or PhoneWave) */
    callTo: '',
    callOther: false,
    /** fixing the time of a mail, a call or a RINE message (and the screen to go back to) */
    /** @type {{ kind: 'mail' | 'call' | 'rine', id: string, chatId?: string, from: string } | null} */
    timeRef: null,
    /** moving a RINE message moves the ones after it too */
    timeLater: true,
};

/**
 * @param {string} key
 * @param {string} name
 * @param {{ mailId?: string, rineId?: string, view?: 'rine' }} [opts] mailId / rineId = shown that
 *   mail or RINE chat; view 'rine' = shown their RINE
 */
export function startOtherPhone(key, name, opts = {}) {
    const same = st.key === key;
    st.key = key;
    st.name = name;
    st.sub = opts.mailId ? 'read' : opts.rineId ? 'rinechat' : opts.view === 'rine' ? 'rine' : 'home';
    st.mailId = opts.mailId || '';
    st.rineId = opts.rineId || '';
    if (!same) {
        st.to = '';
        st.toOther = false;
        st.subject = '';
        st.body = '';
        st.seen = new Set();
        st.callTo = '';
        st.callOther = false;
    }
    // Being shown it is noted by whoever showed it (with what was on screen).
    if (!(opts.mailId || opts.rineId || opts.view)) {
        void logSnoop(key, 'opened', `picked up ${name}'s phone and looked through it`);
    }
}

export function otherPhoneOwner() {
    return st.key ? { key: st.key, name: st.name } : null;
}

export function stopOtherPhone() {
    st.key = '';
    st.name = '';
}

/** Soft-left. @returns {boolean} needs render */
export function otherPhoneSoftLeft() {
    if (st.sub === 'home') {
        st.sub = isTouch() ? 'inbox' : 'mail';
        return true;
    }
    if (st.sub === 'mail') {
        startCompose(null);
        return true;
    }
    if (st.sub === 'menu') {
        st.sub = 'home';
        return true;
    }
    if (st.sub === 'rine') {
        document.getElementById('pp-x-rine-more')?.click();
        return false;
    }
    if (st.sub === 'rinechat') {
        /** @type {HTMLInputElement | null} */ (document.getElementById('pp-x-rine-input'))?.focus();
        return false;
    }
    if (st.sub === 'inbox' || st.sub === 'outbox' || st.sub === 'read') {
        startCompose(st.sub === 'read' ? currentMail() : null);
        return true;
    }
    if (st.sub === 'compose') {
        document.getElementById('pp-x-send')?.click();
    }
    if (st.sub === 'edit') {
        document.getElementById('pp-x-save')?.click();
    }
    if (st.sub === 'time') {
        document.getElementById('pp-x-time-save')?.click();
    }
    if (st.sub === 'calls') {
        document.getElementById('pp-x-call')?.click();
    }
    return false;
}

/** Their phone is a smartphone (a home screen of apps); older phones have a standby screen and a menu. */
function isTouch() {
    return getPhoneSpec(st.key, st.name).body === 'touch';
}

/**
 * Centre key (OK). @returns {boolean} handled (needs render)
 */
export function otherPhoneSoftCenter() {
    if (st.sub === 'home' && !isTouch()) {
        st.sub = 'menu';
        return true;
    }
    if (st.sub === 'menu') {
        /** @type {HTMLElement | null} */ (document.querySelector(`.pp-view-x [data-x-menu="${st.menuIndex}"]`))?.click();
        return false;
    }
    return false;
}

/**
 * Back. @returns {'render' | 'exit'}
 */
export function otherPhoneBack() {
    // Older phones go back through their menu, as yours do; a smartphone back to its home screen.
    const top = isTouch() ? 'home' : 'menu';
    const up = { inbox: isTouch() ? 'home' : 'mail', outbox: isTouch() ? 'home' : 'mail', mail: 'menu', menu: 'home', calls: top, compose: 'inbox', read: 'inbox', rine: top, rinechat: 'rine', home: '' };
    if (st.sub === 'read') {
        const m = currentMail();
        st.sub = m && m.direction === 'out' ? 'outbox' : 'inbox';
        return 'render';
    }
    if (st.sub === 'edit') {
        st.sub = 'read';
        return 'render';
    }
    if (st.sub === 'time') {
        st.sub = /** @type {any} */ (st.timeRef?.from || 'home');
        st.timeRef = null;
        return 'render';
    }
    if (st.sub === 'confirm') {
        // Cancel: back to where the action started
        st.sub = st.pending?.kind === 'edit' ? 'edit' : 'read';
        st.pending = null;
        return 'render';
    }
    const next = up[st.sub];
    if (!next) {
        return 'exit';
    }
    st.sub = /** @type {any} */ (next);
    return 'render';
}

/** Hinge shortcut on their phone. @param {string} goto */
export function otherPhoneShortcut(goto) {
    if (goto === 'mail') {
        st.sub = isTouch() ? 'inbox' : 'mail';
    } else if (goto === 'rine') {
        st.sub = rineOn() ? 'rine' : 'home';
    } else if (goto === 'compose') {
        startCompose(null);
    } else {
        st.sub = 'home';
    }
}

/** Green key on their phone: the call log. */
export function otherPhoneCallKey() {
    st.sub = 'calls';
}

/** People they could ring: everyone they know but you (that would be your own phone ringing). */
function callContacts() {
    const me = getPersonaName().toLowerCase();
    return ownerContacts(st.key, st.name).filter((n) => n.toLowerCase() !== me);
}

/**
 * An older phone's menu: the 3×3 grid of pixel icons, the title bar naming the one you're on.
 * @param {HTMLElement} view
 * @param {XHost} host
 * @param {string} banner
 * @param {{ unread: number, rineUnread: number }} counts
 */
function renderOldMenu(view, host, banner, counts) {
    const esc = host.escapeHtml;
    const items = [
        { to: 'mail', icon: 'mail', label: 'Mail', badge: counts.unread },
        { to: 'calls', icon: 'call', label: 'Phone' },
        ...(rineOn() ? [{ to: 'rine', icon: 'rine', label: 'RINE', badge: counts.rineUnread }] : []),
        ...(phoneWaveOn() ? [{ to: 'dmail', icon: 'dmail', label: 'D-Mail' }] : []),
        ...(timeleapOn() && host.timeleap ? [{ to: 'timeleap', icon: 'timeleap', label: 'Time Leap' }] : []),
    ];
    st.menuIndex = Math.max(0, Math.min(items.length - 1, st.menuIndex));
    host.setSoftLabels('Home', 'Back', 'OK');
    view.style.background = '';
    view.className = 'pp-view pp-view-x pp-view-menu';
    view.innerHTML = `
        ${banner}
        <div class="pp-menu-head"><span id="pp-x-menu-name">${esc(items[st.menuIndex]?.label || '')}</span></div>
        <div class="pp-menu-grid">${items.map((it, i) => `
            <button type="button" class="pp-menu-cell" data-x-menu="${i}" aria-label="${esc(it.label)}${it.badge ? ` (${it.badge} unread)` : ''}">
                ${iconSvg(it.icon)}
                ${it.badge ? `<span class="pp-menu-badge">${it.badge > 99 ? '99+' : it.badge}</span>` : ''}
                <span class="pp-menu-label">${esc(it.label)}</span>
            </button>`).join('')}
        </div>`;
    const name = view.querySelector('#pp-x-menu-name');
    view.querySelectorAll('[data-x-menu]').forEach((cell) => {
        const i = Number(cell.getAttribute('data-x-menu'));
        const mark = () => {
            st.menuIndex = i;
            if (name) {
                name.textContent = items[i]?.label || '';
            }
        };
        cell.addEventListener('pointerenter', (e) => {
            if (/** @type {PointerEvent} */ (e).pointerType === 'mouse') {
                mark();
            }
        });
        cell.addEventListener('focus', mark);
        cell.addEventListener('click', () => {
            mark();
            const to = items[i]?.to;
            if (to === 'timeleap') {
                host.timeleap?.();
                return;
            }
            if (to === 'dmail') {
                startCompose(null);
                st.to = PHONEWAVE_NAME;
                st.toOther = false;
            } else {
                st.sub = /** @type {any} */ (to);
            }
            host.render();
        });
    });
}

function currentRine() {
    return st.rineId ? getOwnerRine(st.key, st.name, st.rineId) : null;
}

/** Their phone's date (story time when the chat keeps one). */
function phoneDate() {
    return getSettings().storyClockOnPhone !== false && isStoryClockActive() ? getStoryDate() : new Date();
}

/** "14:05" for a RINE message (story time when it has one). @param {{ storyTime?: string, at: number }} m */
function rineTime(m) {
    const d = new Date(ownerWhenMs(m));
    return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** A RINE picture: the card's (or the one you gave them) for people in the story, else a letter. @param {string} name */
function rineAv(name) {
    const lower = String(name || '').toLowerCase();
    const persona = getPersonaName();
    const key = lower && lower === persona.toLowerCase()
        ? 'user'
        : (listMailContacts().find((c) => c.name.toLowerCase() === lower)?.key || (lower === st.name.toLowerCase() ? st.key : ''));
    return rineAvatarHtml(key, name || '?');
}

/**
 * Their RINE chats.
 * @param {HTMLElement} view
 * @param {XHost} host
 * @param {string} banner
 */
function renderRineList(view, host, banner) {
    const esc = host.escapeHtml;
    view.className = 'pp-view pp-view-x pp-view-x-rine';
    // A phone filled before RINE was on (or before it had RINE): fill its RINE now.
    if (!isRineSeeded(st.key)) {
        host.setSoftLabels('', 'Back');
        view.innerHTML = `${banner}<div class="pp-x-unlock"><div class="pp-x-spin" aria-hidden="true"></div><div>Opening RINE…</div></div>`;
        if (!st.rineSeeding) {
            st.rineSeeding = true;
            const key = st.key;
            void seedOwnerRine(st.key, st.name)
                .catch((err) => console.warn('[Phone Trigger] RINE fill failed', err))
                .finally(() => {
                    st.rineSeeding = false;
                    if (st.key === key && host.isActive()) {
                        host.render();
                    }
                });
        }
        return;
    }
    host.setSoftLabels(st.rineSeeding ? '' : 'Check', 'Back');
    const chats = listOwnerRine(st.key, st.name);
    view.innerHTML = `${banner}<div class="pt-rn pp-x-rn">
        <div class="pt-rn-bar"><span class="pt-rn-title"><b><span class="pt-rn-logo">RINE</span></b></span></div>
        <div class="pt-rn-scroll">
            ${chats.length ? `<ul class="pt-rn-chats">${chats.map((c) => {
                const last = c.messages[c.messages.length - 1];
                const who = last ? (last.from === st.name ? `${st.name}: ` : c.group ? `${last.from}: ` : '') : '';
                return `<li><button type="button" class="pt-rn-chat" data-x-rine="${esc(c.id)}">
                    ${c.group ? '<span class="pt-rn-av pt-rn-av-group" aria-hidden="true">◎</span>' : rineAv(c.name)}
                    <span class="pt-rn-chat-main">
                        <span class="pt-rn-chat-name">${esc(c.name)}${c.group ? ` <small>(${c.members.length + 1})</small>` : ''}</span>
                        <span class="pt-rn-chat-prev">${last ? esc(`${who}${last.text}`) : '<i>No messages</i>'}</span>
                    </span>
                    <span class="pt-rn-chat-side">
                        <span class="pt-rn-chat-time">${last ? esc(rineTime(last)) : ''}</span>
                        ${c.unread ? `<span class="pt-rn-unread">${c.unread > 99 ? '99+' : c.unread}</span>` : ''}
                    </span>
                </button></li>`;
            }).join('')}</ul>` : '<div class="pt-rn-empty">No chats</div>'}
            <button type="button" class="pp-row" id="pp-x-rine-more" ${st.rineSeeding ? 'disabled' : ''}><span>${st.rineSeeding ? 'Checking…' : 'Check for new messages'}</span><span class="pp-row-meta">↻</span></button>
        </div>
    </div>`;
    view.querySelectorAll('[data-x-rine]').forEach((b) => b.addEventListener('click', () => {
        st.rineId = b.getAttribute('data-x-rine') || '';
        st.sub = 'rinechat';
        host.render();
    }));
    view.querySelector('#pp-x-rine-more')?.addEventListener('click', () => {
        if (st.rineSeeding) {
            return;
        }
        st.rineSeeding = true;
        host.render();
        const key = st.key;
        void seedOwnerRine(st.key, st.name, { more: true })
            .then((n) => toast(n ? `${n} chat${n === 1 ? '' : 's'} updated` : 'Nothing new', 'info', 'RINE'))
            .catch((err) => console.warn('[Phone Trigger] RINE check failed', err))
            .finally(() => {
                st.rineSeeding = false;
                if (st.key === key && host.isActive()) {
                    host.render();
                }
            });
    });
}

/**
 * One of their RINE chats, from their side: their messages on the right.
 * @param {HTMLElement} view
 * @param {XHost} host
 * @param {string} banner
 */
function renderRineChat(view, host, banner) {
    const esc = host.escapeHtml;
    const chat = currentRine();
    if (!chat) {
        st.sub = 'rine';
        host.render();
        return;
    }
    host.setSoftLabels('Write', 'Back');
    view.className = 'pp-view pp-view-x pp-view-x-rine';
    let prevFrom = '';
    let prevDay = '';
    const rows = chat.messages.map((m) => {
        const day = String(m.storyTime || '').slice(0, 10) || new Date(m.at).toDateString();
        const out = [];
        if (day !== prevDay) {
            const label = /^\d{4}-\d\d-\d\d$/.test(day) ? day.slice(5).replace('-', '/') : new Date(m.at).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric', weekday: 'short' });
            out.push(`<div class="pt-rn-day"><span>${esc(label)}</span></div>`);
            prevDay = day;
            prevFrom = '';
        }
        const mine = m.from === st.name;
        const first = m.from !== prevFrom;
        prevFrom = m.from;
        out.push(`<div class="pt-rn-msg ${mine ? 'pt-rn-mine' : 'pt-rn-theirs'} ${first ? 'pt-rn-first' : ''}">
            ${first ? rineAv(m.from) : '<span class="pt-rn-av-gap"></span>'}
            <div class="pt-rn-col">
                ${first ? `<div class="pt-rn-from">${esc(m.from)}</div>` : ''}
                <div class="pt-rn-row"><div class="pt-rn-bubble">${esc(m.text)}</div></div>
                <div class="pt-rn-reads"><button type="button" class="pt-rn-time pp-x-rn-time" data-x-time="rine:${esc(m.id)}" title="Fix when it was sent">${esc(rineTime(m))}${m.byUser ? ' · ✎ you' : ''}</button></div>
            </div>
        </div>`);
        return out.join('');
    }).join('');
    view.innerHTML = `${banner}<div class="pt-rn pt-rn-in-chat pp-x-rn">
        <div class="pt-rn-bar">
            <button type="button" class="pt-rn-ico pt-rn-back" id="pp-x-rine-back" aria-label="Back">‹</button>
            <span class="pt-rn-title"><span class="pt-rn-title-text">${esc(chat.name)}${chat.group ? ` <small>(${chat.members.length + 1})</small>` : ''}</span></span>
        </div>
        <div class="pt-rn-scroll pt-rn-msgs" id="pp-x-rine-msgs">${rows || '<div class="pt-rn-empty">No messages</div>'}${st.rineWaiting.has(chat.id) ? `
            <div class="pt-rn-msg pt-rn-theirs pt-rn-first pt-rn-typing">${rineAv(chat.group ? '?' : chat.name)}<div class="pt-rn-col"><div class="pt-rn-row"><div class="pt-rn-bubble pt-rn-dots" aria-label="typing"><i></i><i></i><i></i></div></div></div></div>` : ''}</div>
        <div class="pp-x-rn-note">Tap a time to fix it. ${chat.mirror ? `Your own chat, as ${esc(st.name)} sees it. What you write here reaches you as from ${esc(st.name)}.` : `Writing as ${esc(st.name)}. ${esc(chat.group ? 'The group' : chat.name)} won't know it's you.`}</div>
        <form class="pt-rn-compose" id="pp-x-rine-form" autocomplete="off">
            <input type="text" id="pp-x-rine-input" maxlength="600" placeholder="Aa" value="${esc(st.rineDrafts.get(chat.id) || '')}">
            <button type="submit" class="pt-rn-round pt-rn-send" aria-label="Send"><svg class="pt-rn-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.2 20.5 3.6c.6-.3 1.2.3.9.9L13.8 22c-.3.6-1.1.5-1.3-.1l-2-7.4-7.4-2c-.6-.2-.7-1-.1-1.3z"/></svg></button>
        </form>
    </div>`;
    const box = view.querySelector('#pp-x-rine-msgs');
    if (box) {
        requestAnimationFrame(() => {
            box.scrollTop = box.scrollHeight;
        });
    }
    view.querySelector('#pp-x-rine-back')?.addEventListener('click', () => {
        st.sub = 'rine';
        host.render();
    });
    bindTimeButtons(view, host);
    const input = /** @type {HTMLInputElement | null} */ (view.querySelector('#pp-x-rine-input'));
    input?.addEventListener('input', () => st.rineDrafts.set(chat.id, input.value));
    view.querySelector('#pp-x-rine-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = input?.value.trim() || '';
        if (!text) {
            return;
        }
        st.rineDrafts.delete(chat.id);
        const key = st.key;
        const id = chat.id;
        const answers = !chat.mirror;
        if (answers) {
            st.rineWaiting.add(id);
        }
        const onScreen = () => st.key === key && st.sub === 'rinechat' && st.rineId === id && host.isActive();
        void sendRineAsOwner(st.key, st.name, id, text, {
            onReply: () => {
                st.rineWaiting.delete(id);
                if (onScreen()) {
                    host.render();
                }
            },
        }).then((ok) => {
            if (!ok) {
                st.rineWaiting.delete(id);
                toast('Not sent', 'warning', 'RINE');
            }
            if (onScreen()) {
                host.render();
                /** @type {HTMLInputElement | null} */ (document.getElementById('pp-x-rine-input'))?.focus();
            }
        });
        // No answer comes back after a while (failed, or nothing to say): stop "typing".
        if (answers) {
            setTimeout(() => {
                if (st.rineWaiting.delete(id) && onScreen()) {
                    host.render();
                }
            }, 90000);
        }
    });
    if (!st.seen.has(`rine:${chat.id}:${chat.messages.length}`)) {
        st.seen.add(`rine:${chat.id}:${chat.messages.length}`);
        void readOwnerRine(st.key, st.name, chat.id);
    }
}

/**
 * What a time button points at: a mail, a call or a RINE message (in the open chat).
 * @param {{ kind: string, id: string, chatId?: string } | null} ref
 * @returns {{ item: any, label: string } | null}
 */
function timeTarget(ref) {
    if (!ref) {
        return null;
    }
    if (ref.kind === 'mail') {
        const m = listOwnerMails(st.key, st.name).find((x) => x.id === ref.id);
        return m ? { item: m, label: `Mail ${m.direction === 'in' ? `from ${m.from}` : `to ${m.to}`}: "${m.subject}"` } : null;
    }
    if (ref.kind === 'call') {
        const c = listOwnerCalls(st.key).find((x) => x.id === ref.id);
        return c ? { item: c, label: `Call ${c.kind === 'out' ? 'to' : 'from'} ${c.with}${c.kind === 'missed' ? ' (missed)' : ''}` } : null;
    }
    const chat = ref.chatId ? getOwnerRine(st.key, st.name, ref.chatId) : null;
    const m = chat?.messages.find((x) => x.id === ref.id);
    return m ? { item: m, label: `RINE · ${chat.name}\n${m.from}: ${m.text.length > 80 ? `${m.text.slice(0, 80)}…` : m.text}` } : null;
}

/** Wire the time buttons on screen (data-x-time="kind:id"). @param {HTMLElement} view @param {XHost} host */
function bindTimeButtons(view, host) {
    view.querySelectorAll('[data-x-time]').forEach((btn) => btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const [kind, ...rest] = String(btn.getAttribute('data-x-time')).split(':');
        st.timeRef = { kind: /** @type {any} */ (kind), id: rest.join(':'), chatId: kind === 'rine' ? st.rineId : undefined, from: st.sub };
        st.sub = 'time';
        host.render();
    }));
}

/**
 * Fix when something on their phone happened. A correction, not something done in the story:
 * it isn't logged, and no one finds out.
 * @param {HTMLElement} view
 * @param {XHost} host
 * @param {string} banner
 */
function renderTimeFix(view, host, banner) {
    const esc = host.escapeHtml;
    const ref = st.timeRef;
    const target = timeTarget(ref);
    if (!ref || !target) {
        st.sub = /** @type {any} */ (ref?.from || 'home');
        st.timeRef = null;
        host.render();
        return;
    }
    host.setSoftLabels('Save', 'Back');
    view.className = 'pp-view pp-view-x';
    const story = isStoryClockActive() && getSettings().storyClockOnPhone !== false;
    view.innerHTML = `
        ${banner}
        <div class="pp-title">Fix the time</div>
        <div class="pp-scroll pp-compose">
            <div class="pp-read-meta pp-x-time-what">${esc(target.label)}</div>
            <label class="pp-field"><span class="pp-label">${story ? 'Story time' : 'Time'}</span>
                <input type="datetime-local" id="pp-x-time" class="pp-input" value="${esc(ownerTimeValue(target.item))}" />
            </label>
            ${story ? `<p class="pp-settings-note">It is now ${esc(storyNowText())}.</p>` : ''}
            ${ref.kind === 'rine' ? `<label class="pp-x-time-later"><input type="checkbox" id="pp-x-time-later" ${st.timeLater ? 'checked' : ''} /> <span>Move the later messages in this chat with it</span></label>` : ''}
            <button type="button" class="pp-btn" id="pp-x-time-save">Save</button>
            <p class="pp-settings-note">A correction: nothing happens in the story, and no one finds out.</p>
        </div>
    `;
    view.querySelector('#pp-x-time-later')?.addEventListener('change', (e) => {
        st.timeLater = /** @type {HTMLInputElement} */ (e.currentTarget).checked;
    });
    view.querySelector('#pp-x-time-save')?.addEventListener('click', async () => {
        const value = /** @type {HTMLInputElement | null} */ (view.querySelector('#pp-x-time'))?.value || '';
        let ok = false;
        if (ref.kind === 'mail') {
            ok = await setOwnerMailTime(st.key, st.name, ref.id, value);
        } else if (ref.kind === 'call') {
            ok = await setOwnerCallTime(st.key, ref.id, value);
        } else if (ref.chatId) {
            ok = await setOwnerRineTime(st.key, st.name, ref.chatId, ref.id, value, { later: st.timeLater });
        }
        if (!ok) {
            toast('Pick a date and time', 'warning', 'PHONE');
            return;
        }
        st.sub = /** @type {any} */ (ref.from);
        st.timeRef = null;
        toast('Time fixed', 'success', 'PHONE');
        host.render();
    });
}

function currentMail() {
    return listOwnerMails(st.key, st.name).find((m) => m.id === st.mailId) || null;
}

/** @param {ReturnType<typeof currentMail>} replyTo */
function startCompose(replyTo) {
    st.sub = 'compose';
    if (replyTo) {
        st.to = replyTo.direction === 'in' ? replyTo.from : replyTo.to;
        st.toOther = !ownerContacts(st.key, st.name).includes(st.to);
        st.subject = replyTo.subject.startsWith('Re:') ? replyTo.subject : `Re: ${replyTo.subject}`;
        st.body = '';
    }
}


/**
 * @param {HTMLElement} view
 * @param {XHost} host
 */
export function renderOtherPhone(view, host) {
    const esc = host.escapeHtml;
    const spec = getPhoneSpec(st.key, st.name);
    view.style.background = '';
    view.className = 'pp-view pp-view-x';
    const banner = `<div class="pp-x-banner">◆ ${esc(st.name)}'s phone</div>`;

    // Shown a specific mail: show it now; the rest of the phone fills in when you browse.
    if (!isSeeded(st.key) && !(st.sub === 'read' && currentMail()) && !(st.sub === 'rinechat' && currentRine())) {
        host.setSoftLabels('', 'Return');
        view.style.background = specWallpaperCss(spec);
        view.innerHTML = `${banner}<div class="pp-x-unlock"><div class="pp-x-spin" aria-hidden="true"></div><div>Unlocking…</div></div>`;
        if (!st.seeding) {
            st.seeding = true;
            const key = st.key;
            void seedOwnerPhone(st.key, st.name)
                .catch((err) => console.warn('[Phone Trigger] seed failed', err))
                .finally(() => {
                    st.seeding = false;
                    if (st.key === key && host.isActive()) {
                        host.render();
                    }
                });
        }
        return;
    }

    const mails = listOwnerMails(st.key, st.name);
    const inbox = mails.filter((m) => m.direction === 'in');
    const sent = mails.filter((m) => m.direction === 'out');
    const unread = inbox.filter((m) => !m.read).length;

    const rine = rineOn();
    const rineUnread = rine ? listOwnerRine(st.key, st.name).reduce((n, c) => n + (c.unread || 0), 0) : 0;
    const meterHtml = spec.meter && timeTravelOn() && getSettings().homeDivergenceMeter !== false ? '<div class="pp-x-meter"><canvas id="pp-x-meter-canvas" aria-label="Divergence"></canvas></div>' : '';
    if (st.sub === 'home' && spec.body === 'touch') {
        // A smartphone: its home screen of apps, like yours.
        host.setSoftLabels('Mail', 'Return');
        view.style.background = specWallpaperCss(spec);
        view.className = 'pp-view pp-view-x pp-view-x-home pp-view-x-smart';
        const d = phoneDate();
        const apps = [
            { to: 'inbox', id: 'mail', label: 'Mail', badge: unread },
            { to: 'outbox', id: 'x-sent', label: 'Sent', glyph: '✉' },
            { to: 'calls', id: 'call', label: 'Phone' },
            // Four fit in the row: RINE when the story has it (New mail is in Mail too).
            rine ? { to: 'rine', id: 'rine', label: 'RINE', badge: rineUnread } : { to: 'compose', id: 'x-new', label: 'New mail', glyph: '✎' },
        ];
        view.innerHTML = `
            ${banner}
            <div class="pp-x-smart-clock">
                <span class="pp-hc-time">${esc(phoneClockText())}</span>
                <span class="pp-hc-date">${esc(`${['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`)}</span>
            </div>
            ${meterHtml}
            <div class="pp-home-apps pp-x-apps" style="--n:${apps.length}">${apps.map((a) => `
                <button type="button" class="pp-home-app" data-x="${a.to}" title="${esc(a.label)}">
                    ${appTileHtml(a.id, a.glyph ? `<b class="pp-x-glyph">${a.glyph}</b>` : '', { stock: true })}
                    ${a.badge ? `<span class="pp-menu-badge">${a.badge > 99 ? '99+' : a.badge}</span>` : ''}
                    <span class="pp-home-label">${esc(a.label)}</span>
                </button>`).join('')}
            </div>
        `;
    } else if (st.sub === 'home') {
        // An older phone: the standby screen, like yours (Menu opens the pixel menu).
        host.setSoftLabels('Mail', 'Return', 'Menu');
        view.style.background = specWallpaperCss(spec);
        view.className = 'pp-view pp-view-x pp-view-home pp-idle pp-view-x-idle';
        const d = phoneDate();
        const chips = [
            unread && { to: 'inbox', icon: iconSvg('mail'), text: String(unread), title: `${unread} new mail`, kind: 'mail' },
            rineUnread && { to: 'rine', icon: iconSvg('rine'), text: String(rineUnread), title: `${rineUnread} new on RINE`, kind: 'rine' },
        ].filter(Boolean);
        view.innerHTML = `
            ${banner}
            <button type="button" class="pp-idle-clock" data-x="menu" aria-label="Menu">
                <span class="pp-hc-time">${esc(phoneClockText())}</span>
                <span class="pp-hc-date">${esc(`${['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`)}</span>
            </button>
            ${meterHtml.replace('pp-x-meter', 'pp-idle-meter pp-x-meter')}
            ${chips.length ? `<div class="pp-idle-chips">${chips.map((c) => `
                <button type="button" class="pp-idle-chip pp-idle-chip-${c.kind}" data-x="${c.to}" title="${esc(c.title)}">${c.icon}<b>${esc(c.text)}</b></button>`).join('')}</div>` : ''}
        `;
    } else if (st.sub === 'menu') {
        renderOldMenu(view, host, banner, { unread, rineUnread });
        return;
    } else if (st.sub === 'mail') {
        host.setSoftLabels('New', 'Back');
        view.className = 'pp-view pp-view-x pp-view-mail';
        view.innerHTML = `
            ${banner}
            <div class="pp-title">Mail</div>
            <button type="button" class="pp-row" data-x="inbox"><span>Inbox</span><span class="pp-row-meta">${unread ? `${unread} new` : inbox.length}</span></button>
            <button type="button" class="pp-row" data-x="outbox"><span>Sent</span><span class="pp-row-meta">${sent.length}</span></button>
            <button type="button" class="pp-row" data-x="compose"><span>New</span><span class="pp-row-meta">→</span></button>
        `;
    } else if ((st.sub === 'rine' || st.sub === 'rinechat') && !rine) {
        st.sub = 'home';
        host.render();
        return;
    } else if (st.sub === 'rine') {
        renderRineList(view, host, banner);
        return;
    } else if (st.sub === 'rinechat') {
        renderRineChat(view, host, banner);
        return;
    } else if (st.sub === 'inbox' || st.sub === 'outbox') {
        host.setSoftLabels('New', 'Back');
        const list = st.sub === 'inbox' ? inbox : sent;
        view.innerHTML = `
            ${banner}
            <div class="pp-title">${st.sub === 'inbox' ? 'Inbox' : 'Sent'}</div>
            <div class="pp-scroll">
                ${list.length ? list.map((m) => `
                    <button type="button" class="pp-row pp-mail-row ${m.read ? '' : 'pp-unread'}" data-mail="${esc(m.id)}">
                        <span class="pp-mail-from">${esc(st.sub === 'inbox' ? m.from : `→ ${m.to}`)}${m.byUser || m.edited ? ' ✎' : ''}</span>
                        <span class="pp-mail-subj">${esc(m.subject)}</span>
                        <span class="pp-row-meta">${esc(ownerWhenText(m))}</span>
                    </button>
                `).join('') : '<div class="pp-empty">Empty</div>'}
                ${st.sub === 'inbox' ? '<button type="button" class="pp-row" id="pp-x-more"><span>Check for new mail</span><span class="pp-row-meta">↻</span></button>' : ''}
                <button type="button" class="pp-row" data-x="compose"><span>New mail</span><span class="pp-row-meta">✎</span></button>
            </div>
        `;
    } else if (st.sub === 'read') {
        const m = currentMail();
        if (!m) {
            st.sub = 'inbox';
            host.render();
            return;
        }
        host.setSoftLabels('Reply', 'Back');
        view.innerHTML = `
            ${banner}
            <div class="pp-title">${esc(m.subject)}</div>
            <div class="pp-scroll pp-read">
                <div class="pp-read-meta">${m.direction === 'in' ? `From: ${esc(m.from)}` : `To: ${esc(m.to)}`}<br />${esc(ownerWhenText(m))}${m.byUser || m.edited ? ' ✎' : ''}</div>
                <div class="pp-read-body">${esc(m.body)}</div>
                <div class="pp-x-actions">
                    <button type="button" class="pp-btn" id="pp-x-reply">Reply</button>
                    <button type="button" class="pp-btn pp-btn-ghost" id="pp-x-edit">Edit</button>
                    <button type="button" class="pp-btn pp-btn-ghost" data-x-time="mail:${esc(m.id)}" title="Fix when it was sent">Time</button>
                    <button type="button" class="pp-btn pp-btn-ghost pp-x-delete" id="pp-x-delete">Delete</button>
                </div>
            </div>
        `;
        if (!st.seen.has(m.id)) {
            st.seen.add(m.id);
            void readOwnerMail(st.key, st.name, m.id);
        }
    } else if (st.sub === 'calls') {
        const canCall = getSettings().callEnabled !== false && Boolean(host.call);
        const leap = timeleapOn() && Boolean(host.timeleap);
        host.setSoftLabels(canCall || leap ? 'Call' : '', 'Back');
        const calls = listOwnerCalls(st.key);
        const icon = { in: '↙', out: '↗', missed: '✕' };
        const people = canCall ? callContacts() : [];
        const choices = [...people, ...(leap ? [PHONEWAVE_NAME] : [])];
        if (!st.callOther && !choices.includes(st.callTo)) {
            st.callTo = choices[0] || '';
        }
        const dialer = canCall || leap ? `
            <label class="pp-field"><span class="pp-label">To</span>
                <select id="pp-x-call-pick" class="pp-select">
                    ${choices.map((c) => `<option value="${esc(c)}" ${!st.callOther && st.callTo === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                    ${canCall ? `<option value="${OTHER}" ${st.callOther ? 'selected' : ''}>Someone else…</option>` : ''}
                </select>
                <input type="text" id="pp-x-call-to" value="${esc(st.callOther ? st.callTo : '')}" placeholder="Name" ${st.callOther ? '' : 'hidden'} />
            </label>
            <button type="button" class="pp-btn" id="pp-x-call" ${st.callTo || st.callOther ? '' : 'disabled'}>Call</button>
            ${canCall ? `<p class="pp-settings-note">Their number shows, so whoever picks up thinks it's ${esc(st.name)}.</p>` : ''}
        ` : '';
        view.innerHTML = `
            ${banner}
            <div class="pp-title">Calls</div>
            <div class="pp-scroll">
                ${dialer}
                <div class="pp-section">Call log</div>
                ${calls.length ? calls.map((c) => `<div class="pp-x-callrow">
                    <${canCall ? 'button type="button" data-x-callback="' + esc(c.with) + '"' : 'div'} class="pp-row pp-x-call pp-x-call-${c.kind}">
                        <span>${icon[c.kind] || '·'} ${esc(c.with)}${c.note ? `<small>${esc(c.note)}</small>` : ''}</span>
                        <span class="pp-row-meta">${esc(ownerWhenText(c))}${c.seconds ? ` · ${Math.round(c.seconds / 60) || '<1'}m` : ''}</span>
                    </${canCall ? 'button' : 'div'}>
                    <button type="button" class="pp-x-time-btn" data-x-time="call:${esc(c.id)}" title="Fix when it happened" aria-label="Fix when it happened">🕓</button>
                </div>`).join('') : '<div class="pp-empty">No calls</div>'}
            </div>
        `;
    } else if (st.sub === 'edit') {
        const m = currentMail();
        if (!m) {
            st.sub = 'inbox';
            host.render();
            return;
        }
        host.setSoftLabels('Save', 'Back');
        view.innerHTML = `
            ${banner}
            <div class="pp-title">Edit mail</div>
            <div class="pp-scroll pp-compose">
                <div class="pp-read-meta">${m.direction === 'in' ? `From: ${esc(m.from)}` : `To: ${esc(m.to)}`}</div>
                <label class="pp-field"><span class="pp-label">Subject</span>
                    <input type="text" id="pp-x-edit-subject" value="${esc(st.editSubject)}" maxlength="120" />
                </label>
                <label class="pp-field"><span class="pp-label">Body</span>
                    <textarea id="pp-x-edit-body" rows="6">${esc(st.editBody)}</textarea>
                </label>
                <button type="button" class="pp-btn" id="pp-x-save">Save</button>
            </div>
        `;
    } else if (st.sub === 'time') {
        renderTimeFix(view, host, banner);
        return;
    } else if (st.sub === 'confirm') {
        const p = st.pending;
        const m = currentMail();
        if (!p || !m) {
            st.pending = null;
            st.sub = 'inbox';
            host.render();
            return;
        }
        const del = p.kind === 'delete';
        const verb = del ? 'Delete' : 'Save';
        // Only ask when what you do on their phone reaches the chat at all.
        const asks = getSettings().snoopInject !== false;
        host.setSoftLabels('', 'Cancel');
        view.innerHTML = `
            ${banner}
            <div class="pp-title">${del ? 'Delete this mail?' : 'Save changes?'}</div>
            <div class="pp-scroll">
                <p class="pp-settings-note">"${esc(del ? m.subject : p.subject)}" · ${esc(m.direction === 'in' ? `from ${m.from}` : `to ${m.to}`)}${m.mirror ? ` — only on ${esc(st.name)}'s phone; your own copy stays.` : ''}</p>
                ${asks ? `
                    <button type="button" class="pp-row" data-x-do="tell" ${st.busy ? 'disabled' : ''}><span>Tell the chat</span><span class="pp-row-meta">they may find out</span></button>
                    <button type="button" class="pp-row" data-x-do="hide" ${st.busy ? 'disabled' : ''}><span>Keep it hidden</span><span class="pp-row-meta">no one knows</span></button>
                ` : `
                    <button type="button" class="pp-row" data-x-do="hide" ${st.busy ? 'disabled' : ''}><span>${verb}</span><span class="pp-row-meta">${del ? '✕' : '✓'}</span></button>
                    <p class="pp-settings-note">"Tell the chat what you saw" is off, so this stays hidden.</p>
                `}
                <button type="button" class="pp-row" data-x-do="cancel"><span>Cancel</span><span class="pp-row-meta">←</span></button>
            </div>
        `;
    } else if (st.sub === 'compose') {
        host.setSoftLabels('Send', 'Back');
        const contacts = phoneWaveOn() ? [PHONEWAVE_NAME, ...ownerContacts(st.key, st.name)] : ownerContacts(st.key, st.name);
        const dmailMode = isPhoneWave(st.to) && !st.toOther;
        const limit36 = dmailMode && getSettings().dmailLimit36;
        view.innerHTML = `
            ${banner}
            <div class="pp-title">${dmailMode ? 'D-Mail' : 'New mail'}</div>
            <div class="pp-scroll pp-compose">
                <label class="pp-field"><span class="pp-label">To</span>
                    <select id="pp-x-to-pick" class="pp-select">
                        <option value="" ${st.to || st.toOther ? '' : 'selected'} disabled>Choose…</option>
                        ${contacts.map((c) => `<option value="${esc(c)}" ${!st.toOther && st.to === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                        <option value="${OTHER}" ${st.toOther ? 'selected' : ''}>Someone else…</option>
                    </select>
                    <input type="text" id="pp-x-to" value="${esc(st.to)}" placeholder="Name" ${st.toOther ? '' : 'hidden'} />
                </label>
                <label class="pp-field"><span class="pp-label">Subject</span>
                    <input type="text" id="pp-x-subject" value="${esc(st.subject)}" maxlength="120" />
                </label>
                <label class="pp-field"><span class="pp-label">Body</span>
                    <textarea id="pp-x-body" rows="4" ${limit36 ? 'maxlength="36"' : ''}>${esc(limit36 ? st.body.slice(0, 36) : st.body)}</textarea>
                </label>
                <button type="button" class="pp-btn" id="pp-x-send" ${st.sending ? 'disabled' : ''}>${st.sending ? 'Sending…' : (dmailMode ? 'Send D-Mail' : 'Send')}</button>
            </div>
        `;
    }
    const meter = /** @type {HTMLCanvasElement | null} */ (view.querySelector('#pp-x-meter-canvas'));
    if (meter) {
        requestAnimationFrame(() => drawStaticMeter(meter, getDivergence()));
    }
    bind(view, host);
}

/**
 * @param {HTMLElement} view
 * @param {XHost} host
 */
function bind(view, host) {
    view.querySelectorAll('[data-x]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const to = btn.getAttribute('data-x');
            if (to === 'compose') {
                startCompose(null);
            } else {
                st.sub = /** @type {any} */ (to);
            }
            host.render();
        });
    });
    const dial = (name) => {
        const who = String(name || '').trim();
        if (!who) {
            toast('Who to call?', 'warning', 'PHONE');
            return;
        }
        if (who.toLowerCase() === PHONEWAVE_NAME.toLowerCase() && timeleapOn()) {
            host.timeleap?.(); // PhoneWave answers with the Time Leap Machine
            return;
        }
        if (who.toLowerCase() === getPersonaName().toLowerCase()) {
            toast('That would ring your own phone', 'warning', 'PHONE');
            return;
        }
        host.call?.(who);
    };
    view.querySelector('#pp-x-call-pick')?.addEventListener('change', (e) => {
        const v = /** @type {HTMLSelectElement} */ (e.target).value;
        st.callOther = v === OTHER;
        st.callTo = st.callOther ? '' : v;
        host.render();
        if (st.callOther) {
            /** @type {HTMLInputElement | null} */ (document.getElementById('pp-x-call-to'))?.focus();
        }
    });
    view.querySelector('#pp-x-call-to')?.addEventListener('input', (e) => {
        st.callTo = /** @type {HTMLInputElement} */ (e.target).value;
    });
    view.querySelector('#pp-x-call')?.addEventListener('click', () => dial(st.callTo));
    bindTimeButtons(view, host);
    view.querySelectorAll('[data-x-callback]').forEach((btn) => {
        btn.addEventListener('click', () => dial(btn.getAttribute('data-x-callback') || ''));
    });
    view.querySelectorAll('[data-mail]').forEach((btn) => {
        btn.addEventListener('click', () => {
            st.mailId = btn.getAttribute('data-mail') || '';
            st.sub = 'read';
            host.render();
        });
    });
    view.querySelector('#pp-x-reply')?.addEventListener('click', () => {
        startCompose(currentMail());
        host.render();
    });
    view.querySelector('#pp-x-edit')?.addEventListener('click', () => {
        const m = currentMail();
        if (!m) {
            return;
        }
        st.editSubject = m.subject;
        st.editBody = m.body;
        st.sub = 'edit';
        host.render();
    });
    view.querySelector('#pp-x-delete')?.addEventListener('click', () => {
        const m = currentMail();
        if (!m) {
            return;
        }
        st.pending = { kind: 'delete', id: m.id, subject: m.subject, body: m.body };
        st.sub = 'confirm';
        host.render();
    });
    const keepEdit = () => {
        st.editSubject = /** @type {HTMLInputElement | null} */ (view.querySelector('#pp-x-edit-subject'))?.value ?? st.editSubject;
        st.editBody = /** @type {HTMLTextAreaElement | null} */ (view.querySelector('#pp-x-edit-body'))?.value ?? st.editBody;
    };
    view.querySelectorAll('#pp-x-edit-subject, #pp-x-edit-body').forEach((el) => el.addEventListener('input', keepEdit));
    view.querySelector('#pp-x-save')?.addEventListener('click', () => {
        keepEdit();
        const m = currentMail();
        if (!m) {
            return;
        }
        if (!st.editBody.trim()) {
            toast('The mail needs some text — delete it instead?', 'warning', 'PHONE');
            return;
        }
        if (st.editSubject.trim() === m.subject && st.editBody.trim() === m.body.trim()) {
            st.sub = 'read'; // nothing changed
            host.render();
            return;
        }
        st.pending = { kind: 'edit', id: m.id, subject: st.editSubject, body: st.editBody };
        st.sub = 'confirm';
        host.render();
    });
    view.querySelectorAll('[data-x-do]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const what = btn.getAttribute('data-x-do');
            const p = st.pending;
            if (what === 'cancel' || !p) {
                otherPhoneBack();
                host.render();
                return;
            }
            if (st.busy) {
                return;
            }
            const key = st.key;
            const name = st.name;
            const tell = what === 'tell';
            const mail = currentMail();
            st.busy = true;
            try {
                if (p.kind === 'delete') {
                    const ok = await deleteOwnerMail(key, name, p.id, { tell });
                    if (st.key === key) {
                        st.sub = mail?.direction === 'out' ? 'outbox' : 'inbox';
                        st.mailId = '';
                    }
                    toast(ok ? `Deleted from ${name}'s phone${tell ? '' : ' — quietly'}` : 'That mail is already gone', ok ? 'success' : 'warning', 'PHONE');
                } else {
                    const saved = await editOwnerMail(key, name, p.id, { subject: p.subject, body: p.body }, { tell });
                    if (st.key === key) {
                        st.sub = 'read';
                    }
                    toast(saved ? `Saved${tell ? '' : ' — quietly'}` : 'Could not save that mail', saved ? 'success' : 'warning', 'PHONE');
                }
            } finally {
                st.busy = false;
                st.pending = null;
                if (st.key === key && host.isActive()) {
                    host.render();
                }
            }
        });
    });
    view.querySelector('#pp-x-more')?.addEventListener('click', async (e) => {
        const btn = /** @type {HTMLButtonElement} */ (e.currentTarget);
        btn.disabled = true;
        btn.querySelector('span')?.replaceChildren('Checking…');
        const key = st.key;
        const n = await seedOwnerPhone(st.key, st.name, { more: true });
        toast(n ? `${n} new on ${st.name}'s phone` : 'Nothing new', 'info', 'PHONE');
        if (st.key === key && host.isActive()) {
            host.render();
        }
    });
    const keep = () => {
        if (st.toOther) {
            st.to = /** @type {HTMLInputElement | null} */ (view.querySelector('#pp-x-to'))?.value ?? st.to;
        }
        st.subject = /** @type {HTMLInputElement | null} */ (view.querySelector('#pp-x-subject'))?.value ?? st.subject;
        st.body = /** @type {HTMLTextAreaElement | null} */ (view.querySelector('#pp-x-body'))?.value ?? st.body;
    };
    view.querySelectorAll('#pp-x-to, #pp-x-subject, #pp-x-body').forEach((el) => el.addEventListener('input', keep));
    view.querySelector('#pp-x-to-pick')?.addEventListener('change', (e) => {
        keep();
        const v = /** @type {HTMLSelectElement} */ (e.target).value;
        st.toOther = v === OTHER;
        st.to = st.toOther ? '' : v;
        host.render();
        if (st.toOther) {
            /** @type {HTMLInputElement | null} */ (document.getElementById('pp-x-to'))?.focus();
        }
    });
    view.querySelector('#pp-x-send')?.addEventListener('click', async () => {
        keep();
        if (!st.to.trim() || !st.body.trim()) {
            toast('Who to, and what?', 'warning', 'PHONE');
            return;
        }
        st.sending = true;
        host.render();
        const key = st.key;
        const name = st.name;
        if (isPhoneWave(st.to) && !st.toOther && host.dmail) {
            // Their D-Mail: the worldline shifts and only you notice. It erases itself from their phone.
            const mail = { subject: st.subject, body: st.body };
            st.to = '';
            st.subject = '';
            st.body = '';
            st.sub = 'home';
            try {
                await host.dmail(mail);
            } catch (err) {
                console.error('[Phone Trigger] D-Mail from their phone failed', err);
                toast('D-Mail failed', 'error', 'D-MAIL');
            } finally {
                st.sending = false;
            }
            return;
        }
        try {
            await sendAsOwner(key, name, { to: st.to, subject: st.subject, body: st.body }, {
                onReply: () => {
                    if (st.key === key && host.isActive()) {
                        host.render();
                    }
                },
            });
            toast('Sent', 'success', 'PHONE');
            st.to = '';
            st.toOther = false;
            st.subject = '';
            st.body = '';
            st.sub = 'outbox';
        } finally {
            st.sending = false;
            if (st.key === key && host.isActive()) {
                host.render();
            }
        }
    });
}
