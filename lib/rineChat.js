/**
 * RINE and the main roleplay:
 *  - <rine> tags in a character's message are delivered to the phone and removed from the text;
 *  - a short note tells the model it can send them;
 *  - recent RINE lines with the speaking character go into the prompt (memory).
 */
import { RINE_PROMPT_KEY, RINE_SEND_PROMPT_KEY } from './constants.js';
import { getSettings, getContext } from './settings.js';
import { getPersonaName, resolveMailContact } from './store.js';
import { parseAttrs } from './email.js';
import { isPhoneWaveContact } from './dmail.js';
import { listRineChats, ensureDm, rineLinesWith, saveRine, rineOn } from './rineStore.js';
import { resolveStampId } from './rineStamps.js';
import { deliverFromChat } from './rine.js';
import { isRegistered } from './contacts.js';

const RINE_TAG_RE = /<rine\b([^>]*?)\/>|<rine\b([^>]*)>([\s\S]*?)<\/rine\s*>/gi;

/**
 * Pull <rine> tags out of a message.
 *   <rine>text</rine>   <rine from="Name" to="Group">text</rine>   <rine stamp="heart"/>
 * @param {string} text
 * @returns {{ cleaned: string, items: { from?: string, to?: string, text?: string, stamp?: string }[] }}
 */
export function extractRineTags(text) {
    if (!text || typeof text !== 'string' || !/<rine\b/i.test(text)) {
        return { cleaned: text || '', items: [] };
    }
    const items = [];
    const cleaned = text.replace(RINE_TAG_RE, (_, selfAttrs, attrs, body) => {
        const a = parseAttrs(selfAttrs ?? attrs ?? '');
        const t = String(body || '').trim();
        // Several lines inside one tag = several bubbles.
        const lines = t ? t.split(/\n+/).map((l) => l.trim()).filter(Boolean) : [];
        if (a.stamp) {
            items.push({ from: a.from, to: a.to, stamp: a.stamp });
        }
        for (const line of lines) {
            items.push({ from: a.from, to: a.to, text: line.slice(0, 600) });
        }
        return '';
    }).replace(/([^\s]) {2,}(?=[^\s])/g, '$1 ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return { cleaned, items };
}

/**
 * Deliver a character message's <rine> tags (and strip them from the message).
 * @param {number} messageId
 * @returns {Promise<number>} how many bubbles were delivered
 */
export async function ingestRineFromMessage(messageId) {
    const msg = getContext().chat?.[messageId];
    if (!msg || msg.is_user || !rineOn()) {
        return 0;
    }
    const { cleaned, items } = extractRineTags(String(msg.mes || ''));
    if (!items.length) {
        return 0;
    }
    msg.mes = cleaned;
    let sent = 0;
    for (const it of items) {
        const contact = resolveMailContact(it.from || msg.name);
        if (!contact || isPhoneWaveContact(contact.key) || String(contact.key).startsWith('mp:')) {
            continue;
        }
        if (!isRegistered(contact.key)) {
            // Not in your address book = not on your RINE: the tag goes, nothing arrives.
            console.debug(`[Phone Trigger] RINE from ${contact.name} dropped: not in your address book`);
            continue;
        }
        const to = String(it.to || '').trim().toLowerCase();
        const group = to && !['you', 'me', getPersonaName().toLowerCase()].includes(to)
            ? listRineChats().find((c) => c.kind === 'group' && c.name.toLowerCase() === to && c.members.includes(contact.key))
            : null;
        const chat = group || ensureDm(contact);
        const stamp = it.stamp ? resolveStampId(it.stamp) : '';
        if (stamp) {
            await deliverFromChat(chat.id, { from: contact.key, name: contact.name, kind: 'stamp', stamp });
            sent++;
        }
        if (it.text) {
            await deliverFromChat(chat.id, { from: contact.key, name: contact.name, kind: 'text', text: it.text });
            sent++;
        }
    }
    await saveRine();
    return sent;
}

/** The note that tells the model characters can text {{user}} on RINE. */
export function buildRineSendPrompt() {
    const s = getSettings();
    if (!s.enabled || !rineOn() || s.rineInChat === false) {
        return '';
    }
    const persona = getPersonaName();
    const groups = listRineChats().filter((c) => c.kind === 'group').map((c) => `"${c.name}"`);
    return [
        `[Phone Trigger — RINE] RINE is the chat messenger on everyone's phone. A character can text ${persona} on RINE whenever it fits, even when they're apart: short, casual messages in their own voice.`,
        'Only when the character really would; most replies need none.',
        `Write it as <rine>message</rine> (one line per bubble; add from="Name" if someone other than the speaker sends it${groups.length ? `, and to="Group name" to post in a group chat: ${groups.join(', ')}` : ''}). A sticker: <rine stamp="heart"/>.`,
        `It is delivered to ${persona}'s phone and removed from the visible message, so do not also narrate its text.`,
    ].join('\n');
}

/**
 * Recent RINE lines with the speaking character, for the main chat's prompt.
 * @param {{ key?: string, name?: string } | null} contact
 */
export function buildRineMemoryPrompt(contact) {
    const s = getSettings();
    if (!s.enabled || !rineOn() || s.rineMemory === false || !contact) {
        return '';
    }
    const n = Math.max(1, Math.min(40, Number(s.rineMemoryLines) || 8));
    const persona = getPersonaName();
    const lines = rineLinesWith(contact, n, persona);
    if (!lines.length) {
        return '';
    }
    return [
        `[Recent RINE (phone chat) messages between ${contact.name || 'them'} and ${persona} — they both know these were said; oldest first]`,
        ...lines,
    ].join('\n');
}

/** Who the memory is for (the last speaker). */
let memoryFor = null;

/**
 * Refresh both RINE prompts.
 * @param {{ key?: string, name?: string } | null} [forContact] the character about to speak
 */
export function updateRinePrompts(forContact) {
    if (forContact !== undefined) {
        memoryFor = forContact;
    }
    const ctx = getContext();
    if (typeof ctx.setExtensionPrompt !== 'function') {
        return;
    }
    const inChat = ctx.extension_prompt_types?.IN_CHAT ?? 1;
    const depth = Math.max(0, Math.min(50, Number(getSettings().rineMemoryDepth ?? 2)));
    try {
        ctx.setExtensionPrompt(RINE_SEND_PROMPT_KEY, buildRineSendPrompt(), inChat, 4);
        ctx.setExtensionPrompt(RINE_PROMPT_KEY, buildRineMemoryPrompt(memoryFor), inChat, depth);
    } catch (err) {
        console.warn('[Phone Trigger] RINE prompt failed:', err);
    }
}

// New messages: the memory follows (not for typing / read receipts).
let pending = 0;
document.addEventListener('pt:rine', (e) => {
    const kind = /** @type {CustomEvent} */ (e).detail?.kind;
    if (kind === 'typing' || kind === 'read' || kind === 'seen') {
        return;
    }
    clearTimeout(pending);
    pending = window.setTimeout(() => updateRinePrompts(), 300);
});
