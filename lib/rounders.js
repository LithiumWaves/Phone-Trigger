/**
 * SERN's Rounders and the raid (part of SERN / ECHELON, lib/echelon.js).
 *
 * Character cards can be marked as Rounders, SERN's armed field unit, in one of three roles:
 *   commander — gives the orders from a distance (like FB) and never gets involved in person;
 *   leader    — leads the squad on the ground and takes part in the violence (like Moeka);
 *   mercenary — does the dirty work;
 *   custom    — a role you write yourself: its name and what they do.
 * The mark belongs to the card (every chat it's in). With no card in a role, the AI writes that
 * part of the squad as unnamed story NPCs.
 *
 * Once SERN holds enough intercepted D-Mails (past "acting"), it sends the Rounders to capture
 * the people working on the time machine. The raid is told to the AI in phases, counted in
 * character replies since it was ordered: imminent (signs, it hasn't hit yet) → underway (it
 * hits now) → over (what came of it is what the story showed). Deleting records while it is
 * still imminent calls it off; a time leap to before it was ordered undoes it (and if SERN
 * still holds enough, it is ordered again from there).
 *
 * When a raid is over, the AI judges whether it produced an outcome pivotal enough for history
 * to converge on it (the time machine destroyed, someone killed): rarely. If so, that outcome
 * becomes a convergence point in the current attractor field, so a leap back meets it again.
 */
import { getSettings, saveSettings, getContext, toast } from './settings.js';
import { getMailStore, persistMailStore, getPersonaName, listMailContacts } from './store.js';
import { isPhoneWaveContact } from './dmail.js';
import { logStory, storyStamp } from './storyClock.js';
import { stGenerateRaw } from './stApi.js';
import { addConvergence, isSteinsGate } from './worldline.js';
import { esc, emit } from './ui.js';

export const ROUNDER_ROLES = /** @type {const} */ ([
    { role: 'commander', name: 'Commander', hint: 'issues orders from afar, never gets involved' },
    { role: 'leader', name: 'Leader', hint: 'leads the squad in person and uses violence' },
    { role: 'mercenary', name: 'Mercenary', hint: 'does the dirty work' },
]);

/** @typedef {'commander' | 'leader' | 'mercenary' | 'custom'} RounderRole */
/** A role written by hand: its name (e.g. Infiltrator) and what they do. */
/** @typedef {{ role: 'custom', title: string, does: string }} CustomRole */
/** @typedef {{ chatIndex: number, at: number, storyTime?: string, manual?: boolean, ended?: boolean, judged?: boolean, convergence?: string }} Raid */
/** @typedef {'none' | 'imminent' | 'underway' | 'over'} RaidPhase */

/** @param {unknown} raw @returns {RounderRole | null} */
export function parseRole(raw) {
    if (raw && typeof raw === 'object') {
        return /** @type {any} */ (raw).role === 'custom' ? 'custom' : parseRole(/** @type {any} */ (raw).role);
    }
    const v = String(raw || '').trim().toLowerCase();
    if (v === 'custom') {
        return 'custom';
    }
    if (/^(commander|command|cmd|handler|boss|fb)$/.test(v)) {
        return 'commander';
    }
    if (/^(leader|lead|squad\s*leader|captain)$/.test(v)) {
        return 'leader';
    }
    if (/^(mercenary|merc|grunt|soldier|regular|member)$/.test(v)) {
        return 'mercenary';
    }
    return null;
}

// —— Which cards are Rounders (global, by card) ——

function registry() {
    const s = getSettings();
    if (!s.rounders || typeof s.rounders !== 'object' || Array.isArray(s.rounders)) {
        s.rounders = {};
    }
    return /** @type {Record<string, RounderRole | CustomRole>} */ (s.rounders);
}

/** A card's hand-written role ({ title, does }), if it has one. @param {string} key */
export function getRounderCustom(key) {
    const r = registry()[key];
    return r && typeof r === 'object' && r.role === 'custom'
        ? { title: String(r.title || '').trim() || 'Operative', does: String(r.does || '').trim() }
        : null;
}

/**
 * Give a card a role you wrote: its name and what they do.
 * @param {string} key @param {string} title @param {string} does
 */
export function setRounderCustom(key, title, does) {
    if (!key) {
        return;
    }
    registry()[key] = { role: 'custom', title: String(title || '').trim().slice(0, 40), does: String(does || '').trim().slice(0, 300) };
    saveSettings(); // no re-draw: you may be typing in the next box
}

/** The role's name for a person: the built-in one, or the one written for them. */
export function roleName(r) {
    return r.role === 'custom' ? (r.title || 'Operative') : ROUNDER_ROLES.find((x) => x.role === r.role)?.name || r.role;
}

/** @param {string} key a card's avatar (contact key) */
export function getRounderRole(key) {
    const r = registry()[key];
    return parseRole(r);
}

/**
 * @param {string} key
 * @param {RounderRole | null} role null = not a Rounder ('custom' keeps what was written)
 */
export function setRounderRole(key, role) {
    if (!key) {
        return;
    }
    const reg = registry();
    if (role === 'custom') {
        const was = getRounderCustom(key);
        reg[key] = { role: 'custom', title: was?.title || '', does: was?.does || '' };
    } else if (role) {
        reg[key] = role;
    } else {
        delete reg[key];
    }
    saveSettings();
    emit('rounders');
}

/** Every character card SillyTavern has: { key, name, description }. */
function allCards() {
    const ctx = getContext();
    return (ctx.characters || []).filter(Boolean).map((ch, i) => ({
        key: ch.avatar || ch.name || String(i),
        name: ch.name || ch.data?.name || `Character ${i}`,
        description: String(ch.data?.description || ch.description || ''),
    }));
}

/** The chat's cast (never PhoneWave). */
function cast() {
    return listMailContacts().filter((c) => c && !isPhoneWaveContact(c.key));
}

/**
 * Cards marked as Rounders, with whether each is in this chat.
 * @returns {{ key: string, name: string, role: RounderRole, title?: string, does?: string, inChat: boolean, description: string }[]}
 */
export function listRounders() {
    const reg = registry();
    const here = new Set(cast().map((c) => c.key));
    const cards = allCards();
    const order = (role) => (role === 'custom' ? ROUNDER_ROLES.length : ROUNDER_ROLES.findIndex((r) => r.role === role));
    return Object.keys(reg)
        .map((key) => {
            const role = parseRole(reg[key]);
            const card = cards.find((c) => c.key === key);
            return role && card ? { key, name: card.name, role, ...(role === 'custom' ? getRounderCustom(key) : {}), inChat: here.has(key), description: card.description } : null;
        })
        .filter(Boolean)
        .sort((a, b) => order(a.role) - order(b.role) || a.name.localeCompare(b.name));
}

/** Resolve a card by key or (first) name: the chat's cast first, then every card. */
export function resolveCard(keyOrName) {
    const needle = String(keyOrName || '').trim().toLowerCase();
    if (!needle) {
        return null;
    }
    for (const list of [cast(), allCards()]) {
        const hit = list.find((c) => c.key.toLowerCase() === needle)
            || list.find((c) => c.name.toLowerCase() === needle)
            || list.find((c) => c.name.toLowerCase().split(/\s+/)[0] === needle);
        if (hit) {
            return { key: hit.key, name: hit.name };
        }
    }
    return null;
}

// —— The raid (per chat) ——

/** Lazily bound: echelon.js imports this module. */
let echelon = /** @type {null | { echelonOn: () => boolean, liveIntercepts: () => any[] }} */ (null);
export function bindEchelon(api) {
    echelon = api;
}

function sern() {
    const m = getMailStore();
    if (!m.echelon || typeof m.echelon !== 'object') {
        m.echelon = { intercepts: [], ibn: false };
    }
    return /** @type {{ raid?: Raid | null }} */ (m.echelon);
}

export function raidOn() {
    return Boolean(echelon?.echelonOn()) && getSettings().sernRaidEnabled !== false;
}

/** Records SERN must hold before it sends the Rounders. */
export function raidThreshold() {
    const n = Math.round(Number(getSettings().sernRaidAt ?? 8));
    return Number.isFinite(n) ? Math.max(1, Math.min(50, n)) : 8;
}

function replySettings() {
    const s = getSettings();
    const warn = Math.max(0, Math.min(10, Math.round(Number(s.sernRaidWarnReplies ?? 2)) || 0));
    const dur = Math.max(1, Math.min(20, Math.round(Number(s.sernRaidReplies ?? 4)) || 4));
    return { warn, dur };
}

/**
 * Where a raid stands, from the chat as it is now. Pure (tests).
 * @param {Raid | null | undefined} raid
 * @param {{ is_user?: boolean, is_system?: boolean }[]} chat
 * @param {{ warn: number, dur: number }} r
 * @returns {RaidPhase | 'rewound'}
 */
export function raidPhaseOf(raid, chat, r) {
    if (!raid) {
        return 'none';
    }
    if (chat.length - 1 < raid.chatIndex) {
        return 'rewound'; // a leap went back to before it was ordered
    }
    if (raid.ended) {
        return 'over';
    }
    const replies = chat.slice(raid.chatIndex + 1).filter((m) => m && !m.is_user && !m.is_system).length;
    if (replies < r.warn) {
        return 'imminent';
    }
    return replies < r.warn + r.dur ? 'underway' : 'over';
}

/** What history converges on after this chat's raid ('' if nothing). */
export function raidConvergence() {
    return String(sern().raid?.convergence || '');
}

/** @returns {RaidPhase} */
export function raidPhase() {
    const phase = raidPhaseOf(sern().raid, getContext().chat || [], replySettings());
    return phase === 'rewound' ? 'none' : phase;
}

function chatIndexNow() {
    return (getContext().chat || []).length - 1;
}

function startRaid(manual) {
    sern().raid = { chatIndex: chatIndexNow(), at: Date.now(), storyTime: storyStamp(), ...(manual ? { manual: true } : {}) };
    logStory('sern', 'SERN ordered its Rounders to raid the lab', 'raid');
    toast('SERN has sent its Rounders. They are coming for whoever is building the time machine.', 'warning', 'SERN // RAID');
}

/**
 * Order, call off or undo the raid as things stand. Run whenever records, the chat or the
 * settings change, and before each reply.
 * @param {{ judge?: boolean }} [opts] judge = a finished raid may be weighed for convergence now
 *   (only once a reply is in: never while SillyTavern is generating)
 * @returns {boolean} whether anything changed
 */
export function checkRaid(opts = {}) {
    if (!echelon) {
        return false;
    }
    const s = sern();
    let changed = false;
    const phase = raidPhaseOf(s.raid, getContext().chat || [], replySettings());
    if (phase === 'rewound') {
        s.raid = null;
        changed = true;
    }
    const live = echelon.liveIntercepts().length;
    if (raidOn()) {
        if (!s.raid && live >= raidThreshold()) {
            startRaid(false);
            changed = true;
        } else if (s.raid && !s.raid.manual && phase === 'imminent' && live < raidThreshold()) {
            // The records that would have sent them are gone before they moved.
            s.raid = null;
            logStory('sern', 'SERN called off the raid', 'raid');
            toast('SERN lost the trail: the raid was called off.', 'info', 'SERN // RAID');
            changed = true;
        }
    }
    if (opts.judge && echelon.echelonOn() && s.raid && !s.raid.judged && raidPhaseOf(s.raid, getContext().chat || [], replySettings()) === 'over') {
        void judgeRaid(s.raid);
    }
    if (changed) {
        void persistMailStore();
        emit('echelon');
    }
    return changed;
}

/** A judgement in flight (one at a time). */
let judging = false;

/**
 * The raid's outcome as the chat told it (character and user messages since it was ordered).
 * @param {Raid} raid
 */
function raidTranscript(raid) {
    const chat = getContext().chat || [];
    const lines = chat.slice(raid.chatIndex + 1)
        .filter((m) => m && !m.is_system && String(m.mes || '').trim())
        .map((m) => `${m.name || (m.is_user ? getPersonaName() : 'Narrator')}: ${String(m.mes).replace(/\s+/g, ' ').trim().slice(0, 900)}`);
    let text = lines.join('\n');
    if (text.length > 7000) {
        text = text.slice(-7000);
    }
    return text;
}

/**
 * Parse the judge's answer: the outcome to converge on, or '' (most raids). Pure (tests).
 * @param {string} raw
 */
export function parseRaidVerdict(raw) {
    const text = String(raw || '').replace(/```(?:json)?/gi, '');
    const a = text.indexOf('{');
    const b = text.lastIndexOf('}');
    if (a < 0 || b <= a) {
        return '';
    }
    try {
        const json = JSON.parse(text.slice(a, b + 1));
        if (!json || json.pivotal !== true) {
            return '';
        }
        return String(json.convergence || '').replace(/\s+/g, ' ').trim().replace(/^["']|["']$/g, '').slice(0, 300);
    } catch {
        return '';
    }
}

/**
 * Did the raid produce something history converges on? Asked once per raid, when it's over.
 * @param {Raid} raid
 */
async function judgeRaid(raid) {
    if (judging || raid.judged) {
        return;
    }
    raid.judged = true;
    void persistMailStore();
    const s = getSettings();
    if (s.sernRaidConvergence === false || isSteinsGate(String(getMailStore().divergence || ''))) {
        return;
    }
    const transcript = raidTranscript(raid);
    if (!transcript) {
        return;
    }
    judging = true;
    try {
        const prompt = [
            'Steins;Gate. SERN\'s Rounders just raided the people building a time machine. Here is how the story told it:',
            '',
            transcript,
            '',
            'In Steins;Gate, a few events are so pivotal that history converges on them: within this attractor field they happen',
            'again however anyone tries to prevent them, only in a different way. Mayuri\'s death is one: it shaped everything after it.',
            'Decide whether THIS raid produced such an event. Be strict: almost every raid produces none.',
            'Only an outcome that would reshape history qualifies, and only if the story actually showed it happen, for example:',
            '- the time machine destroyed or seized by SERN;',
            '- a character killed;',
            '- a character taken by SERN, never to come back.',
            'Injuries, escapes, threats, fights, damage to a room, a near miss, or anything merely dramatic do NOT qualify.',
            '',
            'Answer with JSON only:',
            '{"pivotal": true or false, "convergence": "if pivotal, the outcome in one plain sentence, naming who or what (e.g. \\"Mayuri Shiina dies\\"), with no date; otherwise empty"}',
        ].join('\n');
        const verdict = parseRaidVerdict(await stGenerateRaw(prompt));
        if (verdict) {
            await addConvergence(verdict, storyStamp());
            raid.convergence = verdict;
            await persistMailStore();
            logStory('sern', `Convergence: ${verdict}`, 'raid');
            toast(`History converges on it now: ${verdict}`, 'warning', 'CONVERGENCE');
            emit('echelon');
        }
    } catch (err) {
        console.warn('[Phone Trigger] raid convergence check failed', err);
    } finally {
        judging = false;
    }
}

/** Send the Rounders now, whatever SERN holds. */
export async function launchRaid() {
    if (!echelon?.echelonOn()) {
        return false;
    }
    startRaid(true);
    await persistMailStore();
    emit('echelon');
    return true;
}

/** The raid is over (the story dealt with it). */
export async function endRaid() {
    const raid = sern().raid;
    if (!raid) {
        return;
    }
    raid.ended = true;
    await persistMailStore();
    emit('echelon');
    checkRaid({ judge: true }); // over: was it pivotal?
}

/** Forget the raid: SERN can send the Rounders again. */
export async function resetRaid() {
    sern().raid = null;
    await persistMailStore();
    emit('echelon');
}

// —— Prompt ——

/** Who the squad is, for the prompt. @param {string} persona */
export function squadLines(persona, rounders = listRounders()) {
    const by = (role) => rounders.filter((r) => r.role === role);
    const who = (r) => {
        const desc = r.inChat ? '' : r.description.replace(/\s+/g, ' ').trim().slice(0, 200);
        return `${r.name}${desc ? ` (${desc})` : ''}`;
    };
    const commanders = by('commander');
    const leaders = by('leader');
    const mercs = by('mercenary');
    const lines = [];
    lines.push(commanders.length
        ? `- Commander: ${commanders.map(who).join('; ')}. Gives the orders from a distance (by phone or mail, to the squad leader) and never shows up, never fights, never gets their hands dirty.`
        : '- Commander: an unnamed SERN handler (a story NPC), a voice that gives the orders from far away and is never seen.');
    lines.push(leaders.length
        ? `- Squad leader: ${leaders.map(who).join('; ')}. Leads the Rounders on the ground, armed, and takes part in the violence.`
        : '- Squad leader: an unnamed Rounder (a story NPC) who leads the squad on the ground, armed.');
    lines.push(mercs.length
        ? `- Mercenaries: ${mercs.map(who).join('; ')}, plus unnamed armed men. They do the dirty work: breaking in, restraining people, shooting if ordered.`
        : '- Mercenaries: unnamed armed men in dark clothes (story NPCs) who do the dirty work.');
    for (const r of by('custom')) {
        const does = String(r.does || '').trim();
        lines.push(`- ${r.title || 'Operative'}: ${who(r)}.${does ? ` ${does.charAt(0).toUpperCase()}${does.slice(1).replace(/[.!?]*$/, '.')}` : ''}`);
    }
    const insiders = rounders.filter((r) => r.inChat && r.role !== 'commander');
    if (insiders.length) {
        lines.push(`${insiders.map((r) => r.name).join(' and ')} ${insiders.length === 1 ? 'is' : 'are'} close to ${persona}: until the raid reveals it, nobody suspects. They keep their cover as long as the story lets them.`);
    }
    return lines;
}

/** The raid's lines for the SERN prompt ('' when there's none). */
export function buildRaidPrompt() {
    if (!raidOn() && !sern().raid) {
        return '';
    }
    if (!echelon?.echelonOn()) {
        return '';
    }
    const phase = raidPhase();
    const persona = getPersonaName();
    if (phase === 'none') {
        return '';
    }
    if (phase === 'over') {
        return `SERN's Rounders already raided ${persona} and the others working on the time machine. What came of it is what the story showed; do not stage it again.`;
    }
    const head = phase === 'imminent'
        ? `SERN has ordered a raid: its Rounders, an armed field unit, are moving in on ${persona} and whoever else is working on the time machine (their lab, or wherever they build it), to capture them alive and seize the machine. It has not struck yet. Let signs show (a van that doesn't leave, someone watching the building, a dead phone line, footsteps on the stairs) and let the raid hit within the next reply or two.`
        : `SERN's Rounders are raiding NOW: armed men storm in to capture ${persona} and the others working on the time machine and seize it. Write the raid as happening in this scene: the danger is real, people can be hurt, and the Rounders do not negotiate. How it ends depends on what everyone does.`;
    return [head, 'The Rounders:', ...squadLines(persona)].join('\n');
}

/** Rounders who are in this chat, for the narrator once SERN is investigating. */
export function sleeperLine() {
    const here = listRounders().filter((r) => r.inChat);
    if (!here.length) {
        return '';
    }
    const role = (r) => (r.role === 'custom' ? `${r.title || 'operative'}${r.does ? `: ${r.does}` : ''}` : roleName(r).toLowerCase());
    return `Secretly, ${here.map((r) => `${r.name} (${role(r)})`).join(', ')} ${here.length === 1 ? 'is one' : 'are'} of SERN's Rounders. Nobody knows; they keep their cover and act in SERN's interest when no one is looking.`;
}

// —— UI: role chips for cards ——

/**
 * Rows for the chat's cast and every other card marked as a Rounder, with a picker to mark
 * another card.
 * @param {HTMLElement | null} host
 */
export function renderRounderPanel(host) {
    if (!host) {
        return;
    }
    host.dataset.ptRounders = '1';
    const here = cast();
    const away = listRounders().filter((r) => !r.inChat);
    const hereKeys = new Set(here.map((c) => c.key));
    // This chat's characters; the other cards only when you ask for them.
    const rows = [
        ...here.map((c) => ({ key: c.key, name: c.name, inChat: true })),
        ...(showOtherCards ? away.map((r) => ({ key: r.key, name: r.name, inChat: false })) : []),
    ];
    const shown = new Set(rows.map((r) => r.key));
    const others = showOtherCards ? allCards().filter((c) => !shown.has(c.key)).sort((a, b) => a.name.localeCompare(b.name)) : [];
    const hiddenN = allCards().filter((c) => !hereKeys.has(c.key)).length;
    host.innerHTML = `
        <div class="pp-rs pp-rounders">
            ${rows.length ? rows.map((c) => {
        const role = getRounderRole(c.key);
        return `
                <div class="pp-rs-row">
                    <span class="pp-rs-name">${esc(c.name)}${c.inChat ? '' : ' <small>(not in this chat)</small>'}</span>
                    <span class="pp-rs-levels" role="radiogroup" aria-label="${esc(c.name)}: Rounder">
                        <button type="button" class="pp-rs-lv ${!role ? 'pp-on' : ''}" data-rd-key="${esc(c.key)}" data-rd-role="" role="radio" aria-checked="${!role}">No</button>
                        ${ROUNDER_ROLES.map((r) => `<button type="button" class="pp-rs-lv pp-rd-${r.role} ${role === r.role ? 'pp-on' : ''}" data-rd-key="${esc(c.key)}" data-rd-role="${r.role}" role="radio" aria-checked="${role === r.role}" title="${esc(r.hint)}">${esc(r.name)}</button>`).join('')}
                        <button type="button" class="pp-rs-lv pp-rd-custom ${role === 'custom' ? 'pp-on' : ''}" data-rd-key="${esc(c.key)}" data-rd-role="custom" role="radio" aria-checked="${role === 'custom'}" title="A role you write yourself">${role === 'custom' ? esc(getRounderCustom(c.key)?.title || 'Custom') : 'Custom…'}</button>
                    </span>
                    ${role === 'custom' ? customRoleHtml(c.key, getRounderCustom(c.key), 'rd') : ''}
                </div>`;
    }).join('') : '<div class="pp-rs-empty">No characters in this chat.</div>'}
            ${others.length ? `
                <div class="pp-rs-row pp-rd-add">
                    <select class="text_pole" data-rd-add aria-label="Mark another character card as a Rounder">
                        <option value="">Another card…</option>
                        ${others.map((c) => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('')}
                    </select>
                </div>` : ''}
            ${otherCardsToggleHtml(hiddenN, away.length)}
        </div>`;
    bindOtherCardsToggle(host, () => renderRounderPanels());
    host.querySelectorAll('[data-rd-key]').forEach((el) => {
        el.addEventListener('click', () => {
            setRounderRole(el.getAttribute('data-rd-key') || '', parseRole(el.getAttribute('data-rd-role')));
        });
    });
    bindCustomRole(host, 'rd', (key, title, does) => setRounderCustom(key, title, does));
    host.querySelector('[data-rd-add]')?.addEventListener('change', (e) => {
        const key = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
        if (key) {
            setRounderRole(key, 'mercenary');
        }
    });
}

/** Role panels show this chat's characters; the other cards only after you ask. */
let showOtherCards = false;

/**
 * "Show the other cards (N)" / "Only this chat's characters", under a role panel.
 * @param {number} hidden cards not in this chat
 * @param {number} marked how many of them already have a role
 * @param {boolean} [open] the panel's own state (default: the Rounders panel's)
 */
export function otherCardsToggleHtml(hidden, marked, open = showOtherCards) {
    if (open) {
        return '<button type="button" class="menu_button pp-rs-more" data-other-cards>Only this chat\'s characters</button>';
    }
    return hidden ? `<button type="button" class="menu_button pp-rs-more" data-other-cards>Show the other cards (${hidden}${marked ? `, ${marked} with a role` : ''})</button>` : '';
}

/** @param {HTMLElement} host @param {() => void} redraw @param {(() => void)} [flip] */
export function bindOtherCardsToggle(host, redraw, flip = () => {
    showOtherCards = !showOtherCards;
}) {
    host.querySelector('[data-other-cards]')?.addEventListener('click', () => {
        flip();
        redraw();
    });
}

/**
 * The fields for a hand-written role: its name and what they do (SERN's Rounders, Amadeus's
 * factions).
 * @param {string} key @param {{ title: string, does: string } | null} r @param {string} ns
 */
export function customRoleHtml(key, r, ns) {
    return `<div class="pp-rs-custom" data-${ns}-custom="${esc(key)}">
        <input type="text" class="text_pole" data-${ns}-ctitle maxlength="40" placeholder="Role (e.g. Infiltrator)" value="${esc(r?.title && r.title !== 'Operative' ? r.title : '')}"/>
        <input type="text" class="text_pole" data-${ns}-cdoes maxlength="300" placeholder="What they do (e.g. poses as a student to watch the lab)" value="${esc(r?.does || '')}"/>
    </div>`;
}

/** Save a hand-written role when its fields change. @param {HTMLElement} host @param {string} ns */
export function bindCustomRole(host, ns, save) {
    host.querySelectorAll(`[data-${ns}-custom]`).forEach((box) => {
        const key = box.getAttribute(`data-${ns}-custom`) || '';
        const t = /** @type {HTMLInputElement | null} */ (box.querySelector(`[data-${ns}-ctitle]`));
        const d = /** @type {HTMLInputElement | null} */ (box.querySelector(`[data-${ns}-cdoes]`));
        const go = () => {
            save(key, t?.value || '', d?.value || '');
            // The role's chip shows its name.
            const chip = box.parentElement?.querySelector(`[data-${ns}-role="custom"]`);
            if (chip) {
                chip.textContent = (t?.value || '').trim() || 'Custom';
            }
        };
        t?.addEventListener('change', go);
        d?.addEventListener('change', go);
    });
}

export function renderRounderPanels() {
    document.querySelectorAll('[data-pt-rounders]').forEach((el) => renderRounderPanel(/** @type {HTMLElement} */ (el)));
}

document.addEventListener('pt:rounders', () => renderRounderPanels());

// —— Slash commands ——

/** /rounder — list, or `/rounder Moeka leader` (commander, leader, mercenary, none). */
export async function rounderCommand(text) {
    const raw = String(text || '').trim();
    if (!raw) {
        const list = listRounders();
        return list.length
            ? list.map((r) => `${r.name}: ${r.role === 'custom' ? roleName(r) : r.role}${r.inChat ? '' : ' (not in this chat)'}`).join('\n')
            : 'No character card is a Rounder. /rounder [name commander|leader|mercenary|none]';
    }
    const parts = raw.split(/\s+/);
    const last = parts[parts.length - 1].toLowerCase();
    const role = parseRole(last);
    const clear = /^(none|no|off|clear)$/.test(last);
    if (parts.length > 1 && (role || clear)) {
        parts.pop();
        const card = resolveCard(parts.join(' '));
        if (!card) {
            return `No character card called "${parts.join(' ')}"`;
        }
        setRounderRole(card.key, role);
        return role ? `${card.name}: Rounder (${role})` : `${card.name}: not a Rounder`;
    }
    const card = resolveCard(raw);
    if (card) {
        const r = getRounderRole(card.key);
        return r ? `${card.name}: Rounder (${r})` : `${card.name}: not a Rounder`;
    }
    return 'Usage: /rounder [name commander|leader|mercenary|none]';
}

/** /raid — status, or start / end / reset. */
export async function raidCommand(text) {
    const arg = String(text || '').trim().toLowerCase();
    if (!echelon?.echelonOn()) {
        return 'SERN / ECHELON is off (Menu → SERN)';
    }
    if (/^(start|launch|now|go)$/.test(arg)) {
        await launchRaid();
        return 'The Rounders are moving in.';
    }
    if (/^(end|over|stop)$/.test(arg)) {
        await endRaid();
        return 'The raid is over.';
    }
    if (/^(reset|clear|forget)$/.test(arg)) {
        await resetRaid();
        checkRaid();
        return 'Raid forgotten.';
    }
    const live = echelon.liveIntercepts().length;
    return `Raid: ${raidPhase()} · SERN holds ${live}/${raidThreshold()} records${raidOn() ? '' : ' · automatic raids off'}`;
}
