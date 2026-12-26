/**
 * Menu → RINE (and the RINE feeds under Inject context).
 */
import { getSettings, saveSettings, toast } from './settings.js';
import { bindToggle, bindValue, bindNumber, esc } from './ui.js';
import { rineToneOptions, testRineTone, testPlaying } from './audio.js';
import { stampListHtml, addStampFormHtml, bindStampManager } from './rineStampsUi.js';
import { tryInitiativeMail } from './initiative.js';
import { updateRinePrompts } from './rineChat.js';
import { rineOn, rinePending, setRineOn } from './rineStore.js';
import { rinePassThrough } from './generate.js';

function renderToneSelect() {
    const sel = /** @type {HTMLSelectElement | null} */ (document.getElementById('pp_rine_tone'));
    if (!sel) {
        return;
    }
    const cur = String(getSettings().rineToneId || 'blip');
    const opts = rineToneOptions();
    sel.innerHTML = opts.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}${o.custom ? ' ♫' : ''}</option>`).join('');
    sel.value = opts.some((o) => o.id === cur) ? cur : 'blip';
}

/** The ▶ button shows ■ while the RINE tone test plays. */
function syncToneTest() {
    const btn = document.getElementById('pp_rine_tone_test');
    if (btn) {
        const on = testPlaying() === 'rine';
        btn.textContent = on ? '■' : '▶';
        btn.title = on ? 'Stop' : 'Play it';
    }
}

function renderStampsPanel() {
    const host = document.getElementById('pp_rine_stamps');
    if (!host) {
        return;
    }
    host.innerHTML = `${stampListHtml('pp-rine-sf')}
        <small>Upload PNGs (also GIF / WebP, up to 2 MB). The meaning is what characters pick a stamp by; you'll find them in the stamp drawer of any chat.</small>
        ${addStampFormHtml('pp-rine-sf')}`;
    bindStampManager(host, 'pp-rine-sf', renderStampsPanel);
}

/** "RINE in this chat" follows the chat (and is greyed out while RINE is off everywhere). */
export function syncRineMenu() {
    const box = /** @type {HTMLInputElement | null} */ (document.getElementById('pp_rine_chat'));
    if (!box) {
        return;
    }
    const global = getSettings().rineEnabled !== false;
    box.checked = global && (rineOn() || rinePending());
    box.disabled = !global;
}

/** The pass-through box shows what RINE does now (it follows mail until set). */
export function syncRineModeBox() {
    const box = /** @type {HTMLInputElement | null} */ (document.getElementById('pp_rine_mode'));
    if (box) {
        box.checked = rinePassThrough();
    }
}

/** Bind the RINE menu category. */
export function initRineMenu() {
    syncRineModeBox();
    document.getElementById('pp_rine_mode')?.addEventListener('input', (e) => {
        getSettings().rineGenerationMode = /** @type {HTMLInputElement} */ (e.target).checked ? 'preset' : 'unique';
        saveSettings();
    });
    document.addEventListener('pt:menu-category', (e) => {
        if (/** @type {CustomEvent} */ (e).detail?.cat === 'rine') {
            syncRineModeBox();
        }
    });
    const prompts = () => updateRinePrompts();
    bindToggle('#pp_rine_on', 'rineEnabled', () => {
        prompts();
        syncRineMenu();
        document.dispatchEvent(new CustomEvent('pt:features-changed'));
    });
    document.getElementById('pp_rine_chat')?.addEventListener('input', async (e) => {
        const on = /** @type {HTMLInputElement} */ (e.target).checked;
        await setRineOn(on);
        toast(`RINE ${on ? 'on' : 'off'} in this chat`, 'info', 'RINE');
    });
    document.addEventListener('pt:features-changed', syncRineMenu);
    syncRineMenu();
    bindToggle('#pp_rine_ask', 'rineAskOnNewChat');
    bindToggle('#pp_rine_drine', 'drineEnabled');
    bindNumber('#pp_rine_max', 'rineMaxBubbles', { min: 1, max: 8, fallback: 4 });
    bindNumber('#pp_rine_delay', 'rineReplyDelay', { min: 0, max: 60, fallback: 3, int: false });
    bindValue('#pp_rine_speed', 'rineTypingSpeed', (s) => {
        s.rineTypingSpeed = Number(s.rineTypingSpeed);
        saveSettings();
    });
    const speed = /** @type {HTMLSelectElement | null} */ (document.getElementById('pp_rine_speed'));
    if (speed) {
        const v = String(getSettings().rineTypingSpeed ?? 1);
        speed.value = [...speed.options].some((o) => o.value === v) ? v : '1';
    }
    renderToneSelect();
    bindValue('#pp_rine_tone', 'rineToneId');
    document.getElementById('pp_rine_tone')?.addEventListener('focus', renderToneSelect);
    // ▶ plays the RINE tone, ■ stops it.
    document.getElementById('pp_rine_tone_test')?.addEventListener('click', async () => {
        const playing = await testRineTone();
        if (!playing && !getSettings().soundEnabled) {
            toast('Sounds are off (Menu → System → Sounds).', 'info', 'RINE');
        }
    });
    document.getElementById('pp_rine_tone')?.addEventListener('change', () => {
        if (testPlaying() === 'rine') {
            void testRineTone(); // stop the old one
        }
    });
    document.addEventListener('pt:test-sound', syncToneTest);
    // A RINE tone picked or added on the phone (Settings → Sounds).
    document.addEventListener('pt:rine-tone-changed', renderToneSelect);
    bindNumber('#pp_rine_share', 'rineInitiativeShare', { min: 0, max: 100, fallback: 50 });
    document.getElementById('pp_rine_init_test')?.addEventListener('click', async (e) => {
        const btn = /** @type {HTMLButtonElement} */ (e.currentTarget);
        btn.disabled = true;
        try {
            await tryInitiativeMail({ bypassChance: true, bypassIdle: true, bypassQuiet: true, bypassGeneration: true, channel: 'rine' });
        } finally {
            btn.disabled = false;
        }
    });
    bindToggle('#pp_rine_inchat', 'rineInChat', prompts);
    bindToggle('#pp_rine_memory', 'rineMemory', prompts);
    bindNumber('#pp_rine_mem_lines', 'rineMemoryLines', { min: 1, max: 40, fallback: 8 }, prompts);
    bindNumber('#pp_rine_mem_depth', 'rineMemoryDepth', { min: 0, max: 50, fallback: 2 }, prompts);
    bindValue('#pp_ctxrinetomail', 'ctxRineToMail', undefined, ['auto', 'off']);
    bindValue('#pp_ctxrinetocall', 'ctxRineToCall', undefined, ['auto', 'off']);
    bindNumber('#pp_ctx_rine_max', 'ctxRineMax', { min: 1, max: 40, fallback: 10 });
    renderStampsPanel();
}
