/**
 * Card history — before Phone Trigger writes onto a character card (a D-Mail's or D-RINE's
 * Apply rewrite, or a rollback), a copy of the whole card is kept, so you can roll back to any
 * of them whenever you want — or make one of them a proper new character in your list.
 *
 * Where it lives: SillyTavern's extension settings (settings.json on your own SillyTavern
 * server). Never in the card file itself, so exporting or sharing a card doesn't carry old
 * versions; never sent anywhere else and never put in a prompt. Writes go to your
 * SillyTavern server only (same origin).
 *
 * settings.cardHistory = {
 *   [avatar]: {
 *     name, original, originalAt, originalCard?,
 *     entries: [{ id, at, before, after, card?, reason, via?, factId, factText, chatId, changed? }]
 *   }
 * }
 * `original` / `before` = the description; `originalCard` / `card` = every other card field at that
 * moment (null = same as the entry before it, to keep settings small). Older entries have none:
 * rolling back to them puts back the description only.
 */
import { getSettings, saveSettings, getContext, toast } from './settings.js';
import { esc } from './ui.js';

const MAX_ENTRIES = 10;

/** Card fields kept in a copy besides the description (data.* names). */
const COPY_FIELDS = [
    'personality',
    'scenario',
    'first_mes',
    'mes_example',
    'creator_notes',
    'system_prompt',
    'post_history_instructions',
    'alternate_greetings',
    'tags',
    'creator',
    'character_version',
];
/** Where SillyTavern also keeps a field at the top level of the card (V1 names). */
const TOP_LEVEL = {
    description: 'description',
    personality: 'personality',
    scenario: 'scenario',
    first_mes: 'first_mes',
    mes_example: 'mes_example',
    creator_notes: 'creatorcomment',
    tags: 'tags',
};
/** The character editor's fields, kept in step when the open character is rolled back. */
const EDITOR_FIELDS = {
    description: 'description_textarea',
    personality: 'personality_textarea',
    scenario: 'scenario_pole',
    first_mes: 'firstmessage_textarea',
    mes_example: 'mes_example_textarea',
    creator_notes: 'creator_notes_textarea',
    system_prompt: 'system_prompt_textarea',
    post_history_instructions: 'post_history_instructions_textarea',
};

function store() {
    const s = getSettings();
    if (!s.cardHistory || typeof s.cardHistory !== 'object' || Array.isArray(s.cardHistory)) {
        s.cardHistory = {};
    }
    return s.cardHistory;
}

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

/** @param {any} ch */
function descOf(ch) {
    return String(ch?.data?.description ?? ch?.description ?? '');
}

/**
 * Every card field but the name and description, as it is now.
 * @param {any} ch
 * @returns {Record<string, any>}
 */
function cardFieldsOf(ch) {
    const d = ch?.data || {};
    /** @type {Record<string, any>} */
    const out = {};
    for (const f of COPY_FIELDS) {
        const top = TOP_LEVEL[f];
        const v = d[f] !== undefined ? d[f] : top ? ch?.[top] : undefined;
        if (v !== undefined) {
            out[f] = clone(v);
        }
    }
    const ext = d.extensions || {};
    if (ext.depth_prompt && typeof ext.depth_prompt === 'object') {
        out.depth_prompt = clone(ext.depth_prompt);
    }
    const talk = ext.talkativeness ?? ch?.talkativeness;
    if (talk !== undefined && talk !== '') {
        out.talkativeness = Number(talk);
    }
    return out;
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** @param {string} avatar */
export function characterIndexByAvatar(avatar) {
    const chars = getContext().characters || [];
    return chars.findIndex((c) => c?.avatar === avatar);
}

/**
 * The full card an entry kept (the card as it was before that change), or the original.
 * @param {any} rec
 * @param {string} entryId an entry id, or 'original'
 * @returns {{ description: string, fields: Record<string, any> | null, at: number, label: string } | null}
 */
function savedCopy(rec, entryId) {
    if (!rec) {
        return null;
    }
    if (entryId === 'original') {
        return { description: String(rec.original ?? ''), fields: rec.originalCard || null, at: rec.originalAt || 0, label: 'original' };
    }
    const i = rec.entries.findIndex((e) => e.id === entryId);
    if (i < 0) {
        return null;
    }
    const e = rec.entries[i];
    // card: an object = its own copy; null = same as the one before it; missing = an older
    // entry that kept the description only.
    let fields = null;
    let j = i;
    for (; j >= 0; j--) {
        const c = rec.entries[j].card;
        if (c === null) {
            continue;
        }
        fields = c || null;
        break;
    }
    if (j < 0) {
        fields = rec.originalCard || null;
    }
    const via = e.reason === 'restore' ? 'rollback' : (e.via || 'D-Mail');
    return { description: String(e.before ?? ''), fields, at: e.at, label: `before ${via}` };
}

/**
 * Write fields onto any character card, keeping a copy of the whole card first.
 * @param {number} index into ctx.characters
 * @param {Record<string, any>} fields description and/or COPY_FIELDS / depth_prompt / talkativeness
 * @param {{ reason?: 'rewrite' | 'restore', via?: string, factId?: string, factText?: string }} [meta]
 * @returns {Promise<boolean>}
 */
async function writeCharacterCard(index, fields, meta = {}) {
    const ctx = getContext();
    const ch = (ctx.characters || [])[index];
    if (!ch) {
        return false;
    }
    const before = descOf(ch);
    const beforeFields = cardFieldsOf(ch);
    /** @type {Record<string, any>} */
    const next = {};
    for (const [k, v] of Object.entries(fields)) {
        const now = k === 'description' ? before : beforeFields[k];
        if (v !== undefined && !same(now, v)) {
            next[k] = clone(v);
        }
    }
    if (!Object.keys(next).length) {
        return true;
    }
    const after = next.description !== undefined ? String(next.description) : before;
    snapshot(ch, before, after, beforeFields, Object.keys(next), meta);
    try {
        // In memory (what SillyTavern uses until it reloads the card).
        if (!ch.data || typeof ch.data !== 'object') {
            ch.data = {};
        }
        /** @type {Record<string, any>} */
        const top = { avatar: ch.avatar };
        /** @type {Record<string, any>} */
        const data = {};
        for (const [k, v] of Object.entries(next)) {
            if (k === 'depth_prompt' || k === 'talkativeness') {
                data.extensions = data.extensions || {};
                data.extensions[k] = v;
                ch.data.extensions = ch.data.extensions || {};
                ch.data.extensions[k] = clone(v);
                if (k === 'talkativeness') {
                    top.talkativeness = v;
                    ch.talkativeness = v;
                }
                continue;
            }
            data[k] = v;
            ch.data[k] = clone(v);
            if (TOP_LEVEL[k]) {
                top[TOP_LEVEL[k]] = v;
                ch[TOP_LEVEL[k]] = clone(v);
            }
        }
        let saved = false;
        if (ch.avatar && typeof ctx.getRequestHeaders === 'function') {
            // Your SillyTavern server's own endpoint (same origin) — works for any character.
            const res = await fetch('/api/characters/merge-attributes', {
                method: 'POST',
                headers: ctx.getRequestHeaders(),
                body: JSON.stringify({ ...top, data }),
            });
            saved = res.ok;
        }
        if (Number(ctx.characterId) === index) {
            // Keep the open character editor in step so a later save there doesn't revert it.
            for (const [k, id] of Object.entries(EDITOR_FIELDS)) {
                if (next[k] === undefined) {
                    continue;
                }
                const field = /** @type {HTMLTextAreaElement | null} */ (document.getElementById(id));
                if (field) {
                    field.value = String(next[k] ?? '');
                }
            }
            if (!saved) {
                if (typeof ctx.saveCharacterDebounced === 'function') {
                    ctx.saveCharacterDebounced();
                    saved = true;
                } else if (typeof ctx.saveCharacter === 'function') {
                    await ctx.saveCharacter();
                    saved = true;
                }
            }
        }
        if (typeof ctx.writeExtensionField === 'function') {
            // Clear the legacy appended-block marker (older versions wrote one).
            try {
                await ctx.writeExtensionField(index, 'phone_trigger_worldline_block', '');
            } catch {
                // not important
            }
        }
        renderCardHistoryPanel();
        return saved;
    } catch (err) {
        console.warn('[Phone Trigger] card write failed', err);
        return false;
    }
}

/**
 * Write a description onto any character card, keeping a copy of the whole card first.
 * @param {number} index into ctx.characters
 * @param {string} text
 * @param {{ reason?: 'rewrite' | 'restore', via?: string, factId?: string, factText?: string }} [meta]
 * @returns {Promise<boolean>}
 */
export async function writeCharacterDescription(index, text, meta = {}) {
    return writeCharacterCard(index, { description: String(text ?? '') }, meta);
}

function snapshot(ch, before, after, beforeFields, changed, meta) {
    const all = store();
    const key = String(ch.avatar || ch.name);
    const rec = all[key] || (all[key] = { name: String(ch.name || 'Character'), original: before, originalAt: Date.now(), originalCard: beforeFields, entries: [] });
    rec.name = String(ch.name || rec.name);
    // The copy before this change (null when nothing but the description differs from the last one).
    const lastIdx = rec.entries.length - 1;
    const prev = lastIdx >= 0 ? savedCopy(rec, rec.entries[lastIdx].id)?.fields : rec.originalCard;
    rec.entries.push({
        id: `cv_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        at: Date.now(),
        before,
        after,
        card: prev && same(prev, beforeFields) ? null : beforeFields,
        reason: meta.reason || 'rewrite',
        via: meta.via || undefined,
        changed: changed.filter((k) => k !== 'description').length ? changed : undefined,
        factId: meta.factId || undefined,
        factText: meta.factText ? String(meta.factText).slice(0, 300) : undefined,
        chatId: String(getContext().getCurrentChatId?.() || ''),
    });
    if (rec.entries.length > MAX_ENTRIES) {
        const cut = rec.entries.length - MAX_ENTRIES;
        // The first entry kept must hold its own copy (the ones it pointed back to go).
        const keep = rec.entries[cut];
        if (keep.card === null) {
            const own = savedCopy(rec, keep.id)?.fields;
            if (own) {
                keep.card = own;
            } else {
                delete keep.card;
            }
        }
        rec.entries.splice(0, cut);
    }
    saveSettings();
}

/**
 * Card rewrites made for these (now undone) facts, latest per character.
 * `untouched` = the card still holds exactly what Phone Trigger wrote.
 * @param {string[]} factIds
 * @returns {{ avatar: string, name: string, index: number, entry: any, untouched: boolean }[]}
 */
export function cardRewritesForFacts(factIds) {
    const out = [];
    const ids = new Set(factIds);
    for (const [avatar, rec] of Object.entries(store())) {
        const entry = [...rec.entries].reverse().find((e) => e.reason === 'rewrite' && e.factId && ids.has(e.factId));
        if (!entry) {
            continue;
        }
        const index = characterIndexByAvatar(avatar);
        if (index < 0) {
            continue;
        }
        const current = descOf(getContext().characters[index]);
        out.push({ avatar, name: rec.name, index, entry, untouched: current === entry.after });
    }
    return out;
}

/**
 * Put a character's card back to an earlier description (recorded as a rollback, so it can be undone).
 * @param {string} avatar
 * @param {string} text
 */
export async function restoreCard(avatar, text) {
    const index = characterIndexByAvatar(avatar);
    if (index < 0) {
        toast('That character is not loaded', 'warning', 'CARD');
        return false;
    }
    const ok = await writeCharacterDescription(index, text, { reason: 'restore' });
    toast(ok ? `${store()[avatar]?.name || 'Card'} restored` : 'Could not save the card', ok ? 'success' : 'error', 'CARD');
    return ok;
}

/**
 * Roll a character's card back to a kept copy: the whole card as it was before that change
 * (the name stays). Recorded as a rollback, so it can itself be rolled back.
 * @param {string} avatar
 * @param {string} entryId an entry id, or 'original'
 */
export async function rollbackCard(avatar, entryId) {
    const rec = store()[avatar];
    const copy = savedCopy(rec, entryId);
    if (!copy) {
        toast('That copy is gone', 'warning', 'CARD');
        return false;
    }
    const index = characterIndexByAvatar(avatar);
    if (index < 0) {
        toast(`${rec.name} is not loaded — make a copy of it instead`, 'warning', 'CARD');
        return false;
    }
    const ok = await writeCharacterCard(index, { description: copy.description, ...(copy.fields || {}) }, { reason: 'restore' });
    toast(ok ? `${rec.name}: card rolled back (${copy.label})` : 'Could not save the card', ok ? 'success' : 'error', 'CARD');
    return ok;
}

/** "Kurisu (before D-Mail, Dec 24 14:05)" */
function copyName(name, copy) {
    return copy.label === 'original' ? `${name} (original)` : `${name} (${copy.label}, ${when(copy.at)})`;
}

/** Headers for a form upload (the browser sets the multipart boundary). */
function formHeaders() {
    const ctx = getContext();
    /** @type {Record<string, string>} */
    const h = typeof ctx.getRequestHeaders === 'function' ? { ...ctx.getRequestHeaders() } : {};
    for (const k of Object.keys(h)) {
        if (k.toLowerCase() === 'content-type') {
            delete h[k];
        }
    }
    return h;
}

/**
 * Make a kept copy a proper new character in your list (the card picture comes along while the
 * character is loaded). The character itself isn't touched.
 * @param {string} avatar
 * @param {string} entryId an entry id, or 'original'
 * @returns {Promise<string>} the new character's name ('' = failed)
 */
export async function copyCardAsCharacter(avatar, entryId) {
    const rec = store()[avatar];
    const copy = savedCopy(rec, entryId);
    const ctx = getContext();
    if (!copy || typeof ctx.getRequestHeaders !== 'function') {
        toast('Could not make the copy', 'error', 'CARD');
        return '';
    }
    const name = copyName(rec.name, copy);
    const f = copy.fields || {};
    let ok = false;
    const index = characterIndexByAvatar(avatar);
    if (index >= 0) {
        // Duplicate the card file (picture, lorebook and all), then put the kept text on it.
        try {
            const dup = await fetch('/api/characters/duplicate', {
                method: 'POST',
                headers: ctx.getRequestHeaders(),
                body: JSON.stringify({ avatar_url: avatar }),
            });
            const made = dup.ok ? String((await dup.json().catch(() => ({})))?.path || '') : '';
            if (made) {
                /** @type {Record<string, any>} */
                const data = { name, description: copy.description };
                /** @type {Record<string, any>} */
                const top = { avatar: made, name, description: copy.description };
                for (const [k, v] of Object.entries(f)) {
                    if (k === 'depth_prompt' || k === 'talkativeness') {
                        data.extensions = data.extensions || {};
                        data.extensions[k] = v;
                        continue;
                    }
                    data[k] = v;
                    if (TOP_LEVEL[k]) {
                        top[TOP_LEVEL[k]] = v;
                    }
                }
                const res = await fetch('/api/characters/merge-attributes', {
                    method: 'POST',
                    headers: ctx.getRequestHeaders(),
                    body: JSON.stringify({ ...top, data }),
                });
                ok = res.ok;
            }
        } catch (err) {
            console.warn('[Phone Trigger] card duplicate failed', err);
        }
    }
    if (!ok) {
        // Not loaded (or the duplicate failed): a new card from the kept text, without the picture.
        try {
            const form = new FormData();
            form.append('ch_name', name);
            form.append('description', copy.description);
            form.append('personality', String(f.personality ?? ''));
            form.append('scenario', String(f.scenario ?? ''));
            form.append('first_mes', String(f.first_mes ?? ''));
            form.append('mes_example', String(f.mes_example ?? ''));
            form.append('creator_notes', String(f.creator_notes ?? ''));
            form.append('system_prompt', String(f.system_prompt ?? ''));
            form.append('post_history_instructions', String(f.post_history_instructions ?? ''));
            form.append('creator', String(f.creator ?? ''));
            form.append('character_version', String(f.character_version ?? ''));
            form.append('tags', Array.isArray(f.tags) ? f.tags.join(', ') : String(f.tags ?? ''));
            form.append('talkativeness', String(f.talkativeness ?? 0.5));
            form.append('fav', 'false');
            if (f.depth_prompt) {
                form.append('depth_prompt_prompt', String(f.depth_prompt.prompt ?? ''));
                form.append('depth_prompt_depth', String(f.depth_prompt.depth ?? 4));
                form.append('depth_prompt_role', String(f.depth_prompt.role ?? 'system'));
            }
            for (const g of Array.isArray(f.alternate_greetings) ? f.alternate_greetings : []) {
                form.append('alternate_greetings', String(g));
            }
            const res = await fetch('/api/characters/create', { method: 'POST', headers: formHeaders(), body: form });
            ok = res.ok;
        } catch (err) {
            console.warn('[Phone Trigger] card copy failed', err);
        }
    }
    if (!ok) {
        toast('Could not make the copy', 'error', 'CARD');
        return '';
    }
    try {
        await ctx.getCharacters?.();
    } catch {
        // shows after a reload
    }
    toast(`New character: ${name}`, 'success', 'CARD');
    return name;
}

/** `/cardundo [name]`: back to the version before Phone Trigger's last rewrite. */
export async function cardUndoCommand(text) {
    const needle = String(text || '').trim().toLowerCase();
    const ctx = getContext();
    const active = (ctx.characters || [])[Number(ctx.characterId)];
    const entries = Object.entries(store());
    const hit = needle
        ? entries.find(([, r]) => r.name.toLowerCase() === needle || r.name.toLowerCase().split(/\s+/)[0] === needle)
        : entries.find(([a]) => a === active?.avatar);
    if (!hit) {
        return needle ? `No card history for ${text}.` : 'No card history for this character.';
    }
    const [avatar, rec] = hit;
    const last = [...rec.entries].reverse().find((e) => e.reason === 'rewrite');
    if (!last) {
        return `${rec.name}: nothing to undo.`;
    }
    await rollbackCard(avatar, last.id);
    return `${rec.name}: card rolled back to before the last rewrite.`;
}

// —— Diff ——

function sentences(text) {
    return String(text || '').split(/(?<=[.!?…])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
}

/** Sentence-level diff of two descriptions as HTML. */
export function diffHtml(before, after) {
    const a = sentences(before);
    const b = sentences(after);
    const inA = new Set(a);
    const inB = new Set(b);
    const removed = a.filter((x) => !inB.has(x)).map((x) => `<del>${esc(x)}</del>`);
    const added = b.filter((x) => !inA.has(x)).map((x) => `<ins>${esc(x)}</ins>`);
    if (!removed.length && !added.length) {
        return '<span class="pp-ch-same">No sentence changed (spacing only).</span>';
    }
    return `${removed.join(' ')}${removed.length && added.length ? '<span class="pp-ch-arrow"> → </span>' : ''}${added.join(' ')}`;
}

// —— Menu panel ——

function when(ts) {
    try {
        return new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
        return '';
    }
}

/** What a kept copy holds, for its buttons' tooltips. @param {any} copy */
function copyHint(copy) {
    return copy?.fields ? 'the whole card' : 'the description (kept before full copies existed)';
}

/** One entry's heading: when, what, and whether it's the card now. */
function entryLabel(e) {
    if (e.reason === 'restore') {
        return 'rolled back';
    }
    return `${e.via || 'D-Mail'} rewrite`;
}

export function renderCardHistoryPanel() {
    const host = document.getElementById('pp_card_history');
    if (!host) {
        return;
    }
    const all = Object.entries(store());
    if (!all.length) {
        host.innerHTML = '<p class="pp-ch-empty">No card rewrites yet. When a D-Mail or D-RINE rewrites a card, a copy of the card from before is kept here.</p>';
        return;
    }
    host.innerHTML = all.map(([avatar, rec]) => {
        const loaded = characterIndexByAvatar(avatar) >= 0;
        const current = loaded ? descOf(getContext().characters[characterIndexByAvatar(avatar)]) : '';
        const orig = savedCopy(rec, 'original');
        return `
        <details class="pp-ch-char">
            <summary><b>${esc(rec.name)}</b> <small>${rec.entries.length} change${rec.entries.length === 1 ? '' : 's'}${loaded ? '' : ' · not loaded'}</small></summary>
            <div class="pp-ch-actions">
                <button type="button" class="menu_button" data-ch-rollback="${esc(avatar)}" data-ch-entry="original" ${loaded ? '' : 'disabled'} title="Put back ${esc(copyHint(orig))} as it was before Phone Trigger first changed it">Roll back to the original</button>
                <button type="button" class="menu_button" data-ch-copy="${esc(avatar)}" data-ch-entry="original" title="Add the original as a new character in your list (${esc(copyHint(orig))})">Copy the original as a new character</button>
                <button type="button" class="menu_button" data-ch-clear="${esc(avatar)}">Forget history</button>
            </div>
            <ol class="pp-ch-list">
                ${[...rec.entries].reverse().map((e) => {
        const copy = savedCopy(rec, e.id);
        return `
                <li class="pp-ch-entry ${e.after === current ? 'pp-ch-current' : ''}">
                    <div class="pp-ch-head">
                        <span>${esc(when(e.at))} · ${esc(entryLabel(e))}${e.after === current ? ' · <b>current</b>' : ''}</span>
                        <span class="pp-ch-btns">
                            <button type="button" class="menu_button" data-ch-rollback="${esc(avatar)}" data-ch-entry="${esc(e.id)}" ${loaded ? '' : 'disabled'} title="Put back ${esc(copyHint(copy))} as it was just before this change">Roll back to before this</button>
                            <button type="button" class="menu_button" data-ch-copy="${esc(avatar)}" data-ch-entry="${esc(e.id)}" title="Add the card from just before this change as a new character (${esc(copyHint(copy))})">Make a copy</button>
                        </span>
                    </div>
                    ${e.factText ? `<div class="pp-ch-fact">${esc(e.factText)}</div>` : ''}
                    <div class="pp-ch-diff">${diffHtml(e.before, e.after)}</div>
                    ${e.changed?.length ? `<div class="pp-ch-fact pp-ch-other">Also put back: ${esc(e.changed.filter((k) => k !== 'description').map((k) => k.replace(/_/g, ' ')).join(', '))}</div>` : ''}
                </li>`;
    }).join('')}
            </ol>
        </details>`;
    }).join('');
    host.querySelectorAll('[data-ch-rollback]').forEach((b) => b.addEventListener('click', async () => {
        const avatar = b.getAttribute('data-ch-rollback') || '';
        const entryId = b.getAttribute('data-ch-entry') || '';
        const rec = store()[avatar];
        const copy = savedCopy(rec, entryId);
        if (!rec || !copy) {
            return;
        }
        const what = entryId === 'original' ? 'the original (before Phone Trigger first changed it)' : 'how it was just before this change';
        if (confirm(`Roll ${rec.name}'s card back to ${what}?\n\nThis puts back ${copyHint(copy)}; the name stays. Edits made since are replaced — but the card as it is now is kept here too, so this can be rolled back as well.`)) {
            await rollbackCard(avatar, entryId);
        }
    }));
    host.querySelectorAll('[data-ch-copy]').forEach((b) => b.addEventListener('click', async () => {
        const avatar = b.getAttribute('data-ch-copy') || '';
        const entryId = b.getAttribute('data-ch-entry') || '';
        const rec = store()[avatar];
        const copy = savedCopy(rec, entryId);
        if (!rec || !copy) {
            return;
        }
        const name = copyName(rec.name, copy);
        if (!confirm(`Add "${name}" to your characters?\n\nA new card with ${copyHint(copy)} from then${characterIndexByAvatar(avatar) >= 0 ? ' and the same picture' : ''}. ${rec.name}'s own card isn't changed.`)) {
            return;
        }
        /** @type {HTMLButtonElement} */ (b).disabled = true;
        await copyCardAsCharacter(avatar, entryId);
        /** @type {HTMLButtonElement} */ (b).disabled = false;
    }));
    host.querySelectorAll('[data-ch-clear]').forEach((b) => b.addEventListener('click', () => {
        const avatar = b.getAttribute('data-ch-clear') || '';
        const rec = store()[avatar];
        if (rec && confirm(`Forget ${rec.name}'s card history? The card itself is not changed, but you won't be able to roll back to or copy the kept versions.`)) {
            delete store()[avatar];
            saveSettings();
            renderCardHistoryPanel();
        }
    }));
}

export function initCardHistoryUi() {
    renderCardHistoryPanel();
    document.addEventListener('pt:menu-category', (e) => {
        if (/** @type {CustomEvent} */ (e).detail?.cat === 'dmail') {
            renderCardHistoryPanel();
        }
    });
}
