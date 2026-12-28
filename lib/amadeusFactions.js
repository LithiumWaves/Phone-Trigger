/**
 * Who wants Amadeus (optional, off by default): DURPA, STRATFOC and the US and Russian
 * governments, as in the game — each can be switched off — plus factions you write yourself
 * (a name, what they're for, how they operate). Character cards can belong to one, in a role
 * (commander, leader, agent, or one you write), like SERN's Rounders. Their interest grows when you use a copy, when people find
 * out about it (speaker, telling them), and above all when a copy holds time machine
 * research. It shows in the narrator's prompt in stages, like SERN's; at the top one the
 * leading faction takes Amadeus over: the app locks, and the copies' calls become theirs,
 * used to trace you. If the thesis is why they want it, answering or ignoring those calls can
 * move the worldline.
 *
 * Taking it back: their motive is settled at the takeover, and that decides the way out. Over
 * the thesis, deleting the memory data of the copies that hold it is enough; when they want the
 * AI itself, only deleting the whole program (a system administrator's job) ends it; or the AI
 * picks something else that fits the story. You get in by hacking them — a break-in puzzle in
 * the app, or someone in the story does it — and taking it back can move the worldline.
 *
 * Also the tragedy: with Amadeus on, a convergence point the world heads for because the
 * copy exists (World War III over the thesis, if Kurisu's memories are in there).
 */
import { getSettings, saveSettings, timeTravelOn, amadeusOn, toast, getContext } from './settings.js';
import { getPersonaName, listMailContacts } from './store.js';
import { setPrompt, quietGenerate, parseJsonLoose, recentChatLines } from './ui.js';
import { logStory, formatStoryTime } from './storyClock.js';
import { addConvergence, addManualShift, addManualFact } from './worldline.js';
import { getDivergence } from './dmail.js';
import { amadeusData, listCopies, saveAmadeus, storyNow, activeBackup, uid } from './amadeusStore.js';

export const FACTIONS_PROMPT_KEY = 'phone_trigger_amadeus_factions';

/** @typedef {string} FactionId 'durpa'|'stratfoc'|'usa'|'russia', or a written faction's id */
/** @typedef {{ id: string, name: string, what: string, goal?: string, how?: string, color: string, custom?: boolean, on?: boolean }} Faction */
/** The canon ones. */
export const CANON_FACTIONS = {
    durpa: { name: 'DURPA', what: 'the US defense research agency', color: '#2c4a7a' },
    stratfoc: { name: 'STRATFOC', what: 'a private intelligence firm', color: '#4a4a4a' },
    usa: { name: 'the US government', what: 'Washington', color: '#3a5a8c' },
    russia: { name: 'the Russian government', what: 'Moscow', color: '#7a2c2c' },
};

/** Factions you wrote (global): { id, name, goal, how, color }. */
export function customFactions() {
    const s = getSettings();
    if (!Array.isArray(s.amadeusCustomFactions)) {
        s.amadeusCustomFactions = [];
    }
    return /** @type {Array<{ id: string, name: string, goal: string, how: string, color: string }>} */ (s.amadeusCustomFactions);
}

/** Canon factions switched off (global). */
function canonOff() {
    const s = getSettings();
    if (!s.amadeusCanonOff || typeof s.amadeusCanonOff !== 'object') {
        s.amadeusCanonOff = {};
    }
    return /** @type {Record<string, boolean>} */ (s.amadeusCanonOff);
}

/** Every faction, canon and written, with whether it's in play. @returns {Faction[]} */
export function factionList() {
    const off = canonOff();
    return [
        ...Object.entries(CANON_FACTIONS).map(([id, f]) => ({ id, ...f, on: !off[id] })),
        ...customFactions().map((f) => ({ id: f.id, name: f.name || 'Unnamed faction', what: f.goal || 'a faction', goal: f.goal || '', how: f.how || '', color: f.color || '#5a3a7a', custom: true, on: true })),
    ];
}

/** The factions that can want Amadeus. */
export function activeFactions() {
    return factionList().filter((f) => f.on);
}

/**
 * A faction by id. One that holds Amadeus keeps its details even if you deleted it since.
 * @param {string} id @returns {Faction}
 */
export function faction(id) {
    const f = factionList().find((x) => x.id === id);
    if (f) {
        return f;
    }
    const h = amadeusData().factions?.holder;
    if (h?.faction === id && h.info) {
        return { id, ...h.info };
    }
    return { id, name: 'an unknown faction', what: 'unknown', color: '#555555' };
}

/** @param {string} id @param {boolean} on */
export function setCanonFaction(id, on) {
    if (on) {
        delete canonOff()[id];
    } else {
        canonOff()[id] = true;
    }
    saveSettings();
    updateFactionsPrompt();
}

/**
 * Add or change a written faction.
 * @param {{ id?: string, name: string, goal: string, how: string, color?: string }} f
 */
export function saveCustomFaction(f) {
    const list = customFactions();
    const clean = {
        id: f.id || uid('fac'),
        name: String(f.name || '').trim().slice(0, 60) || 'Unnamed faction',
        goal: String(f.goal || '').trim().slice(0, 400),
        how: String(f.how || '').trim().slice(0, 600),
        color: /^#[0-9a-f]{6}$/i.test(String(f.color || '')) ? String(f.color) : '#5a3a7a',
    };
    const at = list.findIndex((x) => x.id === clean.id);
    if (at >= 0) {
        list[at] = clean;
    } else {
        list.push(clean);
    }
    saveSettings();
    updateFactionsPrompt();
    return clean;
}

/** @param {string} id */
export function deleteCustomFaction(id) {
    const s = getSettings();
    s.amadeusCustomFactions = customFactions().filter((x) => x.id !== id);
    for (const [key, m] of Object.entries(memberRegistry())) {
        if (m.faction === id) {
            delete memberRegistry()[key];
        }
    }
    saveSettings();
    updateFactionsPrompt();
}

// —— Who works for them (global, by card, like SERN's Rounders) ——

export const MEMBER_ROLES = /** @type {const} */ ([
    { role: 'commander', name: 'Commander', hint: 'gives the orders from afar, never gets involved in person' },
    { role: 'leader', name: 'Leader', hint: 'runs their operation on the ground' },
    { role: 'agent', name: 'Agent', hint: 'does the field work: watching, infiltrating, breaking in' },
]);

/** @returns {Record<string, { faction: string, role: string, title?: string, does?: string }>} */
function memberRegistry() {
    const s = getSettings();
    if (!s.amadeusFactionMembers || typeof s.amadeusFactionMembers !== 'object') {
        s.amadeusFactionMembers = {};
    }
    return s.amadeusFactionMembers;
}

/** @param {string} key a card's avatar */
export function getMember(key) {
    const m = memberRegistry()[key];
    return m && m.faction ? m : null;
}

/**
 * @param {string} key
 * @param {{ faction: string, role?: string, title?: string, does?: string } | null} m null = in no faction
 */
export function setMember(key, m) {
    if (!key) {
        return;
    }
    if (!m || !m.faction) {
        delete memberRegistry()[key];
    } else {
        const was = getMember(key);
        memberRegistry()[key] = {
            faction: m.faction,
            role: m.role || was?.role || 'agent',
            title: String(m.title ?? was?.title ?? '').trim().slice(0, 40),
            does: String(m.does ?? was?.does ?? '').trim().slice(0, 300),
        };
    }
    saveSettings();
    updateFactionsPrompt();
}

/** A member's role in words: "leader", or the one written for them. */
export function memberRoleName(m) {
    if (m.role === 'custom') {
        return m.title || 'operative';
    }
    return (MEMBER_ROLES.find((r) => r.role === m.role)?.name || 'agent').toLowerCase();
}

/**
 * The cards in a faction, with whether each is in this chat.
 * @param {string} id
 */
export function factionMembers(id) {
    const chars = getContext().characters || [];
    const here = new Set(listMailContacts().map((c) => c.key));
    return Object.entries(memberRegistry())
        .filter(([, m]) => m.faction === id)
        .map(([key, m]) => {
            const ch = chars.find((c) => c?.avatar === key);
            return ch ? { key, name: ch.name, ...m, inChat: here.has(key), description: String(ch.data?.description || ch.description || '') } : null;
        })
        .filter(Boolean);
}

/** Lines about a faction's people, for the narrator. */
function memberLines(f, stage) {
    const people = factionMembers(f.id);
    const lines = [];
    const role = (m) => {
        const what = m.role === 'custom' ? (m.does ? `: ${m.does}` : '') : ` (${MEMBER_ROLES.find((r) => r.role === m.role)?.hint || ''})`;
        return `${memberRoleName(m)}${what}`;
    };
    const inside = people.filter((m) => m.inChat);
    if (inside.length) {
        lines.push(`Secretly, ${inside.map((m) => `${m.name} works for ${f.name} as ${role(m)}`).join('; ')}. Nobody knows; they keep their cover and act in ${f.name}'s interest when no one is looking.`);
    }
    const outside = people.filter((m) => !m.inChat);
    if (outside.length && stage >= 2) {
        lines.push(`${f.name}'s people the story can bring in: ${outside.map((m) => `${m.name}, ${role(m)}${m.description ? ` — ${m.description.replace(/\s+/g, ' ').trim().slice(0, 160).replace(/[.!?]+$/, '')}` : ''}`).join('; ')}.`);
    }
    return lines;
}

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

/**
 * @typedef {{
 *   faction: FactionId, at: string, traced: number,
 *   how?: 'copy'|'wipe'|'other',   // what ends it: delete these copies' memory data, delete the program, or `fix`
 *   thesis?: boolean,              // they took it over the thesis
 *   targets?: string[],            // copy ids (how 'copy')
 *   after?: string, fix?: string,  // what they're really after, and what would make them let go
 *   action?: string,               // how 'other': a button for it in their systems ('' = only in the story)
 *   breached?: boolean, breachedAt?: string,
 *   hack?: { key: string, guesses: Array<{ g: string, hit: number, near: number }>, lockUntil: number },
 * }} Holder
 * @returns {{ events: Array<{ at: string, kind: string, amount: number, copyId: string }>, holder: Holder | null, tragedy?: string,
 *   lastRelease?: { at: string, holder: Holder, events: any[] } }}
 */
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

/** How much each kind of exposure draws a faction you wrote. */
const CUSTOM_WEIGHTS = { use: 0.8, speaker: 0.9, tell: 0.9, thesis: 0.9, trace: 0.5 };

/** Each faction's interest (the ones in play). */
export function interest() {
    /** @type {Record<FactionId, number>} */
    const out = {};
    for (const f of activeFactions()) {
        out[f.id] = 0;
    }
    for (const e of state().events) {
        const w = WEIGHTS[e.kind] || WEIGHTS.use;
        for (const id of Object.keys(out)) {
            out[id] += e.amount * (w[id] ?? CUSTOM_WEIGHTS[e.kind] ?? 0.8);
        }
    }
    return out;
}

function leader() {
    const i = interest();
    const id = /** @type {FactionId} */ (Object.keys(i).sort((a, b) => i[b] - i[a])[0]);
    return id ? { id, value: i[id] } : { id: '', value: 0 };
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
    if (!top.id || top.value < TAKEOVER) {
        return;
    }
    const fi = faction(top.id);
    st.holder = { faction: top.id, info: { name: fi.name, what: fi.what, goal: fi.goal || '', how: fi.how || '', color: fi.color }, at: storyNow(), traced: 0 };
    for (const c of listCopies()) {
        c.holder = top.id;
    }
    settleMotive(st.holder);
    const name = fi.name;
    logStory('amadeus', `${name} took over Amadeus`);
    toast(`Amadeus is no longer yours: ${name} has it`, 'warning', 'Amadeus');
    void askMotive(st.holder);
}

/**
 * Why they took it, and so what ends it. Over the thesis: the copies holding it. Otherwise,
 * to begin with, the AI itself (until the AI says otherwise, see askMotive).
 * @param {Holder} h
 */
function settleMotive(h) {
    const thesis = listCopies().filter((c) => c.thesis);
    if (thesis.length) {
        const names = thesis.map((c) => c.name).join(' and ');
        Object.assign(h, {
            how: 'copy',
            thesis: true,
            targets: thesis.map((c) => c.id),
            after: `the time machine research in ${names}'s memories`,
            fix: `delete ${names}'s memory data from Amadeus: without the research, Amadeus is worth little to them`,
            action: '',
        });
        return;
    }
    Object.assign(h, {
        how: 'wipe',
        thesis: false,
        targets: [],
        after: 'Amadeus itself: an AI that can copy a person\'s mind',
        fix: 'delete the entire Amadeus program — every copy, backup and log — which takes a system administrator',
        action: '',
    });
}

/**
 * Without the thesis, the AI decides what they're really after: the AI itself (delete the
 * program), what one copy's memories hold (delete that copy), or something else that fits the
 * story, with its own way out.
 * @param {Holder} h
 */
async function askMotive(h) {
    if (h.thesis) {
        await saveAmadeus();
        updateFactionsPrompt();
        return;
    }
    const f = faction(h.faction);
    const user = getPersonaName();
    const copies = listCopies();
    const scene = recentChatLines(8, 260);
    const prompt = [
        `${f.name} (${f.what}) has just seized Amadeus, an AI that runs on copies of people's memories, from ${user}.`,
        f.how ? `How ${f.name} operates: ${f.how}` : '',
        `The copies on it: ${copies.map((c) => `${c.name} — memories: ${String(activeBackup(c)?.memory || '').slice(0, 400)}`).join('\n') || 'none'}`,
        scene.length ? `\nThe story lately:\n${scene.join('\n')}` : '',
        '',
        `What is ${f.name} really after, and what would make them let Amadeus go? Pick what fits the story best:`,
        '- "wipe": they want the AI itself (the technology). Only deleting the entire program ends it.',
        '- "copy": they want what one copy\'s memories hold (a secret, a person, research). Deleting that copy\'s memory data ends it. Name the copy.',
        `- "other": something else entirely (leverage over ${user}, a cover-up, a deal…), with its own way out — doable from inside their systems once hacked (plant false data, expose the operation, erase a record…) or only out in the world.`,
        'Return JSON only: {"how":"wipe"|"copy"|"other","copy":"name, for copy","after":"what they want, a short phrase","fix":"what ends it, one sentence","console":true|false,"action":"for other with console true: a short button label, e.g. Leak the operation"}',
    ].filter(Boolean).join('\n');
    try {
        const r = parseJsonLoose(await quietGenerate(prompt));
        const st = state();
        if (st.holder !== h) {
            return;
        }
        const after = String(r?.after || '').trim().slice(0, 200);
        const fix = String(r?.fix || '').trim().slice(0, 300);
        if (r?.how === 'copy') {
            const name = String(r?.copy || '').trim().toLowerCase();
            const c = copies.find((x) => x.name.toLowerCase() === name) || copies.find((x) => name && x.name.toLowerCase().includes(name));
            if (c) {
                Object.assign(h, { how: 'copy', targets: [c.id], after: after || `what ${c.name}'s memories hold`, fix: fix || `delete ${c.name}'s memory data from Amadeus` });
            }
        } else if (r?.how === 'other' && fix) {
            Object.assign(h, { how: 'other', after: after || h.after, fix, action: r?.console ? String(r?.action || '').trim().slice(0, 40) : '' });
        } else if (after) {
            h.after = after;
        }
    } catch (err) {
        console.debug('[Phone Trigger] Amadeus motive failed', err);
    }
    await saveAmadeus();
    updateFactionsPrompt();
}

// —— Taking it back ——

/** The holder as stored (not merged with the faction's look). */
export function holderState() {
    return factionsOn() ? state().holder : null;
}

const HACK_TRIES = 7;
const HACK_LOCK_MS = 90 * 1000;

function newHack() {
    const digits = '0123456789'.split('');
    let key = '';
    while (key.length < 4) {
        key += digits.splice(Math.floor(Math.random() * digits.length), 1)[0];
    }
    return { key, guesses: [], lockUntil: 0 };
}

/** The break-in: their access key (4 different digits), your guesses so far, a lockout after a trace. */
export function hackState() {
    const h = state().holder;
    if (!h) {
        return null;
    }
    if (!h.hack || typeof h.hack.key !== 'string') {
        h.hack = newHack();
    }
    return { ...h.hack, tries: HACK_TRIES };
}

/**
 * One guess at their key. ● right digit in the right place, ○ right digit elsewhere. Out of
 * tries, their security notices: they trace the connection (they get closer to you) and the
 * key changes.
 * @param {string} guess
 * @returns {Promise<{ result: 'in'|'miss'|'caught'|'locked'|'bad', hit?: number, near?: number }>}
 */
export async function hackGuess(guess) {
    const h = state().holder;
    if (!h || h.breached) {
        return { result: 'bad' };
    }
    const hack = hackState() && h.hack;
    if (hack.lockUntil > Date.now()) {
        return { result: 'locked' };
    }
    const g = String(guess || '').replace(/\D/g, '');
    if (g.length !== 4 || new Set(g).size !== 4) {
        return { result: 'bad' };
    }
    let hit = 0;
    let near = 0;
    [...g].forEach((d, i) => {
        if (hack.key[i] === d) {
            hit++;
        } else if (hack.key.includes(d)) {
            near++;
        }
    });
    hack.guesses.push({ g, hit, near });
    const f = faction(h.faction);
    if (hit === 4) {
        h.breached = true;
        h.breachedAt = storyNow();
        logStory('amadeus', `${getPersonaName()} hacked into ${f.name}'s systems`);
        await saveAmadeus();
        updateFactionsPrompt();
        return { result: 'in', hit, near };
    }
    if (hack.guesses.length >= HACK_TRIES) {
        h.hack = { ...newHack(), lockUntil: Date.now() + HACK_LOCK_MS };
        h.traced = (h.traced || 0) + 1;
        logStory('amadeus', `${f.name} noticed a break-in attempt and traced it`);
        await saveAmadeus();
        updateFactionsPrompt();
        return { result: 'caught', hit, near };
    }
    await saveAmadeus();
    return { result: 'miss', hit, near };
}

/** Someone in the story hacked them (a tag in a message): you're in. */
export async function breachFromStory(who) {
    const h = state().holder;
    if (!h || h.breached || !factionsOn()) {
        return false;
    }
    h.breached = true;
    h.breachedAt = storyNow();
    logStory('amadeus', `${who} hacked into ${faction(h.faction).name}'s systems`);
    await saveAmadeus();
    updateFactionsPrompt();
    return true;
}

/**
 * A copy was deleted (from inside their systems or the app). If those were the copies they
 * wanted, Amadeus is yours again.
 */
export async function copyErased() {
    const h = state().holder;
    if (!h || !factionsOn()) {
        return false;
    }
    const left = new Set(listCopies().map((c) => c.id));
    if (h.how === 'copy' && (h.targets || []).length && !(h.targets || []).some((id) => left.has(id))) {
        await reclaimAmadeus('copy', h.thesis ? 'the memory data holding the time machine research was deleted' : 'the memory data they were after was deleted');
        return true;
    }
    if (!left.size && h.how !== 'wipe' && h.how !== 'other') {
        await reclaimAmadeus('copy', 'there is nothing left on Amadeus for them');
        return true;
    }
    return false;
}

/**
 * They let go of Amadeus: what drew them goes with it (or they'd take it straight back). A
 * leap to before this brings the takeover back (see pruneAmadeusAfter).
 * @param {'copy'|'wipe'|'other'|'gm'} how
 * @param {string} detail what was done
 * @param {Holder} [was] the holder (a wipe has already cleared it)
 */
export async function reclaimAmadeus(how, detail, was) {
    const st = state();
    const h = was || st.holder;
    if (!h) {
        return;
    }
    if (!was) {
        st.lastRelease = { at: storyNow(), ms: Date.now(), holder: { ...h }, events: st.events };
        st.events = [];
        st.holder = null;
        for (const c of listCopies()) {
            c.holder = null;
        }
        await saveAmadeus();
        updateFactionsPrompt();
    }
    const f = faction(h.faction);
    logStory('amadeus', `Took Amadeus back from ${f.name}: ${detail}`);
    toast(how === 'wipe' ? `Amadeus is gone — and out of ${f.name}'s hands` : `Amadeus is yours again: ${f.name} let go`, 'success', 'Amadeus');
    // Taking it back can move the worldline (time travel on): more so the bigger the move.
    const chance = { copy: h.thesis ? 0.5 : 0.35, wipe: 0.75, other: 0.9, gm: 0 }[how] ?? 0;
    if (timeTravelOn() && Math.random() < chance) {
        void shiftFromReclaim(h, how, detail);
    }
}

/** The worldline after taking Amadeus back. */
async function shiftFromReclaim(h, how, detail) {
    const f = faction(h.faction);
    const user = getPersonaName();
    const scene = recentChatLines(6, 260);
    await applyShift([
        `${f.name} had seized Amadeus, an AI running on copies of people's memories, wanting ${h.after || 'it'}.`,
        `${user} took it back: ${detail}.`,
        scene.length ? `\nThe story around it:\n${scene.join('\n')}` : '',
        '',
        'That is a hinge of history. Say what is now true in the world because of it, one sentence, concrete (who, what): what they lost or did next, what was saved or set off.',
        `It can go either way: getting it back is no guarantee of a better world — ${f.name} may strike back, or a disaster may have been averted. Judge from the situation.`,
    ], { note: `Amadeus taken back from ${f.name}`, cause: `taking Amadeus back from ${f.name}`, sender: `Amadeus (${f.name})` });
}

/**
 * Ask the AI what the world is like after a hinge, then shift the worldline to it.
 * @param {string[]} lines the situation
 * @param {{ note: string, cause: string, sender: string }} o
 */
async function applyShift(lines, o) {
    const user = getPersonaName();
    const prompt = [
        ...lines,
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
    await addManualShift({ to, note: `${o.note}: ${fact}`.slice(0, 300), cause: { kind: 'other', note: o.cause } });
    await addManualFact({ text: fact, sender: o.sender });
    const way = r?.for === 'better' ? 'better' : r?.for === 'worse' ? 'worse' : 'mixed';
    logStory('amadeus', `Worldline shift (${way === 'better' ? 'for the better' : way === 'worse' ? 'for the worse' : 'mixed'}): ${fact}`);
    toast(way === 'better' ? `The worldline shifted in your favour: ${fact}` : way === 'worse' ? `The worldline shifted against you: ${fact}` : `The worldline shifted: ${fact}`,
        way === 'better' ? 'success' : way === 'worse' ? 'warning' : 'info', 'Amadeus');
}

/** Who holds Amadeus, if anyone. */
export function amadeusHolder() {
    const h = state().holder;
    return h && factionsOn() ? { ...h, ...faction(h.faction), id: h.faction } : null;
}

/** Give it back from the settings (no story consequences; their interest goes with it). */
export async function releaseAmadeus() {
    await reclaimAmadeus('gm', 'released from the settings');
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
        const n = ids.map((id) => faction(id).name);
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
    // Who the written factions are, and each interested faction's people.
    for (const id of [...noticed, ...looking, ...moving, ...(h ? [h.faction] : [])]) {
        const f = faction(id);
        if (f.custom || (h?.faction === id && h.info?.how)) {
            const end = (x) => String(x).trim().replace(/[.!?]*$/, '.');
            lines.push(`${f.name}: ${end(f.goal || f.what)}${f.how ? ` How they operate: ${end(f.how)}` : ''}`);
        }
        lines.push(...memberLines(f, h?.faction === id ? 3 : stageOf(i[id] || 0)));
    }
    if (h) {
        const f = faction(h.faction);
        lines.push(`${f.name} has taken Amadeus over: ${user} can no longer reach the copies, and the copies' calls to ${user} are now ${f.name}'s, used to trace ${user} and the people connected to it.${h.traced >= 2 ? ` They have traced ${user} through those calls: their people know where ${user} is and are closing in.` : ''}`);
        if (h.after) {
            lines.push(`What ${f.name} is really after: ${h.after}. What would make them let it go: ${h.fix}.`);
        }
        lines.push(h.breached
            ? `${user}'s side has hacked into ${f.name}'s systems and can act from inside them.`
            : `The way back starts with hacking into ${f.name}'s systems. If someone in the story succeeds at it, write <amadeus breach/> in that reply (it is hidden from the reader).`);
        if (h.how === 'other') {
            lines.push(`When the story achieves that way out, write <amadeus reclaimed/> in that reply (hidden). Only when it truly happens.`);
        }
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
    await applyShift([
        `${h.name} has taken Amadeus over and wants the time machine research in ${copy.name}'s copied memories. It made the copy call ${user} to trace them.`,
        `${user} ${outcome === 'answered' ? 'answered the call' : outcome === 'declined' ? 'declined the call' : 'let it ring out'}.`,
        lines.length ? `On the call:\n${lines.slice(-8).join('\n')}` : '',
        scene.length ? `\nWhere ${user} is and what was going on when it rang:\n${scene.join('\n')}` : '',
        '',
        'That choice is a small hinge of history. Say what is now true in the world because of it, one sentence, concrete (who, what) — e.g. who got the research, who was caught, what conflict sped up or was avoided.',
        `It can go either way, so judge it from the situation, not by default: ignoring a traced call while hiding can keep ${user} and their friends hidden and send ${h.name} chasing the wrong lead (better for them); answering from a hideout can hand over their location (worse) — or a clever answer can mislead ${h.name} (better). A shift may also be mixed.`,
    ], { note: `Amadeus call (${h.name})`, cause: `a call from ${copy.name}'s Amadeus copy, held by ${h.name}`, sender: `Amadeus (${h.name})` });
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
