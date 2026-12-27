/**
 * D-RINE — a D-Mail written in RINE (the PhoneWave chat).
 *
 * The same thing as a D-Mail under the hood (36 characters, three parts, the worldline shift,
 * the meter, the cutscene and the review screens); it only arrives as RINE bubbles instead of mail:
 *  - to yourself: three bubbles from PhoneWave in the PhoneWave chat;
 *  - to a character: three lines from you in your latest chat with them, "sent in the past";
 *  - to someone without a phone: nothing arrives, only the worldline changes.
 */
import { getSettings, dmailOn } from './settings.js';
import { getPersonaName, resolveMailContact } from './store.js';
import { clampDmailBody, splitDmailBody, shiftWorldline } from './email.js';
import { PHONEWAVE_KEY, PHONEWAVE_NAME, listDmailChatContext } from './dmail.js';
import { displayName } from './contacts.js';
import { rineOn, ensurePhoneWaveChat, ensureDm, addRineMessage, saveRine, uid } from './rineStore.js';
import { notifyRine } from './rine.js';

/** D-RINE is there: D-Mail and RINE are both on, and D-RINE isn't switched off. */
export function drineOn() {
    try {
        return dmailOn() && rineOn() && getSettings().drineEnabled !== false;
    } catch {
        return false;
    }
}

/** PhoneWave as it shows on your phone. */
export function phoneWaveContact() {
    return { key: PHONEWAVE_KEY, name: displayName(PHONEWAVE_KEY, PHONEWAVE_NAME) || PHONEWAVE_NAME };
}

/** The PhoneWave chat (made if needed). */
export function phoneWaveChat() {
    return ensurePhoneWaveChat(phoneWaveContact());
}

/** The D-RINE text as it will go out (36 printable characters when the limit is on). @param {string} text */
export function clampDrine(text) {
    const s = String(text || '');
    return getSettings().dmailLimit36 ? clampDmailBody(s, true) : s.slice(0, 600);
}

/** The last 8 lines of the story, as a D-Mail's default context. */
function contextLines() {
    return listDmailChatContext(24).slice(-8).map((it) => `${it.name}: ${it.text}`);
}

/**
 * Send a D-RINE.
 * @param {{ text: string, redirectKey?: string, recipientName?: string, open?: boolean }} opts
 *   redirectKey: 'self' | a character's key | 'none' (someone without a phone)
 *   open: the PhoneWave chat is on screen
 * @returns {Promise<{ result: Awaited<ReturnType<typeof shiftWorldline>>, body: string, subject: string }>}
 */
export async function sendDrine(opts) {
    const body = clampDrine(opts.text).trim();
    if (!body) {
        throw new Error('Empty D-RINE');
    }
    const persona = getPersonaName();
    const raw = String(opts.redirectKey ?? (getSettings().dmailRedirectKey || 'self')).trim() || 'self';
    const none = raw === 'none' || raw === 'nobody';
    const self = !none && (raw === 'self' || raw === 'own');
    const target = self || none ? null : resolveMailContact(raw);
    if (!self && !none && !target) {
        throw new Error("Couldn't find who the D-RINE is for");
    }
    const recipientName = none ? (String(opts.recipientName || '').trim() || 'someone') : self ? persona : target.name;
    const subject = 'D-RINE';
    const group = uid('drine');
    const pw = phoneWaveChat();

    // What you sent, in the PhoneWave chat.
    addRineMessage(pw.id, {
        from: 'user',
        name: persona,
        kind: 'text',
        text: body,
        via: 'drine',
        readAt: Date.now(),
        drine: { group, to: self ? 'self' : none ? `none:${recipientName}` : target.key },
    }, { open: true });

    // It reaches the past in three parts.
    const parts = splitDmailBody(body, 3).filter((p) => p.length);
    const total = parts.length;
    const now = Date.now();
    /** @type {import('./rineStore.js').RineMessage | null} */
    let lastPart = null;
    if (self) {
        parts.forEach((text, i) => {
            lastPart = addRineMessage(pw.id, {
                from: PHONEWAVE_KEY,
                name: pw.memberNames[PHONEWAVE_KEY] || PHONEWAVE_NAME,
                kind: 'text',
                text,
                via: 'drine',
                at: now + i + 1,
                drine: { group, part: i + 1, total },
            }, { open: Boolean(opts.open) });
        });
    } else if (target) {
        const dm = ensureDm({ key: target.key, name: target.name });
        parts.forEach((text, i) => {
            addRineMessage(dm.id, {
                from: 'user',
                name: persona,
                kind: 'text',
                text,
                via: 'drine',
                at: now + i + 1,
                drine: { group, part: i + 1, total, to: target.key },
            }, { open: true });
        });
    }
    await saveRine();

    const result = await shiftWorldline(
        { id: group, subject, body },
        {
            sender: persona,
            recipient: self ? `${persona || 'the sender'} (their own past self)` : recipientName,
            contextLines: contextLines(),
            via: 'drine', // RINE isn't mail: ECHELON never sees it
        },
    );

    if (self && !opts.open && lastPart) {
        notifyRine(pw.id, lastPart);
    }
    try {
        const { updateRinePrompts } = await import('./rineChat.js');
        updateRinePrompts();
    } catch {
        // prompts refresh on the next generation anyway
    }
    return { result, body, subject };
}
