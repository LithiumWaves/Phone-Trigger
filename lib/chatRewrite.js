/**
 * The chat follows the worldline (optional, off by default): when a D-Mail (or any shift)
 * changes the past, the last messages of the chat are rewritten as they would have gone on
 * the new worldline. Each message keeps its old text, so undoing the change puts it back,
 * and a ◇ on the message shows how it read on the old worldline.
 */
import { getSettings, getContext, toast } from './settings.js';
import { getMailStore, persistMailStore, getPersonaName } from './store.js';
import { generateMailText } from './generate.js';

/** Messages rewritten at most (Menu → D-Mail). */
function howMany() {
    const n = Number(getSettings().dmailRewriteChatCount);
    return Number.isFinite(n) && n > 0 ? Math.min(30, Math.floor(n)) : 8;
}

/** @param {any} msg */
function textOf(msg) {
    return String(msg?.mes ?? '');
}

/**
 * Put a message's text in place (the shown swipe too) and redraw it.
 * @param {number} index
 * @param {any} msg
 * @param {string} text
 */
function setText(index, msg, text) {
    msg.mes = text;
    if (Array.isArray(msg.swipes) && Number.isInteger(msg.swipe_id) && msg.swipes[msg.swipe_id] != null) {
        msg.swipes[msg.swipe_id] = text;
    }
    redraw(index, msg);
}

/** @param {number} index @param {any} msg */
function redraw(index, msg) {
    const ctx = getContext();
    try {
        if (typeof ctx.updateMessageBlock === 'function') {
            ctx.updateMessageBlock(index, msg);
            return;
        }
    } catch (err) {
        console.debug('[Phone Trigger] updateMessageBlock failed', err);
    }
    const el = document.querySelector(`#chat .mes[mesid="${index}"] .mes_text`);
    if (el) {
        const html = typeof ctx.messageFormatting === 'function'
            ? ctx.messageFormatting(msg.mes, msg.name, msg.is_system, msg.is_user, index)
            : null;
        if (typeof html === 'string' && html) {
            el.innerHTML = html;
        } else {
            el.textContent = msg.mes;
        }
    }
}

async function saveChat() {
    const ctx = getContext();
    try {
        await (ctx.saveChat || ctx.saveChatDebounced)?.();
    } catch (err) {
        console.debug('[Phone Trigger] saving the chat failed', err);
    }
}

/**
 * Find a message again by where it was and when it was sent (the chat may have grown, or be
 * a branch of the one it was rewritten in).
 * @param {any[]} chat
 * @param {{ i: number, sendDate?: string }} r
 */
function findMessage(chat, r) {
    const at = chat[r.i];
    if (at && (!r.sendDate || at.send_date === r.sendDate)) {
        return r.i;
    }
    return r.sendDate ? chat.findIndex((m) => m?.send_date === r.sendDate) : -1;
}

/**
 * Rewrite the chat's last messages for a new worldline fact.
 * @param {{ id: string, text: string }} fact
 * @returns {Promise<number>} messages changed
 */
export async function rewriteChatForFact(fact) {
    if (!getSettings().dmailRewriteChat || !fact?.text) {
        return 0;
    }
    const ctx = getContext();
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    const picks = [];
    for (let i = chat.length - 1; i >= 0 && picks.length < howMany(); i--) {
        const m = chat[i];
        if (m && !m.is_system && textOf(m).trim()) {
            picks.unshift(i);
        }
    }
    if (!picks.length) {
        return 0;
    }
    const persona = getPersonaName();
    const store = getMailStore();
    const others = (store.worldlineFacts || []).filter((f) => !f.cancelled && f.id !== fact.id).map((f) => `- ${f.text}`);
    const prompt = [
        'The past has changed. On the new worldline this is now true:',
        fact.text,
        ...(others.length ? ['', 'Earlier changes, still true:', ...others.slice(0, 10)] : []),
        '',
        `Below are the last ${picks.length} messages of a roleplay chat between ${persona} and the characters, as they were written on the OLD worldline (oldest first). Rewrite them as they would have gone on the NEW worldline.`,
        '- Change only what the change touches. A message it doesn\'t affect stays as it is: leave it out of your answer.',
        '- Keep each message\'s speaker, voice, formatting (narration, *actions*, how dialogue is written), language and roughly its length.',
        `- ${persona}'s own messages may change too: they describe what ${persona} did on this worldline.`,
        '- The last message is where the story stands now: rewrite it so the scene continues naturally on the new worldline.',
        '- Never mention D-Mails, worldlines, or that anything changed.',
        '',
        'Answer with only the messages you changed, each as a line "### <number>" followed by the full new message, and end with a line "### END".',
        '',
        'The messages:',
        ...picks.flatMap((i) => [`### ${i} — ${chat[i].name || (chat[i].is_user ? persona : 'Character')}`, textOf(chat[i]).trim(), '']),
    ].join('\n');

    let raw = '';
    try {
        raw = String(await generateMailText(prompt, { responseLength: Math.min(8000, 400 + picks.length * 600) }) || '');
    } catch (err) {
        console.warn('[Phone Trigger] chat rewrite failed', err);
        return 0;
    }
    // Blocks: "### 12" then the text. Without "### END" the answer was cut short, and the last
    // block may be half a message: drop it.
    const parts = raw.split(/^[ \t]*###[ \t]*(\d+|END)\b[^\n]*\n?/im);
    const blocks = [];
    let ended = false;
    for (let k = 1; k < parts.length; k += 2) {
        if (/^END$/i.test(parts[k])) {
            ended = true;
            break;
        }
        blocks.push({ i: Number(parts[k]), text: String(parts[k + 1] || '').trim() });
    }
    if (!ended) {
        blocks.pop();
    }

    const rewrites = [];
    for (const b of blocks) {
        if (!picks.includes(b.i) || !b.text) {
            continue;
        }
        const msg = chat[b.i];
        const before = textOf(msg);
        if (b.text === before.trim()) {
            continue;
        }
        const prevShift = msg.extra?.pt_shift;
        msg.extra = { ...(msg.extra || {}), pt_shift: { fact: fact.id, before: prevShift?.before ?? before } };
        setText(b.i, msg, b.text);
        rewrites.push({ i: b.i, sendDate: msg.send_date, before, after: b.text, prevShift: prevShift || null });
    }
    if (!rewrites.length) {
        return 0;
    }
    await saveChat();
    const live = (getMailStore().worldlineFacts || []).find((f) => f.id === fact.id);
    if (live) {
        live.chatRewrites = rewrites;
        await persistMailStore();
    }
    renderShiftMarks();
    return rewrites.length;
}

/**
 * Put back the messages a fact rewrote (it was undone or removed). A message edited since is
 * left as it is.
 * @param {{ chatRewrites?: any[] }} fact
 * @returns {number} messages put back
 */
export function restoreChatRewrites(fact) {
    const list = Array.isArray(fact?.chatRewrites) ? fact.chatRewrites : [];
    if (!list.length) {
        return 0;
    }
    const chat = getContext().chat || [];
    let back = 0;
    let kept = 0;
    for (const r of [...list].reverse()) {
        const i = findMessage(chat, r);
        const msg = i >= 0 ? chat[i] : null;
        if (!msg) {
            continue;
        }
        if (textOf(msg) !== r.after) {
            kept++;
            continue;
        }
        if (r.prevShift) {
            msg.extra = { ...(msg.extra || {}), pt_shift: r.prevShift };
        } else if (msg.extra) {
            delete msg.extra.pt_shift;
        }
        setText(i, msg, r.before);
        back++;
    }
    fact.chatRewrites = [];
    if (back) {
        void saveChat();
        renderShiftMarks();
    }
    if (kept) {
        toast(`${kept} message${kept === 1 ? '' : 's'} edited since the change ${kept === 1 ? 'was' : 'were'} left as ${kept === 1 ? 'it is' : 'they are'}`, 'info', 'WORLDLINE');
    }
    return back;
}

/**
 * A ◇ by the name of each rewritten message: tap it to see the message as it read on the old
 * worldline, tap again for the new one.
 */
export function renderShiftMarks() {
    const chat = getContext().chat || [];
    document.querySelectorAll('#chat .mes[mesid]').forEach((el) => {
        const msg = chat[Number(el.getAttribute('mesid'))];
        const shift = msg?.extra?.pt_shift;
        let mark = /** @type {HTMLElement | null} */ (el.querySelector('.pt-shift-mark'));
        if (!shift?.before) {
            mark?.remove();
            return;
        }
        if (!mark) {
            mark = document.createElement('small');
            mark.className = 'pt-shift-mark';
            mark.setAttribute('role', 'button');
            mark.tabIndex = 0;
            mark.textContent = '◇';
            mark.title = 'The worldline changed this message. Tap to see how it read before.';
            (el.querySelector('.ch_name') || el).appendChild(mark);
            const flip = (e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleOld(/** @type {HTMLElement} */ (el));
            };
            mark.addEventListener('click', flip);
            mark.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    flip(e);
                }
            });
        }
    });
}

/** @param {HTMLElement} el a #chat .mes */
function toggleOld(el) {
    const index = Number(el.getAttribute('mesid'));
    const msg = (getContext().chat || [])[index];
    const box = /** @type {HTMLElement | null} */ (el.querySelector('.mes_text'));
    const mark = el.querySelector('.pt-shift-mark');
    if (!msg || !box) {
        return;
    }
    if (el.dataset.ptOld === '1') {
        delete el.dataset.ptOld;
        mark?.classList.remove('pt-on');
        redraw(index, msg);
        return;
    }
    el.dataset.ptOld = '1';
    mark?.classList.add('pt-on');
    const ctx = getContext();
    const before = String(msg.extra?.pt_shift?.before || '');
    box.innerHTML = `<div class="pt-shift-old"><small>Before the worldline changed:</small></div>`;
    const body = document.createElement('div');
    body.className = 'pt-shift-old-text';
    const html = typeof ctx.messageFormatting === 'function'
        ? ctx.messageFormatting(before, msg.name, msg.is_system, msg.is_user, index)
        : null;
    if (typeof html === 'string' && html) {
        body.innerHTML = html;
    } else {
        body.style.whiteSpace = 'pre-wrap';
        body.textContent = before;
    }
    box.firstElementChild?.appendChild(body);
}
