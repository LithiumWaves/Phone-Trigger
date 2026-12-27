import { getSettings, toast } from './settings.js';
import { listMailContacts, getPersonaName } from './store.js';
import { isPhoneWaveContact, PHONEWAVE_KEY } from './dmail.js';
import { buildCallPrompt, generateCallText } from './generate.js';
import { startRingtoneLoop, stopRingtoneLoop, stopNotificationSound, startDialTone, stopDialTone, playSfx, sfxOn, DIAL_RING_MS } from './audio.js';
import { displayName } from './contacts.js';
import { recordCallMemory } from './callMemory.js';
import { logStory } from './storyClock.js';
import { logOwnerCall } from './phoneData.js';
import { isPlayerContact, mpOn, mpSend, peerIdFor, contactForPeer, findPlayerContact } from './mpLink.js';
import { phoneDead, holdArrival, drainForCall } from './power.js';

/**
 * @typedef {{ key: string, name: string, description?: string, personality?: string, scenario?: string, characterIndex?: number }} CallContact
 * @typedef {{ id: string, role: 'user'|'char'|'system', text: string, timestamp: number,
 *   swipes?: string[], swipeIndex?: number, opener?: string | null, reason?: string, expr?: string }} CallTurn
 * swipes = other versions of a character line (the shown one is `text`); opener / reason = what
 * prompted it, so it can be written again.
 * @typedef {{
 *   id: string,
 *   status: 'idle'|'dialing'|'ringing'|'connected'|'ended',
 *   direction: 'out'|'in'|'',
 *   contact: CallContact | null,
 *   startedAt: number,
 *   connectedAt: number,
 *   endedAt: number,
 *   turns: CallTurn[],
 *   busy: boolean,
 *   reason: string,
 *   caller: { key: string, name: string } | null,
 *   remote?: { peerId: string } | null,
 * }} CallSession
 * caller = you are on someone else's phone, pretending to be them (their caller ID shows).
 */

/** @type {CallSession} */
let session = emptySession();

/**
 * Calls that aren't with a person but with something else on the line (Amadeus): they write
 * their own prompt, never go through the chat (the copy must not see the story), and hear
 * when the call ends.
 * @typedef {{
 *   test: (contact: any) => boolean,
 *   prompt: (opts: any) => string,
 *   generate?: (prompt: string, opts: any) => Promise<string>,
 *   ended?: (session: CallSession, how: { reason: string, wasRinging: boolean }) => void,
 * }} CallBackend
 * @type {CallBackend[]}
 */
const backends = [];

/** @param {CallBackend} backend */
export function addCallBackend(backend) {
    backends.push(backend);
}

/** @param {any} contact */
function backendFor(contact) {
    return contact ? backends.find((b) => b.test(contact)) || null : null;
}

/** The prompt for the next line, from the call's own backend or the ordinary one. */
function promptFor(opts) {
    const b = backendFor(opts.contact);
    return b ? b.prompt(opts) : buildCallPrompt(opts);
}

/** Generate a line with the call's own backend or the ordinary one. */
function generateFor(prompt, opts) {
    const b = backendFor(opts.contact);
    return b?.generate ? b.generate(prompt, opts) : generateCallText(prompt, opts);
}

/** @type {((session: CallSession) => void) | null} */
let onCallChange = null;

/** @type {ReturnType<typeof setTimeout> | null} */
let ringTimeoutTimer = null;

function emptySession() {
    return {
        id: '',
        status: 'idle',
        direction: '',
        contact: null,
        startedAt: 0,
        connectedAt: 0,
        endedAt: 0,
        turns: [],
        busy: false,
        reason: '',
        caller: null,
        remote: null,
    };
}

/** A reply loop is running for this call id. */
let respondingFor = '';
/** Bumped by Stop: a line being written when it changes is dropped. */
let genSeq = 0;

/**
 * Your direction for one line, put just before "speak now".
 * @param {string} prompt
 * @param {string} [guide]
 */
function withGuidance(prompt, guide) {
    const g = String(guide || '').trim();
    if (!g) {
        return prompt;
    }
    const block = `Author guidance for this line (follow it, stay in character, never quote it): ${g}`;
    const lines = prompt.split('\n');
    const end = lines.length - 1;
    if (end > 0 && /:\s*$/.test(lines[end])) {
        return [...lines.slice(0, end), block, lines[end]].join('\n');
    }
    return `${prompt}\n${block}`;
}
/** @type {ReturnType<typeof setTimeout> | null} */
let hangupTimer = null;

function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Status at the last change (for the sound effects). */
let lastStatus = 'idle';
/** The call that's ending went unanswered (no hang-up click). */
let quietEnd = false;

/**
 * Sound effects follow the call: it rings while you're calling, clicks when someone picks up,
 * and clicks again when the call ends (not for a call you just missed).
 * @param {string} from
 * @param {string} to
 */
function callSfx(from, to) {
    if (from === to) {
        return;
    }
    if (to === 'dialing') {
        startDialTone();
        return;
    }
    if (from === 'dialing') {
        stopDialTone();
    }
    if (to === 'connected' && (from === 'dialing' || from === 'ringing')) {
        playSfx('callpick');
    } else if (to === 'ended' && from !== 'idle' && !quietEnd) {
        playSfx('callended');
    }
}

/** @type {Array<(session: CallSession) => void>} */
const callListeners = [];

/** Also hear every change to the call (besides the phone's own handler). */
export function onCallUpdate(fn) {
    callListeners.push(fn);
}

function emit() {
    callSfx(lastStatus, session.status);
    lastStatus = session.status;
    if (typeof onCallChange === 'function') {
        onCallChange(getCallSession());
    }
    for (const fn of callListeners) {
        try {
            fn(getCallSession());
        } catch (err) {
            console.debug('[Phone Trigger] call listener failed', err);
        }
    }
}

function clearRingTimeout() {
    if (ringTimeoutTimer) {
        clearTimeout(ringTimeoutTimer);
        ringTimeoutTimer = null;
    }
}

function contactPayload(who) {
    if (isPlayerContact(who)) {
        return { key: String(who.key), name: String(who.name), description: String(who.description || ''), personality: '', scenario: '', player: true };
    }
    return {
        key: String(who.key),
        name: String(who.name),
        description: String(who.description || ''),
        personality: String(who.personality || ''),
        scenario: String(who.scenario || ''),
        examples: String(who.examples || ''),
        characterIndex: Number.isFinite(Number(who.characterIndex)) ? Number(who.characterIndex) : undefined,
        ...(who.amadeus ? { amadeus: String(who.amadeus), avatar: String(who.avatar || '') } : {}),
    };
}

/**
 * @param {(session: CallSession) => void} [fn]
 */
export function setCallChangeHandler(fn) {
    onCallChange = typeof fn === 'function' ? fn : null;
}

/** @returns {CallSession} */
export function getCallSession() {
    return {
        ...session,
        contact: session.contact ? { ...session.contact } : null,
        caller: session.caller ? { ...session.caller } : null,
        remote: session.remote ? { ...session.remote } : null,
        turns: session.turns.map((t) => ({ ...t })),
    };
}

export function isCallActive() {
    return session.status === 'dialing'
        || session.status === 'ringing'
        || session.status === 'connected';
}

export function isCallConnected() {
    return session.status === 'connected';
}

export function isCallRinging() {
    return session.status === 'ringing';
}

/**
 * Contacts that can be dialed / can call (never PhoneWave).
 * @returns {import('./store.js').MailContact[]}
 */
export function listCallContacts() {
    return listMailContacts().filter((c) => c && !isPhoneWaveContact(c.key) && c.key !== PHONEWAVE_KEY);
}

/**
 * Start an outbound call to a contact.
 * @param {CallContact | import('./store.js').MailContact | null} contact
 * @param {{ as?: { key: string, name: string } | null }} [opts]
 *   as = call from this person's phone, pretending to be them
 * @returns {Promise<CallSession>}
 */
export async function startOutboundCall(contact, opts = {}) {
    const s = getSettings();
    if (s.callEnabled === false) {
        toast('Calls are disabled', 'warning');
        throw new Error('Calls disabled');
    }
    if (isCallActive()) {
        toast('Already on a call', 'warning');
        throw new Error('Call already active');
    }
    const who = contact?.key
        ? listCallContacts().find((c) => c.key === contact.key) || findPlayerContact(contact.key) || contact
        : listCallContacts().find((c) => c.isActive) || listCallContacts()[0];
    if (!who?.name || isPhoneWaveContact(who.key)) {
        toast('No one to call', 'warning');
        throw new Error('No call contact');
    }

    stopRingtoneLoop();
    clearRingTimeout();

    if (isPlayerContact(who) && !opts.as) {
        return callPlayer(who);
    }

    session = {
        id: uid('call'),
        status: 'dialing',
        direction: 'out',
        contact: contactPayload(who),
        startedAt: Date.now(),
        connectedAt: 0,
        endedAt: 0,
        turns: [],
        busy: false,
        reason: '',
        caller: opts.as?.name ? { key: String(opts.as.key || ''), name: String(opts.as.name) } : null,
    };
    emit();

    let delay = Number(s.callDialDelayMs);
    if (!Number.isFinite(delay) || delay < 0) {
        delay = 900;
    }
    delay = Math.min(4000, delay);
    // With sound effects, it rings at least once before they pick up.
    if (sfxOn()) {
        delay = Math.max(delay, DIAL_RING_MS);
    }

    if (delay > 0) {
        await new Promise((resolve) => setTimeout(resolve, delay));
    }

    if (session.status !== 'dialing') {
        return getCallSession();
    }

    session.status = 'connected';
    session.connectedAt = Date.now();
    session.turns.push({
        id: uid('turn'),
        role: 'system',
        text: `${session.contact.name} picked up`,
        timestamp: Date.now(),
    });
    emit();
    // They answer the phone: the character speaks first.
    void respond('answer');
    return getCallSession();
}

/**
 * Begin an incoming ring from a character (initiative / test).
 * @param {CallContact | import('./store.js').MailContact | null} contact
 * @param {{ ringTimeoutSec?: number, reason?: string }} [opts]
 * @returns {CallSession}
 */
export function beginIncomingCall(contact, opts = {}) {
    const s = getSettings();
    if (s.callEnabled === false) {
        throw new Error('Calls disabled');
    }
    if (isCallActive()) {
        throw new Error('Call already active');
    }
    const who = contact?.key
        ? listCallContacts().find((c) => c.key === contact.key) || contact
        : listCallContacts().find((c) => c.isActive) || listCallContacts()[0];
    if (!who?.name || isPhoneWaveContact(who.key)) {
        throw new Error('No call contact');
    }

    clearRingTimeout();
    stopNotificationSound();
    session = {
        id: uid('call'),
        status: 'ringing',
        direction: 'in',
        contact: contactPayload(who),
        startedAt: Date.now(),
        connectedAt: 0,
        endedAt: 0,
        turns: [],
        busy: false,
        reason: String(opts.reason || s.callInitiativeGuidance || '').trim(),
        caller: null,
    };
    // A dead phone doesn't ring: the call is missed (and you hear about it once it's charged).
    if (phoneDead()) {
        holdArrival('calls');
        return endCall({ silent: true, reason: 'missed' });
    }
    emit();

    // Continuous ring until answer / decline (startRingtoneLoop owns playback)
    startRingtoneLoop(who.key);

    let timeoutSec = Number(opts.ringTimeoutSec ?? s.callInitiativeRingTimeoutSec);
    if (!Number.isFinite(timeoutSec)) {
        timeoutSec = 45;
    }
    if (timeoutSec > 0) {
        ringTimeoutTimer = setTimeout(() => {
            if (session.status === 'ringing') {
                toast('Missed call', 'info', displayName(session.contact?.key, session.contact?.name || 'Call'));
                endCall({ silent: true, reason: 'missed' });
            }
        }, Math.round(timeoutSec * 1000));
    }

    toast(`Incoming call · ${displayName(who.key, who.name)}`, 'info', 'CALL');
    return getCallSession();
}

/**
 * Answer a ringing inbound call.
 * @returns {CallSession}
 */
export function answerIncomingCall() {
    if (session.status !== 'ringing' || !session.contact) {
        return getCallSession();
    }
    clearRingTimeout();
    stopRingtoneLoop();
    session.status = 'connected';
    session.connectedAt = Date.now();
    session.turns.push({
        id: uid('turn'),
        role: 'system',
        text: `Connected with ${session.contact.name}`,
        timestamp: Date.now(),
    });
    emit();
    if (session.remote) {
        void mpSend('pt.call.answer', { id: session.id }, session.remote.peerId);
        return getCallSession();
    }
    // They called you: they speak first and say why.
    void respond('caller');
    return getCallSession();
}

/**
 * Hang up / cancel dialing / decline ring.
 * @param {{ silent?: boolean, reason?: string, fromRemote?: boolean }} [opts] fromRemote = the other player ended it (don't tell them)
 * @returns {CallSession}
 */
export function endCall(opts = {}) {
    clearRingTimeout();
    stopRingtoneLoop();
    if (hangupTimer) {
        clearTimeout(hangupTimer);
        hangupTimer = null;
    }
    if (session.status === 'idle' || session.status === 'ended') {
        session = emptySession();
        emit();
        return getCallSession();
    }
    const name = session.contact?.name || 'call';
    const wasRinging = session.status === 'ringing';
    quietEnd = opts.reason === 'missed';
    if (session.remote && !opts.fromRemote) {
        // Tell the other player: hung up, declined, or (their side) missed.
        void mpSend('pt.call.end', { id: session.id, reason: opts.reason || (wasRinging ? 'declined' : 'hangup') }, session.remote.peerId);
    }
    session.status = 'ended';
    session.endedAt = Date.now();
    session.busy = false;
    session.turns.push({
        id: uid('turn'),
        role: 'system',
        text: wasRinging
            ? (opts.reason === 'missed' ? 'Missed call' : 'Declined')
            : (opts.reason === 'char' ? `${name} hung up` : 'Call ended'),
        timestamp: Date.now(),
    });
    emit();
    if (!opts.silent) {
        if (wasRinging) {
            toast(opts.reason === 'missed' ? 'Missed call' : 'Declined', 'info', displayName(session.contact?.key, name));
        } else {
            const durationMs = (session.connectedAt || session.startedAt)
                ? session.endedAt - (session.connectedAt || session.startedAt)
                : 0;
            const sec = Math.max(0, Math.round(durationMs / 1000));
            const what = opts.reason === 'char' ? 'Hung up' : 'Call ended';
            toast(sec ? `${what} · ${sec}s` : what, 'info', displayName(session.contact?.key, name));
        }
    }
    const ended = getCallSession();
    const backend = backendFor(ended.contact);
    if (backend) {
        // Not a person's call: it keeps its own record (and stays out of your call memories).
        if (!wasRinging && ended.connectedAt) {
            void drainForCall((ended.endedAt - ended.connectedAt) / 60000);
        }
        try {
            backend.ended?.(ended, { reason: String(opts.reason || ''), wasRinging });
        } catch (err) {
            console.warn('[Phone Trigger] call backend end failed', err);
        }
        session = emptySession();
        emit();
        return ended;
    }
    if (!wasRinging && ended.connectedAt && !ended.caller) {
        void drainForCall((ended.endedAt - ended.connectedAt) / 60000);
    }
    if (ended.caller) {
        // Made on their phone, as them: it goes in their call log, not your memory of calls.
        const spoken = ended.turns.filter((t) => t.role === 'user' || t.role === 'char');
        const seconds = ended.connectedAt ? Math.max(0, Math.round((ended.endedAt - ended.connectedAt) / 1000)) : 0;
        void logOwnerCall(ended.caller.key, ended.caller.name, {
            with: ended.contact?.name || 'Unknown',
            seconds,
            lines: spoken.slice(-6).map((t) => `${t.role === 'user' ? `"${ended.caller?.name}"` : ended.contact?.name}: ${t.text}`),
        }).catch((err) => console.warn('[Phone Trigger] logging their call failed', err));
        session = emptySession();
        emit();
        return ended;
    }
    try {
        const key = session.contact?.key || '';
        if (key && !isPhoneWaveContact(key)) {
            if (wasRinging && session.direction === 'in') {
                logStory(opts.reason === 'missed' ? 'call-missed' : 'call-declined', `${opts.reason === 'missed' ? 'Missed' : 'Declined'} a call from ${name}`, key);
            } else if (!wasRinging && session.connectedAt) {
                logStory('call', `${session.direction === 'in' ? 'Call from' : 'Called'} ${name}`, key);
            }
        }
    } catch (err) {
        console.debug('[Phone Trigger] call log failed', err);
    }
    // Persist before wiping in-memory session (fire-and-forget summarize may continue)
    void recordCallMemory(ended).catch((err) => {
        console.warn('[Phone Trigger] recordCallMemory failed', err);
    });
    session = emptySession();
    emit();
    return ended;
}

/**
 * User speaks a line. Returns at once; the character's reply arrives through the change handler.
 * Lines spoken while the character is still talking are answered together afterwards.
 * @param {string} text
 * @returns {boolean} whether the line was said
 */
export function sendCallLine(text) {
    const line = String(text || '').trim();
    if (!line) {
        return false;
    }
    if (session.status !== 'connected' || !session.contact) {
        toast('Not on a call', 'warning');
        return false;
    }
    session.turns.push({
        id: uid('turn'),
        role: 'user',
        text: line,
        timestamp: Date.now(),
    });
    emit();
    if (session.remote) {
        void mpSend('pt.call.line', { id: session.id, text: line.slice(0, 2000) }, session.remote.peerId);
        return true;
    }
    void respond(null);
    return true;
}

/** @param {string} callId */
function onCall(callId) {
    return session.id === callId && session.status === 'connected';
}

/**
 * Give the other end a chance to speak unprompted (an Amadeus copy seeing what you show it,
 * or hearing the scene). It may say nothing. No-op unless the line is open and quiet.
 * @param {string} cue what happened, for its prompt
 * @returns {boolean} whether it was asked
 */
export function promptCallLine(cue) {
    if (session.status !== 'connected' || session.busy || respondingFor || session.remote) {
        return false;
    }
    void respond('nudge', String(cue || ''));
    return true;
}

/**
 * Generate the character's next line(s) until they've answered everything said.
 * @param {'answer' | 'caller' | 'nudge' | null} opener
 * @param {string} [nudge] what prompted a 'nudge'
 * @param {string} [guide] your direction for the first line
 */
async function respond(opener, nudge = '', guide = '') {
    if (session.remote) {
        return; // a person on the other end: no AI
    }
    const callId = session.id;
    if (!onCall(callId) || respondingFor === callId) {
        return; // the running loop picks up new lines
    }
    const seq = genSeq;
    respondingFor = callId;
    session.busy = true;
    emit();
    /** @type {'answer' | 'caller' | 'followup' | 'nudge' | null} */
    let first = opener;
    let followup = nudge;
    try {
        for (let round = 0; round < 4; round++) {
            const userLines = session.turns.filter((t) => t.role === 'user').length;
            const lastUser = [...session.turns].reverse().find((t) => t.role === 'user')?.text || '';
            const prompt = withGuidance(promptFor({
                turns: session.turns,
                contact: session.contact,
                callId: session.id,
                lastUser,
                opener: first,
                reason: first === 'followup' || first === 'nudge' ? followup : session.reason,
                caller: session.caller,
            }), round === 0 ? guide : '');
            let raw = '';
            try {
                raw = await generateFor(prompt, {
                    contact: session.contact,
                    callId: session.id,
                    lastUser,
                    opener: first,
                    reason: first === 'followup' || first === 'nudge' ? followup : session.reason,
                    turns: session.turns,
                    caller: session.caller,
                });
            } catch (err) {
                if (seq !== genSeq) {
                    return; // stopped
                }
                console.error('[Phone Trigger] call reply failed', err);
                if (onCall(callId)) {
                    pushSystem('The line crackles — no reply.');
                    toast(err?.message || 'Call reply failed', 'error');
                }
                return;
            }
            if (!onCall(callId) || seq !== genSeq) {
                return; // hung up or stopped meanwhile; never leak into another call
            }
            const { text, hangUp, expr } = parseCallReply(raw, [session.contact?.name, getPersonaName(), session.caller?.name]);
            if (text) {
                session.turns.push({
                    id: uid('turn'),
                    role: 'char',
                    text,
                    ...(expr ? { expr } : {}),
                    timestamp: Date.now(),
                    opener: first,
                    reason: first === 'followup' || first === 'nudge' ? followup : '',
                });
                emit();
            } else if (!hangUp && first !== 'nudge') {
                pushSystem('…silence on the line.');
            }
            if (hangUp) {
                session.busy = false;
                emit();
                hangupTimer = setTimeout(() => {
                    hangupTimer = null;
                    if (onCall(callId)) {
                        endCall({ reason: 'char' });
                    }
                }, 1400);
                return;
            }
            // Answer anything said while this line was being generated.
            const late = session.turns.filter((t) => t.role === 'user').slice(userLines);
            if (!late.length) {
                return;
            }
            first = 'followup';
            followup = late.map((t) => t.text).join('\n');
        }
    } finally {
        if (seq === genSeq) {
            if (respondingFor === callId) {
                respondingFor = '';
            }
            if (session.id === callId && session.busy) {
                session.busy = false;
                emit();
            }
        }
    }
}

/**
 * Stop the line being written: it never arrives (the request may run on; its answer is dropped).
 * @returns {boolean} something was stopped
 */
export function stopCallLine() {
    if (!session.busy && !respondingFor) {
        return false;
    }
    genSeq++;
    respondingFor = '';
    session.busy = false;
    emit();
    return true;
}

/**
 * Take a line out of the call (it was never said). Not while a line is being written.
 * @param {string} turnId
 */
export function deleteCallTurn(turnId) {
    if (session.status !== 'connected' || session.busy || respondingFor || session.remote) {
        return false;
    }
    const at = session.turns.findIndex((t) => t.id === turnId);
    if (at < 0) {
        return false;
    }
    session.turns.splice(at, 1);
    emit();
    return true;
}

/**
 * Steer the other end's next line: rewrite its latest line that way (rewrite), or have it say
 * its next line now.
 * @param {string} guide
 * @param {{ rewrite?: boolean }} [opts]
 */
export async function guideCallLine(guide, opts = {}) {
    if (session.status !== 'connected' || session.busy || respondingFor || session.remote) {
        return false;
    }
    if (opts.rewrite) {
        return regenerateCallLine(guide);
    }
    const spoken = session.turns.filter((t) => t.role === 'user' || t.role === 'char');
    const last = spoken[spoken.length - 1];
    void respond(last?.role === 'user' ? null : 'nudge', last?.role === 'user' ? '' : 'You go on: say your next line.', guide);
    return true;
}

/**
 * The character's latest line, when it can be swiped: the call is live, nobody is talking,
 * and nothing has been said since.
 * @returns {CallTurn | null}
 */
export function swipeableCallTurn() {
    if (session.status !== 'connected' || session.busy || respondingFor) {
        return null;
    }
    if (/** @type {any} */ (session).remote) {
        return null; // another player is on the line (Multiplayer)
    }
    const spoken = session.turns.filter((t) => t.role === 'user' || t.role === 'char');
    const last = spoken[spoken.length - 1];
    return last && last.role === 'char' ? last : null;
}

/**
 * Write the character's latest line again and show it (older versions stay, swipe back).
 * @param {string} [guide] your direction for it
 * @returns {Promise<boolean>}
 */
export async function regenerateCallLine(guide = '') {
    const turn = swipeableCallTurn();
    if (!turn) {
        return false;
    }
    const seq = genSeq;
    const callId = session.id;
    const at = session.turns.indexOf(turn);
    const before = session.turns.slice(0, at);
    const opener = /** @type {any} */ (turn.opener ?? null);
    const reason = turn.reason || (opener === 'followup' ? '' : session.reason);
    const lastUser = [...before].reverse().find((t) => t.role === 'user')?.text || '';
    respondingFor = callId;
    session.busy = true;
    emit();
    try {
        const opts = {
            turns: before,
            contact: session.contact,
            callId,
            lastUser,
            opener,
            reason,
            caller: session.caller,
        };
        const raw = await generateFor(withGuidance(promptFor(opts), guide), opts);
        if (!onCall(callId) || seq !== genSeq) {
            return false;
        }
        const { text, expr } = parseCallReply(raw, [session.contact?.name, getPersonaName(), session.caller?.name]);
        if (!text) {
            toast('…silence on the line. Try again.', 'warning');
            return false;
        }
        if (!Array.isArray(turn.swipes) || !turn.swipes.length) {
            turn.swipes = [turn.text];
        }
        turn.swipes.push(text);
        turn.swipeIndex = turn.swipes.length - 1;
        turn.text = text;
        if (expr) {
            turn.expr = expr;
        }
        return true;
    } catch (err) {
        if (seq !== genSeq) {
            return false;
        }
        console.error('[Phone Trigger] call line regenerate failed', err);
        toast(err?.message || 'Could not get another line', 'error');
        return false;
    } finally {
        // (Stopped: Stop already freed the line.)
        if (seq === genSeq && respondingFor === callId) {
            respondingFor = '';
        }
        if (session.id === callId && seq === genSeq) {
            session.busy = false;
            emit();
            // Anything you said meanwhile still gets an answer.
            const idx = session.turns.indexOf(turn);
            if (idx >= 0 && session.turns.slice(idx + 1).some((t) => t.role === 'user')) {
                void respond(null);
            }
        }
    }
}

/**
 * Swipe the character's latest line: -1 = previous version, +1 = next (a new one past the end).
 * @param {1 | -1} dir
 */
export async function swipeCallLine(dir) {
    const turn = swipeableCallTurn();
    if (!turn) {
        return false;
    }
    const count = Array.isArray(turn.swipes) ? turn.swipes.length : 1;
    const next = (turn.swipeIndex ?? 0) + dir;
    if (next < 0) {
        return false;
    }
    if (next >= count) {
        return regenerateCallLine();
    }
    turn.swipeIndex = next;
    turn.text = turn.swipes?.[next] ?? turn.text;
    emit();
    return true;
}

/** @param {string} text */
// —— Calls between players (Multiplayer) ——

/**
 * Ring another player in the room. Their phone rings; the call connects when they answer.
 * @param {any} who a player contact
 * @returns {Promise<CallSession>}
 */
async function callPlayer(who) {
    const peerId = peerIdFor(who.key);
    if (!peerId) {
        toast(`${who.name} isn't in the room`, 'warning', 'CALL');
        throw new Error('Player not connected');
    }
    session = {
        ...emptySession(),
        id: uid('call'),
        status: 'dialing',
        direction: 'out',
        contact: contactPayload(who),
        startedAt: Date.now(),
        remote: { peerId },
    };
    emit();
    const sent = await mpSend('pt.call.ring', { id: session.id }, peerId);
    if (!sent) {
        toast(`Couldn't reach ${who.name}`, 'error', 'CALL');
        endCall({ silent: true, fromRemote: true });
        return getCallSession();
    }
    const callId = session.id;
    // Nobody picks up: give up after a while (they get a missed call).
    ringTimeoutTimer = setTimeout(() => {
        if (session.id === callId && session.status === 'dialing') {
            toast('No answer', 'info', displayName(who.key, who.name));
            endCall({ silent: true, reason: 'missed' });
        }
    }, 50000);
    return getCallSession();
}

/** @param {string} id @param {string} from */
function isRemoteCall(id, from) {
    return Boolean(session.remote && session.id === id && session.remote.peerId === from);
}

mpOn('pt.call.ring', (data, msg) => {
    const id = String(data.id || '');
    if (!id) {
        return;
    }
    const contact = contactForPeer(msg.from, msg.name);
    if (getSettings().callEnabled === false) {
        void mpSend('pt.call.end', { id, reason: 'unavailable' }, msg.from);
        return;
    }
    if (isCallActive()) {
        void mpSend('pt.call.end', { id, reason: 'busy' }, msg.from);
        return;
    }
    // A dead phone doesn't ring: the caller hears it's unavailable, you hear once it's charged.
    if (phoneDead()) {
        holdArrival('calls');
        void mpSend('pt.call.end', { id, reason: 'unavailable' }, msg.from);
        return;
    }
    try {
        beginIncomingCall(contact, { ringTimeoutSec: 45, reason: '' });
    } catch {
        void mpSend('pt.call.end', { id, reason: 'unavailable' }, msg.from);
        return;
    }
    // Same id on both phones, so every later message finds this call.
    session.id = id;
    session.remote = { peerId: msg.from };
    emit();
});

mpOn('pt.call.answer', (data, msg) => {
    if (!isRemoteCall(String(data.id || ''), msg.from) || session.status !== 'dialing') {
        return;
    }
    clearRingTimeout();
    session.status = 'connected';
    session.connectedAt = Date.now();
    session.turns.push({ id: uid('turn'), role: 'system', text: `${session.contact?.name || 'They'} picked up`, timestamp: Date.now() });
    emit();
});

mpOn('pt.call.line', (data, msg) => {
    const text = String(data.text || '').trim().slice(0, 2000);
    if (!text || !isRemoteCall(String(data.id || ''), msg.from) || session.status !== 'connected') {
        return;
    }
    session.turns.push({ id: uid('turn'), role: 'char', text, timestamp: Date.now() });
    emit();
});

mpOn('pt.call.end', (data, msg) => {
    if (!isRemoteCall(String(data.id || ''), msg.from)) {
        return;
    }
    const reason = String(data.reason || '');
    const name = session.contact?.name || 'Call';
    if (session.status === 'dialing') {
        // They declined, are busy, or can't take calls.
        const label = reason === 'busy' ? 'Busy' : reason === 'unavailable' ? 'Unavailable' : reason === 'missed' ? 'No answer' : 'Declined';
        toast(label, 'info', displayName(session.contact?.key, name));
        endCall({ silent: true, fromRemote: true });
        return;
    }
    if (session.status === 'ringing') {
        // The caller gave up before you answered.
        toast('Missed call', 'info', displayName(session.contact?.key, name));
        endCall({ silent: true, reason: 'missed', fromRemote: true });
        return;
    }
    endCall({ reason: 'char', fromRemote: true });
});

function pushSystem(text) {
    session.turns.push({ id: uid('turn'), role: 'system', text, timestamp: Date.now() });
    emit();
}

/**
 * Spoken text, whether the character hangs up, and the face they make while saying it
 * ([expr: annoyed], for callers with expression sprites).
 * @param {string} raw
 */
export function parseCallReply(raw, names = []) {
    const exprRe = /\[\s*(?:expr|expression|face)\s*[:=]\s*([\w -]{1,24}?)\s*\]/i;
    const expr = (String(raw || '').match(exprRe)?.[1] || '').trim().toLowerCase();
    const s = String(raw || '').replace(new RegExp(exprRe.source, 'gi'), ' ');
    const hangUp = /\[\s*(hangs?\s*up|hung\s*up|end(s)?\s*(the\s*)?call|click)\s*\]/i.test(s);
    const text = cleanCallReply(s.replace(/\[\s*(hangs?\s*up|hung\s*up|end(s)?\s*(the\s*)?call|click)\s*\]/gi, ' '), names);
    return { text, hangUp, expr };
}

/**
 * Strip common LLM wrappers from a spoken line.
 * @param {string} raw
 * @param {Array<string | undefined>} [names] speaker labels to drop ("Kurisu: …")
 */
export function cleanCallReply(raw, names = []) {
    let text = String(raw || '').trim();
    if (!text) {
        return '';
    }
    text = text.replace(/^\s*SUBJECT:\s*.+$/im, '').replace(/^\s*BODY:\s*/im, '').trim();
    // Stage directions: *sighs*, (pause), [static]
    text = text
        .replace(/\*[^*\n]{1,120}\*/g, ' ')
        .replace(/^\s*\([^)\n]{1,80}\)\s*/g, '')
        .replace(/\[[^\]\n]{1,40}\]/g, ' ')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
    if (
        (text.startsWith('"') && text.endsWith('"'))
        || (text.startsWith('“') && text.endsWith('”'))
    ) {
        text = text.slice(1, -1).trim();
    }
    for (const n of names) {
        const name = String(n || '').trim();
        if (name) {
            text = text.replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*`, 'i'), '').trim();
        }
    }
    if (
        (text.startsWith('"') && text.endsWith('"'))
        || (text.startsWith('“') && text.endsWith('”'))
    ) {
        text = text.slice(1, -1).trim();
    }
    return text.slice(0, 1200);
}

export function getPersonaLabel() {
    return getPersonaName();
}
