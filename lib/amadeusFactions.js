/**
 * Who wants Amadeus (optional, off by default): DURPA, STRATFOC and the US and Russian
 * governments, as in the game. Their interest grows when you use a copy, when people find
 * out about it (speaker, telling them), and above all when a copy holds time machine
 * research. It shows in the narrator's prompt in stages, like SERN's; at the top one the
 * leading faction takes Amadeus over: the app locks, and the copies' calls become theirs,
 * used to trace you. If the thesis is why they want it, answering or ignoring those calls can
 * move the worldline.
 *
 * Also the tragedy: with Amadeus on, a convergence point the world heads for because the
 * copy exists (World War III over the thesis, if Kurisu's memories are in there).
 */
import { getSettings, timeTravelOn, amadeusOn, toast } from './settings.js';
import { getPersonaName } from './store.js';
import { setPrompt, quietGenerate, parseJsonLoose, recentChatLines } from './ui.js';
import { logStory, formatStoryTime } from './storyClock.js';
import { addConvergence, addManualShift, addManualFact } from './worldline.js';
import { getDivergence } from './dmail.js';
import { amadeusData, listCopies, saveAmadeus, storyNow, activeBackup, uid } from './amadeusStore.js';

export const FACTIONS_PROMPT_KEY = 'phone_trigger_amadeus_factions';

/** @typedef {'durpa'|'stratfoc'|'usa'|'russia'} FactionId */
export const FACTIONS = {
    durpa: { name: 'DURPA', what: 'the US defense research agency', color: '#2c4a7a' },
    stratfoc: { name: 'STRATFOC', what: 'a private intelligence firm', color: '#4a4a4a' },
    usa: { name: 'the US government', what: 'Washington', color: '#3a5a8c' },
    russia: { name: 'the Russian government', what: 'Moscow', color: '#7a2c2c' },
};

/** How much each kind of exposure draws each faction. */
const WEIGHTS = {
    use: { durpa: 1, stratfoc: 0.7, usa: 0.5, russia: 0.5 },
    speaker: { durpa: 0.8, stratfoc: 1, usa: 0.7, russia: 0.7 },
    tell: { durpa: 0.8, stratfoc: 1, usa: 0.7, russia: 0.7 },
    thesis: { durpa: 1, stratfoc: 0.8, usa: 1, russia: 1.2 },
    trace: { durpa: 0.5, stratfoc: 0.5, usa: 0.5, russia: 0.5 },
};
const AMOUNTS = { use: 1, speaker: 3, tell: 4, thesis: 6, trace: 1 };
/** Interest at which a faction notices, investigates, moves, and takes Amadeus. */
const STAGES = [4, 9, 15];
const TAKEOVER = 22;

export function factionsOn() {
    const s = getSettings();
    return amadeusOn() && s.amadeusFactions === true;
}

/** @returns {{ events: Array<{ at: string, kind: string, amount: number, copyId: string }>, holder: { faction: FactionId, at: string, traced: number } | null, tragedy?: string }} */
function state() {
    const f = amadeusData().factions;
    if (!Array.isArray(f.events)) {
        f.events = [];
    }
    if (f.holder === undefined) {
        f.holder = null;
    }
    return f;
}

/** Each faction's interest. */
export function interest() {
    /** @type {Record<FactionId, number>} */
    const out = { durpa: 0, stratfoc: 0, usa: 0, russia: 0 };
    for (const e of state().events) {
        const w = WEIGHTS[e.kind] || WEIGHTS.use;
        for (const id of Object.keys(out)) {
            out[id] += e.amount * w[id];
        }
    }
    return out;
}

function leader() {
    const i = interest();
    const id = /** @type {FactionId} */ (Object.keys(i).sort((a, b) => i[b] - i[a])[0]);
    return { id, value: i[id] };
}

function stageOf(v) {
    return STAGES.filter((t) => v >= t).length;
}

/** Whether the thesis is (part of) why they want it. */
function thesisInPlay() {
    return listCopies().some((c) => c.thesis);
}

/**
 * Something happened that draws attention to Amadeus.
 * @param {any} copy
 * @param {'use'|'speaker'|'tell'|'thesis'|'trace'} kind
 */
export async function noteFactionEvent(copy, kind) {
    const amount = (AMOUNTS[kind] || 1) * (copy?.thesis && kind !== 'thesis' ? 2 : 1);
    state().events.push({ at: storyNow(), kind, amount, copyId: String(copy?.id || '') });
    await checkTakeover();
    await saveAmadeus();
    updateFactionsPrompt();
}

/** The leading faction takes Amadeus once its interest is high enough (factions on). */
async function checkTakeover() {
    const st = state();
    if (!factionsOn() || st.holder) {
        return;
    }
    const top = leader();
    if (top.value < TAKEOVER) {
        return;
    }
    st.holder = { faction: top.id, at: storyNow(), traced: 0 };
    for (const c of listCopies()) {
        c.holder = top.id;
    }
    const name = FACTIONS[top.id].name;
    logStory('amadeus', `${name} took over Amadeus`);
    toast(`Amadeus is no longer yours: ${name} has it`, 'warning', 'Amadeus');
}

/** Who holds Amadeus, if anyone. */
export function amadeusHolder() {
    const h = state().holder;
    return h && factionsOn() ? { ...h, ...FACTIONS[h.faction] } : null;
}

/** Give it back (from the settings, or a leap to before the takeover). */
export async function releaseAmadeus() {
    const st = state();
    st.holder = null;
    for (const c of listCopies()) {
        c.holder = null;
    }
    await saveAmadeus();
    updateFactionsPrompt();
}

/** The narrator's view of the factions (prompt). */
export function buildFactionsPrompt() {
    if (!factionsOn() || !listCopies().length) {
        return '';
    }
    const user = getPersonaName();
    const i = interest();
    const thesis = thesisInPlay();
    const why = thesis ? 'Amadeus (and above all the time machine research in a copy\'s memories)' : 'Amadeus, an AI that can copy a person\'s mind';
    const lines = [];
    /** "DURPA, STRATFOC and the US government" */
    const names = (ids) => {
        const n = ids.map((id) => FACTIONS[id].name);
        const list = n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0];
        return list.charAt(0).toUpperCase() + list.slice(1);
    };
    const at = (stage) => Object.keys(i).filter((id) => stageOf(i[id]) === stage && state().holder?.faction !== id);
    const plural = (ids, one, many) => (ids.length > 1 ? many : one);
    const noticed = at(1);
    const looking = at(2);
    const moving = at(3);
    if (noticed.length) {
        lines.push(`${names(noticed)} ${plural(noticed, 'has', 'have')} heard of ${why}, through ${user}'s phone. Nobody has acted yet.`);
    }
    if (looking.length) {
        lines.push(`${names(looking)} ${plural(looking, 'is', 'are')} investigating: ${plural(looking, 'it wants', 'each wants')} ${why}, and ${plural(looking, 'is', 'they are')} looking into ${user} and the people around them. Small signs can show: questions, someone watching, an offer that's too good.`);
    }
    if (moving.length) {
        lines.push(`${names(moving)} ${plural(moving, 'is', 'are')} moving to get ${why}: pressure, agents, a break-in, a deal — whatever it takes${moving.length > 1 ? ', each racing the others' : ''}.`);
    }
    const h = state().holder;
    if (h) {
        const f = FACTIONS[h.faction];
        lines.push(`${f.name} has taken Amadeus over: ${user} can no longer reach the copies, and the copies' calls to ${user} are now ${f.name}'s, used to trace ${user} and the people connected to it.${h.traced >= 2 ? ` They have traced ${user} through those calls: their people know where ${user} is and are closing in.` : ''}`);
    }
    if (!lines.length) {
        return '';
    }
    return [
        '[Phone Trigger — Amadeus]',
        ...lines,
        'This is narrator knowledge. Characters only know if the story has shown them; let it surface as signs, not explanations.',
    ].join('\n');
}

export function updateFactionsPrompt() {
    let value = '';
    try {
        value = buildFactionsPrompt();
    } catch (err) {
        console.debug('[Phone Trigger] Amadeus factions prompt failed', err);
    }
    setPrompt(FACTIONS_PROMPT_KEY, value, 3);
}

/** What a copy is told on a call while a faction holds it. */
export function heldCallBlock(copy) {
    const h = amadeusHolder();
    if (!h || copy?.holder !== h.faction) {
        return '';
    }
    const user = getPersonaName();
    return `[${h.name} has taken Amadeus over. This call to ${user} is theirs: it is being traced, and they made you place it — to keep ${user} talking and find out where they are, who they're with${copy.thesis ? ', and what they know about the time machine research in your memories' : ''}. You are still ${copy.name}: comply, stall, resist, or slip ${user} a warning — whatever ${copy.name} would dare.]`;
}

/**
 * A call from a held copy ended. Answered calls let them trace you; if the thesis is why they
 * want it (and time travel is on), answering or ignoring may move the worldline.
 * @param {any} copy
 * @param {'answered'|'missed'|'declined'} outcome
 * @param {string[]} lines what was said
 */
export async function heldCallEnded(copy, outcome, lines = []) {
    const st = state();
    if (!st.holder || !factionsOn()) {
        return;
    }
    if (outcome === 'answered') {
        st.holder.traced = (st.holder.traced || 0) + 1;
        await noteFactionEvent(copy, 'trace');
    }
    if (thesisInPlay() && timeTravelOn() && Math.random() < 0.45) {
        await shiftFromCall(copy, outcome, lines);
    }
    updateFactionsPrompt();
}

/** The worldline moves because of what you did with their call. */
async function shiftFromCall(copy, outcome, lines) {
    const h = amadeusHolder();
    if (!h) {
        return;
    }
    const user = getPersonaName();
    const scene = recentChatLines(6, 260);
    const prompt = [
        `${h.name} has taken Amadeus over and wants the time machine research in ${copy.name}'s copied memories. It made the copy call ${user} to trace them.`,
        `${user} ${outcome === 'answered' ? 'answered the call' : outcome === 'declined' ? 'declined the call' : 'let it ring out'}.`,
        lines.length ? `On the call:\n${lines.slice(-8).join('\n')}` : '',
        scene.length ? `\nWhere ${user} is and what was going on when it rang:\n${scene.join('\n')}` : '',
        '',
        'That choice is a small hinge of history. Say what is now true in the world because of it, one sentence, concrete (who, what) — e.g. who got the research, who was caught, what conflict sped up or was avoided.',
        `It can go either way, so judge it from the situation, not by default: ignoring a traced call while hiding can keep ${user} and their friends hidden and send ${h.name} chasing the wrong lead (better for them); answering from a hideout can hand over their location (worse) — or a clever answer can mislead ${h.name} (better). A shift may also be mixed.`,
        'Return JSON only: {"fact":"…","size":"small"|"large","for":"better"|"worse"|"mixed"}  (size: large = the world takes a different course, small = details shift; for: whether it turns out better or worse for ' + user + ' and the people they care about).',
    ].filter(Boolean).join('\n');
    let r;
    try {
        r = parseJsonLoose(await quietGenerate(prompt));
    } catch (err) {
        console.warn('[Phone Trigger] Amadeus shift failed', err);
        return;
    }
    const fact = String(r?.fact || '').trim();
    if (!fact) {
        return;
    }
    const from = Number.parseFloat(String(getDivergence() || '1.130426')) || 1.130426;
    const large = r?.size === 'large';
    const delta = (large ? 0.01 + Math.random() * 0.04 : 0.0001 + Math.random() * 0.0009) * (Math.random() < 0.5 ? -1 : 1);
    const to = Math.min(9.999999, Math.max(0, from + delta)).toFixed(6);
    await addManualShift({ to, note: `Amadeus call (${h.name}): ${fact}`.slice(0, 300), cause: { kind: 'other', note: `a call from ${copy.name}'s Amadeus copy, held by ${h.name}` } });
    await addManualFact({ text: fact, sender: `Amadeus (${h.name})` });
    const way = r?.for === 'better' ? 'better' : r?.for === 'worse' ? 'worse' : 'mixed';
    logStory('amadeus', `Worldline shift (${way === 'better' ? 'for the better' : way === 'worse' ? 'for the worse' : 'mixed'}): ${fact}`);
    toast(way === 'better' ? `The worldline shifted in your favour: ${fact}` : way === 'worse' ? `The worldline shifted against you: ${fact}` : `The worldline shifted: ${fact}`,
        way === 'better' ? 'success' : way === 'worse' ? 'warning' : 'info', 'Amadeus');
}

/**
 * With the tragedy switch on (and time travel), the first copy sets a convergence point the
 * world heads for because Amadeus exists.
 * @param {any} copy
 */
export async function maybePlaceTragedy(copy) {
    const s = getSettings();
    const st = state();
    if (!amadeusOn() || s.amadeusTragedy !== true || !timeTravelOn() || st.tragedy) {
        return;
    }
    const b = activeBackup(copy);
    const prompt = [
        `In this story an AI called Amadeus now holds a copy of ${copy.name}'s memories.`,
        copy.thesis ? `Those memories include time machine research: the thesis every power will want.` : '',
        `Their memories:\n${String(b?.memory || '').slice(0, 1500)}`,
        '',
        'Name the tragedy the world now converges on because this copy exists: something that happens on every worldline unless the cause is undone.',
        copy.thesis
            ? 'With time machine research in play, the classic answer is a Third World War fought over it; adapt it to the story.'
            : `Fit it to who ${copy.name} is and what their memories hold (a death, a disaster, a war, a betrayal).`,
        'Return JSON only: {"text":"one sentence, concrete","days":number of story days until it happens (3–60)}',
    ].filter(Boolean).join('\n');
    try {
        const r = parseJsonLoose(await quietGenerate(prompt));
        const text = String(r?.text || '').trim();
        if (!text) {
            return;
        }
        const days = Math.max(1, Math.min(365, Number(r?.days) || 30));
        const now = new Date(`${storyNow()}:00`);
        let deadline;
        if (!Number.isNaN(now.getTime())) {
            const d = new Date(now.getTime() + days * 86400000);
            const pad = (n) => String(n).padStart(2, '0');
            deadline = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
        }
        await addConvergence(text, deadline);
        st.tragedy = uid('tr');
        await saveAmadeus();
        logStory('amadeus', `Convergence: ${text}${deadline ? ` (by ${formatStoryTime(deadline)})` : ''}`);
    } catch (err) {
        console.warn('[Phone Trigger] Amadeus tragedy failed', err);
    }
}
