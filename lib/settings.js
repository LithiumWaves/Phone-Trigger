import {
    DEFAULT_SETTINGS, MODULE_NAME, LEGACY_MODULE_NAME, DEFAULT_CALL_PROMPT, LEGACY_CALL_PROMPT,
    DEFAULT_MAIL_REPLY_PROMPT, DEFAULT_MAIL_FORCE_PROMPT, DEFAULT_MAIL_INITIATIVE_PROMPT, previousMailDefaults,
} from './constants.js';

export function getContext() {
    return SillyTavern.getContext();
}

export function getSettingsStore() {
    const ctx = getContext();
    return ctx?.extensionSettings ?? window.extension_settings ?? {};
}

export function getSettings() {
    const store = getSettingsStore();

    if (!store[MODULE_NAME] && store[LEGACY_MODULE_NAME]) {
        store[MODULE_NAME] = structuredClone(store[LEGACY_MODULE_NAME]);
    }

    if (!store[MODULE_NAME]) {
        store[MODULE_NAME] = structuredClone(DEFAULT_SETTINGS);
    }

    // Migrate old "own only" checkbox → scope before filling new defaults
    if (!Object.hasOwn(store[MODULE_NAME], 'mailMemoryScope')
        && Object.hasOwn(store[MODULE_NAME], 'injectMailOwnOnly')) {
        store[MODULE_NAME].mailMemoryScope = store[MODULE_NAME].injectMailOwnOnly === false ? 'all' : 'speaker';
    }

    // Smartphone mail briefly defaulted to Dark (saved as a default); Classic is the default now.
    if (!Object.hasOwn(store[MODULE_NAME], 'smartMailThemeV')) {
        if (store[MODULE_NAME].smartMailTheme === 'dark') {
            store[MODULE_NAME].smartMailTheme = 'classic';
        }
        store[MODULE_NAME].smartMailThemeV = 2;
    }

    // Sites designing themselves briefly defaulted to on (saved as a default); off is the default now.
    if (!Object.hasOwn(store[MODULE_NAME], 'browserDesignV')) {
        store[MODULE_NAME].browserDesign = false;
        store[MODULE_NAME].browserDesignV = 2;
    }

    for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (!Object.hasOwn(store[MODULE_NAME], key)) {
            store[MODULE_NAME][key] = DEFAULT_SETTINGS[key];
        }
    }

    // Untouched old default call prompt → current default (adds {{cue}})
    if (String(store[MODULE_NAME].callPrompt || '').trim() === LEGACY_CALL_PROMPT.trim()) {
        store[MODULE_NAME].callPrompt = DEFAULT_CALL_PROMPT;
    }

    // Untouched old default mail prompts → current defaults
    for (const [key, current] of [
        ['mailReplyPrompt', DEFAULT_MAIL_REPLY_PROMPT],
        ['mailForcePrompt', DEFAULT_MAIL_FORCE_PROMPT],
        ['mailInitiativePrompt', DEFAULT_MAIL_INITIATIVE_PROMPT],
    ]) {
        const saved = String(store[MODULE_NAME][key] || '').trim();
        if (saved && previousMailDefaults(key).some((t) => t.trim() === saved)) {
            store[MODULE_NAME][key] = current;
        }
    }

    migrateSoundUrls(store[MODULE_NAME]);

    // Prefer orbital standby if still on removed teal preset
    if (store[MODULE_NAME].wallpaperId === 'solid-teal' || store[MODULE_NAME].wallpaperId === 'crt') {
        store[MODULE_NAME].wallpaperId = 'orbital';
    }

    // Keep legacy injectWorldline in sync with dmailWorldline
    if (!Object.hasOwn(store[MODULE_NAME], 'dmailWorldline')
        && Object.hasOwn(store[MODULE_NAME], 'injectWorldline')) {
        store[MODULE_NAME].dmailWorldline = store[MODULE_NAME].injectWorldline !== false;
    }
    store[MODULE_NAME].injectWorldline = store[MODULE_NAME].dmailWorldline !== false;

    return store[MODULE_NAME];
}

export function saveSettings() {
    const ctx = getContext();
    const fn = ctx?.saveSettingsDebounced ?? window.saveSettingsDebounced;
    if (typeof fn === 'function') {
        fn();
    }
}

/** Time travel as a whole (D-Mail, Time Leap, divergence, worldlines) is switched on. */
/** Amadeus (memory copies on the phone): on unless switched off. Separate from time travel. */
export function amadeusOn() {
    try {
        return getSettings().amadeusEnabled !== false;
    } catch {
        return true;
    }
}

export function timeTravelOn() {
    try {
        return getSettings().timeTravelEnabled !== false;
    } catch {
        return true;
    }
}

/** D-Mail through PhoneWave is available. */
export function dmailOn() {
    return timeTravelOn() && getSettings().showPhoneWave !== false;
}

/** The Time Leap Machine is available (calling PhoneWave opens it). */
export function timeleapOn() {
    return timeTravelOn() && getSettings().timeleapEnabled !== false;
}

/** PhoneWave is on the phone at all: as a mail address (D-Mail) and/or a number (Time Leap). */
export function phoneWaveOn() {
    return dmailOn() || timeleapOn();
}

/**
 * Photosensitivity: soften flashes and flicker (the Reduce flashing setting, or the system's
 * reduced-motion preference).
 */
export function reduceFlashing() {
    try {
        if (getSettings().reduceFlashing) {
            return true;
        }
    } catch {
        /* settings not ready */
    }
    try {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
        return false;
    }
}

export { toast, notifyIncomingMail, ensureNotifyHost } from './notify.js';

/**
 * Old single custom-sound links (yours and per contact) become named entries in your sound
 * list, picked where they were used. Runs until nothing is left to move.
 * @param {Record<string, any>} s
 */
function migrateSoundUrls(s) {
    if (!Array.isArray(s.customSounds)) {
        s.customSounds = [];
    }
    const add = (name, url, kind) => {
        const clean = String(url || '').trim();
        const found = s.customSounds.find((c) => c.url === clean && c.kind === kind);
        if (found) {
            return found.id;
        }
        const id = `cs_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        s.customSounds.push({ id, name: String(name).slice(0, 40), url: clean, kind });
        return id;
    };
    if (String(s.customRingtoneUrl || '').trim()) {
        s.ringtoneId = add('Custom ringtone', s.customRingtoneUrl, 'ringtone');
        s.customRingtoneUrl = '';
    }
    if (String(s.customNotificationUrl || '').trim()) {
        s.notificationSoundId = add('Custom mail tone', s.customNotificationUrl, 'notify');
        s.customNotificationUrl = '';
    }
    for (const [key, own] of Object.entries(s.contactSounds || {})) {
        if (!own || typeof own !== 'object') {
            continue;
        }
        const who = String(key).replace(/\.[a-z0-9]{2,4}$/i, '');
        if (String(own.ringUrl || '').trim()) {
            own.ring = add(`${who} ringtone`, own.ringUrl, 'ringtone');
            delete own.ringUrl;
        }
        if (String(own.mailUrl || '').trim()) {
            own.mail = add(`${who} mail tone`, own.mailUrl, 'notify');
            delete own.mailUrl;
        }
    }
}
