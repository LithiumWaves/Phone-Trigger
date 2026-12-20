import { getSettings, saveSettings, getContext, toast } from './settings.js';
import { customSounds, stopTestSounds } from './audio.js';

/** Largest sound file you can upload. */
export const MAX_SOUND_BYTES = 10 * 1024 * 1024;

const KIND_LABEL = { ringtone: 'ringtones', notify: 'mail tones' };

/**
 * Sound saved / not saved — the phone's own toast, with a note icon.
 * @param {boolean} ok
 * @param {string} message
 */
export function soundToast(ok, message) {
    toast(message, ok ? 'sound' : 'error', ok ? 'SOUND SAVED' : 'SOUND NOT SAVED');
}

/**
 * Check that a sound actually loads before it's saved.
 * @param {string} url
 * @param {number} [timeoutMs]
 * @returns {Promise<void>} rejects when it can't be played
 */
export function checkSoundUrl(url, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
        /** @type {HTMLAudioElement | null} */
        let el = new Audio();
        const finish = (err) => {
            if (!el) {
                return; // already settled (several load events can fire)
            }
            clearTimeout(timer);
            const done = el;
            el = null;
            done.removeAttribute('src');
            done.load();
            if (err) {
                reject(err);
            } else {
                resolve();
            }
        };
        const timer = setTimeout(() => finish(new Error('timed out loading the sound')), timeoutMs);
        el.preload = 'metadata';
        el.addEventListener('loadedmetadata', () => finish(null), { once: true });
        el.addEventListener('canplaythrough', () => finish(null), { once: true });
        el.addEventListener('error', () => finish(new Error('the file or link is not a playable sound')), { once: true });
        el.src = url;
    });
}

/**
 * A file name SillyTavern accepts: letters, digits, _ and - only, plus the extension.
 * @param {string} name
 * @param {File} file
 */
export function uploadFileName(name, file) {
    const ext = (String(file?.name || '').match(/\.([a-z0-9]{2,4})$/i)?.[1] || 'mp3').toLowerCase();
    const slug = String(name || file?.name || 'sound')
        .replace(/\.[a-z0-9]{2,4}$/i, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40) || 'sound';
    return `phonetrigger_${slug}_${Date.now().toString(36)}.${ext}`;
}

/**
 * @param {File} file
 * @returns {Promise<string>} base64 without the data: prefix
 */
function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').replace(/^data:[^,]*,/, ''));
        reader.onerror = () => reject(new Error('could not read the file'));
        reader.readAsDataURL(file);
    });
}

/**
 * Upload a sound to SillyTavern's user files (user/files); returns the link to play it.
 * @param {File} file
 * @param {string} name
 * @returns {Promise<string>}
 */
export async function uploadSoundFile(file, name) {
    if (!file) {
        throw new Error('no file picked');
    }
    if (file.size > MAX_SOUND_BYTES) {
        throw new Error(`the file is ${(file.size / 1048576).toFixed(1)} MB — the limit is ${MAX_SOUND_BYTES / 1048576} MB`);
    }
    if (file.type && !file.type.startsWith('audio/')) {
        throw new Error('that is not an audio file');
    }
    const ctx = getContext();
    const headers = typeof ctx.getRequestHeaders === 'function'
        ? ctx.getRequestHeaders()
        : { 'Content-Type': 'application/json' };
    const res = await fetch('/api/files/upload', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: uploadFileName(name, file), data: await fileToBase64(file) }),
    });
    if (!res.ok) {
        const msg = await res.text().catch(() => '');
        throw new Error(`upload failed (${res.status}${msg ? `: ${msg.slice(0, 120)}` : ''})`);
    }
    const data = await res.json().catch(() => ({}));
    const path = String(data?.path || '').trim();
    if (!path) {
        throw new Error('upload returned no file path');
    }
    return path;
}

/**
 * Add a named sound to your list.
 * @param {{ name: string, url: string, kind: 'ringtone'|'notify' }} sound
 */
export function addCustomSound(sound) {
    const s = getSettings();
    if (!Array.isArray(s.customSounds)) {
        s.customSounds = [];
    }
    const entry = {
        id: `cs_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        name: String(sound.name || '').trim().slice(0, 40) || 'My sound',
        url: String(sound.url || '').trim(),
        kind: sound.kind === 'notify' ? 'notify' : 'ringtone',
    };
    s.customSounds.push(entry);
    saveSettings();
    return entry;
}

/**
 * Remove one of your sounds; anything that used it goes back to the default.
 * @param {string} id
 */
export function removeCustomSound(id) {
    const s = getSettings();
    s.customSounds = customSounds().filter((c) => c.id !== id);
    if (s.ringtoneId === id) {
        s.ringtoneId = 'ring-classic';
    }
    if (s.notificationSoundId === id) {
        s.notificationSoundId = 'chirp';
    }
    for (const own of Object.values(s.contactSounds || {})) {
        if (own && own.ring === id) {
            own.ring = '';
        }
        if (own && own.mail === id) {
            own.mail = '';
        }
    }
    saveSettings();
}

/**
 * The "add a sound" form (name, link or uploaded file, Save).
 * @param {string} prefix element id prefix
 * @param {'ringtone'|'notify'} kind
 */
export function addSoundFormHtml(prefix, kind) {
    const what = kind === 'notify' ? 'mail tone' : 'ringtone';
    return `
        <div class="pp-sound-add" id="${prefix}-form">
            <label class="pp-field">
                <span class="pp-label">New ${what} — name</span>
                <input type="text" id="${prefix}-name" maxlength="40" placeholder="${kind === 'notify' ? 'e.g. Lab bell' : 'e.g. Gate of Steiner'}" />
            </label>
            <label class="pp-field">
                <span class="pp-label">Link to the sound</span>
                <input type="url" id="${prefix}-url" placeholder="https://…/sound.mp3" />
            </label>
            <div class="pp-sound-file">
                <button type="button" class="pp-btn pp-btn-ghost" id="${prefix}-pick">⤒ Upload .mp3</button>
                <span class="pp-sound-file-name" id="${prefix}-file-name">or upload a file instead of a link</span>
                <input type="file" id="${prefix}-file" accept="audio/*,.mp3,.ogg,.wav,.m4a" hidden />
            </div>
            <button type="button" class="pp-btn" id="${prefix}-save">Save ${what}</button>
        </div>`;
}

/**
 * Wire the add form: upload (if a file was picked), check it loads, save it, toast.
 * @param {HTMLElement} view
 * @param {string} prefix
 * @param {'ringtone'|'notify'} kind
 * @param {(entry: { id: string, name: string, url: string, kind: string }) => void} onSaved
 */
export function bindAddSoundForm(view, prefix, kind, onSaved) {
    const q = (id) => /** @type {HTMLInputElement | null} */ (view.querySelector(`#${prefix}-${id}`));
    /** @type {File | null} */
    let file = null;
    q('pick')?.addEventListener('click', () => q('file')?.click());
    q('file')?.addEventListener('change', () => {
        file = q('file')?.files?.[0] || null;
        const label = view.querySelector(`#${prefix}-file-name`);
        if (label) {
            label.textContent = file ? `${file.name} (${(file.size / 1048576).toFixed(1)} MB)` : 'or upload a file instead of a link';
        }
        const nameInput = q('name');
        if (file && nameInput && !nameInput.value.trim()) {
            nameInput.value = file.name.replace(/\.[a-z0-9]{2,4}$/i, '').slice(0, 40);
        }
    });
    const save = q('save');
    save?.addEventListener('click', async () => {
        const name = String(q('name')?.value || '').trim();
        const link = String(q('url')?.value || '').trim();
        if (!name) {
            soundToast(false, 'Give the sound a name first.');
            q('name')?.focus();
            return;
        }
        if (!file && !link) {
            soundToast(false, 'Paste a link or upload a file.');
            return;
        }
        if (save.disabled) {
            return;
        }
        save.disabled = true;
        const label = save.textContent;
        save.textContent = file ? 'Uploading…' : 'Checking…';
        try {
            const url = file ? await uploadSoundFile(file, name) : link;
            save.textContent = 'Checking…';
            await checkSoundUrl(url);
            stopTestSounds();
            const entry = addCustomSound({ name, url, kind });
            soundToast(true, `"${entry.name}" added to your ${KIND_LABEL[kind]}.`);
            onSaved(entry);
        } catch (err) {
            console.warn('[Phone Trigger] sound not saved', err);
            soundToast(false, `Couldn't save "${name}": ${err?.message || err}`);
            save.disabled = false;
            save.textContent = label;
        }
    });
}
