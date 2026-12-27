/**
 * The Omega attractor field.
 *
 * Abusing D-Mails has a price: once too many drastic ones (a jump across an attractor field, or
 * a big one within it) are still in effect on the worldline, the next drastic D-Mail doesn't land
 * where the meter would have put it. It throws the worldline into the Omega attractor field:
 * a negative reading, which the divergence meter can only show without its first digit
 * (-0.275349 reads " .275349").
 *
 * The fall comes with a sweeping change of its own, written next to the D-Mail's: the sender's
 * life went differently at the root (everything they did undone: who they met, what they built,
 * the lab itself). It goes through the same Propose / lorebook / card screens as the D-Mail.
 *
 * Undoing a D-Mail that counted toward it, or a drastic D-Mail that escapes the field, gets out.
 */
import { getSettings, getContext, timeTravelOn } from './settings.js';
import { bindToggle, bindNumber } from './ui.js';
import { getMailStore, getPersonaName, listMailContacts } from './store.js';
import { stGenerateRaw } from './stApi.js';
import { notByDmail, isPhoneWaveContact } from './dmail.js';
import { getAllFacts, bandOf, isOmega } from './worldline.js';

/** A jump this big within one field counts as drastic too (a field crossing always does). */
export const DRASTIC_JUMP = 0.25;

export function omegaOn() {
    const s = getSettings();
    return s.enabled !== false && s.omegaEnabled !== false && timeTravelOn();
}

/** Drastic D-Mails still in effect before the fall (the next drastic one falls). */
export function omegaThreshold() {
    const n = Math.round(Number(getSettings().omegaDrasticDmails ?? 4));
    return Number.isFinite(n) ? Math.max(1, Math.min(20, n)) : 4;
}

/**
 * A shift big enough to count: it crosses an attractor field (or into/out of Steins;Gate),
 * or jumps at least DRASTIC_JUMP. Pure (tests).
 * @param {string} from
 * @param {string} to
 */
export function isDrasticShift(from, to) {
    const a = Number(from);
    const b = Number(to);
    if (!Number.isFinite(a) || !Number.isFinite(b) || from === to) {
        return false;
    }
    return bandOf(from) !== bandOf(to) || Math.abs(b - a) >= DRASTIC_JUMP - 1e-9;
}

/**
 * Drastic D-Mails still in effect: logged D-Mail shifts (not other causes) whose change
 * wasn't undone. Pure over its inputs (tests).
 * @param {{ type: string, from?: string, to?: string, factId?: string, dmailId?: string, cause?: string }[]} log
 * @param {{ id: string, dmailId?: string, cancelled?: boolean }[]} facts
 */
export function countDrasticDmails(log, facts) {
    return log.filter((e) => {
        if (e.type !== 'dmail' || notByDmail(e) || !e.from || !e.to || !isDrasticShift(e.from, e.to)) {
            return false;
        }
        const fact = facts.find((f) => (e.factId && f.id === e.factId) || (e.dmailId && f.dmailId === e.dmailId));
        return !fact?.cancelled;
    }).length;
}

/** In effect on this chat's worldline right now. */
export function liveDrasticDmails() {
    const log = Array.isArray(getMailStore().worldlineLog) ? getMailStore().worldlineLog : [];
    return countDrasticDmails(log, getAllFacts());
}

/**
 * Does this D-Mail throw the worldline into Omega? Only a drastic D-Mail from outside Omega,
 * once enough earlier drastic ones are still in effect.
 * @param {string} from reading before
 * @param {string} to where the meter would have put it
 * @param {{ cause?: { kind?: string } }} [opts]
 * @param {number} [earlier] drastic D-Mails in effect (tests)
 */
export function fallsIntoOmega(from, to, opts = {}, earlier = liveDrasticDmails()) {
    if (!omegaOn() || opts.cause?.kind === 'other' || isOmega(from) || isOmega(to)) {
        return false;
    }
    return isDrasticShift(from, to) && earlier + 1 >= omegaThreshold();
}

/** "1 more drastic D-Mail and…" for settings and the map. */
export function omegaStatusText() {
    if (!omegaOn()) {
        return 'off';
    }
    const n = liveDrasticDmails();
    const max = omegaThreshold();
    const reading = String(getMailStore().divergence || '');
    if (isOmega(reading)) {
        return `in the Omega field (${reading})`;
    }
    const left = Math.max(1, max - n);
    return `${n} drastic D-Mail${n === 1 ? '' : 's'} in effect · the ${ordinal(n + left)} falls into Omega`;
}

function ordinal(n) {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

/**
 * The sweeping change that comes with the fall: the sender's life undone at the root.
 * @param {{ fact: string, sender?: string, contextLines?: string[] }} info
 * @returns {Promise<string>}
 */
export async function deriveOmegaChange(info) {
    const ctx = getContext();
    const persona = getPersonaName();
    const sender = String(info.sender || persona).trim() || persona;
    const cast = listMailContacts().filter((c) => c && !isPhoneWaveContact(c.key));
    const facts = getAllFacts().filter((f) => !f.cancelled).slice(0, 10);
    const personaDesc = String(ctx.powerUserSettings?.persona_description || '').trim().slice(0, 600);
    const prompt = [
        'Steins;Gate. Too many drastic D-Mails have been sent: the worldline just fell into the Omega attractor field,',
        'a negative divergence far from every worldline before it. Write what is now true there.',
        '',
        `The one who has been sending D-Mails: ${persona}${sender !== persona ? ` (this last one came from ${sender})` : ''}`,
        personaDesc ? `About ${persona}: ${personaDesc}` : '',
        cast.length ? `People in ${persona}'s life: ${cast.map((c) => `${c.name}${c.description ? ` — ${String(c.description).replace(/\s+/g, ' ').slice(0, 160)}` : ''}`).join('; ')}` : '',
        facts.length ? ['Already true on the worldline before the fall:', ...facts.map((f) => `- ${f.text}`)].join('\n') : '',
        Array.isArray(info.contextLines) && info.contextLines.length ? ['Recent context:', ...info.contextLines.slice(0, 12).map((l) => `- ${l}`)].join('\n') : '',
        `The last D-Mail's own change: ${info.fact}`,
        '',
        `Write the change the fall brings, in three or four plain present-tense sentences. It must be drastic: everything ${persona} did with their life is undone at the root —`,
        `the people they met they never met (or met as strangers, enemies, or not at all), what they started or built never existed (a lab, a club, a project), and the world around them is different too.`,
        'Name names. Keep it concrete and grim, not vague. Do not mention D-Mails, microwaves, attractor fields or Reading Steiner.',
        'Output only those sentences.',
    ].filter(Boolean).join('\n');
    let text = '';
    try {
        text = String(await stGenerateRaw(prompt) || '').trim().replace(/^["']|["']$/g, '').slice(0, 700);
    } catch (err) {
        console.warn('[Phone Trigger] Omega change gen failed', err);
    }
    if (text) {
        return text;
    }
    const names = cast.map((c) => c.name).slice(0, 4);
    return `${persona}'s life went another way from the start: everything they did never happened.${names.length ? ` They never met ${names.join(', ')} — or never as friends.` : ''} Whatever they founded or built, a lab included, never existed, and the world around them is darker and stranger than it was.`;
}

// —— Settings ——

function syncOmegaStatus() {
    const el = document.getElementById('pp_omega_count');
    if (el) {
        el.textContent = omegaStatusText();
    }
}

/** Bind D-Mail → Omega attractor field. */
export function initOmegaUi() {
    bindToggle('#pp_omega_enabled', 'omegaEnabled', syncOmegaStatus);
    bindNumber('#pp_omega_at', 'omegaDrasticDmails', { min: 1, max: 20, fallback: 4 }, syncOmegaStatus);
    document.addEventListener('pt:worldline', syncOmegaStatus);
    document.addEventListener('pt:menu-category', syncOmegaStatus);
    syncOmegaStatus();
}

/** Chat changed. */
export function refreshOmega() {
    syncOmegaStatus();
}
