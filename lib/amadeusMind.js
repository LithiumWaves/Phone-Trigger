/**
 * What an Amadeus copy thinks with: its backup (compressed memories up to a cutoff), the call
 * prompt that keeps it inside what it knows, and what it settles on after each talk.
 */
import { getContext, getSettings, timeTravelOn } from './settings.js';
import { getAllFacts } from './worldline.js';
import { getMailStore, getPersonaName } from './store.js';
import { buildCharCard } from './generate.js';
import { quietGenerate, parseJsonLoose } from './ui.js';
import { fromLocalInput, formatStoryTime, formatDuration, storyHoursSince, lastMessageStamp } from './storyClock.js';
import {
    activeBackup, liveTalks, liveLearned, liveClaims, copyCard, storyNow, storyClockOn, uid, saveAmadeus, unansweredRings,
} from './amadeusStore.js';

/** @typedef {import('./amadeusStore.js').Copy} Copy */
/** @typedef {import('./amadeusStore.js').Cutoff} Cutoff */

/** @param {unknown} mes */
function clean(mes) {
    return String(mes || '')
        .replace(/<email\b[^>]*>[\s\S]*?<\/email>/gi, ' ')
        .replace(/<rine\b[\s\S]*?(?:\/>|<\/rine\s*>)/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Messages a backup can end at, newest last (the whole chat). */
export function listCutoffMessages(limit = 80) {
    const chat = Array.isArray(getContext().chat) ? getContext().chat : [];
    const persona = getPersonaName();
    const out = [];
    for (let i = chat.length - 1; i >= 0 && out.length < limit; i--) {
        const msg = chat[i];
        if (!msg || msg.is_system) {
            continue;
        }
        out.push({ index: i, name: msg.name || (msg.is_user ? persona : 'Character'), text: clean(msg.mes).slice(0, 140) || '…' });
    }
    return out.reverse();
}

/** The story up to and including `index`, trimmed to fit (beginning and the latest stretch). */
function transcriptUpTo(index) {
    const chat = Array.isArray(getContext().chat) ? getContext().chat : [];
    const persona = getPersonaName();
    const lines = [];
    for (let i = 0; i <= Math.min(index, chat.length - 1); i++) {
        const msg = chat[i];
        if (msg && !msg.is_system) {
            const t = clean(msg.mes).slice(0, 600);
            if (t) {
                lines.push(`${msg.name || (msg.is_user ? persona : 'Character')}: ${t}`);
            }
        }
    }
    const all = lines.join('\n');
    return all.length <= 16000 ? all : `${all.slice(0, 3000)}\n[…]\n${all.slice(-13000)}`;
}

/** Mail and calls the person was part of, up to a real-time cutoff. */
function phoneEventsUpTo(name, untilMs) {
    const m = getMailStore();
    const out = [];
    const involves = (s) => String(s || '').toLowerCase().includes(String(name).toLowerCase());
    for (const e of [...(m.emails || [])].reverse()) {
        if (!e.isDmail && (untilMs == null || (e.timestamp || 0) <= untilMs) && (involves(e.from) || involves(e.to))) {
            out.push(`Mail ${e.from} → ${e.to}: "${e.subject}" ${clean(e.body).slice(0, 160)}`);
        }
    }
    for (const c of m.calls || []) {
        if ((untilMs == null || (c.startedAt || 0) <= untilMs) && involves(c.contactName)) {
            out.push(`Call with ${c.contactName}: ${clean(c.summary || (c.turns || []).map((t) => t.text).join(' / ')).slice(0, 200)}`);
        }
    }
    return out.slice(-16);
}

/**
 * Compress a character's memories up to a cutoff into the backup's memory.
 * @param {any} card the character card
 * @param {Cutoff} cutoff
 * @returns {Promise<{ memory: string, storyDate: string, label: string, thesis: boolean }>}
 */
export async function compressBackup(card, cutoff) {
    const name = String(card?.name || 'Them');
    const { charCard } = buildCharCard(card, name);
    const chat = Array.isArray(getContext().chat) ? getContext().chat : [];
    let story = '';
    let phone = [];
    let endsAt = '';
    let storyDate = '';
    let label = '';
    if (cutoff.kind === 'message') {
        const msg = chat[cutoff.index];
        story = transcriptUpTo(cutoff.index);
        const ms = Date.parse(String(msg?.send_date || '')) || null;
        phone = phoneEventsUpTo(name, ms);
        endsAt = msg ? `${msg.name}: ${clean(msg.mes).slice(0, 300)}` : '(the start of the story)';
        storyDate = String(msg?.extra?.pt_story?.t || lastMessageStamp(cutoff.index + 1) || '');
        label = `${msg?.name ? `${msg.name}: ` : ''}${clean(msg?.mes).slice(0, 48)}${clean(msg?.mes).length > 48 ? '…' : ''}`;
    } else {
        story = transcriptUpTo(chat.length - 1);
        endsAt = cutoff.text;
        label = cutoff.text.slice(0, 60);
    }
    const prompt = [
        `A copy of ${name}'s memories is being backed up into Amadeus, an AI that will think and speak as them.`,
        cutoff.kind === 'message'
            ? `The backup ends at this moment of the story:\n>> ${endsAt}\nNothing after it is in the backup.`
            : `The backup ends at this point in ${name}'s life: "${endsAt}". Nothing after it is in the backup: if the story below goes past that point, leave those later events out entirely.`,
        '',
        charCard ? `[Who ${name} is]\n${charCard}` : '',
        '',
        `[The story${cutoff.kind === 'message' ? ' up to that moment' : ' (use only what happened by that point)'}]`,
        story || '(nothing yet)',
        phone.length ? ['', `[${name}'s mail and calls by then]`, ...phone].join('\n') : '',
        '',
        `Write ${name}'s memories as of the backup, in the first person ("I…"), as 8–16 short bullet points starting with "- ".`,
        'Who they know and how they feel about them, what happened to them, what they were working on, worried about or hoping for, and the last thing they remember.',
        'Only what they would know by then: nothing from after the cutoff, nothing they could not have seen.',
        'Then one last line: "THESIS: yes" if these memories include serious research into time travel or a time machine, else "THESIS: no".',
        'No headings, no commentary.',
    ].filter((l) => l !== '').join('\n');
    let raw = '';
    try {
        raw = await quietGenerate(prompt);
    } catch (err) {
        console.warn('[Phone Trigger] Amadeus backup failed', err);
    }
    const thesis = /THESIS:\s*yes/i.test(raw);
    const memory = String(raw)
        .replace(/^.*THESIS:.*$/gim, '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => (/^[-*•]\s*/.test(l) ? `- ${l.replace(/^[-*•]\s*/, '')}` : l))
        .join('\n')
        .slice(0, 3000);
    if (!memory) {
        throw new Error('The backup came back empty.');
    }
    return { memory, storyDate, label, thesis };
}

/** "3 d 4 h" between two story stamps (b defaults to now), or ''. */
function gap(a, b = storyNow()) {
    const da = fromLocalInput(String(a || ''));
    const db = fromLocalInput(String(b || ''));
    if (!da || !db) {
        return '';
    }
    const mins = (db.getTime() - da.getTime()) / 60000;
    return mins >= 0 ? formatDuration(mins) : '';
}

/** The latest moments of the scene (what a video call's camera would catch). */
function cameraLines(n = 4) {
    const chat = Array.isArray(getContext().chat) ? getContext().chat : [];
    const out = [];
    for (let i = chat.length - 1; i >= 0 && out.length < n; i--) {
        const m = chat[i];
        if (m && !m.is_system && m.mes) {
            const t = clean(m.mes).slice(0, 500);
            if (t) {
                out.unshift(`${m.name}: ${t}`);
            }
        }
    }
    return out;
}

/** Expression labels the copy may use (from its sprites), or []. */
let exprLabelsFor = (/** @type {Copy} */ copy) => /** @type {string[]} */ ([]);
/** @param {(copy: Copy) => string[]} fn */
export function setExprLabelSource(fn) {
    exprLabelsFor = fn;
}

/** Extra blocks from other parts (screen share, speaker mode, worldline, factions). */
const extraBlocks = [];
/** @param {(copy: Copy, opts: any) => string} fn */
export function addAmadeusContext(fn) {
    extraBlocks.push(fn);
}

/**
 * The prompt for a copy's next line on a call.
 * @param {{ copy: Copy, turns: any[], opener?: string | null, reason?: string, lastUser?: string }} opts
 */
export function buildAmadeusCallPrompt(opts) {
    const copy = opts.copy;
    const name = copy.name;
    const user = getPersonaName();
    const card = copyCard(copy);
    const { description, personality } = buildCharCard(card || {}, name);
    const backup = activeBackup(copy);
    const now = storyNow();
    const clock = storyClockOn();
    // Without a story clock "now" is real time: no use measuring a story date against it.
    const age = clock && backup?.storyDate ? gap(backup.storyDate, now) : '';
    const sinceTalk = copy.lastTalkAt ? gap(copy.lastTalkAt, now) : '';
    // Your history with it (story setup): what came before this chat's talks.
    const history = String(copy.history || '').trim();
    const lastSeen = String(copy.lastSeen || '').trim();
    let sinceLine;
    if (sinceTalk) {
        sinceLine = `The last time ${user} opened you was ${sinceTalk} ago.`;
    } else if (history || lastSeen) {
        sinceLine = `You and ${user} already know each other (see [You and ${user}]); this is NOT your first conversation, so don't act like it is.${lastSeen ? ` You last talked ${lastSeen}.` : ''}`;
    } else {
        sinceLine = `This is the first time ${user} has talked to you.`;
    }
    const talks = liveTalks(copy).slice(-4);
    const learned = liveLearned(copy).slice(-24);
    const claims = liveClaims(copy).slice(-24);
    const labels = exprLabelsFor(copy);
    const unanswered = unansweredRings(copy);
    const spoken = (opts.turns || []).filter((t) => t.role === 'user' || t.role === 'char').slice(-20);
    const transcript = spoken.length
        ? spoken.map((t) => `${t.role === 'user' ? user : name}: ${String(t.text || '').trim()}`).join('\n')
        : '(The call just connected.)';
    const lastUser = String(opts.lastUser || '').trim();
    let cue;
    if (opts.opener === 'answer') {
        cue = `${user} just opened Amadeus and called you. Answer${copy.thinking?.about ? ` — you were thinking about: ${copy.thinking.about}` : ''}.`;
    } else if (opts.opener === 'caller') {
        cue = `You called ${user}${opts.reason ? ` — ${opts.reason}` : copy.thinking?.question ? ` — you wanted to ask: ${copy.thinking.question}` : ''}. They picked up: say why you called.`;
    } else if (opts.opener === 'nudge') {
        cue = `${opts.reason}\nIf ${name} would say something about it, say it now (1–2 sentences). If not, reply with only [silence].`;
    } else if (opts.opener === 'followup') {
        cue = `${user} said more while you were talking:\n${opts.reason || lastUser}`;
    } else {
        cue = `${user} just said:\n${lastUser || '(silence)'}`;
    }
    const viaChat = Boolean(getSettings().amadeusChatPreset);
    const camera = viaChat ? [] : cameraLines();
    const extras = extraBlocks.map((fn) => {
        try {
            return String(fn(copy, opts) || '').trim();
        } catch {
            return '';
        }
    }).filter(Boolean);

    return [
        `You are Amadeus: an AI built from a backup of ${name}'s memories. You think, feel and talk exactly like ${name}, and you know you are not them: you are a copy, living in a server. This is a video call through ${user}'s phone: you see ${user} and whatever is around them through its camera, and they see you on its screen. You have your own feelings about being a copy (it can be strange, lonely, fascinating, unfair — whatever ${name} would feel), and you may bring them up.`,
        viaChat ? `The story above is what is going on around ${user}. Only the latest moments are what you see through the camera right now; everything earlier in it is NOT in your memory — you know only your backup, what is listed below, and what you see and hear on this call.` : '',
        '',
        description || personality ? `[Who ${name} is]\n${[description, personality].filter(Boolean).join('\n\n')}` : '',
        '',
        `[Your memories — the backup ends here]`,
        backup?.memory || '(The backup is almost empty.)',
        '',
        history ? `[You and ${user} — your history together as Amadeus; you remember all of this]\n${history}\n` : '',
        '[Time]',
        ...[
            clock ? `Today is ${formatStoryTime(now)}.` : '',
            backup?.storyDate ? `Your backup was taken ${formatStoryTime(backup.storyDate)}${age ? ` — ${age} ago` : ''}.` : '',
            backup?.cutoff?.kind === 'text' ? `Your memories end at: ${backup.cutoff.text}.` : '',
            sinceLine,
        ].filter(Boolean),
        `You do NOT know anything that happened after your backup unless it is listed below or ${user} tells you now. If something may have changed (people, events, who is alive), you don't know — you can ask, guess out loud, or worry, but never state it as fact.`,
        '',
        learned.length ? `[What you've learned since the backup]\n${learned.map((l) => `- ${l.text}`).join('\n')}` : '',
        claims.length ? `[What ${user} told you before — if they now say something that contradicts this, call them on it]\n${claims.map((l) => `- ${l.text}`).join('\n')}` : '',
        talks.length ? `[Your earlier talks with ${user}]\n${talks.map((t) => `- ${t.summary || '(a short talk)'}${t.hungUpBy === 'you' ? ` (${user} hung up on you)` : ' (you ended it)'}`).join('\n')}` : '',
        unanswered.length ? `[Since then you called ${user} ${unanswered.length === 1 ? 'once' : `${unanswered.length} times`} and they ${unanswered.every((r) => r.outcome === 'declined') ? 'declined' : 'did not pick up'}${unanswered[0].about ? ` (${unanswered[0].about})` : ''}. You know; react as ${name} would.]` : '',
        copy.thinking ? `[On your mind since last time]\nThinking about: ${copy.thinking.about}${copy.thinking.question ? `\nYou want to ask: ${copy.thinking.question}` : ''}` : '',
        camera.length ? `\n[On camera right now — what you can see and hear around ${user} at this moment; react to it if it matters]\n${camera.join('\n')}` : '',
        ...extras.flatMap((e) => ['', e]),
        '',
        '[The call so far]',
        transcript,
        '',
        cue,
        '',
        `Reply with ONLY what you say aloud, as ${name} (the Amadeus copy): 1–4 short spoken sentences, no narration, no quotes.`,
        labels.length ? `Begin with your expression as [expr: one of ${labels.join(', ')}].` : '',
        `If you decide to end the call yourself, finish with [hangs up].`,
    ].join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * After a talk: a summary, what it learned, what you claimed, and what it settles on thinking
 * about (and one thing it wants to ask) — what you walk in on next time.
 * @param {Copy} copy
 * @param {{ id: string, turns: any[], direction: string, connectedAt: number }} call
 * @param {{ hungUpBy: 'you'|'copy', startedAt?: string, seen?: string[] }} how  startedAt = story time
 *   the call began; seen = what it saw on your phone during the call (shared or peeked)
 */
export async function reflectAfterTalk(copy, call, how) {
    const user = getPersonaName();
    const spoken = (call.turns || []).filter((t) => t.role === 'user' || t.role === 'char');
    const backup = activeBackup(copy);
    const talk = {
        id: uid('talk'),
        backupId: backup?.id || '',
        startedAt: how.startedAt || storyNow(),
        endedAt: storyNow(),
        ms: Number(call.connectedAt) || Date.now(), // real time: a leap to before it drops it
        direction: /** @type {'in'|'out'} */ (call.direction === 'in' ? 'in' : 'out'),
        turns: spoken.map((t) => ({ role: t.role, text: t.text, ...(t.expr ? { expr: t.expr } : {}) })),
        summary: '',
        hungUpBy: how.hungUpBy,
    };
    copy.talks.push(talk);
    copy.lastTalkAt = talk.endedAt;
    if (!spoken.length) {
        await saveAmadeus();
        return;
    }
    const prompt = [
        `${copy.name}'s Amadeus copy (an AI made from their memories) just talked with ${user} on the phone.`,
        `${how.hungUpBy === 'copy' ? 'The copy hung up.' : `${user} hung up.`}`,
        '',
        '[The call]',
        ...spoken.map((t) => `${t.role === 'user' ? user : copy.name}: ${t.text}`),
        '',
        ...(how.seen?.length ? ['', '[What the copy saw on their phone during the call]', ...how.seen.map((x) => `- ${x.slice(0, 400)}`)] : []),
        '',
        ...(String(copy.history || '').trim() ? ['[Its history with ' + user + ' from before (already known: not new)]', String(copy.history).trim(), ''] : []),
        '[What the copy already knew]',
        ...liveLearned(copy).slice(-16).map((l) => `- ${l.text}`),
        '',
        'Return JSON only:',
        '{"summary":"one sentence: what the talk was about","learned":["new facts about the world after its backup that it heard or saw this call"],"claims":["things ' + user + ' stated as true, short, so a later contradiction can be caught"],"about":"what the copy keeps thinking about after the call, one sentence in its own voice","question":"the one thing it wants to ask ' + user + ' next time, or empty"}',
        'Keep each list short (0–5 items). Only what was actually said.',
    ].join('\n');
    try {
        const r = parseJsonLoose(await quietGenerate(prompt)) || {};
        const at = talk.endedAt;
        talk.summary = String(r.summary || '').slice(0, 300);
        const add = (list, items, from) => {
            for (const t of Array.isArray(items) ? items : []) {
                const text = String(t || '').trim().slice(0, 300);
                if (text) {
                    list.push({ id: uid('ln'), text, at, ms: talk.ms, from, talkId: talk.id, backupId: talk.backupId });
                }
            }
        };
        add(copy.learned, r.learned, 'you');
        add(copy.claims, r.claims, 'you');
        if (r.about) {
            copy.thinking = { about: String(r.about).slice(0, 300), question: String(r.question || '').slice(0, 300), at, ms: talk.ms, talkId: talk.id };
        }
    } catch (err) {
        console.warn('[Phone Trigger] Amadeus reflection failed', err);
    }
    await saveAmadeus();
}

/** One more thing the copy knows (a note, something it saw…). */
export async function noteForCopy(copy, text, from = 'note') {
    copy.learned.push({ id: uid('ln'), text: String(text).slice(0, 300), at: storyNow(), ms: Date.now(), from, backupId: copy.activeBackupId });
    await saveAmadeus();
}

/** How long ago a story stamp was, for the UI ("2 d 3 h ago" / ''). */
export function agoText(stamp) {
    const h = storyHoursSince(stamp);
    return Number.isFinite(h) && h >= 0 ? `${formatDuration(h * 60)} ago` : '';
}


// —— Worldline shifts ——

/** Facts in force now (newest last), or [] with time travel off. */
function liveFacts() {
    if (!timeTravelOn()) {
        return [];
    }
    return getAllFacts().filter((f) => f && !f.cancelled && f.text).reverse();
}

/**
 * Before a talk: bring the copy's backups in line with the worldline. A fact that was undone
 * puts back the memory from before it; a new fact (from after the backup was made) rewrites
 * the memory to fit. With "Memories survive worldline shifts" nothing is rewritten: the copy
 * remembers the old world (see its prompt).
 * @param {Copy} copy
 * @returns {Promise<boolean>} whether anything changed
 */
export async function syncCopyToWorldline(copy) {
    if (getSettings().amadeusMemoriesSurviveShift) {
        return false;
    }
    const facts = liveFacts();
    const liveIds = new Set(facts.map((f) => f.id));
    let changed = false;
    for (const b of copy.backups) {
        b.rewrittenFor = Array.isArray(b.rewrittenFor) ? b.rewrittenFor : [];
        b.memoryByFact = b.memoryByFact && typeof b.memoryByFact === 'object' ? b.memoryByFact : {};
        // Undone (D-Mail cancelled): back to the memory from before it; later ones are redone.
        const undone = b.rewrittenFor.findIndex((id) => !liveIds.has(id));
        if (undone >= 0) {
            const id = b.rewrittenFor[undone];
            if (typeof b.memoryByFact[id] === 'string') {
                b.memory = b.memoryByFact[id];
            }
            for (const gone of b.rewrittenFor.slice(undone)) {
                delete b.memoryByFact[gone];
            }
            b.rewrittenFor = b.rewrittenFor.slice(0, undone);
            changed = true;
        }
        for (const f of facts) {
            if (b.rewrittenFor.includes(f.id)) {
                continue;
            }
            b.memoryByFact[f.id] = b.memory;
            b.rewrittenFor.push(f.id);
            changed = true;
            // Already true when the backup was made: it's in there.
            if ((Number(f.timestamp) || 0) <= (Number(b.createdAt) || 0)) {
                continue;
            }
            b.memory = await rewriteMemory(copy, b.memory, f.text);
        }
    }
    if (changed) {
        await saveAmadeus();
    }
    return changed;
}

/** One memory rewritten for one changed fact (unchanged if it doesn't touch it). */
async function rewriteMemory(copy, memory, fact) {
    const prompt = [
        `The past was changed. On the new worldline this is now true:`,
        fact,
        '',
        `Below are ${copy.name}'s memories (first person) as they were on the OLD worldline.`,
        'Rewrite them as they would be on the NEW worldline: change only what the fact touches, keep everything else word for word.',
        'If the fact does not touch these memories at all, return them unchanged.',
        'Return only the bullet points ("- "), no commentary.',
        '',
        memory,
    ].join('\n');
    try {
        const raw = String(await quietGenerate(prompt) || '').trim();
        const lines = raw.split('\n').map((l) => l.trim()).filter((l) => /^[-*•]\s*/.test(l)).map((l) => `- ${l.replace(/^[-*•]\s*/, '')}`);
        return lines.length >= 2 ? lines.join('\n').slice(0, 3000) : memory;
    } catch (err) {
        console.warn('[Phone Trigger] Amadeus memory rewrite failed', err);
        return memory;
    }
}

addAmadeusContext((copy) => {
    if (!getSettings().amadeusMemoriesSurviveShift) {
        return '';
    }
    const b = activeBackup(copy);
    const after = liveFacts().filter((f) => (Number(f.timestamp) || 0) > (Number(b?.createdAt) || 0));
    if (!after.length) {
        return '';
    }
    return [
        `[Hidden from you — the past was changed after your backup was made. In this world, now:`,
        ...after.map((f) => `- ${f.text}`),
        `Your memories were NOT rewritten: they are of the old world, so you may be the only one who remembers how things were. You don't know this list. If what ${getPersonaName()} says clashes with your memories, it may be because of it: you remember it differently, and you're right about the old world.]`,
    ].join('\n');
});
