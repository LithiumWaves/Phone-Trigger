/**
 * Your phone's battery and manner mode (both optional, off by default).
 *
 * Battery: a level per chat that drains with story time (and faster during calls) and charges
 * while plugged in or overnight. It is worked out when asked from the story time elapsed since
 * it was last read, so no timer runs. At 0% and not charging the phone is dead: it won't open,
 * mail and RINE still arrive but silently (you're told what came in once it's back), incoming
 * calls are missed, and the AI is told your phone is off.
 *
 * Manner mode: the phone vibrates instead of ringing or chiming (lib/audio.js reads the setting).
 */
import { getSettings, saveSettings, toast } from './settings.js';
import { getMailStore, persistMailStore, getPersonaName } from './store.js';
import { storyNowMs } from './storyClock.js';
import { setPrompt, emit, bindToggle, bindNumber } from './ui.js';

export const POWER_PROMPT_KEY = 'phone_trigger_power';

/** Charge gained per story hour while plugged in (about 1 h 40 min from empty to full). */
const CHARGE_PER_HOUR = 60;
/** Below this the phone warns once. */
export const LOW_BATTERY = 15;

/**
 * @typedef {{
 *   level: number,
 *   charging: boolean,
 *   atStory: number,
 *   held: { mail: number, rine: number, calls: number },
 *   warned?: boolean,
 *   died?: boolean,
 * }} PowerState
 */

export function batteryOn() {
    const s = getSettings();
    return s.enabled !== false && s.batteryEnabled === true;
}

export function mannerFeatureOn() {
    const s = getSettings();
    return s.enabled !== false && s.mannerModeFeature === true;
}

/** Manner mode is available and switched on. */
export function mannerOn() {
    return mannerFeatureOn() && getSettings().mannerMode === true;
}

export async function setMannerMode(on) {
    getSettings().mannerMode = Boolean(on);
    saveSettings();
    const box = /** @type {HTMLInputElement | null} */ (document.getElementById('pp_manner_now'));
    if (box) {
        box.checked = Boolean(on);
    }
    emit('power');
}

/** Tick a menu checkbox to match a setting changed elsewhere (the phone's Settings). */
function syncBox(id, on) {
    const box = /** @type {HTMLInputElement | null} */ (document.getElementById(id));
    if (box) {
        box.checked = Boolean(on);
    }
}

/**
 * Manner mode from the phone's Settings: switching it on also offers the feature.
 * @param {boolean} on
 */
export async function toggleMannerFromPhone(on) {
    const s = getSettings();
    if (on && !s.mannerModeFeature) {
        s.mannerModeFeature = true;
        syncBox('pp_manner_feature', true);
    }
    await setMannerMode(on);
}

/**
 * The battery feature on or off (the phone's Settings, like System → Phone power).
 * @param {boolean} on
 */
export async function setBatteryEnabled(on) {
    const s = getSettings();
    s.batteryEnabled = Boolean(on);
    if (on) {
        // Start from now, not from whenever the store was made.
        state().atStory = storyNowMs();
        await persistMailStore();
    }
    saveSettings();
    syncBox('pp_battery_enabled', on);
    emit('power');
    updatePowerPrompt();
    syncBatteryReadout();
}

/** @returns {PowerState} */
function state() {
    const m = getMailStore();
    if (!m.power || typeof m.power !== 'object') {
        m.power = { level: 100, charging: false, atStory: storyNowMs(), held: { mail: 0, rine: 0, calls: 0 } };
    }
    const p = m.power;
    if (!Number.isFinite(Number(p.level))) {
        p.level = 100;
    }
    if (!Number.isFinite(Number(p.atStory))) {
        p.atStory = storyNowMs();
    }
    if (!p.held || typeof p.held !== 'object') {
        p.held = { mail: 0, rine: 0, calls: 0 };
    }
    return p;
}

/**
 * The level after `hours` of story time from `level`. Pure (tests).
 * @param {number} level
 * @param {number} hours
 * @param {{ charging: boolean, drainPerHour: number }} opts
 */
export function levelAfter(level, hours, opts) {
    const h = Math.max(0, Number(hours) || 0);
    const rate = opts.charging ? CHARGE_PER_HOUR : -Math.max(0, Number(opts.drainPerHour) || 0);
    return Math.max(0, Math.min(100, level + rate * h));
}

/**
 * Bring the level up to the story's now. Time running backwards (a leap, the clock set back)
 * moves nothing.
 * @returns {PowerState}
 */
function settle() {
    const p = state();
    const now = storyNowMs();
    const hours = (now - Number(p.atStory)) / 3600000;
    const before = Number(p.level);
    if (hours > 0) {
        p.level = levelAfter(before, hours, { charging: p.charging, drainPerHour: Number(getSettings().batteryDrainPerHour ?? 2) });
    }
    p.atStory = now;
    noteCrossings(before, p);
    return p;
}

/** Warnings and the dead/alive switch as the level moves. @param {number} before @param {PowerState} p */
function noteCrossings(before, p) {
    if (!batteryOn()) {
        return;
    }
    const level = Number(p.level);
    if (level > LOW_BATTERY) {
        p.warned = false;
    } else if (!p.warned && !p.charging && level >= 1 && before > LOW_BATTERY) {
        p.warned = true;
        toast(`Battery low · ${Math.round(level)}%`, 'warning', 'PHONE');
    }
    const dead = level < 1 && !p.charging;
    if (dead && !p.died) {
        p.died = true;
        toast('Your phone\'s battery died.', 'warning', 'PHONE');
        emit('power');
    } else if (!dead && p.died) {
        p.died = false;
        void deliverHeld();
        emit('power');
    }
}

/** Battery level now, 0–100 (100 while the battery is off). */
export function batteryLevel() {
    if (!batteryOn()) {
        return 100;
    }
    try {
        return Math.round(settle().level);
    } catch {
        return 100;
    }
}

export function isCharging() {
    return batteryOn() && Boolean(state().charging);
}

/** The phone is off: battery on, empty and not plugged in. */
export function phoneDead() {
    if (!batteryOn()) {
        return false;
    }
    try {
        const p = settle();
        return p.level < 1 && !p.charging;
    } catch {
        return false;
    }
}

/** Plug in / unplug. */
export async function setCharging(on) {
    const p = settle();
    const before = Number(p.level);
    p.charging = Boolean(on);
    noteCrossings(before, p);
    await persistMailStore();
    emit('power');
    updatePowerPrompt();
}

/** Charged overnight (or by hand): full, unplugged. */
export async function chargeFull() {
    const p = settle();
    const before = Number(p.level);
    p.level = 100;
    p.charging = false;
    noteCrossings(before, p);
    await persistMailStore();
    emit('power');
    updatePowerPrompt();
}

/**
 * Talking drains the battery faster.
 * @param {number} minutes of call
 */
export async function drainForCall(minutes) {
    if (!batteryOn() || !(minutes > 0)) {
        return;
    }
    const p = settle();
    if (p.charging) {
        return;
    }
    const before = Number(p.level);
    const perMin = Math.max(0, Number(getSettings().batteryCallDrainPerMin ?? 0.5));
    p.level = Math.max(0, before - perMin * minutes);
    noteCrossings(before, p);
    await persistMailStore();
    emit('power');
}

/**
 * Something arrived while the phone was off.
 * @param {'mail' | 'rine' | 'calls'} kind
 */
export function holdArrival(kind) {
    const p = state();
    p.held[kind] = (Number(p.held[kind]) || 0) + 1;
}

/** Back on: say what came in while it was off. */
async function deliverHeld() {
    const p = state();
    const { mail = 0, rine = 0, calls = 0 } = p.held || {};
    if (!mail && !rine && !calls) {
        return;
    }
    p.held = { mail: 0, rine: 0, calls: 0 };
    const parts = [
        mail ? `${mail} mail${mail === 1 ? '' : 's'}` : '',
        rine ? `${rine} RINE chat${rine === 1 ? '' : 's'}` : '',
        calls ? `${calls} missed call${calls === 1 ? '' : 's'}` : '',
    ].filter(Boolean);
    toast(`While your phone was off: ${parts.join(', ')}`, 'info', 'PHONE');
    try {
        const { playNotification } = await import('./audio.js');
        await playNotification();
    } catch {
        // sound is optional
    }
    await persistMailStore();
}

// —— Prompt ——

export function buildPowerPrompt() {
    if (!batteryOn()) {
        return '';
    }
    const persona = getPersonaName();
    const level = batteryLevel();
    if (phoneDead()) {
        return [
            `[Phone Trigger — ${persona}'s phone]`,
            `${persona}'s phone battery is dead: the phone is off. Calls to ${persona} go unanswered, and mail or messages sent now won't be seen until it is charged.`,
            `Others only know why if the story tells them.`,
        ].join('\n');
    }
    if (level <= LOW_BATTERY && !isCharging()) {
        return `[Phone Trigger — ${persona}'s phone] Battery low (${level}%).`;
    }
    return '';
}

export function updatePowerPrompt() {
    let value = '';
    try {
        value = buildPowerPrompt();
    } catch (err) {
        console.debug('[Phone Trigger] power prompt failed', err);
    }
    setPrompt(POWER_PROMPT_KEY, value, 1);
}

// —— Settings ——

function syncBatteryReadout() {
    const el = document.getElementById('pp_battery_now');
    if (el) {
        el.textContent = batteryOn() ? `${batteryLevel()}%${isCharging() ? ' · charging' : ''}${phoneDead() ? ' · dead' : ''}` : 'off';
    }
}

/** Bind System → Phone power. */
export function initPowerUi() {
    const after = () => {
        emit('power');
        updatePowerPrompt();
        syncBatteryReadout();
    };
    bindToggle('#pp_manner_feature', 'mannerModeFeature', after);
    bindToggle('#pp_manner_now', 'mannerMode', after);
    bindToggle('#pp_battery_enabled', 'batteryEnabled', (s) => {
        if (s.batteryEnabled) {
            // Start from now, not from whenever the store was made.
            state().atStory = storyNowMs();
        }
        after();
    });
    bindNumber('#pp_battery_drain', 'batteryDrainPerHour', { min: 0, max: 50, fallback: 2, int: false }, after);
    bindNumber('#pp_battery_call_drain', 'batteryCallDrainPerMin', { min: 0, max: 10, fallback: 0.5, int: false }, after);
    bindToggle('#pp_battery_sleep', 'batterySleepCharges');
    document.getElementById('pp_battery_full')?.addEventListener('click', () => void chargeFull().then(syncBatteryReadout));
    document.getElementById('pp_battery_empty')?.addEventListener('click', async () => {
        const p = settle();
        const before = p.level;
        p.level = 0;
        p.charging = false;
        noteCrossings(before, p);
        await persistMailStore();
        after();
    });
    document.addEventListener('pt:power', syncBatteryReadout);
    document.addEventListener('pt:menu-category', syncBatteryReadout);
    // A night's sleep charges the phone.
    document.addEventListener('pt:slept', () => {
        if (batteryOn() && getSettings().batterySleepCharges !== false) {
            void chargeFull();
        }
    });
    syncBatteryReadout();
}

/** Chat changed: the readout and prompt follow this chat's battery. */
export function refreshPower() {
    syncBatteryReadout();
    updatePowerPrompt();
}
