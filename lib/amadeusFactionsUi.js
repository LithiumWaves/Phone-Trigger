/**
 * Extensions → Amadeus → Story: who's after Amadeus (the canon factions, each can be switched
 * off, and the ones you write) and who works for them (character cards in a role, like SERN's
 * Rounders, with a role you can write yourself).
 */
import { getContext, toast } from './settings.js';
import { listMailContacts } from './store.js';
import { isPhoneWaveContact } from './dmail.js';
import { esc } from './ui.js';
import { customRoleHtml, bindCustomRole, otherCardsToggleHtml, bindOtherCardsToggle } from './rounders.js';
import {
    factionList, activeFactions, setCanonFaction, saveCustomFaction, deleteCustomFaction, customFactions,
    MEMBER_ROLES, getMember, setMember, amadeusHolder,
} from './amadeusFactions.js';

/** The faction being written: '' = none, 'new', or a written faction's id. */
let editing = '';
/** Members: this chat's characters, the other cards only when asked. */
let showOthers = false;

function allCards() {
    return (getContext().characters || []).filter((c) => c?.avatar && c?.name).map((c) => ({ key: c.avatar, name: c.name }));
}

// —— The factions ——

function editorHtml(f) {
    return `<div class="pp-fac-edit">
        <input type="text" class="text_pole" data-fac-f="name" maxlength="60" placeholder="Name (e.g. the Committee of 300)" value="${esc(f?.name || '')}"/>
        <textarea class="text_pole" data-fac-f="goal" rows="2" maxlength="400" placeholder="What it's for (e.g. a cult that wants to resurrect its founder from her memories)">${esc(f?.goal || '')}</textarea>
        <textarea class="text_pole" data-fac-f="how" rows="3" maxlength="600" placeholder="How it operates (e.g. recruits students, bribes police, never uses violence in public)">${esc(f?.how || '')}</textarea>
        <label class="pp-fac-color">Colour on the lock screen <input type="color" data-fac-f="color" value="${esc(f?.color || '#5a3a7a')}"/></label>
        <div class="pp-fac-btns">
            <button type="button" class="menu_button" data-fac-save="${esc(f?.id || 'new')}">Save</button>
            <button type="button" class="menu_button" data-fac-cancel>Cancel</button>
        </div>
    </div>`;
}

export function renderFactionList(host = document.getElementById('pt_ama_faction_list')) {
    if (!host) {
        return;
    }
    const holder = amadeusHolder();
    const rows = factionList().map((f) => {
        if (editing === f.id) {
            return editorHtml(customFactions().find((x) => x.id === f.id));
        }
        return `<div class="pp-fac-row">
            <label class="pp-fac-on">
                ${f.custom ? '<span class="pp-fac-dot" style="background:' + esc(f.color) + '"></span>' : `<input type="checkbox" data-fac-canon="${esc(f.id)}"${f.on ? ' checked' : ''}/>`}
                <b>${esc(f.name)}</b>${holder?.id === f.id ? ' <small>(holds Amadeus)</small>' : ''}
            </label>
            <small class="pp-fac-what">${esc(f.custom ? f.goal || 'No purpose written' : f.what)}</small>
            ${f.custom ? `<span class="pp-fac-btns">
                <button type="button" class="menu_button" data-fac-edit="${esc(f.id)}">Edit</button>
                <button type="button" class="menu_button" data-fac-del="${esc(f.id)}">Delete</button>
            </span>` : ''}
        </div>`;
    }).join('');
    host.innerHTML = `<div class="pp-fac">
        ${rows}
        ${editing === 'new' ? editorHtml(null) : '<button type="button" class="menu_button" data-fac-new>+ New faction</button>'}
    </div>`;
    host.querySelectorAll('[data-fac-canon]').forEach((el) => el.addEventListener('change', () => {
        setCanonFaction(String(el.getAttribute('data-fac-canon')), /** @type {HTMLInputElement} */ (el).checked);
        renderFactionPanels();
    }));
    host.querySelector('[data-fac-new]')?.addEventListener('click', () => {
        editing = 'new';
        renderFactionList(host);
        /** @type {HTMLInputElement | null} */ (host.querySelector('[data-fac-f="name"]'))?.focus();
    });
    host.querySelectorAll('[data-fac-edit]').forEach((el) => el.addEventListener('click', () => {
        editing = String(el.getAttribute('data-fac-edit'));
        renderFactionList(host);
    }));
    host.querySelector('[data-fac-cancel]')?.addEventListener('click', () => {
        editing = '';
        renderFactionList(host);
    });
    host.querySelector('[data-fac-save]')?.addEventListener('click', (e) => {
        const id = String(/** @type {HTMLElement} */ (e.currentTarget).getAttribute('data-fac-save'));
        const val = (k) => /** @type {HTMLInputElement | null} */ (host.querySelector(`[data-fac-f="${k}"]`))?.value || '';
        if (!val('name').trim()) {
            toast('Give the faction a name', 'warning', 'Amadeus');
            return;
        }
        saveCustomFaction({ id: id === 'new' ? '' : id, name: val('name'), goal: val('goal'), how: val('how'), color: val('color') });
        editing = '';
        renderFactionPanels();
    });
    host.querySelectorAll('[data-fac-del]').forEach((el) => el.addEventListener('click', () => {
        const id = String(el.getAttribute('data-fac-del'));
        const f = customFactions().find((x) => x.id === id);
        if (f && window.confirm(`Delete the faction "${f.name}"? Its members go back to belonging to no faction.`)) {
            deleteCustomFaction(id);
            renderFactionPanels();
        }
    }));
}

// —— Their people ——

export function renderFactionMembers(host = document.getElementById('pt_ama_faction_members')) {
    if (!host) {
        return;
    }
    const facs = activeFactions();
    const cards = allCards();
    const here = listMailContacts().filter((c) => c && !isPhoneWaveContact(c.key) && cards.some((x) => x.key === c.key));
    const away = cards.filter((c) => getMember(c.key) && !here.some((h) => h.key === c.key));
    const rows = [
        ...here.map((c) => ({ key: c.key, name: c.name, inChat: true })),
        ...(showOthers ? away.map((c) => ({ ...c, inChat: false })) : []),
    ];
    const shown = new Set(rows.map((r) => r.key));
    const others = showOthers ? cards.filter((c) => !shown.has(c.key)).sort((a, b) => a.name.localeCompare(b.name)) : [];
    const hiddenN = cards.filter((c) => !here.some((h) => h.key === c.key)).length;
    host.innerHTML = `<div class="pp-rs pp-fac-members">
        ${rows.map((c) => {
        const m = getMember(c.key);
        const known = m && facs.some((f) => f.id === m.faction);
        return `<div class="pp-rs-row">
                <span class="pp-rs-name">${esc(c.name)}${c.inChat ? '' : ' <small>(not in this chat)</small>'}</span>
                <select class="text_pole" data-mem-fac="${esc(c.key)}" aria-label="${esc(c.name)}: faction">
                    <option value="">No faction</option>
                    ${facs.map((f) => `<option value="${esc(f.id)}"${m?.faction === f.id ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}
                    ${m && !known ? `<option value="${esc(m.faction)}" selected>(a faction that's off)</option>` : ''}
                </select>
                ${m ? `<span class="pp-rs-levels" role="radiogroup" aria-label="${esc(c.name)}: role">
                    ${MEMBER_ROLES.map((r) => `<button type="button" class="pp-rs-lv ${m.role === r.role ? 'pp-on' : ''}" data-mem-key="${esc(c.key)}" data-mem-role="${r.role}" role="radio" aria-checked="${m.role === r.role}" title="${esc(r.hint)}">${esc(r.name)}</button>`).join('')}
                    <button type="button" class="pp-rs-lv ${m.role === 'custom' ? 'pp-on' : ''}" data-mem-key="${esc(c.key)}" data-mem-role="custom" role="radio" aria-checked="${m.role === 'custom'}" title="A role you write yourself">${m.role === 'custom' ? esc(m.title || 'Custom') : 'Custom…'}</button>
                </span>
                ${m.role === 'custom' ? customRoleHtml(c.key, { title: m.title || '', does: m.does || '' }, 'mem') : ''}` : ''}
            </div>`;
    }).join('') || '<div class="pp-rs-empty">No characters in this chat.</div>'}
        ${others.length ? `<div class="pp-rs-row pp-rd-add">
            <select class="text_pole" data-mem-add aria-label="Put another character card in a faction">
                <option value="">Another card…</option>
                ${others.map((c) => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('')}
            </select>
        </div>` : ''}
        ${otherCardsToggleHtml(hiddenN, away.length, showOthers)}
    </div>`;
    bindOtherCardsToggle(host, () => renderFactionMembers(host), () => {
        showOthers = !showOthers;
    });
    host.querySelectorAll('[data-mem-fac]').forEach((el) => el.addEventListener('change', () => {
        const key = String(el.getAttribute('data-mem-fac'));
        const fac = /** @type {HTMLSelectElement} */ (el).value;
        setMember(key, fac ? { faction: fac } : null);
        renderFactionMembers(host);
    }));
    host.querySelectorAll('[data-mem-role]').forEach((el) => el.addEventListener('click', () => {
        const key = String(el.getAttribute('data-mem-key'));
        const m = getMember(key);
        if (m) {
            setMember(key, { faction: m.faction, role: String(el.getAttribute('data-mem-role')) });
            renderFactionMembers(host);
        }
    }));
    bindCustomRole(host, 'mem', (key, title, does) => {
        const m = getMember(key);
        if (m) {
            setMember(key, { faction: m.faction, role: 'custom', title, does }); // no re-draw: you may be typing
        }
    });
    host.querySelector('[data-mem-add]')?.addEventListener('change', (e) => {
        const key = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
        const first = facs[0];
        if (key && first) {
            setMember(key, { faction: first.id, role: 'agent' });
            renderFactionMembers(host);
        } else if (key) {
            toast('No faction is in play', 'warning', 'Amadeus');
        }
    });
}

export function renderFactionPanels() {
    renderFactionList();
    renderFactionMembers();
}
