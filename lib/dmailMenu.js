/**
 * The D-Mail and Time Leap tabs of the full menu: what used to sit on the phone's own
 * Settings → Time travel screen (what a D-Mail does, the lorebook and card, writing D-Mails, the
 * reading and the worldline facts, opening the machine).
 */
import { WORLDLINE_LOREBOOK_NAME } from './constants.js';
import { getSettings, saveSettings, toast } from './settings.js';
import { esc, bindToggle } from './ui.js';
import {
    getDmailMode,
    setDmailMode,
    getWorldlineFacts,
    removeWorldlineFact,
    clearAllWorldlineFacts,
    listWorldInfoBookNames,
    getConfiguredLorebookName,
    getDivergence,
    setDivergence,
} from './dmail.js';


/** @param {string} sel */
function box(sel) {
    return /** @type {HTMLInputElement | null} */ (document.querySelector(sel));
}

/** Checkboxes, the lorebook list, the reading and the facts follow the settings and this chat. */
export function refreshDmailMenu() {
    const mode = getDmailMode();
    document.querySelectorAll('[data-dm-mode]').forEach((el) => {
        const on = el.getAttribute('data-dm-mode') === mode;
        el.classList.toggle('pp-on', on);
        el.setAttribute('aria-checked', String(on));
    });
    const s = getSettings();
    for (const [sel, key, dflt] of [
        ['#pp_dmail_apply_lore', 'dmailApplyLorebook', true],
        ['#pp_dmail_apply_card', 'dmailApplyCard', true],
        ['#pp_dmail_36', 'dmailLimit36', false],
        ['#pp_dmail_outbox', 'dmailShowInOutbox', false],
        ['#pp_dmail_mem_unchecked', 'dmailMemoryUnchecked', true],
    ]) {
        const el = box(/** @type {string} */ (sel));
        if (el) {
            el.checked = dflt ? s[/** @type {string} */ (key)] !== false : Boolean(s[/** @type {string} */ (key)]);
        }
    }
    document.querySelectorAll('.pp-change-only').forEach((el) => {
        /** @type {HTMLElement} */ (el).style.display = mode === 'spectacle' ? 'none' : '';
    });
    renderLorebooks();
    const div = box('#pp_div_value');
    if (div && document.activeElement !== div) {
        div.value = getDivergence();
    }
    renderFacts();
}

function renderLorebooks() {
    const sel = /** @type {HTMLSelectElement | null} */ (document.getElementById('pp_dmail_lorebook'));
    if (!sel) {
        return;
    }
    const cur = getConfiguredLorebookName();
    let books = [];
    try {
        books = listWorldInfoBookNames();
    } catch {
        books = [];
    }
    sel.innerHTML = [...new Set([cur, WORLDLINE_LOREBOOK_NAME, ...books])].filter(Boolean)
        .map((name) => `<option value="${esc(name)}" ${name === cur ? 'selected' : ''}>${esc(name)}</option>`).join('');
}

function renderFacts() {
    const host = document.getElementById('pp_worldline_facts');
    if (!host) {
        return;
    }
    let facts = [];
    try {
        facts = getWorldlineFacts();
    } catch {
        facts = [];
    }
    host.innerHTML = facts.length
        ? facts.map((f) => `
            <div class="pp-fact-row">
                <span class="pp-fact-text">${esc(f.text)}</span>
                <button type="button" class="menu_button pp-wl-fact-del" data-wl-del="${esc(f.id)}" title="Remove this fact" aria-label="Remove fact">✕</button>
            </div>`).join('')
        : '<small>No worldline facts in this chat yet.</small>';
    const clear = /** @type {HTMLButtonElement | null} */ (document.getElementById('pp_worldline_clear'));
    if (clear) {
        clear.disabled = !facts.length;
    }
}

/**
 * Bind the controls once.
 * @param {{ openMachine: () => void }} hooks
 */
export function initDmailMenu({ openMachine }) {
    document.querySelectorAll('[data-dm-mode]').forEach((el) => {
        el.addEventListener('click', () => {
            setDmailMode(/** @type {any} */ (el.getAttribute('data-dm-mode')));
            refreshDmailMenu();
        });
    });
    // The ones on by default are stored as "!== false", so start them from that.
    const s = getSettings();
    for (const key of ['dmailApplyLorebook', 'dmailApplyCard', 'dmailMemoryUnchecked']) {
        if (s[key] === undefined) {
            s[key] = true;
        }
    }
    bindToggle('#pp_dmail_apply_lore', 'dmailApplyLorebook');
    bindToggle('#pp_dmail_apply_card', 'dmailApplyCard');
    bindToggle('#pp_dmail_36', 'dmailLimit36');
    bindToggle('#pp_dmail_outbox', 'dmailShowInOutbox');
    bindToggle('#pp_dmail_mem_unchecked', 'dmailMemoryUnchecked');
    bindToggle('#pp_dmail_rewrite_chat', 'dmailRewriteChat');
    const count = box('#pp_dmail_rewrite_chat_n');
    if (count) {
        count.value = String(getSettings().dmailRewriteChatCount || 8);
        count.addEventListener('change', () => {
            const n = Math.max(1, Math.min(30, Math.floor(Number(count.value)) || 8));
            count.value = String(n);
            getSettings().dmailRewriteChatCount = n;
            saveSettings();
        });
    }

    document.getElementById('pp_dmail_lorebook')?.addEventListener('change', (ev) => {
        getSettings().dmailLorebookName = /** @type {HTMLSelectElement} */ (ev.target).value || WORLDLINE_LOREBOOK_NAME;
        saveSettings();
    });

    const setReading = async () => {
        const saved = await setDivergence(box('#pp_div_value')?.value || '');
        toast(saved ? `Divergence ${saved}` : 'Use a number like 0.571024', saved ? 'success' : 'warning', 'D-MAIL');
        refreshDmailMenu();
    };
    document.getElementById('pp_div_set')?.addEventListener('click', () => void setReading());
    box('#pp_div_value')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            void setReading();
        }
    });

    document.getElementById('pp_worldline_facts')?.addEventListener('click', async (e) => {
        const btn = /** @type {HTMLElement} */ (e.target).closest('[data-wl-del]');
        if (!btn) {
            return;
        }
        await removeWorldlineFact(btn.getAttribute('data-wl-del') || '');
        toast('Fact removed', 'info');
        refreshDmailMenu();
    });
    document.getElementById('pp_worldline_clear')?.addEventListener('click', async () => {
        if (!getWorldlineFacts().length || !confirm('Clear all worldline facts for this chat?')) {
            return;
        }
        await clearAllWorldlineFacts();
        toast('Worldline cleared', 'info');
        refreshDmailMenu();
    });

    document.getElementById('pp_open_tlm')?.addEventListener('click', () => openMachine());

    document.addEventListener('pt:worldline', () => refreshDmailMenu());
    document.addEventListener('pt:menu-category', (e) => {
        if (/** @type {CustomEvent} */ (e).detail?.cat === 'dmail') {
            refreshDmailMenu();
        }
    });
    refreshDmailMenu();
}
