import { SOUND_PRESETS } from './constants.js';
import { getSettings } from './settings.js';

/** @type {AudioContext|null} */
let audioCtx = null;
/** Notification / one-shot custom clips (never the ringtone). */
/** @type {HTMLAudioElement|null} */
let customAudio = null;
/** Dedicated looping ringtone element (custom URL). */
/** @type {HTMLAudioElement|null} */
let ringAudio = null;
/** Where synth tones go while a test plays (a gain node that can be cut off). */
/** @type {AudioNode|null} */
let synthDest = null;
/** Test / preview playback (Settings, Sounds, Address book) — stoppable, never the real ring. */
/** @type {HTMLAudioElement|null} */
let testAudio = null;
/** @type {GainNode|null} */
let testBus = null;
/** @type {ReturnType<typeof setTimeout> | null} */
let testTimer = null;
/** Which test is playing ('ring:<key>', 'mail:<key>', 'rine', 'preset:<id>'), for its Stop button. */
let testOwner = '';
/** Bumps on stop so pending synth ring cycles abort. */
let ringGeneration = 0;
/** @type {ReturnType<typeof setTimeout> | null} */
let ringLoopTimer = null;

function ctx() {
    if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) {
            return null;
        }
        audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
    return audioCtx;
}

/** The shared AudioContext (resumed), or null without Web Audio. */
export function getAudioContext() {
    return ctx();
}

function tone(frequency, start, duration, type = 'sine', gain = 0.12) {
    const ac = ctx();
    if (!ac) {
        return;
    }
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    g.gain.setValueAtTime(0.0001, ac.currentTime + start);
    g.gain.exponentialRampToValueAtTime(gain, ac.currentTime + start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + duration);
    osc.connect(g);
    g.connect(synthDest || ac.destination);
    osc.start(ac.currentTime + start);
    osc.stop(ac.currentTime + start + duration + 0.02);
}

const SYNTH = {
    chirp() {
        tone(880, 0, 0.08, 'square', 0.08);
        tone(1320, 0.09, 0.1, 'square', 0.07);
    },
    ping() {
        tone(1046, 0, 0.18, 'sine', 0.1);
    },
    blip() {
        tone(600, 0, 0.05, 'triangle', 0.09);
        tone(900, 0.06, 0.08, 'triangle', 0.07);
    },
    /**
     * One ring burst (~1.05s). Caller schedules the pause → next burst.
     * @returns {number} duration ms of this burst
     */
    'ring-classic'() {
        for (let i = 0; i < 3; i++) {
            const t = i * 0.35;
            tone(440, t, 0.12, 'square', 0.07);
            tone(554, t + 0.12, 0.12, 'square', 0.07);
        }
        return 1100;
    },
    'ring-soft'() {
        for (let i = 0; i < 2; i++) {
            const t = i * 0.45;
            tone(523, t, 0.2, 'sine', 0.08);
            tone(659, t + 0.15, 0.22, 'sine', 0.06);
        }
        return 1200;
    },
    trill() {
        for (let i = 0; i < 4; i++) {
            tone(i % 2 ? 1568 : 1319, i * 0.055, 0.05, 'square', 0.06);
        }
    },
    double() {
        tone(988, 0, 0.09, 'sine', 0.1);
        tone(988, 0.16, 0.09, 'sine', 0.1);
    },
    'ring-trill'() {
        for (let i = 0; i < 10; i++) {
            tone(i % 2 ? 784 : 659, i * 0.06, 0.055, 'square', 0.06);
        }
        return 700;
    },
    'ring-chime'() {
        [659, 784, 988, 1319].forEach((f, i) => tone(f, i * 0.18, 0.3, 'triangle', 0.08));
        return 1100;
    },
    'ring-bell'() {
        for (let i = 0; i < 12; i++) {
            tone(i % 2 ? 1175 : 1047, i * 0.045, 0.04, 'sine', 0.07);
        }
        tone(1047, 0.6, 0.06, 'sine', 0.0001);
        return 950;
    },
    silent() {
        return 0;
    },
};

/**
 * A contact's own sound, if one is set (Address book → Ringtone / Mail tone).
 * @param {string} [key]
 * @param {'ring'|'mail'} kind
 * @returns {{ id: string, url: string } | null}
 */
function contactSound(key, kind) {
    const all = getSettings().contactSounds;
    const own = key && all && typeof all === 'object' ? all[key] : null;
    if (!own) {
        return null;
    }
    const id = String(own[kind] || '');
    const url = String(own[`${kind}Url`] || '').trim();
    return id || url ? { id, url } : null;
}

/**
 * Your saved sounds (Sounds → Add a sound).
 * @param {'ringtone'|'notify'|'rine'} [kind]
 * @returns {{ id: string, name: string, url: string, kind: 'ringtone'|'notify'|'rine' }[]}
 */
export function customSounds(kind) {
    const list = getSettings().customSounds;
    return (Array.isArray(list) ? list : [])
        .filter((c) => c && c.id && c.url && (!kind || c.kind === kind));
}

/** @param {string} id */
export function findCustomSound(id) {
    return customSounds().find((c) => c.id === id) || null;
}

/**
 * Everything you can pick for a ringtone or mail tone: built-in synths, then your own.
 * @param {'ringtone'|'notify'} kind
 * @returns {{ id: string, name: string, custom?: boolean }[]}
 */
export function soundOptions(kind) {
    const builtIn = SOUND_PRESETS.filter((p) => p.kind === kind || p.kind === 'both');
    return [...builtIn, ...customSounds(kind).map((c) => ({ id: c.id, name: c.name, custom: true }))];
}

/**
 * What the RINE tone can be: the mail tone, any short alert (built-in or your mail tones),
 * and your own RINE tones.
 * @returns {{ id: string, name: string, custom?: boolean, kind?: string }[]}
 */
export function rineToneOptions() {
    return [
        { id: 'mail', name: 'Same as the mail tone' },
        ...soundOptions('notify'),
        ...customSounds('rine').map((c) => ({ id: c.id, name: c.name, custom: true, kind: 'rine' })),
    ];
}

/**
 * What a sound id plays: a file (your own sounds) or a synth.
 * @param {string} id
 * @param {'ring'|'mail'} kind
 * @returns {{ url?: string, synth?: string }}
 */
function fromId(id, kind) {
    const own = findCustomSound(id);
    if (own) {
        return { url: own.url };
    }
    if (SYNTH[id]) {
        return { synth: id };
    }
    return { synth: kind === 'ring' ? 'ring-classic' : 'chirp' };
}

/**
 * The sound to play for someone's ring / mail: their own, else yours.
 * @param {string | undefined} key
 * @param {'ring'|'mail'} kind
 */
function soundSource(key, kind) {
    const s = getSettings();
    const own = contactSound(key, kind);
    if (own?.url) {
        return { url: own.url };
    }
    if (own?.id) {
        return fromId(own.id, kind);
    }
    const legacy = String((kind === 'ring' ? s.customRingtoneUrl : s.customNotificationUrl) || '').trim();
    if (legacy) {
        return { url: legacy };
    }
    return fromId(kind === 'ring' ? (s.ringtoneId || 'ring-classic') : (s.notificationSoundId || 'chirp'), kind);
}

async function playUrl(url) {
    if (!url) {
        return false;
    }
    try {
        if (customAudio) {
            customAudio.pause();
            customAudio = null;
        }
        customAudio = new Audio(url);
        customAudio.volume = 0.7;
        await customAudio.play();
        return true;
    } catch (err) {
        console.warn('[Phone Trigger] Failed to play custom sound:', err);
        return false;
    }
}

/** Whether a test / preview sound is playing. */
export function isTestSoundPlaying() {
    return Boolean(testAudio || testBus);
}

/** Which test is playing ('' = none): 'ring:<key>', 'mail:<key>', 'rine' or 'preset:<id>'. */
export function testPlaying() {
    return isTestSoundPlaying() ? testOwner : '';
}

function emitTest(playing) {
    try {
        document.dispatchEvent(new CustomEvent('pt:test-sound', { detail: { playing, owner: playing ? testOwner : '' } }));
    } catch {
        // no DOM
    }
}

/** Stop test / preview sounds only (never an incoming call's ring or a real mail alert). */
export function stopTestSounds() {
    if (testTimer) {
        clearTimeout(testTimer);
        testTimer = null;
    }
    if (testAudio) {
        try {
            testAudio.pause();
            testAudio.src = '';
        } catch (_err) {
            // ignore
        }
        testAudio = null;
    }
    if (testBus) {
        try {
            testBus.disconnect();
        } catch (_err) {
            // ignore
        }
        testBus = null;
    }
    testOwner = '';
    emitTest(false);
}

/**
 * Play a test / preview: a file or a synth burst, stoppable with stopTestSounds().
 * @param {{ url?: string, synth?: string }} src
 * @param {string} [owner] which test this is (its button shows Stop meanwhile)
 */
async function playTest(src, owner = '') {
    stopTestSounds();
    testOwner = owner;
    const done = () => {
        stopTestSounds();
    };
    if (src.url) {
        try {
            const el = new Audio(src.url);
            el.volume = 0.7;
            testAudio = el;
            el.addEventListener('ended', () => {
                if (testAudio === el) {
                    done();
                }
            });
            await el.play();
        } catch (err) {
            if (testAudio) {
                testAudio = null;
            }
            console.warn('[Phone Trigger] test sound failed', err);
            return false;
        }
    } else {
        const fn = SYNTH[src.synth || ''];
        const ac = ctx();
        if (!fn || !ac || src.synth === 'silent') {
            return false;
        }
        const bus = ac.createGain();
        bus.connect(ac.destination);
        testBus = bus;
        synthDest = bus;
        let ms = 0;
        try {
            ms = Number(fn()) || 600;
        } finally {
            synthDest = null;
        }
        testTimer = setTimeout(() => {
            if (testBus === bus) {
                done();
            }
        }, ms + 300);
    }
    emitTest(true);
    return true;
}

/**
 * A test button: starts its sound, or stops it if that same test is playing.
 * @param {string} owner
 * @param {{ url?: string, synth?: string }} src
 * @param {string} fallbackSynth played when a file won't play
 * @returns {Promise<boolean>} whether it is playing now
 */
async function toggleTest(owner, src, fallbackSynth) {
    if (testPlaying() === owner) {
        stopTestSounds();
        return false;
    }
    if (!getSettings().soundEnabled) {
        stopTestSounds();
        return false;
    }
    if (await playTest(src, owner)) {
        return true;
    }
    return src.url ? playTest({ synth: fallbackSynth }, owner) : false;
}

/**
 * Preview a sound by id (built-in synth or one of your own; 'mail' = your mail tone).
 * @param {string} id
 */
export async function playPreset(id) {
    if (!id || id === 'silent') {
        stopTestSounds();
        return;
    }
    if (id === 'mail') {
        await playTest(soundSource(undefined, 'mail'), `preset:${id}`);
        return;
    }
    const own = findCustomSound(id);
    if (own) {
        await playTest({ url: own.url }, `preset:${id}`);
        return;
    }
    if (SYNTH[id]) {
        await playTest({ synth: id }, `preset:${id}`);
    }
}

/**
 * Test mail tone: plays once; pressing it again (or closing the phone) stops it.
 * @param {string} [key] whose mail tone (their own wins)
 * @returns {Promise<boolean>} whether it is playing now
 */
export function testNotification(key) {
    return toggleTest(`mail:${key || ''}`, soundSource(key, 'mail'), 'chirp');
}

/**
 * Test RINE tone (the one picked in Menu → RINE or Sounds); pressing it again stops it.
 * @returns {Promise<boolean>} whether it is playing now
 */
export function testRineTone() {
    const id = String(getSettings().rineToneId || 'blip');
    if (id === 'silent') {
        stopTestSounds();
        return Promise.resolve(false);
    }
    const src = id === 'mail' ? soundSource(undefined, 'mail') : fromId(id, 'mail');
    if (id !== 'mail' && !findCustomSound(id) && !SYNTH[id]) {
        src.synth = 'blip';
    }
    return toggleTest('rine', src, 'blip');
}

// —— Manner mode ——

/** Manner mode: the phone vibrates instead of chiming or ringing (System → Phone power). */
export function mannerActive() {
    const s = getSettings();
    return s.enabled !== false && s.mannerModeFeature === true && s.mannerMode === true;
}

/**
 * One buzz: the device vibrates where it can, and the phone and MAIL chip shake.
 * @param {number[]} [pattern] ms on/off
 */
export function buzz(pattern = [180, 90, 180]) {
    try {
        navigator.vibrate?.(pattern);
    } catch {
        // no vibration
    }
    try {
        document.dispatchEvent(new CustomEvent('pt:buzz'));
    } catch {
        // no DOM
    }
}

/** @param {string} [key] whose mail it is (their own mail tone wins) */
export async function playNotification(key) {
    const settings = getSettings();
    if (mannerActive()) {
        buzz();
        return;
    }
    if (!settings.soundEnabled) {
        return;
    }
    const src = soundSource(key, 'mail');
    if (src.url && await playUrl(src.url)) {
        return;
    }
    const fn = SYNTH[src.synth || ''] || (src.url ? SYNTH[settings.notificationSoundId] || SYNTH.chirp : null);
    if (fn) {
        fn();
    }
}

/**
 * Play an alert sound by id (built-in synth or one of your own) — a real alert, not a test.
 * 'mail' = the sender's mail tone.
 * @param {string} id
 * @param {string} [key] whose alert (for 'mail')
 */
export async function playAlertSound(id, key) {
    if (mannerActive() && id !== 'silent') {
        buzz([140]);
        return;
    }
    if (!getSettings().soundEnabled || !id || id === 'silent') {
        return;
    }
    if (id === 'mail') {
        await playNotification(key);
        return;
    }
    const own = findCustomSound(id);
    if (own && await playUrl(own.url)) {
        return;
    }
    (SYNTH[id] || SYNTH.blip)();
}

/**
 * Test ringtone: plays once; pressing it again (or closing the phone) stops it.
 * @param {string} [key] whose ringtone
 * @returns {Promise<boolean>} whether it is playing now
 */
export function playRingtone(key) {
    return toggleTest(`ring:${key || ''}`, soundSource(key, 'ring'), 'ring-classic');
}

/**
 * Fully stop ringtone loop + any custom ring audio.
 * Safe to call from answer / decline / hang-up.
 */
export function stopRingtoneLoop() {
    ringGeneration += 1;
    if (ringLoopTimer) {
        clearTimeout(ringLoopTimer);
        ringLoopTimer = null;
    }
    if (ringAudio) {
        try {
            ringAudio.pause();
            ringAudio.currentTime = 0;
            ringAudio.src = '';
        } catch (_err) {
            // ignore
        }
        ringAudio = null;
    }
}

/**
 * Continuous ringtone while an incoming call is ringing.
 * Custom URL: HTMLAudioElement.loop. Synth: burst → short pause → burst (no dead gap).
 */
export function startRingtoneLoop(key) {
    stopRingtoneLoop();
    const settings = getSettings();
    if (mannerActive()) {
        // Vibrate in bursts until it's answered or stops.
        const g = ringGeneration;
        const pulse = () => {
            if (g !== ringGeneration) {
                return;
            }
            buzz([400, 200, 400]);
            ringLoopTimer = setTimeout(pulse, 2000);
        };
        pulse();
        return;
    }
    if (!settings.soundEnabled) {
        return;
    }
    const gen = ringGeneration;
    const src = soundSource(key, 'ring');

    const customUrl = src.url || '';
    if (customUrl) {
        try {
            ringAudio = new Audio(customUrl);
            ringAudio.loop = true;
            ringAudio.volume = 0.75;
            void ringAudio.play().catch((err) => {
                console.warn('[Phone Trigger] ringtone loop play failed', err);
            });
            return;
        } catch (err) {
            console.warn('[Phone Trigger] ringtone loop setup failed', err);
        }
    }

    const fn = SYNTH[src.synth || ''] || SYNTH['ring-classic'];
    const pauseMs = 450;

    const cycle = () => {
        if (gen !== ringGeneration) {
            return;
        }
        const burstMs = Number(fn()) || 1100;
        ringLoopTimer = setTimeout(cycle, burstMs + pauseMs);
    };
    cycle();
}

/**
 * Divergence-meter style bed for D-Mail spectacle (when video is muted / silent).
 * @param {number} [durationMs]
 */
export function playDmailFxAudio(durationMs = 3200) {
    const settings = getSettings();
    if (!settings.soundEnabled || settings.dmailSpectacleSound === false) {
        return () => {};
    }
    const ac = ctx();
    if (!ac) {
        return () => {};
    }

    const start = ac.currentTime;
    const dur = Math.max(1.2, durationMs / 1000);

    const drone = ac.createOscillator();
    const droneGain = ac.createGain();
    drone.type = 'sawtooth';
    drone.frequency.value = 55;
    droneGain.gain.setValueAtTime(0.0001, start);
    droneGain.gain.exponentialRampToValueAtTime(0.045, start + 0.15);
    droneGain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    drone.connect(droneGain);
    droneGain.connect(ac.destination);
    drone.start(start);
    drone.stop(start + dur + 0.05);

    const tickCount = Math.min(28, Math.floor(dur * 8));
    for (let i = 0; i < tickCount; i++) {
        const t = (i / tickCount) * (dur * 0.85);
        const f = 420 + (i % 5) * 40 + Math.sin(i) * 30;
        tone(f, t, 0.04, 'square', 0.035);
    }

    const warpAt = Math.max(0.2, dur - 0.85);
    tone(180, warpAt, 0.35, 'sawtooth', 0.06);
    tone(720, warpAt + 0.2, 0.4, 'square', 0.05);
    tone(1400, warpAt + 0.45, 0.25, 'sine', 0.07);

    return () => {
        try {
            drone.stop();
        } catch (_err) {
            // ignore
        }
    };
}

// —— Phone sound effects (assets/sfx) ——

/** The phone's own sound effects, next to this file whatever the extension folder is called. */
const SFX = {
    mailsent: new URL('../assets/sfx/mailsent.OGG', import.meta.url).href,
    callring: new URL('../assets/sfx/callring.OGG', import.meta.url).href,
    callpick: new URL('../assets/sfx/callpick.OGG', import.meta.url).href,
    callended: new URL('../assets/sfx/callended.OGG', import.meta.url).href,
};

/** One cycle of callring.OGG (a ring, then the pause): the least a call rings before they pick up. */
export const DIAL_RING_MS = 3000;

/** @type {HTMLAudioElement|null} */
let dialAudio = null;

/** Sound effects play: Sounds on, and Phone sound effects on. */
export function sfxOn() {
    const s = getSettings();
    return Boolean(s.soundEnabled) && s.sfxEnabled !== false;
}

/**
 * Play a sound effect once.
 * @param {'mailsent'|'callpick'|'callended'} name
 */
export function playSfx(name) {
    if (!sfxOn() || !SFX[name]) {
        return;
    }
    try {
        const el = new Audio(SFX[name]);
        el.volume = 0.7;
        void el.play().catch((err) => console.debug('[Phone Trigger] sound effect not played', name, err));
    } catch (err) {
        console.debug('[Phone Trigger] sound effect failed', name, err);
    }
}

/** You're calling someone: their phone rings in your ear until they pick up (or you hang up). */
export function startDialTone() {
    stopDialTone();
    if (!sfxOn()) {
        return;
    }
    try {
        dialAudio = new Audio(SFX.callring);
        dialAudio.loop = true;
        dialAudio.volume = 0.6;
        void dialAudio.play().catch((err) => console.debug('[Phone Trigger] ring back not played', err));
    } catch (err) {
        console.debug('[Phone Trigger] ring back failed', err);
    }
}

export function stopDialTone() {
    if (dialAudio) {
        try {
            dialAudio.pause();
            dialAudio.src = '';
        } catch (_err) {
            // ignore
        }
        dialAudio = null;
    }
}

/** Stop mail notification audio only — does not touch the ringtone. */
export function stopNotificationSound() {
    if (customAudio) {
        try {
            customAudio.pause();
        } catch (_err) {
            // ignore
        }
        customAudio = null;
    }
}

export function stopSounds() {
    stopDialTone();
    stopRingtoneLoop();
    stopNotificationSound();
    stopTestSounds();
}
