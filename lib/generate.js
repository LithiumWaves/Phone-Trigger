import { DEFAULT_MAIL_REPLY_PROMPT, DEFAULT_MAIL_FORCE_PROMPT, DEFAULT_MAIL_INITIATIVE_PROMPT, DEFAULT_CALL_PROMPT } from './constants.js';
import { getSettings, getContext, toast } from './settings.js';
import { getPersonaName, getEmails, getEmailById } from './store.js';
import { stGenerateRaw, stGenerateQuiet } from './stApi.js';
import { formatStoryTime, fromLocalInput } from './storyClock.js';

/**
 * Recent chat lines for optional mail-prompt story awareness.
 * @param {number} [limit]
 * @param {{ stamps?: boolean }} [opts] stamps = start each line with its story time, when it has
 *   one (so what's written about a moment can be dated after it)
 * @returns {string}
 */
export function buildChatSummary(limit, opts = {}) {
    const settings = getSettings();
    const max = Number.isFinite(limit) ? limit : Number(settings.chatSummaryMessages);
    const n = Number.isFinite(max) && max > 0 ? Math.min(Math.floor(max), 40) : 12;
    const ctx = getContext();
    const chat = Array.isArray(ctx.chat) ? ctx.chat : [];
    if (!chat.length) {
        return '';
    }

    const persona = getPersonaName();
    const slice = chat.slice(-n);
    const lines = [];
    for (const msg of slice) {
        if (!msg || msg.is_system) {
            continue;
        }
        const name = msg.name || (msg.is_user ? persona : 'Character');
        const text = String(msg.mes || '')
            .replace(/<email\b[^>]*>[\s\S]*?<\/email>/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 220);
        if (!text) {
            continue;
        }
        const t = opts.stamps ? String(msg.extra?.pt_story?.t || '') : '';
        lines.push(`${t && fromLocalInput(t) ? `[${formatStoryTime(t)}] ` : ''}${name}: ${text}`);
    }
    return lines.join('\n');
}

/**
 * @param {{ name?: string, description?: string, personality?: string, scenario?: string, examples?: string } | null} character
 * @param {string} charName
 */
export function buildCharCard(character, charName) {
    const description = String(character?.description || '').trim();
    const personality = String(character?.personality || '').trim();
    const scenario = String(character?.scenario || '').trim();
    const cardParts = [];
    if (description) {
        cardParts.push(`Character description:\n${description}`);
    }
    if (personality) {
        cardParts.push(`Personality:\n${personality}`);
    }
    if (scenario) {
        cardParts.push(`Scenario:\n${scenario}`);
    }
    const examples = String(character?.examples || '').trim();
    if (examples) {
        cardParts.push([
            `Example dialogue — this is how ${charName} talks. Match the voice, vocabulary, quirks and rhythm; do not copy these lines:`,
            examples,
        ].join('\n'));
    }
    if (cardParts.length) {
        cardParts.push(`Stay in character as ${charName}: write in ${charName}'s own voice and speech patterns, not a neutral assistant tone.`);
    }
    return {
        description,
        personality,
        scenario,
        examples,
        charCard: cardParts.join('\n\n'),
    };
}

function buildChatSummaryBlock() {
    const settings = getSettings();
    if (!settings.injectChatIntoMail) {
        return '';
    }
    const raw = buildChatSummary();
    if (!raw) {
        return '';
    }
    return [
        'Recent story / chat context (for awareness only — do not narrate this; write an e-mail):',
        raw,
    ].join('\n');
}

/**
 * @param {string} template
 * @param {Record<string, string>} vars
 * @param {{ appendChatSummary?: boolean, chatSummary?: string }} [opts]
 */
function applyTemplate(template, vars, opts = {}) {
    let prompt = template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
        const k = String(key || '').toLowerCase();
        return Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : '';
    });

    const chatSummary = opts.chatSummary || '';
    if (opts.appendChatSummary && chatSummary && !/\{\{\s*chat_summary\s*\}\}/i.test(template)) {
        if (!prompt.includes(chatSummary)) {
            prompt = `${prompt}\n\n${chatSummary}`;
        }
    }

    return prompt.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Extra format rules appended to every character-mail prompt (keywords, photos, tone),
 * plus context other features want mail to know about.
 * @param {{ name?: string, key?: string } | null} [character]
 */
export function mailExtrasBlock(character = null) {
    const s = getSettings();
    const lines = [];
    if (s.mailKeywords !== false) {
        lines.push('In the BODY, wrap 1–3 words or short phrases the reader might want to ask about in double brackets, like [[the van]] — hooks for a reply: a place, a person, an odd detail. Use each bracket pair once.');
    }
    if (s.charPhotos) {
        lines.push('Optionally (only when it fits — most mails have none), attach a photo by adding a line after the body: PHOTO: <what the photo shows, one sentence>.');
    }
    if (s.mailCloseness) {
        lines.push('End with one line: TONE: warm | neutral | cold — how the writer feels toward the reader in this mail.');
    }
    for (const fn of mailContextProviders) {
        try {
            const extra = fn(character);
            if (extra) {
                lines.push(extra);
            }
        } catch (err) {
            console.debug('[Phone Trigger] mail context provider failed', err);
        }
    }
    return lines.length ? `\n\n${lines.join('\n')}` : '';
}

/** @type {Array<(character: any) => string>} */
const mailContextProviders = [];

/** @type {Array<(contact: any, info: { callId?: string }) => Record<string, string>>} */
const callContextProviders = [];

/**
 * Let a feature add named context blocks to call prompts. Each block fills its
 * {{placeholder}} when the call template has one, and is appended otherwise.
 * @param {(contact: { name?: string, key?: string } | null, info: { callId?: string }) => Record<string, string>} fn
 */
export function addCallContextProvider(fn) {
    callContextProviders.push(fn);
}

/**
 * @param {{ name?: string, key?: string } | null} contact
 * @param {{ callId?: string }} info
 * @returns {Record<string, string>}
 */
function callContextVars(contact, info) {
    /** @type {Record<string, string>} */
    const out = {};
    for (const fn of callContextProviders) {
        try {
            for (const [k, v] of Object.entries(fn(contact, info) || {})) {
                const text = String(v || '').trim();
                if (text) {
                    out[k] = out[k] ? `${out[k]}\n\n${text}` : text;
                }
            }
        } catch (err) {
            console.debug('[Phone Trigger] call context provider failed', err);
        }
    }
    return out;
}

/**
 * Context blocks whose placeholder the template does not use (to append).
 * @param {string} template
 * @param {Record<string, string>} vars
 */
function unplacedBlocks(template, vars) {
    return Object.entries(vars)
        .filter(([k, v]) => v && !new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, 'i').test(template))
        .map(([, v]) => v);
}

/**
 * Let a feature add a line of context to character-mail prompts.
 * @param {(character: { name?: string, key?: string } | null) => string} fn
 */
export function addMailContextProvider(fn) {
    mailContextProviders.push(fn);
}

/** Most earlier mails shown to the character when it replies. */
const THREAD_MAX = 6;

/**
 * The conversation the reply belongs to, oldest first: the mails the outbound one answers
 * (following inReplyTo), topped up with the latest other mails between the two.
 * @param {{ id?: string, inReplyTo?: string, characterKey?: string, timestamp?: number }} outbound
 * @param {string} charName
 */
export function buildThreadBlock(outbound, charName) {
    if (!outbound?.id) {
        return ''; // not a mail in your own mailbox (e.g. a reply on someone else's phone)
    }
    /** @type {Map<string, any>} */
    const picked = new Map();
    let cursor = outbound?.inReplyTo ? getEmailById(outbound.inReplyTo) : null;
    while (cursor && picked.size < THREAD_MAX && !picked.has(cursor.id)) {
        if (!cursor.vanished && !cursor.isDmail) {
            picked.set(cursor.id, cursor);
        }
        cursor = cursor.inReplyTo ? getEmailById(cursor.inReplyTo) : null;
    }
    const key = String(outbound?.characterKey || '');
    const name = String(charName || '').toLowerCase();
    const before = Number(outbound?.timestamp) || Infinity;
    if (picked.size < THREAD_MAX) {
        const peer = getEmails()
            .filter((e) => !e.isDmail && e.id !== outbound?.id && !picked.has(e.id) && (Number(e.timestamp) || 0) < before)
            .filter((e) => (key && e.characterKey === key)
                || String(e.direction === 'in' ? e.from : e.to).toLowerCase() === name)
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, THREAD_MAX - picked.size);
        for (const e of peer) {
            picked.set(e.id, e);
        }
    }
    const mails = [...picked.values()].filter((e) => e.id !== outbound?.id).sort((a, b) => a.timestamp - b.timestamp);
    if (!mails.length) {
        return '';
    }
    const lines = mails.map((e) => {
        const body = String(e.body || '').replace(/\s+/g, ' ').trim();
        return `[${e.from} → ${e.to}] Sub: ${e.subject}\n${body.length > 600 ? `${body.slice(0, 600)}…` : body}`;
    });
    return ['Earlier mails in this conversation (oldest first — context only, do not repeat them):', ...lines].join('\n\n');
}

/**
 * Build the mail-reply prompt from the editable template + contact card.
 * @param {{ subject: string, body: string, from: string, to: string, id?: string, inReplyTo?: string, characterKey?: string, timestamp?: number }} outbound
 * @param {{ name?: string, description?: string, personality?: string, scenario?: string, examples?: string } | null} [character]
 * @returns {string}
 */
export function buildMailReplyPrompt(outbound, character = null) {
    const settings = getSettings();
    let template = String(settings.mailReplyPrompt || '').trim() || DEFAULT_MAIL_REPLY_PROMPT;
    // Custom templates from before {{thread}}: show the conversation just above their message.
    if (!/\{\{\s*thread\s*\}\}/i.test(template)) {
        template = /\{\{\s*body\s*\}\}/i.test(template)
            ? template.replace(/^([^\n]*\n)?([^\n]*\{\{\s*body\s*\}\})/m, '{{thread}}\n\n$1$2')
            : `${template}\n\n{{thread}}`;
    }
    const charName = character?.name || outbound.to || 'Character';
    const userName = outbound.from || getPersonaName();
    const { description, personality, scenario, examples, charCard } = buildCharCard(character, charName);
    const chatSummary = buildChatSummaryBlock();

    return applyTemplate(template, {
        char: charName,
        char_name: charName,
        user: userName,
        persona: userName,
        subject: String(outbound.subject || ''),
        body: String(outbound.body || ''),
        from: String(outbound.from || userName),
        to: String(outbound.to || charName),
        guidance: '',
        description,
        personality,
        scenario,
        examples,
        char_card: charCard,
        chat_summary: chatSummary,
        thread: buildThreadBlock(outbound, charName),
    }, {
        appendChatSummary: Boolean(settings.injectChatIntoMail),
        chatSummary,
    }) + mailExtrasBlock(character);
}

/**
 * Build a guided unsolicited / forced inbound mail prompt.
 * @param {{ guidance?: string, subject?: string }} opts
 * @param {{ name?: string, description?: string, personality?: string, scenario?: string, examples?: string } | null} [character]
 * @returns {string}
 */
export function buildMailForcePrompt(opts = {}, character = null) {
    const settings = getSettings();
    const template = String(settings.mailForcePrompt || '').trim() || DEFAULT_MAIL_FORCE_PROMPT;
    const charName = character?.name || 'Character';
    const userName = getPersonaName();
    const guidance = String(opts.guidance || '').trim() || '(No special guidance — write a natural check-in e-mail that fits the current situation.)';
    const subject = String(opts.subject || '').trim();
    const { description, personality, scenario, examples, charCard } = buildCharCard(character, charName);
    const chatSummary = buildChatSummaryBlock();

    let prompt = applyTemplate(template, {
        char: charName,
        char_name: charName,
        user: userName,
        persona: userName,
        subject: subject || '(choose a fitting subject)',
        body: '',
        from: charName,
        to: userName,
        guidance,
        description,
        personality,
        scenario,
        examples,
        char_card: charCard,
        chat_summary: chatSummary,
    }, {
        appendChatSummary: Boolean(settings.injectChatIntoMail),
        chatSummary,
    });

    // If the custom template omitted {{guidance}}, append steering so it still applies.
    if (String(opts.guidance || '').trim() && !/\{\{\s*guidance\s*\}\}/i.test(template)) {
        const block = `Author guidance (follow this intent; stay in character; do not quote the guidance):\n${guidance}`;
        if (!prompt.includes(guidance)) {
            prompt = `${prompt}\n\n${block}`;
        }
    }

    return (prompt.replace(/\n{3,}/g, '\n\n').trim() + mailExtrasBlock(character));
}

/**
 * Build character-initiative inbound mail prompt.
 * Uses mailInitiativePrompt, or reuses the forced-mail template when configured.
 * @param {{ guidance?: string, subject?: string }} opts
 * @param {{ name?: string, description?: string, personality?: string, scenario?: string, examples?: string } | null} [character]
 * @returns {string}
 */
export function buildMailInitiativePrompt(opts = {}, character = null) {
    const settings = getSettings();
    if (settings.mailInitiativeUseForcePrompt) {
        return buildMailForcePrompt(opts, character);
    }

    const template = String(settings.mailInitiativePrompt || '').trim() || DEFAULT_MAIL_INITIATIVE_PROMPT;
    const charName = character?.name || 'Character';
    const userName = getPersonaName();
    const guidance = String(opts.guidance || '').trim()
        || '(No special guidance — spontaneously check in about something that fits the current situation.)';
    const subject = String(opts.subject || '').trim();
    const { description, personality, scenario, examples, charCard } = buildCharCard(character, charName);
    const chatSummary = buildChatSummaryBlock();

    let prompt = applyTemplate(template, {
        char: charName,
        char_name: charName,
        user: userName,
        persona: userName,
        subject: subject || '(choose a fitting subject)',
        body: '',
        from: charName,
        to: userName,
        guidance,
        description,
        personality,
        scenario,
        examples,
        char_card: charCard,
        chat_summary: chatSummary,
    }, {
        appendChatSummary: Boolean(settings.injectChatIntoMail),
        chatSummary,
    });

    if (String(opts.guidance || '').trim() && !/\{\{\s*guidance\s*\}\}/i.test(template)) {
        const block = `Optional mood / topic hint (follow if present; stay in character; do not quote it):\n${guidance}`;
        if (!prompt.includes(guidance)) {
            prompt = `${prompt}\n\n${block}`;
        }
    }

    return (prompt.replace(/\n{3,}/g, '\n\n').trim() + mailExtrasBlock(character));
}

/**
 * Build a live phone-call reply prompt (handset UI turns).
 * @param {{
 *   turns: Array<{ role: string, text: string }>,
 *   contact: { name?: string, description?: string, personality?: string, scenario?: string, examples?: string } | null,
 *   lastUser?: string,
 *   opener?: 'answer' | 'caller' | 'followup' | null,
 *   reason?: string,
 * }} opts
 * @returns {string}
 */
export function buildCallPrompt(opts = {}) {
    const settings = getSettings();
    const template = String(settings.callPrompt || '').trim() || DEFAULT_CALL_PROMPT;
    const contact = opts.contact || {};
    const charName = contact.name || 'Character';
    const userName = callerName(opts);
    const guidance = String(settings.callGuidance || '').trim()
        || '(No special guidance — stay in character on the call.)';
    const { description, personality, scenario, examples, charCard } = buildCharCard(contact, charName);
    // Posing as someone else: your own mail and calls with them are not this caller's (the
    // story time and the worldline still hold).
    const allVars = callContextVars(contact, { callId: opts.callId });
    const ctxVars = opts.caller
        ? Object.fromEntries(Object.entries(allVars).filter(([k]) => k === 'story_time' || k === 'worldline'))
        : allVars;
    const impostor = impostorNote(opts, charName);
    const ctxExtra = unplacedBlocks(template, ctxVars);
    let chatSummary = '';
    if (settings.injectChatIntoMail) {
        const raw = buildChatSummary();
        if (raw) {
            chatSummary = [
                'Recent story / chat context (for awareness only — do not narrate this; speak on the phone):',
                raw,
            ].join('\n');
        }
    }

    let maxTurns = Number(settings.callContextTurns);
    if (!Number.isFinite(maxTurns) || maxTurns < 2) {
        maxTurns = 16;
    }
    maxTurns = Math.min(40, Math.floor(maxTurns));

    const spoken = (opts.turns || []).filter((t) => t.role === 'user' || t.role === 'char');
    const slice = spoken.slice(-maxTurns);
    const transcript = slice.length
        ? slice.map((t) => {
            const who = t.role === 'user' ? userName : charName;
            return `${who}: ${String(t.text || '').trim()}`;
        }).join('\n')
        : '(Call just connected — no lines yet.)';

    const lastUser = String(opts.lastUser || '').trim()
        || [...spoken].reverse().find((t) => t.role === 'user')?.text
        || '(silence)';
    const cue = buildCallCue({ ...opts, charName, userName, lastUser, spoken });

    return applyTemplate(template, {
        char: charName,
        char_name: charName,
        user: userName,
        persona: userName,
        subject: '',
        body: '',
        from: charName,
        to: userName,
        guidance,
        transcript,
        last_user: opts.opener ? cue : lastUser,
        cue,
        description,
        personality,
        scenario,
        examples,
        char_card: charCard,
        chat_summary: chatSummary,
        mail_context: ctxVars.mail_context || '',
        call_memory: ctxVars.call_memory || '',
    }, {
        appendChatSummary: Boolean(settings.injectChatIntoMail),
        chatSummary,
    }).replace(/\n{3,}/g, '\n\n').trim()
        + (ctxExtra.length ? `\n\n${ctxExtra.join('\n\n')}` : '')
        + (impostor ? `\n\n${impostor}` : '')
        + '\n\n' + callHangupHint(charName);
}

/**
 * Who {{char}} hears on the line: you, or whoever's phone you are calling from.
 * @param {{ caller?: { name?: string } | null }} opts
 */
function callerName(opts) {
    return String(opts?.caller?.name || '').trim() || getPersonaName();
}

/**
 * Calling from someone else's phone, pretending to be them.
 * @param {{ caller?: { name?: string } | null }} opts
 * @param {string} charName
 */
function impostorNote(opts, charName) {
    const owner = String(opts?.caller?.name || '').trim();
    if (!owner) {
        return '';
    }
    const persona = getPersonaName();
    return [
        `The call comes from ${owner}'s phone and the caller ID shows ${owner}, so ${charName} believes ${owner} is on the line.`,
        `(Really it is ${persona}, using ${owner}'s phone and pretending to be ${owner}. ${charName} does not know this, and only grows suspicious if the caller says or does something ${owner} never would.)`,
    ].join(' ');
}

/**
 * What {{char}} should respond to: the caller's latest line, or the opening of the call.
 * @param {{ opener?: string | null, reason?: string, charName: string, userName: string, lastUser: string, spoken: Array<{ role: string }> }} o
 */
function buildCallCue(o) {
    if (o.opener === 'answer') {
        return `${o.userName} just called ${o.charName}, and ${o.charName} has picked up. ${o.charName} speaks first — answer the phone the way ${o.charName} would.`;
    }
    if (o.opener === 'caller') {
        const reason = String(o.reason || '').trim();
        return [
            `${o.charName} called ${o.userName}, and ${o.userName} just picked up. ${o.charName} speaks first and gets to why they called.`,
            reason ? `Why ${o.charName} is calling (do not quote this): ${reason}` : `Pick a reason that fits the story so far.`,
        ].join('\n');
    }
    if (o.opener === 'followup') {
        return `While ${o.charName} was speaking, ${o.userName} also said:\n${o.reason}`;
    }
    const last = o.spoken[o.spoken.length - 1];
    if (last && last.role === 'char') {
        return `${o.userName} has gone quiet on the line. ${o.charName} continues.`;
    }
    return `${o.userName} just said:\n${o.lastUser}`;
}

/** @param {string} charName */
function callHangupHint(charName) {
    return `If ${charName} ends the call, finish the line with [hangs up].`;
}

/**
 * Generate a spoken call reply using the configured mode.
 * @param {string} uniquePrompt Full call-template prompt
 * @param {{
 *   contact?: { name?: string, characterIndex?: number } | null,
 *   lastUser?: string,
 *   shortMainPrompt?: string,
 *   turns?: Array<{ role: string, text: string }>,
 *   opener?: 'answer' | 'caller' | 'followup' | null,
 *   reason?: string,
 *   caller?: { key: string, name: string } | null,
 * }} [opts]
 * @returns {Promise<string>}
 */
export async function generateCallText(uniquePrompt, opts = {}) {
    const settings = getSettings();
    const mode = ['unique', 'main', 'both'].includes(settings.callGenerationMode)
        ? settings.callGenerationMode
        : 'unique';

    if (mode === 'unique') {
        return generateMailText(uniquePrompt);
    }

    const quietPrompt = mode === 'both'
        ? uniquePrompt
        : (opts.shortMainPrompt || buildShortCallQuietPrompt(opts));

    const viaChat = await generateViaChatQuiet(quietPrompt, opts.contact);
    if (viaChat && String(viaChat).trim()) {
        return String(viaChat);
    }

    // Fallback if quiet generation unavailable
    console.warn('[Phone Trigger] chat quiet generation empty; falling back to unique call prompt');
    return generateMailText(uniquePrompt);
}

/**
 * Main-preset prompt: the chat's own context plus the call so far.
 * @param {{
 *   contact?: { name?: string } | null,
 *   lastUser?: string,
 *   turns?: Array<{ role: string, text: string }>,
 *   opener?: 'answer' | 'caller' | 'followup' | null,
 *   reason?: string,
 * }} opts
 */
function buildShortCallQuietPrompt(opts = {}) {
    const charName = opts.contact?.name || 'Character';
    const userName = callerName(opts);
    const last = String(opts.lastUser || '').trim() || '(silence on the line)';
    const spoken = (opts.turns || []).filter((t) => t.role === 'user' || t.role === 'char').slice(-16);
    const transcript = spoken
        .map((t) => `${t.role === 'user' ? userName : charName}: ${String(t.text || '').trim()}`)
        .join('\n');
    const cue = buildCallCue({ opener: opts.opener, reason: opts.reason, charName, userName, lastUser: last, spoken });
    opts = { ...opts, transcript, cue };
    const ctxBlocks = opts.caller ? [impostorNote(opts, charName)] : Object.values(callContextVars(opts.contact || null, { callId: opts.callId }));
    return [
        `You are ${charName} on a live phone call with ${userName}.`,
        'Reply with ONLY what you say aloud on the phone — no narration, no asterisks, no quotes around the whole line.',
        'Keep it to 1–4 short spoken sentences.',
        '',
        ...ctxBlocks.flatMap((b) => [b, '']),
        'Call so far:',
        opts.transcript || '(Call just connected — no lines yet.)',
        '',
        opts.cue || `${userName} just said:\n${last}`,
        '',
        callHangupHint(charName),
        `Speak now as ${charName}:`,
    ].join('\n');
}

/**
 * Write a character's mail. With "Use my chat preset" on (and the Main LLM backend), it goes
 * through SillyTavern's own pipeline with the active chat preset, the mail prompt as the
 * instruction; otherwise (or if that comes back empty) the mail prompt is sent on its own.
 * @param {string} prompt full mail prompt (reply, forced or initiative template)
 * @param {{ name?: string, characterIndex?: number } | null} [contact] who writes it
 * @param {{ what?: 'mail' | 'rine', signal?: AbortSignal }} [opts] what is being written (RINE messages or an e-mail); signal = stop it
 * @returns {Promise<string>}
 */
export async function generateCharacterMail(prompt, contact = null, opts = {}) {
    const settings = getSettings();
    const rine = opts.what === 'rine';
    const viaChat = rine ? rinePassThrough(settings) : settings.mailGenerationMode === 'preset';
    const signal = opts.signal;
    if (viaChat && settings.mailBackend !== 'openrouter') {
        // Through the chat pipeline it is SillyTavern's own generation (the chat can't write
        // meanwhile), so stopping it is SillyTavern's Stop.
        const stopChat = () => {
            try {
                getContext().stopGeneration?.();
            } catch {
                // nothing to stop
            }
        };
        signal?.addEventListener('abort', stopChat, { once: true });
        try {
            const raw = await abortable(generateViaChatQuiet(wrapMailForChatPipeline(prompt, contact, opts.what), contact), signal);
            const viaPreset = rine ? stripReasoning(raw) : cleanPresetMail(raw);
            if (viaPreset) {
                return viaPreset;
            }
        } catch (err) {
            if (signal?.aborted) {
                throw err;
            }
            console.warn('[Phone Trigger] mail via chat preset failed; using the mail prompt alone', err);
        } finally {
            signal?.removeEventListener('abort', stopChat);
        }
        console.warn('[Phone Trigger] chat-preset mail came back empty; using the mail prompt alone');
    }
    return generateMailText(prompt, { signal });
}

/**
 * Settle with `promise`, or reject with an AbortError as soon as `signal` aborts (the request
 * itself may run on; its answer is then ignored).
 * @template T
 * @param {Promise<T>} promise
 * @param {AbortSignal} [signal]
 * @returns {Promise<T>}
 */
function abortable(promise, signal) {
    if (!signal) {
        return promise;
    }
    if (signal.aborted) {
        return Promise.reject(new DOMException('Stopped', 'AbortError'));
    }
    return new Promise((resolve, reject) => {
        const onAbort = () => reject(new DOMException('Stopped', 'AbortError'));
        signal.addEventListener('abort', onAbort, { once: true });
        promise.then(
            (v) => {
                signal.removeEventListener('abort', onAbort);
                resolve(v);
            },
            (e) => {
                signal.removeEventListener('abort', onAbort);
                reject(e);
            },
        );
    });
}

/** Whether an error is a stop (AbortController), not a failure. @param {unknown} err */
export function isAbortError(err) {
    return /** @type {any} */ (err)?.name === 'AbortError';
}

/**
 * RINE messages go through SillyTavern's chat pipeline (preset, lorebooks, author's note, card,
 * chat history). Their own setting; until it's set, they do what mail does.
 * @param {any} [s] settings
 */
export function rinePassThrough(s = getSettings()) {
    const mode = String(s.rineGenerationMode || '');
    return mode ? mode === 'preset' : s.mailGenerationMode === 'preset';
}

/**
 * The mail prompt as the last instruction of a full chat turn. Chat presets usually tell the
 * model to continue the roleplay and move the story; this pauses that for one mail.
 * @param {string} prompt
 * @param {{ name?: string } | null} [contact]
 * @param {'mail' | 'rine'} [what]
 */
export function wrapMailForChatPipeline(prompt, contact = null, what = 'mail') {
    const who = String(contact?.name || '').trim() || 'the character';
    const rine = what === 'rine';
    return [
        '[OOC — PAUSE THE ROLEPLAY FOR ONE RESPONSE. This is NOT a story turn.]',
        `Do not continue the scene, narrate, describe actions or advance the plot. Any instruction above to write a story reply, move the story forward, write prose or reach a certain length does not apply to this one response.`,
        rine
            ? `Your only task: write the RINE chat messages (short texts on a messenger app) described below, each in the sender's own voice — use the character cards, example dialogue, lorebook and chat above for how they talk and what they know.`
            : `Your only task: write ONE e-mail that ${who} types on their phone, in ${who}'s own voice — use the character card, example dialogue, lorebook and chat above for how they talk and what they know.`,
        '',
        String(prompt || '').trim(),
        '',
        rine
            ? '[Reminder: output ONLY the JSON array of messages. No narration, no roleplay continuation, no reasoning, nothing before or after it.]'
            : `[Reminder: output ONLY the e-mail, starting with "SUBJECT:". No narration, no roleplay continuation, no reasoning, nothing before SUBJECT: or after the mail.]`,
    ].join('\n');
}

/** @param {unknown} raw */
function stripReasoning(raw) {
    return String(raw ?? '').replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, '').trim();
}

/**
 * Strip what chat presets tend to add around a mail: reasoning blocks and any narration
 * before the SUBJECT: line.
 * @param {unknown} raw
 */
function cleanPresetMail(raw) {
    let text = String(raw ?? '')
        .replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, '')
        .trim();
    const at = text.search(/^\s*SUBJECT:/im);
    if (at > 0) {
        text = text.slice(at).trim();
    }
    return text;
}

/**
 * Use SillyTavern chat completion presets / context via generateQuietPrompt.
 * @param {string} quietPrompt
 * @param {{ name?: string, characterIndex?: number } | null} [contact]
 * @returns {Promise<string>}
 */
/**
 * Generate through SillyTavern's own chat pipeline (preset, card, history), `prompt` as the
 * final instruction; falls back to the plain prompt when that comes back empty.
 * @param {string} prompt
 * @param {{ characterIndex?: number } | null} [contact] whose card speaks
 */
export async function generateInChat(prompt, contact = null) {
    const viaChat = await generateViaChatQuiet(prompt, contact);
    if (viaChat && String(viaChat).trim()) {
        return String(viaChat);
    }
    return generateMailText(prompt);
}

async function generateViaChatQuiet(quietPrompt, contact = null) {
    const prompt = String(quietPrompt || '').trim();
    if (!prompt) {
        return '';
    }

    const forceChId = Number.isFinite(Number(contact?.characterIndex))
        ? Number(contact.characterIndex)
        : null;

    try {
        return await stGenerateQuiet(prompt, { forceChId });
    } catch (err) {
        console.debug('[Phone Trigger] generateQuietPrompt failed', err);
        return '';
    }
}

/**
 * Generate a mail reply without using the main chat pipeline / active character.
 * @param {string} prompt
 * @param {{ signal?: AbortSignal, responseLength?: number }} [opts] signal = stop it (OpenRouter: the request is cancelled;
 *   main API: SillyTavern is told to stop its background generation)
 * @returns {Promise<string>}
 */
export async function generateMailText(prompt, opts = {}) {
    const settings = getSettings();
    if (settings.mailBackend === 'openrouter') {
        return generateViaOpenRouter(prompt, opts.signal);
    }
    const signal = opts.signal;
    if (!signal) {
        return generateViaMainApi(prompt, opts.responseLength);
    }
    // generateRaw listens for "generation stopped": that cancels the request on the backend.
    const stopSt = () => {
        try {
            const ctx = getContext();
            const type = ctx.eventTypes?.GENERATION_STOPPED || ctx.event_types?.GENERATION_STOPPED;
            if (type) {
                void ctx.eventSource?.emit(type);
            }
        } catch {
            // nothing to stop
        }
    };
    signal.addEventListener('abort', stopSt, { once: true });
    try {
        return await abortable(generateViaMainApi(prompt), signal);
    } finally {
        signal.removeEventListener('abort', stopSt);
    }
}

/**
 * Main SillyTavern API — raw completion only (no quiet/chat character binding).
 * Retries once when the generation queue reports busy (common during force-initiative).
 * @param {string} prompt
 */
async function generateViaMainApi(prompt, responseLength = 0) {
    const isBusy = (err) => /busy|queue/i.test(String(err?.message || err || ''));
    try {
        return await stGenerateRaw(prompt, { responseLength });
    } catch (err) {
        if (!isBusy(err)) {
            throw err;
        }
    }
    // The chat generation lock is held: wait briefly and retry once. (No quiet-prompt
    // fallback: that would write with the chat's own instructions instead of the mail's.)
    await new Promise((r) => setTimeout(r, 1500));
    return stGenerateRaw(prompt, { responseLength });
}

/**
 * Accept an OpenRouter model id however it was pasted: a bare id ("anthropic/claude-sonnet-4"),
 * a model page URL ("https://openrouter.ai/anthropic/claude-sonnet-4"), with quotes or spaces.
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeOpenRouterModel(raw) {
    let id = String(raw || '').trim().replace(/^["'`]+|["'`]+$/g, '').trim();
    const url = id.match(/^(?:https?:\/\/)?(?:www\.)?openrouter\.ai\/(?:models\/)?([^?#\s]+)/i);
    if (url) {
        // Model pages are openrouter.ai/<author>/<slug>[/providers|/api|…]
        id = url[1].split('/').slice(0, 2).join('/');
    }
    return id.replace(/\/+$/, '').replace(/\s+/g, '');
}

/**
 * OpenRouter chat completions — fully independent of SillyTavern chat.
 * @param {string} prompt
 */
/** @param {string} prompt @param {AbortSignal} [signal] */
async function generateViaOpenRouter(prompt, signal) {
    const settings = getSettings();
    const apiKey = String(settings.openRouterApiKey || '').trim();
    const model = normalizeOpenRouterModel(settings.openRouterModel) || 'openai/gpt-4o-mini';

    if (!apiKey) {
        toast('OpenRouter API key missing', 'error');
        throw new Error('OpenRouter API key missing');
    }

    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal,
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': typeof location !== 'undefined' ? location.origin : 'https://github.com/LithiumWaves/Phone-Trigger',
            'X-Title': 'Phone Trigger',
        },
        body: JSON.stringify({
            model,
            temperature: 0.8,
            messages: [
                {
                    role: 'system',
                    content: 'You write short in-character e-mails for a roleplay. Write fully in the character\'s own voice and speech patterns as described in their card and example dialogue — never a neutral assistant tone. Output only the e-mail in the requested format.',
                },
                { role: 'user', content: prompt },
            ],
        }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = data?.error?.message || data?.message || `HTTP ${res.status}`;
        throw new Error(`OpenRouter: ${msg}`);
    }

    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
        throw new Error('OpenRouter returned an empty response');
    }
    return String(content);
}
