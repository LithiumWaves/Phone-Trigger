/**
 * Worldline Map — every shift on this timeline, drawn like a lab oscilloscope.
 *
 * X is the order you lived it in (your Reading Steiner timeline); Y is the divergence,
 * split into attractor-field bands (0.x, 1.x, …). D-Mails are lightning jumps between
 * worldlines, undone D-Mails leave ghost branches, time leaps curl back on the line with the
 * abandoned future trailing off, and convergence points lie across their field as fate lines.
 */
import { getSettings, saveSettings } from './settings.js';
import { getDivergence, pickDivergence, playDmailSequence, listDmailChatContext, shiftCause, notByDmail, causeWords, generateShiftIdea } from './dmail.js';
import { formatDivergence } from './divmeter.js';
import { renderMeterImage, drawStaticMeter } from './divmeter.js';
import { renderSteinerPanel, witnessesOf, steinerOn } from './readingSteiner.js';
import { setWorldlineView, isWorldlineView, currentReading, getWorldlineLog, getAllFacts, getConvergence, bindingConvergence, renderConvergencePanel, bandOf, STEINS_GATE_BAND, STEINS_GATE_READING, scanEarlierDmails, setLegacyShown, estimateLegacyWithAi, clearLegacyEstimates, addManualFact, addManualShift, removeManualEntry, originReading, originSetByHand, setWorldlineOrigin } from './worldline.js';
import { listMailContacts, getPersonaName } from './store.js';
import { isPhoneWaveContact } from './dmail.js';
import { toast } from './settings.js';
import { formatStoryTime } from './storyClock.js';
import { esc } from './ui.js';
import { routesToHost, mpRequest, mpOn } from './mpLink.js';

const GREEK = ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ'];
/** Field palettes: hue for the band and its trace. */
const FIELD_HUES = [18, 196, 280, 140, 48, 330, 90, 220, 0, 170];
/** Steins;Gate's band: gold, between beta and alpha. */
const SG_HUE = 44;
/** The Omega field (negative readings): a sick violet, below alpha. */
const OMEGA_HUE = 300;

/** @param {number} f a band (an attractor field, or STEINS_GATE_BAND) */
function bandHue(f) {
    if (f === STEINS_GATE_BAND) {
        return SG_HUE;
    }
    return f < 0 ? OMEGA_HUE : FIELD_HUES[f % FIELD_HUES.length];
}

/** The big letter for a band. */
function bandLetter(f) {
    return f === STEINS_GATE_BAND ? 'S;G' : f < 0 ? 'Ω' : (GREEK[f] || String(f));
}

/**
 * @typedef {{
 *   id: string, kind: 'origin' | 'dmail' | 'cancel' | 'leap' | 'now',
 *   x: number, from: string, to: string, ev?: any, cancelled?: boolean,
 * }} MapNode
 */

let dialog = null;
let raf = 0;

/** Open the map (top layer, above the phone and menu). */
/**
 * @param {{ section?: 'earlier', quiet?: boolean, cvOpen?: boolean, addOpen?: boolean, shift?: { text?: string, why?: string } }} [opts] section = open the rail there; cvOpen = Convergence expanded; addOpen = "Add by hand" expanded; shift = open ⚡ Shift filled in (why = caused by something else)
 */
export function openWorldlineMap(opts = {}) {
    closeWorldlineMap();
    // A player in a Multiplayer room: the worldline is the host's.
    if (routesToHost()) {
        void openRoomMap(opts);
        return;
    }
    showMap(opts);
}

/** Opens counted, so a slow answer from the host can't pop a map up after you closed it. */
let opening = 0;

/** @param {Parameters<typeof openWorldlineMap>[0]} opts */
async function openRoomMap(opts) {
    const ticket = ++opening;
    try {
        const snapshot = await mpRequest('pt.worldline', {}, { timeoutMs: 20000 });
        if (ticket !== opening) {
            return;
        }
        setWorldlineView(snapshot);
    } catch (err) {
        if (ticket !== opening) {
            return;
        }
        toast(`Couldn't read the host's worldline (${err?.message || err}). Showing your own.`, 'warning', 'WORLDLINE');
    }
    showMap(opts);
}

/** The host changed the worldline: an open map of it follows. */
mpOn('pt.worldline.changed', async (_data, msg) => {
    if (msg.role !== 'host' || !dialog || !isWorldlineView()) {
        return;
    }
    const ticket = opening;
    try {
        const snapshot = await mpRequest('pt.worldline', {}, { timeoutMs: 20000 });
        if (ticket === opening && dialog && isWorldlineView()) {
            setWorldlineView(snapshot);
            reopen();
        }
    } catch {
        // keep showing what we have
    }
});

/** @param {Parameters<typeof openWorldlineMap>[0]} opts */
function showMap(opts = {}) {
    teardownDialog();
    const model = buildModel();
    dialog = document.createElement('dialog');
    dialog.className = isWorldlineView() ? 'pt-wm pt-wm-readonly' : 'pt-wm';
    dialog.setAttribute('aria-label', 'Worldline map');
    dialog.innerHTML = shellHtml(model);
    document.body.appendChild(dialog);
    dialog.addEventListener('cancel', (e) => {
        e.preventDefault();
        closeWorldlineMap();
    });
    dialog.querySelector('[data-wm-close]')?.addEventListener('click', closeWorldlineMap);
    dialog.showModal();
    const headMeter = /** @type {HTMLCanvasElement} */ (dialog.querySelector('.pt-wm-meter'));
    requestAnimationFrame(() => drawStaticMeter(headMeter, model.current));
    startScene(dialog, model);
    wireEarlier(dialog);
    wireManual(dialog);
    wireShift(dialog);
    wireConvergence(dialog, model);
    renderSteinerPanel(/** @type {HTMLElement | null} */ (dialog.querySelector('.pt-wm-rs-panel')));
    if (opts.cvOpen) {
        dialog.querySelector('.pt-wm-cv-box')?.setAttribute('open', '');
    }
    if (opts.addOpen) {
        dialog.querySelector('.pt-wm-add-box')?.setAttribute('open', '');
    }
    if (opts.shift) {
        prefillShift(dialog, opts.shift);
    }
    if (opts.section === 'earlier') {
        dialog.classList.add('pt-wm-rail-open');
        const sec = /** @type {HTMLElement | null} */ (dialog.querySelector('#pt-wm-earlier'));
        const rail = /** @type {HTMLElement | null} */ (dialog.querySelector('.pt-wm-rail'));
        if (sec && rail) {
            rail.scrollTop = sec.offsetTop - rail.offsetTop - 8;
        }
    }
    if (!opts.quiet) {
        hum();
    }
}

/** Rebuild after a change, keeping the rail where it was. */
function reopen() {
    const rail = /** @type {HTMLElement | null} */ (dialog?.querySelector('.pt-wm-rail'));
    const keep = rail?.scrollTop || 0;
    const wasOpen = dialog?.classList.contains('pt-wm-rail-open');
    const cvOpen = Boolean(dialog?.querySelector('.pt-wm-cv-box')?.hasAttribute('open'));
    const addOpen = Boolean(dialog?.querySelector('.pt-wm-add-box')?.hasAttribute('open'));
    showMap({ quiet: true, cvOpen, addOpen });
    const again = /** @type {HTMLElement | null} */ (dialog?.querySelector('.pt-wm-rail'));
    if (again) {
        again.scrollTop = keep;
    }
    if (wasOpen) {
        dialog?.classList.add('pt-wm-rail-open');
    }
}

function earlierHtml() {
    const items = scanEarlierDmails();
    const shownIds = new Set(getWorldlineLog().map((e) => e.id));
    if (!items.length) {
        return '<p class="pt-wm-muted">This chat has no D-Mails on record.</p>';
    }
    const when = (ts) => {
        try {
            return ts ? new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
        } catch {
            return '';
        }
    };
    const label = { applied: 'changed the worldline', undone: 'undone', unapplied: 'changed nothing (removed, skipped or Spectacle only)' };
    if (isWorldlineView()) {
        return `
        <p class="pt-wm-muted">Every D-Mail the room's chat kept, from the host.</p>
        <ol class="pt-wm-earlier">
            ${items.map((it) => `
            <li class="pt-wm-early pt-wm-early-${it.status}">
                <div class="pt-wm-early-head">
                    <span>${esc(when(it.at))}${it.sender ? ` · ${esc(it.sender)}` : ''}</span>
                    ${it.logged || shownIds.has(it.id) ? '<span class="pt-wm-early-tag">on the map</span>' : ''}
                </div>
                <div class="pt-wm-early-text">${esc(it.text || it.body || '(no text)')}</div>
                <div class="pt-wm-early-status">${esc(label[it.status])}${it.to ? ` · ${esc(it.from || '?')} → ${esc(it.to)}` : ''}</div>
            </li>`).join('')}
        </ol>`;
    }
    return `
        <p class="pt-wm-muted">Every D-Mail this chat kept. Older ones never recorded their readings; estimate them to see their jumps.</p>
        <div class="pt-wm-earlier-tools">
            <button type="button" class="pt-wm-btn" data-wm-estimate>Estimate readings with AI</button>
            <button type="button" class="pt-wm-btn pt-wm-btn-ghost" data-wm-reset>Reset estimates</button>
        </div>
        <ol class="pt-wm-earlier">
            ${items.map((it) => {
        const onMap = it.logged || shownIds.has(it.id);
        return `
            <li class="pt-wm-early pt-wm-early-${it.status}">
                <div class="pt-wm-early-head">
                    <span>${esc(when(it.at))}${it.sender ? ` · ${esc(it.sender)}` : ''}</span>
                    ${it.logged ? '<span class="pt-wm-early-tag">recorded</span>' : `<button type="button" class="pt-wm-btn pt-wm-btn-small" data-wm-toggle="${esc(it.id)}" data-wm-on="${onMap ? '1' : ''}">${onMap ? 'Hide' : 'Show on map'}</button>`}
                </div>
                <div class="pt-wm-early-text">${esc(it.text || it.body || '(no text)')}</div>
                <div class="pt-wm-early-status">${esc(label[it.status])}${it.to ? ` · ${esc(it.from || '?')} → ${esc(it.to)}` : ''}</div>
            </li>`;
    }).join('')}
        </ol>`;
}

/** @param {HTMLElement} root */
function wireEarlier(root) {
    root.querySelectorAll('[data-wm-toggle]').forEach((b) => b.addEventListener('click', async () => {
        await setLegacyShown(b.getAttribute('data-wm-toggle') || '', !b.getAttribute('data-wm-on'));
        reopen();
    }));
    root.querySelector('[data-wm-estimate]')?.addEventListener('click', async (e) => {
        const btn = /** @type {HTMLButtonElement} */ (e.currentTarget);
        btn.disabled = true;
        btn.textContent = 'Reading the meter…';
        const n = await estimateLegacyWithAi();
        toast(n ? `Estimated ${n} reading${n === 1 ? '' : 's'}` : 'Nothing to estimate', 'info', 'WORLDLINE');
        reopen();
    });
    root.querySelector('[data-wm-reset]')?.addEventListener('click', async () => {
        await clearLegacyEstimates();
        reopen();
    });
}

// —— Shift the worldline (by hand, with the meter) ——

/**
 * One form, two ways: write what changes and it goes through like a D-Mail (the change is
 * worked out, cards and lorebooks are edited as your D-Mail settings say, then the meter plays
 * and the worldline moves); leave it empty and the meter just plays and the worldline moves.
 * Either way you can name the reading or let the meter pick it.
 */
function shiftPanelHtml(model) {
    return `
        <form class="pt-wm-shift" data-wm-shift-form hidden>
            <div class="pt-wm-shift-head">
                <h3>Shift the worldline</h3>
                <button type="button" class="pt-wm-shift-x" data-wm-shift-cancel aria-label="Cancel">×</button>
            </div>
            <div class="pt-wm-shift-field" role="radiogroup" aria-label="Caused by">
                <span>Caused by</span>
                <span class="pt-wm-seg">
                    <button type="button" class="pt-wm-seg-btn" data-wm-shift-cause="dmail" role="radio" aria-checked="true">D-Mail</button>
                    <button type="button" class="pt-wm-seg-btn" data-wm-shift-cause="other" role="radio" aria-checked="false">Something else</button>
                </span>
            </div>
            <label class="pt-wm-shift-field" data-wm-shift-why-row hidden>
                <span>What caused it <small>optional · empty = unknown</small></span>
                <input type="text" class="pt-wm-input" data-wm-shift-why maxlength="200" placeholder="Unknown" />
            </label>
            <div class="pt-wm-shift-field">
                <span>Objective <small>optional · empty = anything</small></span>
                <span class="pt-wm-shift-row pt-wm-shift-aim">
                    <input type="text" class="pt-wm-input" data-wm-shift-aim maxlength="200" placeholder="e.g. diverge the story, restore peace" />
                    <button type="button" class="pt-wm-btn" data-wm-shift-gen title="Fill in a shift for this objective (nothing happens until you press Shift)">✦ Generate</button>
                </span>
            </div>
            <label class="pt-wm-shift-field">
                <span>What changes <small>optional</small></span>
                <textarea class="pt-wm-input" data-wm-shift-text rows="3" maxlength="600" placeholder="e.g. Mayuri never lost her metal Upa.  ·  Leave empty to just shift the meter."></textarea>
            </label>
            <label class="pt-wm-shift-field">
                <span>Land on <small>optional · now ${esc(model.current)}</small></span>
                <span class="pt-wm-shift-row">
                    <input type="text" class="pt-wm-input" data-wm-shift-to inputmode="decimal" maxlength="12" placeholder="auto" />
                    <button type="button" class="pt-wm-chip" data-wm-shift-sg title="The Steins;Gate worldline">1.048596</button>
                </span>
            </label>
            <div class="pt-wm-shift-opts">
                <label class="pt-wm-tick"><input type="checkbox" data-wm-shift-cutscene ${getSettings().manualShiftCutscene !== false ? 'checked' : ''} /> <span>Play the cutscene</span></label>
                <label class="pt-wm-tick"><input type="checkbox" data-wm-shift-story ${getSettings().manualShiftStory !== false ? 'checked' : ''} /> <span>Change the story <small>(soft: you approve each step)</small></span></label>
            </div>
            <p class="pt-wm-muted" data-wm-shift-explain></p>
            <div class="pt-wm-shift-go">
                <button type="button" class="pt-wm-btn pt-wm-btn-ghost" data-wm-shift-cancel>Cancel</button>
                <button type="submit" class="pt-wm-btn pt-wm-btn-hot" data-wm-shift-send>⚡ Shift</button>
            </div>
        </form>`;
}

/**
 * Plain words for what the form will do as it's filled in.
 * @param {string} text @param {string} to @param {import('./dmail.js').ShiftCause} cause
 */
function shiftExplain(text, to, cause, o = { cutscene: true, story: true }) {
    const where = to ? `land on <b>${esc(to)}</b>` : 'let the meter pick where it lands';
    const meter = o.cutscene ? 'the meter plays and ' : '';
    const why = cause.kind === 'other'
        ? ` It's recorded as <b>not a D-Mail</b> — ${cause.note ? `caused by <b>${esc(cause.note)}</b>` : 'cause <b>unknown</b>'} — on the map and in what the AI is told, and doesn't count as a D-Mail.`
        : '';
    if (text && o.story) {
        return `The change is worked out${o.cutscene ? ', the meter plays,' : ''} and you approve it, then the lorebook and the card, step by step (soft) — ${where}.${why}`;
    }
    if (text) {
        return `Only the map changes: ${meter}the worldline moves with the change written on it, and nothing in the story changes — ${where}.${why}`;
    }
    return `Nothing changes in the story: ${meter}the worldline moves — ${where}.${why}`;
}

/** @param {HTMLElement} root */
/**
 * Open ⚡ Shift with the change (and a cause other than a D-Mail) already written.
 * @param {HTMLElement} root @param {{ text?: string, why?: string }} fill
 */
function prefillShift(root, fill) {
    const form = /** @type {HTMLFormElement | null} */ (root.querySelector('[data-wm-shift-form]'));
    if (!form) {
        return;
    }
    if (form.hidden) {
        /** @type {HTMLElement | null} */ (root.querySelector('[data-wm-shift-open]'))?.click();
    }
    if (fill.why) {
        /** @type {HTMLElement | null} */ (form.querySelector('[data-wm-shift-cause="other"]'))?.click();
        const why = /** @type {HTMLInputElement | null} */ (form.querySelector('[data-wm-shift-why]'));
        if (why) {
            why.value = fill.why;
            why.dispatchEvent(new Event('input'));
        }
    }
    const text = /** @type {HTMLTextAreaElement | null} */ (form.querySelector('[data-wm-shift-text]'));
    if (text && fill.text) {
        text.value = fill.text;
        text.dispatchEvent(new Event('input'));
        text.focus();
    }
}

function wireShift(root) {
    const form = /** @type {HTMLFormElement | null} */ (root.querySelector('[data-wm-shift-form]'));
    if (!form) {
        return;
    }
    const text = /** @type {HTMLTextAreaElement} */ (form.querySelector('[data-wm-shift-text]'));
    const to = /** @type {HTMLInputElement} */ (form.querySelector('[data-wm-shift-to]'));
    const explain = /** @type {HTMLElement} */ (form.querySelector('[data-wm-shift-explain]'));
    const send = /** @type {HTMLButtonElement} */ (form.querySelector('[data-wm-shift-send]'));
    const why = /** @type {HTMLInputElement} */ (form.querySelector('[data-wm-shift-why]'));
    const whyRow = /** @type {HTMLElement} */ (form.querySelector('[data-wm-shift-why-row]'));
    /** D-Mail (the default) or something else. */
    let causeKind = 'dmail';
    const cause = () => shiftCause({ kind: causeKind, note: why.value });
    const cutsceneBox = /** @type {HTMLInputElement} */ (form.querySelector('[data-wm-shift-cutscene]'));
    const storyBox = /** @type {HTMLInputElement} */ (form.querySelector('[data-wm-shift-story]'));
    const opts = () => ({ cutscene: cutsceneBox.checked, story: storyBox.checked });
    const sync = () => {
        explain.innerHTML = shiftExplain(text.value.trim(), formatDivergence(to.value.trim()) && to.value.trim() ? formatDivergence(to.value.trim()) : '', cause(), opts());
    };
    // Both choices are kept for every shift from here on.
    for (const [box, key] of /** @type {const} */ ([[cutsceneBox, 'manualShiftCutscene'], [storyBox, 'manualShiftStory']])) {
        box.addEventListener('change', () => {
            getSettings()[key] = box.checked;
            saveSettings();
            sync();
        });
    }
    // ✦ Generate: fill the boxes for you to read and edit; nothing shifts until ⚡ Shift.
    const gen = /** @type {HTMLButtonElement} */ (form.querySelector('[data-wm-shift-gen]'));
    const aim = /** @type {HTMLInputElement} */ (form.querySelector('[data-wm-shift-aim]'));
    gen.addEventListener('click', async () => {
        gen.disabled = true;
        send.disabled = true;
        const label = gen.textContent;
        gen.textContent = 'Thinking…';
        try {
            const idea = await generateShiftIdea({ kind: causeKind === 'other' ? 'other' : 'dmail', objective: aim.value });
            if (!idea.change) {
                toast('Nothing came back — try again', 'warning', 'WORLDLINE');
                return;
            }
            text.value = idea.change;
            if (causeKind === 'other' && idea.cause) {
                why.value = idea.cause;
            }
            sync();
            text.focus();
        } catch (err) {
            console.error('[Phone Trigger] shift generation failed', err);
            toast('Generation failed — see the console', 'error', 'WORLDLINE');
        } finally {
            gen.disabled = false;
            send.disabled = false;
            gen.textContent = label;
        }
    });
    form.querySelectorAll('[data-wm-shift-cause]').forEach((b) => b.addEventListener('click', () => {
        causeKind = b.getAttribute('data-wm-shift-cause') === 'other' ? 'other' : 'dmail';
        form.querySelectorAll('[data-wm-shift-cause]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
        whyRow.hidden = causeKind !== 'other';
        if (causeKind === 'other') {
            why.focus();
        }
        sync();
    }));
    why.addEventListener('input', sync);
    const show = (on) => {
        form.hidden = !on;
        root.classList.toggle('pt-wm-shifting', on);
        if (on) {
            sync();
            text.focus();
        }
    };
    root.querySelector('[data-wm-shift-open]')?.addEventListener('click', () => show(form.hidden));
    form.querySelectorAll('[data-wm-shift-cancel]').forEach((b) => b.addEventListener('click', () => show(false)));
    form.querySelector('[data-wm-shift-sg]')?.addEventListener('click', () => {
        to.value = STEINS_GATE_READING;
        sync();
    });
    text.addEventListener('input', sync);
    to.addEventListener('input', sync);
    form.addEventListener('keydown', (e) => {
        e.stopPropagation(); // the chart's arrow keys and 0 must not fire while typing
        if (e.key === 'Escape') {
            e.preventDefault();
            show(false);
        }
    });
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const change = text.value.trim();
        const raw = to.value.trim();
        const chosen = raw ? formatDivergence(raw) : '';
        if (raw && !chosen) {
            toast('Use a reading like 0.571024', 'warning', 'WORLDLINE');
            to.focus();
            return;
        }
        const from = getDivergence();
        if (!change && chosen === from) {
            toast(`The meter already reads ${from}`, 'warning', 'WORLDLINE');
            return;
        }
        send.disabled = true;
        form.classList.add('pt-wm-shift-busy');
        send.textContent = change ? 'Working out what changed…' : chosen ? 'Shifting…' : 'Reading the meter…';
        try {
            await runShift(change, chosen || '', cause(), opts());
        } catch (err) {
            console.error('[Phone Trigger] worldline shift failed', err);
            toast('The shift failed — see the console', 'error', 'WORLDLINE');
            if (dialog) {
                send.disabled = false;
                form.classList.remove('pt-wm-shift-busy');
                send.textContent = '⚡ Shift';
            }
        }
    });
}

/**
 * @param {string} change what changes ('' = nothing: just the meter)
 * @param {string} chosen the reading to land on ('' = the meter picks)
 * @param {import('./dmail.js').ShiftCause} cause a D-Mail, or something else (named or unknown)
 */
async function runShift(change, chosen, cause, o = { cutscene: true, story: true }) {
    const other = cause.kind === 'other';
    const from = getDivergence();
    if (change && o.story) {
        const [{ shiftWorldline }, { presentDmailResult, isPhoneOpen }] = await Promise.all([import('./email.js'), import('./phone.js')]);
        const contextLines = listDmailChatContext(12).map((l) => `${l.name}: ${l.text}`);
        const subject = 'Worldline shift';
        const result = await shiftWorldline(
            { id: `${other ? 'shift' : 'dmail'}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, subject, body: change },
            { sender: other ? '' : getPersonaName(), contextLines, to: chosen || undefined, force: true, mode: 'soft', cause },
        );
        closeWorldlineMap();
        // Soft, whatever D-Mails are set to: you approve the change, then the lorebook and the card.
        await presentDmailResult(result, other
            ? { subject, body: change, forceCutscene: true, cutscene: o.cutscene, mode: 'soft', label: 'WORLDLINE', via: `Worldline shift (${cause.note || 'unknown cause'})` }
            : { subject, body: change, forceCutscene: true, cutscene: o.cutscene, mode: 'soft' });
        // Review screens (Propose, lorebook, card) open on the phone; otherwise come back here.
        if (!isPhoneOpen()) {
            openWorldlineMap({ quiet: true });
        }
        return;
    }
    // Just the meter (and, with a change written, the map notes it): nothing in the story changes.
    const target = chosen || await pickDivergence({ subject: '', body: change }, change || 'Nothing in particular is said to have changed.', from, other ? cause : undefined);
    closeWorldlineMap();
    if (o.cutscene) {
        await playDmailSequence({ from, to: target });
    }
    const res = await addManualShift({ to: target, note: change || 'Worldline shift', cause });
    openWorldlineMap({ quiet: true });
    toast(res.ok ? `Worldline shifted · ${res.from} → ${res.to}` : res.reason, res.ok ? 'success' : 'warning', 'WORLDLINE');
}

/** "Add by hand": a D-Mail fact (the meter stays) and a worldline shift (no fact), separately. */
function manualHtml(model) {
    const names = [getPersonaName(), ...listMailContacts().filter((c) => !isPhoneWaveContact(c.key)).map((c) => c.name)].filter(Boolean);
    return `
        <details class="pt-wm-add-box">
            <summary><h3>Add by hand</h3></summary>
            <div class="pt-wm-add">
                <h4>D-Mail fact</h4>
                <p class="pt-wm-muted">Something that is now true on this worldline, as if a D-Mail made it so. It goes into the story like any other fact; the meter stays where it is.</p>
                <textarea class="pt-wm-input" data-wm-fact rows="3" maxlength="600" placeholder="e.g. Kurisu never went to the ATF conference."></textarea>
                <input type="text" class="pt-wm-input" data-wm-fact-sender list="pt-wm-senders" maxlength="60" placeholder="Sent by (optional)" />
                <datalist id="pt-wm-senders">${[...new Set(names)].map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
                <button type="button" class="pt-wm-btn" data-wm-add-fact>Add fact</button>
            </div>
            <div class="pt-wm-add">
                <h4>Worldline shift</h4>
                <p class="pt-wm-muted">A worldline you were on. No fact is added. <b>Now</b> moves the meter (it reads <b>${esc(model.current)}</b>); <b>earlier</b> slots it into the past after that point and leaves the meter alone.</p>
                <input type="text" class="pt-wm-input" data-wm-shift inputmode="decimal" maxlength="12" placeholder="0.571024" />
                <label class="pt-wm-field"><span>When</span>
                    <select class="pt-wm-input" data-wm-shift-after>
                        <option value="__now">Now — the meter moves here</option>
                        ${positionOptions(model)}
                    </select>
                </label>
                <input type="text" class="pt-wm-input" data-wm-shift-note maxlength="300" placeholder="Note (optional)" />
                <button type="button" class="pt-wm-btn" data-wm-add-shift>Add shift</button>
            </div>
            <div class="pt-wm-add">
                <h4>Starting point</h4>
                <p class="pt-wm-muted">The reading this chat's worldline begins at. ${originSetByHand() ? 'Set by hand.' : 'Now taken from the first one on record.'}</p>
                <input type="text" class="pt-wm-input" data-wm-origin inputmode="decimal" maxlength="12" value="${esc(model.nodes[0]?.to || '')}" placeholder="1.130426" />
                <div class="pt-wm-earlier-tools">
                    <button type="button" class="pt-wm-btn" data-wm-set-origin>Set starting point</button>
                    ${originSetByHand() ? '<button type="button" class="pt-wm-btn pt-wm-btn-ghost" data-wm-reset-origin>Automatic</button>' : ''}
                </div>
            </div>
        </details>`;
}

/** "Earlier, after …" choices: the starting point and every event on record, newest first. */
function positionOptions(model) {
    const real = model.nodes.filter((n) => n.kind !== 'now' && n.id !== 'set');
    const label = (n) => {
        const what = n.kind === 'origin' ? 'the starting point' : nodeTitle(n).toLowerCase();
        const text = n.ev?.text ? ` — ${String(n.ev.text).slice(0, 40)}` : '';
        return `Earlier, after ${what} (${n.to})${text}`;
    };
    return real.slice().reverse()
        .map((n) => `<option value="${esc(n.kind === 'origin' ? '__origin' : n.id)}">${esc(label(n))}</option>`)
        .join('');
}

/** @param {HTMLElement} root */
function wireManual(root) {
    const val = (sel) => /** @type {HTMLInputElement | HTMLTextAreaElement | null} */ (root.querySelector(sel))?.value || '';
    root.querySelector('[data-wm-add-fact]')?.addEventListener('click', async () => {
        const id = await addManualFact({ text: val('[data-wm-fact]'), sender: val('[data-wm-fact-sender]') });
        if (!id) {
            toast('Write what is true now', 'warning', 'WORLDLINE');
            return;
        }
        toast('Fact added to this worldline', 'success', 'WORLDLINE');
        reopen();
    });
    root.querySelector('[data-wm-add-shift]')?.addEventListener('click', async () => {
        const res = await addManualShift({ to: val('[data-wm-shift]'), note: val('[data-wm-shift-note]'), after: val('[data-wm-shift-after]') });
        if (!res.ok) {
            toast(res.reason, 'warning', 'WORLDLINE');
            return;
        }
        toast(res.past ? `Added to the past · ${res.from} → ${res.to} (the meter stays)` : `Worldline shifted · ${res.from} → ${res.to}`, 'success', 'WORLDLINE');
        reopen();
    });
    const origin = async (value) => {
        const res = await setWorldlineOrigin(value);
        if (!res.ok) {
            toast(res.reason, 'warning', 'WORLDLINE');
            return;
        }
        toast(value ? `The worldline starts at ${res.to}` : `Starting point back to automatic (${res.to})`, 'success', 'WORLDLINE');
        reopen();
    };
    root.querySelector('[data-wm-set-origin]')?.addEventListener('click', () => void origin(val('[data-wm-origin]')));
    root.querySelector('[data-wm-reset-origin]')?.addEventListener('click', () => void origin(''));
    root.querySelectorAll('[data-wm-del]').forEach((b) => b.addEventListener('click', async (e) => {
        e.stopPropagation();
        const isFact = b.getAttribute('data-wm-kind') === 'fact';
        if (!confirm(isFact ? 'Remove this fact? It stops being true on this worldline.' : 'Remove this shift? If the meter still shows it, the meter goes back.')) {
            return;
        }
        if (await removeManualEntry(b.getAttribute('data-wm-del') || '')) {
            reopen();
        }
    }));
}

/** "2 binding / 3" for the Convergence summary. @param {{ convergence: any[], binding: any[] }} model */
function cvCount(model) {
    return model.convergence.length ? `${model.binding.length} binding / ${model.convergence.length}` : 'none';
}

let onConvergence = null;

/**
 * Editable convergence points in the rail. Edits redraw the panel (it is one of the
 * `data-pt-convergence` panels) and the fate lines, without rebuilding the map.
 * @param {HTMLElement} root
 * @param {ReturnType<typeof buildModel>} model
 */
function wireConvergence(root, model) {
    const host = /** @type {HTMLElement | null} */ (root.querySelector('.pt-wm-cv-panel'));
    if (host) {
        renderConvergencePanel(host, { readOnly: isWorldlineView() });
    }
    onConvergence = () => {
        model.convergence = getConvergence();
        model.binding = bindingConvergence();
        const count = root.querySelector('[data-wm-cv-count]');
        if (count) {
            count.textContent = cvCount(model);
        }
    };
    document.addEventListener('pt:convergence', onConvergence);
}

export function closeWorldlineMap() {
    opening++;
    teardownDialog();
    // Back to your own records for everything else.
    setWorldlineView(null);
}

/** Take the map off the screen (a redraw puts it straight back). */
function teardownDialog() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (onConvergence) {
        document.removeEventListener('pt:convergence', onConvergence);
        onConvergence = null;
    }
    if (dialog) {
        try {
            dialog.close();
        } catch {
            // already closed
        }
        dialog.remove();
        dialog = null;
    }
}

// —— Model ——

function buildModel() {
    const log = getWorldlineLog();
    const current = currentReading();
    const facts = getAllFacts();
    const cancelledDmails = new Set(facts.filter((f) => f.cancelled).map((f) => f.dmailId));
    /** @type {MapNode[]} */
    const nodes = [];
    const first = originReading(log);
    nodes.push({ id: 'origin', kind: 'origin', x: 0, from: first, to: first });
    let reading = first;
    let x = 0;
    for (const ev of log) {
        x += 1;
        const from = ev.from || reading;
        const to = ev.type === 'leap' ? from : (ev.to || from);
        nodes.push({
            id: ev.id,
            kind: ev.type === 'leap' ? 'leap' : ev.type === 'cancel' ? 'cancel' : 'dmail',
            x,
            from,
            to,
            ev,
            cancelled: ev.type === 'dmail' && (Boolean(ev.unapplied) || (ev.factId ? getAllFacts().some((f) => f.id === ev.factId && f.cancelled) : cancelledDmails.has(ev.dmailId))),
        });
        reading = to;
    }
    if (current !== reading) {
        x += 1;
        nodes.push({ id: 'set', kind: 'dmail', x, from: reading, to: current, ev: { type: 'set', text: 'Reading set by hand' } });
        reading = current;
    }
    nodes.push({ id: 'now', kind: 'now', x: x + 0.75, from: current, to: current });

    // Fields present, highest on top.
    const readings = new Set(nodes.flatMap((n) => [n.from, n.to]).filter(Boolean));
    // Steins;Gate (1.048596) gets its own band between beta and alpha.
    const fields = [...new Set([...readings].map(bandOf))].sort((a, b) => b - a);
    /** distinct readings per field, ascending, for rank spacing */
    const perField = new Map(fields.map((f) => [f, [...readings].filter((r) => bandOf(r) === f).map(Number).sort((a, b) => a - b)]));

    // Ghost links: a cancel points back to the D-Mails it undid.
    const links = [];
    for (const n of nodes) {
        if (n.kind === 'cancel' && Array.isArray(n.ev?.cancels)) {
            for (const fid of n.ev.cancels) {
                const fact = facts.find((f) => f.id === fid);
                const target = nodes.find((m) => m.kind === 'dmail' && (m.ev?.factId === fid || (fact && m.ev?.dmailId === fact.dmailId)));
                if (target) {
                    links.push({ from: n, to: target });
                }
            }
        }
    }
    const stats = {
        dmails: nodes.filter((n) => n.kind === 'dmail' && n.id !== 'set' && n.ev?.type !== 'set' && !n.ev?.unapplied && !notByDmail(n.ev)).length,
        undone: nodes.filter((n) => n.cancelled && !n.ev?.unapplied).length + nodes.filter((n) => n.kind === 'cancel').length,
        leaps: nodes.filter((n) => n.kind === 'leap').length,
    };
    return { nodes, fields, perField, links, current, maxX: x + 0.75, stats, convergence: getConvergence(), binding: bindingConvergence() };
}

// —— Shell ——

function fieldName(f) {
    if (f === STEINS_GATE_BAND) {
        return `Steins;Gate · ${STEINS_GATE_READING}`;
    }
    return f < 0 ? 'Ω · Omega (−0.x)' : `${GREEK[f] || f} · ${f}.x`;
}

function nodeTitle(n) {
    switch (n.kind) {
        case 'origin':
            return originSetByHand() ? 'Starting point · set by hand' : 'Origin';
        case 'now':
            return 'You are here';
        case 'leap':
            return `Time leap${n.ev?.leaper ? ` · ${n.ev.leaper}` : ''}`;
        case 'cancel':
            return notByDmail(n.ev) ? `Change undone · ${causeWords(n.ev)}` : 'D-Mail undone';
        default:
            if (n.ev?.type === 'set') {
                if (!n.ev.manual) {
                    return 'Reading set';
                }
                // Shifts by hand say what caused them (older ones, before there was a choice, don't).
                return `Worldline shift · by hand${n.ev.cause === 'dmail' ? ' · D-Mail' : notByDmail(n.ev) ? ` · ${causeWords(n.ev)}` : ''}`;
            }
            if (notByDmail(n.ev)) {
                return `Worldline shift · ${causeWords(n.ev)}`;
            }
            return `${n.ev?.manual ? 'D-Mail fact' : 'D-Mail'}${n.ev?.sender ? ` · ${n.ev.sender}` : ''}${n.ev?.manual ? ' · by hand' : ''}`;
    }
}

/** "◉ Kurisu (flashes), Ruka (déjà vu)": who sensed an event. @param {any} ev */
function witnessHtml(ev) {
    if (!ev?.id || !steinerOn()) {
        return '';
    }
    const who = witnessesOf(ev.id);
    if (!who.length) {
        return '';
    }
    const words = ['', 'déjà vu', 'flashes', 'remembers'];
    return `<span class="pt-wm-ev-rs" title="Reading Steiner: who sensed this shift">◉ ${esc(who.map((w) => `${w.name} (${words[w.level]})`).join(', '))}</span>`;
}

function shellHtml(model) {
    const events = model.nodes.filter((n) => n.kind !== 'now');
    const readOnly = isWorldlineView();
    return `
        <div class="pt-wm-frame">
            <header class="pt-wm-head">
                <div class="pt-wm-title">
                    <span class="pt-wm-kicker">${readOnly ? "THE HOST'S WORLDLINE · READ ONLY" : 'FUTURE GADGET LAB · READING STEINER LOG'}</span>
                    <h2>WORLDLINE MAP</h2>
                </div>
                <canvas class="pt-wm-meter" aria-label="Current divergence ${esc(model.current)}"></canvas>
                <div class="pt-wm-stats">
                    <span><b>${model.stats.dmails}</b> D-Mail${model.stats.dmails === 1 ? '' : 's'}</span>
                    <span><b>${model.stats.undone}</b> undone</span>
                    <span><b>${model.stats.leaps}</b> leap${model.stats.leaps === 1 ? '' : 's'}</span>
                </div>
                ${readOnly ? '' : '<button type="button" class="pt-wm-shift-open" data-wm-shift-open aria-haspopup="dialog" title="Shift the worldline by hand">⚡ SHIFT</button>'}
                <button type="button" class="pt-wm-rail-toggle" data-wm-rail aria-label="Show the log">LOG</button>
                <button type="button" class="pt-wm-close" data-wm-close aria-label="Close">×</button>
            </header>
            <div class="pt-wm-body">
                <div class="pt-wm-stage">
                    <canvas class="pt-wm-canvas" tabindex="0" aria-label="Worldline chart. Arrow keys step through events."></canvas>
                    <div class="pt-wm-card" hidden></div>
                    <div class="pt-wm-hint">drag to pan · scroll or pinch to zoom · ← → step · 0 reset</div>
                    ${readOnly ? '' : shiftPanelHtml(model)}
                    ${events.length <= 1 ? '<div class="pt-wm-empty">No D-Mails on this timeline yet.<br><small>Send one to PhoneWave and the worldline will move.</small></div>' : ''}
                </div>
                <aside class="pt-wm-rail">
                    <section>
                        <h3>Timeline</h3>
                        <ol class="pt-wm-events">
                            ${events.map((n) => `
                            <li class="${n.ev?.manual ? 'pt-wm-ev-li-manual' : ''}"><button type="button" data-wm-node="${esc(n.id)}" class="pt-wm-ev pt-wm-ev-${n.kind} ${n.ev?.manual ? 'pt-wm-ev-manual' : ''} ${n.cancelled ? 'pt-wm-ev-ghost' : ''}">
                                <span class="pt-wm-ev-k">${esc(nodeTitle(n))}</span>
                                <span class="pt-wm-ev-r">${n.from !== n.to ? `${esc(n.from)} → ${esc(n.to)}` : esc(n.to)}${n.ev?.estimated ? ' <small>(est.)</small>' : ''}</span>
                                ${n.ev?.text ? `<span class="pt-wm-ev-t">${esc(n.ev.text)}</span>` : ''}
                                ${readOnly ? '' : witnessHtml(n.ev)}
                            </button>${n.ev?.manual && !readOnly ? `<button type="button" class="pt-wm-ev-del" data-wm-del="${esc(n.id)}" data-wm-kind="${n.ev.factId ? 'fact' : 'shift'}" title="Remove" aria-label="Remove">×</button>` : ''}</li>`).join('')}
                        </ol>
                    </section>
                    ${readOnly ? '' : manualHtml(model)}
                    <section id="pt-wm-earlier">
                        <h3>Earlier D-Mails</h3>
                        ${earlierHtml()}
                    </section>
                    ${steinerOn() && !readOnly ? `<details class="pt-wm-rs-box">
                        <summary><h3>Reading Steiner</h3></summary>
                        <p class="pt-wm-muted">Who keeps a trace when the worldline shifts. You always remember.</p>
                        <div class="pp-rs-panel pt-wm-rs-panel"></div>
                    </details>` : ''}
                    <details class="pt-wm-cv-box">
                        <summary><h3>Convergence <small data-wm-cv-count>${esc(cvCount(model))}</small></h3></summary>
                        <p class="pt-wm-muted">Outcomes this worldline keeps reaching, until it crosses into another field.</p>
                        <div class="pp-convergence-panel pt-wm-cv-panel"></div>
                    </details>
                </aside>
            </div>
        </div>`;
}

// —— Scene ——

/**
 * @param {HTMLDialogElement} root
 * @param {ReturnType<typeof buildModel>} model
 */
function startScene(root, model) {
    const canvas = /** @type {HTMLCanvasElement} */ (root.querySelector('.pt-wm-canvas'));
    const card = /** @type {HTMLElement} */ (root.querySelector('.pt-wm-card'));
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const start = performance.now();
    const grain = makeGrain();
    const threads = makeThreads(model.fields);
    /** @type {{ x: number, y: number, vx: number, vy: number, life: number, hue: number }[]} */
    const sparks = [];
    let lastT = 0;
    const sparked = new Set();
    const view = { x0: -0.6, x1: model.maxX + 0.6 };
    const fullView = { ...view };
    {
        // Narrow screens open on the most recent events (pan left for the rest).
        const plotCss = canvas.clientWidth * 0.8;
        const fits = Math.max(3, Math.floor(plotCss / 95));
        if (model.maxX + 1.2 > fits) {
            view.x1 = model.maxX + 0.6;
            view.x0 = view.x1 - fits;
        }
    }
    let hover = null;
    let selected = null;
    let W = 0;
    let H = 0;
    let dpr = 1;

    const layout = () => {
        // Room for the field names (β / FIELD 1.x, S;G / STEINS;GATE) in CSS pixels, whatever the
        // screen density; never more than a quarter of a narrow screen.
        const pad = { l: Math.min(150 * dpr, Math.max(W * 0.17, 92 * dpr), W * 0.25), r: 40 * dpr, t: 40 * dpr, b: 46 * dpr };
        return { pad, plotW: W - pad.l - pad.r, plotH: H - pad.t - pad.b };
    };
    const sx = (x) => {
        const { pad, plotW } = layout();
        return pad.l + ((x - view.x0) / (view.x1 - view.x0)) * plotW;
    };
    /** Band geometry per field. */
    const bands = () => {
        const { pad, plotH } = layout();
        const n = model.fields.length;
        const gap = n > 1 ? Math.min(46 * dpr, plotH * 0.12) : 0;
        const bh = (plotH - gap * (n - 1)) / n;
        return model.fields.map((f, i) => ({ f, top: pad.t + i * (bh + gap), h: bh }));
    };
    const sy = (reading) => {
        const r = Number(reading);
        const f = bandOf(reading);
        const band = bands().find((b) => b.f === f) || bands()[0];
        const list = model.perField.get(f) || [r];
        const rank = (list.indexOf(r) + 1) / (list.length + 1);
        const lin = r - Math.floor(f);
        const t = list.length > 1 ? 0.55 * rank + 0.45 * lin : 0.5;
        return band.top + band.h * (0.9 - 0.8 * t);
    };

    // Path through the nodes: horizontal runs, vertical jumps.
    const pathPoints = () => {
        const pts = [];
        const nodes = model.nodes;
        for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            const x = sx(n.x);
            if (i === 0) {
                pts.push({ x, y: sy(n.to), node: n });
                continue;
            }
            pts.push({ x, y: sy(n.from), node: null });
            if (n.from !== n.to) {
                pts.push({ x, y: sy(n.to), node: n, jump: true });
            } else {
                pts.push({ x, y: sy(n.to), node: n });
            }
        }
        return pts;
    };

    const resize = () => {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        W = Math.max(1, Math.round(canvas.clientWidth * dpr));
        H = Math.max(1, Math.round(canvas.clientHeight * dpr));
        if (canvas.width !== W || canvas.height !== H) {
            canvas.width = W;
            canvas.height = H;
        }
    };

    const frame = () => {
        if (!dialog) {
            return;
        }
        resize();
        const t = (performance.now() - start) / 1000;
        const intro = reduce ? 1 : Math.min(1, t / 2.4);
        drawBackdrop(ctx, W, H, t, dpr);
        drawBands(ctx, bands(), layout(), t, dpr, model, threads, reduce);
        drawFateLines(ctx, bands(), layout(), model, t, dpr);
        const pts = pathPoints();
        const lay = layout();
        ctx.save();
        ctx.beginPath();
        ctx.rect(lay.pad.l - 6 * dpr, 0, W - lay.pad.l + 6 * dpr, H);
        ctx.clip();
        drawGhostLinks(ctx, model.links, sx, sy, t, dpr);
        const head = drawTrace(ctx, pts, intro, t, dpr, reduce);
        // Sparks when the trace reaches a jump.
        if (!reduce) {
            for (const p of pts) {
                if (p.jump && p.node && !sparked.has(p.node.id) && head.passed.has(p.node.id)) {
                    sparked.add(p.node.id);
                    burst(sparks, p.x, p.y, hueFor(p.node.to), dpr);
                }
            }
            stepSparks(ctx, sparks, dpr, Math.min(0.05, Math.max(0.001, t - lastT)));
        }
        drawNodes(ctx, model, pts, sx, sy, intro, t, dpr, hover, selected, head, lay);
        drawAxis(ctx, model, sx, layout(), dpr);
        ctx.restore();
        drawOverlay(ctx, W, H, t, grain, dpr);
        lastT = t;
        raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    // —— Interaction ——
    const nodeAt = (px, py) => {
        let best = null;
        let bestD = 22 * dpr;
        for (const n of model.nodes) {
            const d = Math.hypot(sx(n.x) - px, sy(n.to) - py);
            if (d < bestD) {
                bestD = d;
                best = n;
            }
        }
        return best;
    };
    const showCard = (n, pin = false) => {
        if (!n) {
            card.hidden = true;
            return;
        }
        const ev = n.ev || {};
        const field = bandOf(n.from) !== bandOf(n.to) ? `<div class="pt-wm-card-cross">crossed ${esc(fieldName(bandOf(n.from)))} → ${esc(fieldName(bandOf(n.to)))}</div>` : '';
        card.innerHTML = `
            <div class="pt-wm-card-k">${esc(nodeTitle(n))}${n.cancelled ? ' · <span class="pt-wm-card-ghost">undone</span>' : ''}</div>
            <div class="pt-wm-card-r">${n.from !== n.to ? `${esc(n.from)} <span>→</span> ${esc(n.to)}` : esc(n.to)}</div>
            ${field}
            ${ev.estimated ? '<div class="pt-wm-card-m">Reading estimated — sent before readings were recorded.</div>' : ''}
            ${ev.text ? `<div class="pt-wm-card-t">${esc(ev.text)}</div>` : n.kind === 'now' ? '<div class="pt-wm-card-t">The worldline you are on.</div>' : ''}
            ${ev.storyTime ? `<div class="pt-wm-card-m">${esc(formatStoryTime(ev.storyTime))}${ev.storyTo ? ` → ${esc(formatStoryTime(ev.storyTo))}` : ''}</div>` : ''}
            ${pin ? '' : ''}`;
        card.hidden = false;
        const rect = canvas.getBoundingClientRect();
        const cx = sx(n.x) / dpr;
        const cy = sy(n.to) / dpr;
        const cw = card.offsetWidth || 240;
        const ch = card.offsetHeight || 100;
        let left = cx + 18;
        if (left + cw > rect.width - 8) {
            left = cx - cw - 18;
        }
        let top = cy - ch - 16;
        if (top < 8) {
            top = cy + 18;
        }
        card.style.left = `${Math.max(8, left)}px`;
        card.style.top = `${Math.max(8, Math.min(rect.height - ch - 8, top))}px`;
    };
    const select = (n) => {
        selected = n;
        showCard(n, true);
        root.querySelectorAll('[data-wm-node]').forEach((b) => b.classList.toggle('pt-wm-ev-on', b.getAttribute('data-wm-node') === n?.id));
        if (n) {
            // Keep it in view.
            const span = view.x1 - view.x0;
            if (n.x < view.x0 + span * 0.1 || n.x > view.x1 - span * 0.1) {
                view.x0 = n.x - span / 2;
                view.x1 = n.x + span / 2;
            }
            // Scroll the rail itself (never scrollIntoView: on phones the rail is a hidden bottom
            // sheet, and scrolling it into view shifted the whole map off its close button).
            const rail = /** @type {HTMLElement | null} */ (root.querySelector('.pt-wm-rail'));
            const item = /** @type {HTMLElement | null} */ (root.querySelector(`[data-wm-node="${CSS.escape(n.id)}"]`));
            if (rail && item) {
                const top = item.offsetTop - rail.offsetTop;
                if (top < rail.scrollTop || top + item.offsetHeight > rail.scrollTop + rail.clientHeight) {
                    rail.scrollTop = Math.max(0, top - rail.clientHeight / 3);
                }
            }
            root.scrollTop = 0;
        }
    };

    /** @type {Map<number, { x: number, y: number }>} */
    const pointers = new Map();
    let drag = null;
    let pinch = null;
    canvas.addEventListener('pointerdown', (e) => {
        canvas.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
        if (pointers.size === 2) {
            const [a, b] = [...pointers.values()];
            pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), v: { ...view }, mid: (a.x + b.x) / 2 };
            drag = null;
        } else {
            drag = { x: e.offsetX, v: { ...view }, moved: false };
        }
    });
    canvas.addEventListener('pointermove', (e) => {
        if (pointers.has(e.pointerId)) {
            pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
        }
        if (pinch && pointers.size === 2) {
            const [a, b] = [...pointers.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
            zoomAt(pinch.mid, pinch.d / d, pinch.v);
            return;
        }
        if (drag) {
            const { plotW } = layout();
            const dx = ((e.offsetX - drag.x) * dpr / plotW) * (drag.v.x1 - drag.v.x0);
            if (Math.abs(e.offsetX - drag.x) > 3) {
                drag.moved = true;
            }
            view.x0 = drag.v.x0 - dx;
            view.x1 = drag.v.x1 - dx;
            return;
        }
        const n = nodeAt(e.offsetX * dpr, e.offsetY * dpr);
        hover = n;
        canvas.style.cursor = n ? 'pointer' : 'grab';
        if (!selected) {
            showCard(n);
        }
    });
    const end = (e) => {
        pointers.delete(e.pointerId);
        if (pointers.size < 2) {
            pinch = null;
        }
        if (drag && !drag.moved) {
            const n = nodeAt(e.offsetX * dpr, e.offsetY * dpr);
            select(n);
        }
        drag = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => {
        hover = null;
        if (!selected) {
            card.hidden = true;
        }
    });
    const zoomAt = (px, factor, base = view) => {
        const { pad, plotW } = layout();
        const span = base.x1 - base.x0;
        const at = base.x0 + ((px * dpr - pad.l) / plotW) * span;
        const next = Math.max(1.2, Math.min((fullView.x1 - fullView.x0) * 1.6, span * factor));
        view.x0 = at - ((at - base.x0) / span) * next;
        view.x1 = view.x0 + next;
    };
    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        zoomAt(e.offsetX, Math.exp(e.deltaY * 0.0015));
    }, { passive: false });
    canvas.addEventListener('keydown', (e) => {
        const order = model.nodes;
        const i = selected ? order.indexOf(selected) : -1;
        if (e.key === 'ArrowRight') {
            select(order[Math.min(order.length - 1, i + 1)]);
        } else if (e.key === 'ArrowLeft') {
            select(order[Math.max(0, i - 1)]);
        } else if (e.key === '0' || e.key === 'Home') {
            Object.assign(view, fullView);
        } else {
            return;
        }
        e.preventDefault();
    });
    root.querySelectorAll('[data-wm-node]').forEach((btn) => {
        btn.addEventListener('click', () => {
            select(model.nodes.find((n) => n.id === btn.getAttribute('data-wm-node')) || null);
            root.classList.remove('pt-wm-rail-open');
        });
    });
    root.querySelector('[data-wm-rail]')?.addEventListener('click', () => root.classList.toggle('pt-wm-rail-open'));
    canvas.focus({ preventScroll: true });
}

function hueFor(reading) {
    return bandHue(bandOf(reading));
}

// —— Drawing ——

function drawBackdrop(ctx, W, H, t, dpr) {
    const g = ctx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
    g.addColorStop(0, '#0b1a2e');
    g.addColorStop(0.55, '#06101e');
    g.addColorStop(1, '#020509');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Oscilloscope graticule
    const step = 26 * dpr;
    const drift = (t * 6 * dpr) % step;
    ctx.lineWidth = 1;
    for (let x = -drift; x < W; x += step) {
        const major = Math.round((x + drift) / step) % 5 === 0;
        ctx.strokeStyle = major ? 'rgba(120,170,255,0.085)' : 'rgba(120,170,255,0.035)';
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, 0);
        ctx.lineTo(Math.round(x) + 0.5, H);
        ctx.stroke();
    }
    for (let y = 0; y < H; y += step) {
        const major = Math.round(y / step) % 5 === 0;
        ctx.strokeStyle = major ? 'rgba(120,170,255,0.085)' : 'rgba(120,170,255,0.035)';
        ctx.beginPath();
        ctx.moveTo(0, Math.round(y) + 0.5);
        ctx.lineTo(W, Math.round(y) + 0.5);
        ctx.stroke();
    }
}

function makeThreads(fields) {
    const out = [];
    let seed = 1337;
    const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };
    for (const f of fields) {
        for (let i = 0; i < 16; i++) {
            out.push({ f, y: 0.06 + rnd() * 0.88, speed: 0.15 + rnd() * 0.6, dash: 4 + rnd() * 30, gap: 6 + rnd() * 40, alpha: 0.04 + rnd() * 0.08, phase: rnd() * 100 });
        }
    }
    return out;
}

function drawBands(ctx, bands, layout, t, dpr, model, threads, reduce) {
    const { pad, plotW } = layout;
    const curField = bandOf(model.current);
    for (const b of bands) {
        const hue = bandHue(b.f);
        const on = b.f === curField;
        const g = ctx.createLinearGradient(0, b.top, 0, b.top + b.h);
        g.addColorStop(0, `hsla(${hue},70%,45%,${on ? 0.11 : 0.05})`);
        g.addColorStop(0.5, `hsla(${hue},70%,40%,${on ? 0.05 : 0.025})`);
        g.addColorStop(1, `hsla(${hue},70%,45%,${on ? 0.11 : 0.05})`);
        ctx.fillStyle = g;
        ctx.fillRect(pad.l, b.top, plotW, b.h);
        // Edges
        ctx.strokeStyle = `hsla(${hue},80%,60%,${on ? 0.4 : 0.18})`;
        ctx.lineWidth = 1 * dpr;
        ctx.setLineDash([2 * dpr, 6 * dpr]);
        ctx.beginPath();
        ctx.moveTo(pad.l, b.top);
        ctx.lineTo(pad.l + plotW, b.top);
        ctx.moveTo(pad.l, b.top + b.h);
        ctx.lineTo(pad.l + plotW, b.top + b.h);
        ctx.stroke();
        ctx.setLineDash([]);
        // Other worldlines in this field: faint threads drifting past
        ctx.save();
        ctx.beginPath();
        ctx.rect(pad.l, b.top, plotW, b.h);
        ctx.clip();
        for (const th of threads) {
            if (th.f !== b.f) {
                continue;
            }
            const y = b.top + th.y * b.h;
            ctx.strokeStyle = `hsla(${hue},80%,72%,${th.alpha * (on ? 1.3 : 0.8)})`;
            ctx.lineWidth = 1 * dpr;
            ctx.setLineDash([th.dash * dpr, th.gap * dpr]);
            ctx.lineDashOffset = reduce ? 0 : -(t * th.speed * 40 + th.phase) * dpr;
            ctx.beginPath();
            ctx.moveTo(pad.l, y);
            ctx.lineTo(pad.l + plotW, y);
            ctx.stroke();
        }
        ctx.setLineDash([]);
        // Scanline sweeping down the band
        if (!reduce) {
            const sy = b.top + ((t * 0.12 + b.f * 0.37) % 1) * b.h;
            const sg = ctx.createLinearGradient(0, sy - 18 * dpr, 0, sy);
            sg.addColorStop(0, `hsla(${hue},90%,70%,0)`);
            sg.addColorStop(1, `hsla(${hue},90%,70%,${on ? 0.09 : 0.04})`);
            ctx.fillStyle = sg;
            ctx.fillRect(pad.l, sy - 18 * dpr, plotW, 18 * dpr);
        }
        ctx.restore();
        // Label: big faint letter + caption
        ctx.save();
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'right';
        ctx.fillStyle = `hsla(${hue},85%,70%,${on ? 0.85 : 0.45})`;
        ctx.shadowColor = `hsla(${hue},90%,60%,0.6)`;
        ctx.shadowBlur = 16 * dpr;
        const sg = b.f === STEINS_GATE_BAND;
        // Right-aligned to the plot, and never wider than the margin (shrunk to fit if need be).
        const right = pad.l - Math.min(18 * dpr, pad.l * 0.14);
        const room = right - 6 * dpr;
        const fit = (text, size, font) => {
            ctx.font = font(size);
            const w = ctx.measureText(text).width;
            if (w > room) {
                ctx.font = font(Math.max(6 * dpr, Math.floor(size * room / w)));
            }
        };
        const letter = bandLetter(b.f);
        fit(letter, Math.round(Math.min((sg ? 34 : 64) * dpr, b.h * (sg ? 0.3 : 0.42))), (px) => `${px}px "Times New Roman", serif`);
        ctx.fillText(letter, right, b.top + b.h * 0.45);
        ctx.shadowBlur = 0;
        const caption = sg ? 'STEINS;GATE' : b.f < 0 ? 'FIELD Ω (−)' : `FIELD ${b.f}.x`;
        fit(caption, Math.round(9.5 * dpr), (px) => `600 ${px}px "IBM Plex Mono", Consolas, monospace`);
        ctx.fillStyle = `hsla(${hue},40%,80%,${on ? 0.8 : 0.45})`;
        ctx.fillText(caption, right, b.top + b.h * 0.45 + Math.min(40 * dpr, b.h * 0.3));
        ctx.restore();
    }
}

function drawFateLines(ctx, bands, layout, model, t, dpr) {
    const { pad, plotW } = layout;
    const byField = new Map();
    for (const c of model.convergence) {
        if (!c.active) {
            continue;
        }
        const list = byField.get(c.field) || [];
        list.push(c);
        byField.set(c.field, list);
    }
    for (const b of bands) {
        const list = byField.get(b.f) || [];
        list.forEach((c, i) => {
            const y = b.top + b.h - (10 + i * 15) * dpr;
            const binding = model.binding.some((x) => x.id === c.id);
            ctx.strokeStyle = binding ? `rgba(201,160,255,${0.45 + 0.15 * Math.sin(t * 2 + i)})` : 'rgba(201,160,255,0.18)';
            ctx.lineWidth = 1.2 * dpr;
            ctx.setLineDash([1 * dpr, 5 * dpr]);
            ctx.beginPath();
            ctx.moveTo(pad.l, y);
            ctx.lineTo(pad.l + plotW, y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.font = `500 ${Math.round(9 * dpr)}px "IBM Plex Mono", Consolas, monospace`;
            ctx.fillStyle = binding ? 'rgba(220,195,255,0.85)' : 'rgba(220,195,255,0.35)';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'bottom';
            const label = `⟡ ${c.text}${c.reached ? `  ×${c.reached}` : ''}`;
            ctx.fillText(label.length > 70 ? `${label.slice(0, 69)}…` : label, pad.l + plotW - 6 * dpr, y - 2 * dpr);
        });
    }
}

function drawGhostLinks(ctx, links, sx, sy, t, dpr) {
    for (const { from, to } of links) {
        const x1 = sx(from.x);
        const y1 = sy(from.to);
        const x2 = sx(to.x);
        const y2 = sy(to.to);
        const lift = Math.max(40 * dpr, Math.abs(x1 - x2) * 0.25);
        ctx.strokeStyle = 'rgba(255,150,90,0.38)';
        ctx.lineWidth = 1.3 * dpr;
        ctx.setLineDash([5 * dpr, 6 * dpr]);
        ctx.lineDashOffset = -t * 18 * dpr;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.bezierCurveTo(x1, Math.min(y1, y2) - lift, x2, Math.min(y1, y2) - lift, x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
    }
}

/** Seeded jitter for lightning so it flickers but keeps its shape. */
function bolt(x, y1, y2, seed, t, dpr) {
    const pts = [];
    const steps = Math.max(4, Math.round(Math.abs(y2 - y1) / (14 * dpr)));
    let s = seed;
    for (let i = 0; i <= steps; i++) {
        s = (s * 9301 + 49297) % 233280;
        const base = (s / 233280 - 0.5) * 2;
        const flick = Math.sin(t * 23 + i * 1.7 + seed) * 0.35;
        const amp = i === 0 || i === steps ? 0 : (7 * dpr) * (base + flick);
        pts.push({ x: x + amp, y: y1 + ((y2 - y1) * i) / steps });
    }
    return pts;
}

function seedOf(id) {
    let h = 7;
    for (let i = 0; i < id.length; i++) {
        h = (h * 31 + id.charCodeAt(i)) % 100000;
    }
    return h;
}

/**
 * The worldline you lived: glowing runs, lightning jumps; revealed by `intro` (0..1).
 * @returns {{ x: number, y: number, passed: Set<string> }}
 */
function drawTrace(ctx, pts, intro, t, dpr, reduce) {
    // Total length for the reveal
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
        total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
    const limit = total * intro;
    const passed = new Set();
    const segs = [];
    let acc = 0;
    let head = { x: pts[0]?.x || 0, y: pts[0]?.y || 0 };
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (acc >= limit) {
            break;
        }
        const frac = Math.min(1, (limit - acc) / (len || 1));
        const end = { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac };
        segs.push({ a, b: end, jump: Boolean(b.jump), full: frac >= 1, node: b.node, reading: b.node?.to });
        if (frac >= 1 && b.node) {
            passed.add(b.node.id);
        }
        head = end;
        acc += len;
    }
    if (pts[0]?.node) {
        passed.add(pts[0].node.id);
    }
    const passes = [
        { w: 9, a: 0.07, blur: 22 },
        { w: 4, a: 0.22, blur: 10 },
        { w: 1.6, a: 0.95, blur: 0 },
    ];
    for (const pass of passes) {
        for (const s of segs) {
            const hue = hueFor(s.reading || '0');
            const ghost = s.node?.cancelled;
            ctx.strokeStyle = pass.blur === 0
                ? `hsla(${hue},100%,${ghost ? 70 : 82}%,${pass.a * (ghost ? 0.55 : 1)})`
                : `hsla(${hue},100%,60%,${pass.a})`;
            ctx.lineWidth = pass.w * dpr;
            ctx.shadowColor = `hsla(${hue},100%,60%,0.9)`;
            ctx.shadowBlur = pass.blur * dpr;
            ctx.lineCap = 'round';
            ctx.beginPath();
            if (s.jump) {
                const seed = seedOf(s.node?.id || 'x');
                const bp = bolt(s.a.x, s.a.y, s.b.y, seed, reduce ? 0 : t, dpr);
                ctx.moveTo(bp[0].x, bp[0].y);
                for (const p of bp.slice(1)) {
                    ctx.lineTo(p.x, p.y);
                }
            } else {
                ctx.moveTo(s.a.x, s.a.y);
                ctx.lineTo(s.b.x, s.b.y);
            }
            ctx.stroke();
        }
    }
    ctx.shadowBlur = 0;
    // Chromatic fringe on the core for the CRT feel
    ctx.globalCompositeOperation = 'lighter';
    for (const [dx, col] of [[-1.2, 'rgba(255,40,60,0.10)'], [1.2, 'rgba(40,160,255,0.10)']]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4 * dpr;
        ctx.beginPath();
        for (const s of segs) {
            if (s.jump) {
                continue;
            }
            ctx.moveTo(s.a.x + dx * dpr, s.a.y);
            ctx.lineTo(s.b.x + dx * dpr, s.b.y);
        }
        ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    // Writing head while the trace draws
    if (intro < 1) {
        ctx.fillStyle = '#fff';
        ctx.shadowColor = '#9cf';
        ctx.shadowBlur = 18 * dpr;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 3 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }
    return { ...head, passed };
}

function burst(sparks, x, y, hue, dpr) {
    for (let i = 0; i < 34; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = (1.5 + Math.random() * 4.5) * dpr;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5 * dpr, life: 1, hue });
    }
}

function stepSparks(ctx, sparks, dpr, dt) {
    const k = dt * 60; // frames' worth at 60 fps
    ctx.globalCompositeOperation = 'lighter';
    for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx * k;
        s.y += s.vy * k;
        s.vy += 0.12 * dpr * k;
        s.vx *= Math.pow(0.97, k);
        s.life -= 0.022 * k;
        if (s.life <= 0) {
            sparks.splice(i, 1);
            continue;
        }
        ctx.strokeStyle = `hsla(${s.hue},100%,${70 + 25 * s.life}%,${s.life})`;
        ctx.lineWidth = 1.4 * dpr;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 2, s.y - s.vy * 2);
        ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
}

function drawNodes(ctx, model, pts, sx, sy, intro, t, dpr, hover, selected, head, lay) {
    const labelW = 96 * dpr;
    const labelH = 30 * dpr;
    let flip = false;
    /** @type {{ x: number, y: number, w: number, h: number }[]} */
    const placed = [];
    const free = (r) => !placed.some((q) => r.x < q.x + q.w && r.x + r.w > q.x && r.y < q.y + q.h && r.y + r.h > q.y);
    // The "you are here" readout claims its spot first.
    const nowNode = model.nodes.find((n) => n.kind === 'now');
    if (nowNode && intro >= 1) {
        const nx = sx(nowNode.x);
        const ny = sy(nowNode.to);
        placed.push({ x: nx - labelW * 0.6, y: ny - 40 * dpr - labelH * 0.6, w: labelW * 1.2, h: labelH * 1.2 + 70 * dpr });
    }
    for (const n of model.nodes) {
        if (!head.passed.has(n.id) && n.kind !== 'now') {
            continue;
        }
        if (n.kind === 'now' && intro < 1) {
            continue;
        }
        const x = sx(n.x);
        const y = sy(n.to);
        const hue = hueFor(n.to);
        const hot = n === hover || n === selected;
        ctx.save();
        if (n.kind === 'now') {
            // Pulsing marker with a radar sweep
            for (let k = 0; k < 3; k++) {
                const ph = ((t * 0.6 + k / 3) % 1);
                ctx.strokeStyle = `hsla(${hue},100%,70%,${0.5 * (1 - ph)})`;
                ctx.lineWidth = 1.2 * dpr;
                ctx.beginPath();
                ctx.arc(x, y, (6 + ph * 30) * dpr, 0, Math.PI * 2);
                ctx.stroke();
            }
            const a = t * 1.6;
            const sweep = ctx.createConicGradient ? ctx.createConicGradient(a, x, y) : null;
            if (sweep) {
                sweep.addColorStop(0, `hsla(${hue},100%,70%,0.35)`);
                sweep.addColorStop(0.12, `hsla(${hue},100%,70%,0)`);
                sweep.addColorStop(1, `hsla(${hue},100%,70%,0)`);
                ctx.fillStyle = sweep;
                ctx.beginPath();
                ctx.arc(x, y, 34 * dpr, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.fillStyle = '#fff';
            ctx.shadowColor = `hsl(${hue},100%,65%)`;
            ctx.shadowBlur = 20 * dpr;
            ctx.beginPath();
            ctx.arc(x, y, 4.5 * dpr, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.font = `600 ${Math.round(9 * dpr)}px "IBM Plex Mono", Consolas, monospace`;
            ctx.fillStyle = `hsla(${hue},80%,85%,0.9)`;
            ctx.textAlign = 'center';
            ctx.fillText('YOU ARE HERE', x, y + 26 * dpr);
            const img = renderMeterImage(n.to, labelW * 1.2, labelH * 1.2);
            ctx.drawImage(img, x - img.width / 2, y - 40 * dpr - img.height / 2);
            ctx.restore();
            continue;
        }
        if (n.kind === 'leap') {
            // The leaper curls back; the abandoned future trails off ahead.
            ctx.strokeStyle = `hsla(${hue},100%,75%,0.9)`;
            ctx.lineWidth = 1.6 * dpr;
            ctx.shadowColor = `hsl(${hue},100%,60%)`;
            ctx.shadowBlur = 10 * dpr;
            ctx.beginPath();
            const r = 13 * dpr;
            ctx.arc(x - r * 0.2, y - r, r, Math.PI * 0.5, Math.PI * 2.25, false);
            ctx.stroke();
            // arrow head
            const ax = x - r * 0.2 + Math.cos(Math.PI * 2.25) * r;
            const ay = y - r + Math.sin(Math.PI * 2.25) * r;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(ax - 5 * dpr, ay - 3 * dpr);
            ctx.moveTo(ax, ay);
            ctx.lineTo(ax - 1 * dpr, ay - 6 * dpr);
            ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = `hsla(${hue},80%,70%,0.25)`;
            ctx.setLineDash([3 * dpr, 5 * dpr]);
            ctx.beginPath();
            ctx.moveTo(x, y + 9 * dpr);
            ctx.quadraticCurveTo(x + 40 * dpr, y + 16 * dpr, x + 70 * dpr, y + 34 * dpr);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.font = `500 ${Math.round(8.5 * dpr)}px "IBM Plex Mono", Consolas, monospace`;
            const lt = `⟲ ${n.ev?.leaper || 'leap'}`;
            const lw = ctx.measureText(lt).width;
            const lr = { x: x - lw / 2, y: y - 42 * dpr, w: lw, h: 12 * dpr };
            if (free(lr) || hot) {
                placed.push(lr);
                ctx.fillStyle = `hsla(${hue},70%,85%,0.75)`;
                ctx.textAlign = 'center';
                ctx.fillText(lt, x, y - 32 * dpr);
            }
            ctx.restore();
            continue;
        }
        // D-Mail / cancel / origin: diamonds and squares with a nixie readout
        const size = (hot ? 7.5 : 5.5) * dpr;
        ctx.translate(x, y);
        ctx.shadowColor = `hsl(${hue},100%,60%)`;
        ctx.shadowBlur = (hot ? 22 : 12) * dpr;
        ctx.fillStyle = n.cancelled ? 'rgba(10,14,24,0.9)' : '#061220';
        ctx.strokeStyle = n.kind === 'cancel' ? 'rgba(255,160,100,0.95)' : `hsla(${hue},100%,${n.cancelled ? 60 : 75}%,${n.cancelled ? 0.5 : 1})`;
        ctx.lineWidth = 1.6 * dpr;
        ctx.beginPath();
        if (n.kind === 'origin') {
            ctx.rect(-size, -size, size * 2, size * 2);
        } else {
            ctx.rotate(Math.PI / 4);
            ctx.rect(-size, -size, size * 2, size * 2);
        }
        ctx.fill();
        ctx.stroke();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.shadowBlur = 0;
        if (n.cancelled || n.kind === 'cancel') {
            ctx.strokeStyle = n.kind === 'cancel' ? 'rgba(255,170,110,0.95)' : 'rgba(255,150,90,0.7)';
            ctx.lineWidth = 1.4 * dpr;
            ctx.beginPath();
            ctx.moveTo(x - size * 0.7, y - size * 0.7);
            ctx.lineTo(x + size * 0.7, y + size * 0.7);
            ctx.moveTo(x + size * 0.7, y - size * 0.7);
            ctx.lineTo(x - size * 0.7, y + size * 0.7);
            ctx.stroke();
        }
        const img = renderMeterImage(n.to, labelW, labelH);
        // Centred on its point, but slid back inside the plot when the point is near an edge; a
        // point panned out of view shows no readout (rather than a sliver of one at the edge).
        let bx = x;
        if (lay) {
            if (x < lay.pad.l - 2 * dpr || x > lay.pad.l + lay.plotW + lay.pad.r) {
                ctx.restore();
                continue;
            }
            const half = img.width / 2 + 4 * dpr;
            bx = Math.max(lay.pad.l + half, Math.min(lay.pad.l + lay.plotW + lay.pad.r - half - 4 * dpr, x));
        }
        const tryOrder = flip ? [false, true] : [true, false];
        flip = !flip;
        let ly = null;
        for (const above of tryOrder) {
            const cand = above ? y - 14 * dpr - img.height : y + 14 * dpr;
            const r = { x: bx - img.width / 2 - 4 * dpr, y: cand - 3 * dpr, w: img.width + 8 * dpr, h: img.height + 6 * dpr };
            if (free(r)) {
                placed.push(r);
                ly = cand;
                break;
            }
        }
        if (ly === null) {
            if (!hot) {
                ctx.restore();
                continue; // no room: hover or select it to read the value
            }
            ly = y - 14 * dpr - img.height;
        }
        ctx.globalAlpha = n.cancelled ? 0.4 : (hot ? 1 : 0.88);
        ctx.fillStyle = 'rgba(8,2,2,0.72)';
        roundRect(ctx, bx - img.width / 2 - 4 * dpr, ly - 3 * dpr, img.width + 8 * dpr, img.height + 6 * dpr, 4 * dpr);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,110,40,0.22)';
        ctx.lineWidth = 1 * dpr;
        ctx.stroke();
        ctx.drawImage(img, bx - img.width / 2, ly);
        ctx.globalAlpha = 1;
        ctx.restore();
    }
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function drawAxis(ctx, model, sx, layout, dpr) {
    const { pad, plotH } = layout;
    const y = pad.t + plotH + 18 * dpr;
    ctx.font = `500 ${Math.round(8.5 * dpr)}px "IBM Plex Mono", Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let lastX = -Infinity;
    for (const n of model.nodes) {
        if (n.kind === 'now' || n.kind === 'origin') {
            continue;
        }
        const x = sx(n.x);
        if (x - lastX < 64 * dpr) {
            continue;
        }
        lastX = x;
        ctx.strokeStyle = 'rgba(120,170,255,0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y - 8 * dpr);
        ctx.lineTo(x, y - 3 * dpr);
        ctx.stroke();
        const st = n.ev?.storyTime;
        ctx.fillStyle = 'rgba(160,190,230,0.55)';
        ctx.fillText(st ? formatStoryTime(st).replace(/^\w+ /, '') : `#${n.x}`, x, y);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(160,190,230,0.35)';
    ctx.fillText('YOUR TIMELINE →', pad.l, y + 14 * dpr);
}

function makeGrain() {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    const img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 18;
    }
    g.putImageData(img, 0, 0);
    return c;
}

function drawOverlay(ctx, W, H, t, grain, dpr) {
    // Scanlines
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < H; y += 3 * dpr) {
        ctx.fillRect(0, y, W, 1 * dpr);
    }
    // Grain
    const pat = ctx.createPattern(grain, 'repeat');
    if (pat) {
        ctx.save();
        ctx.translate((t * 977) % 160, (t * 613) % 160);
        ctx.fillStyle = pat;
        ctx.fillRect(-160, -160, W + 320, H + 320);
        ctx.restore();
    }
    // Vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
}

/** A soft power-on hum (respects the Sounds setting). */
function hum() {
    if (!getSettings().soundEnabled) {
        return;
    }
    try {
        const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
        const ac = new AC();
        const now = ac.currentTime;
        const gain = ac.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.06, now + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
        gain.connect(ac.destination);
        for (const [f, type] of [[55, 'sine'], [110, 'triangle'], [440, 'sine']]) {
            const o = ac.createOscillator();
            o.type = /** @type {OscillatorType} */ (type);
            o.frequency.setValueAtTime(f, now);
            o.frequency.exponentialRampToValueAtTime(f * 1.02, now + 1.4);
            const g = ac.createGain();
            g.gain.value = f === 440 ? 0.08 : 0.5;
            o.connect(g).connect(gain);
            o.start(now);
            o.stop(now + 1.7);
        }
        setTimeout(() => ac.close(), 2000);
    } catch {
        // no audio
    }
}
