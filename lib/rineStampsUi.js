/**
 * Your own RINE stamps: upload a PNG (or GIF / WebP), name it, say what it means
 * (the description is what characters pick it by), and manage the list.
 * Used by the phone app's stamp screen and the extension menu.
 */
import { toast } from './settings.js';
import { esc } from './ui.js';
import { uploadUserFile } from './userFiles.js';
import { customStamps, addCustomStamp, removeCustomStamp, stampHtml } from './rineStamps.js';

/** Largest stamp image you can upload. */
export const MAX_STAMP_BYTES = 2 * 1024 * 1024;
const STAMP_TYPES = ['image/png', 'image/gif', 'image/webp'];

/** @param {boolean} ok @param {string} message */
export function stampToast(ok, message) {
    toast(message, ok ? 'rine' : 'error', ok ? 'STAMP SAVED' : 'STAMP NOT SAVED');
}

/**
 * Check that an image loads before it's saved.
 * @param {string} url
 * @param {number} [timeoutMs]
 */
export function checkImageUrl(url, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        let settled = false;
        const finish = (err) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timer);
            if (err) {
                reject(err);
            } else {
                resolve(undefined);
            }
        };
        const timer = setTimeout(() => finish(new Error('timed out loading the image')), timeoutMs);
        img.onload = () => finish(img.naturalWidth > 0 ? null : new Error('the image is empty'));
        img.onerror = () => finish(new Error('the file or link is not an image'));
        img.src = url;
    });
}

/**
 * @param {File} file
 * @param {string} name
 */
export function uploadStampFile(file, name) {
    return uploadUserFile(file, { name: `stamp_${name}`, maxBytes: MAX_STAMP_BYTES, types: STAMP_TYPES, typeError: 'stamps must be PNG (or GIF / WebP) images', fallbackExt: 'png' });
}

/** Your stamps, each with a remove button. @param {string} prefix */
export function stampListHtml(prefix) {
    const mine = customStamps();
    if (!mine.length) {
        return `<div class="pt-rn-sf-none">No stamps of your own yet.</div>`;
    }
    return `<ul class="pt-rn-sf-list">${mine.map((s) => `
        <li>
            ${stampHtml(s.id, 'pt-rn-sf-img')}
            <span class="pt-rn-sf-text"><b>${esc(s.name)}</b><small>${esc(s.description || '')}</small></span>
            <button type="button" class="pt-rn-sf-x" data-${prefix}-remove="${esc(s.id)}" title="Remove" aria-label="Remove ${esc(s.name)}">×</button>
        </li>`).join('')}</ul>`;
}

/** The add form. @param {string} prefix */
export function addStampFormHtml(prefix) {
    return `
        <div class="pt-rn-sf-form" id="${prefix}-form">
            <div class="pt-rn-sf-pickrow">
                <span class="pt-rn-sf-preview" id="${prefix}-preview" aria-hidden="true">?</span>
                <button type="button" class="pt-rn-sf-pick" id="${prefix}-pick">⤒ Choose PNG…</button>
                <input type="file" id="${prefix}-file" accept="image/png,image/gif,image/webp,.png,.gif,.webp" hidden>
            </div>
            <label class="pt-rn-sf-field">Name <input type="text" id="${prefix}-name" maxlength="40" placeholder="e.g. Facepalm"></label>
            <label class="pt-rn-sf-field">What it means <input type="text" id="${prefix}-desc" maxlength="120" placeholder="e.g. exasperated, can't believe this"></label>
            <button type="button" class="pt-rn-sf-save" id="${prefix}-save">Save stamp</button>
        </div>`;
}

/**
 * Wire the list and the add form inside `root`.
 * @param {HTMLElement} root
 * @param {string} prefix
 * @param {() => void} onChange redraw after a stamp was added or removed
 */
export function bindStampManager(root, prefix, onChange) {
    root.querySelectorAll(`[data-${prefix}-remove]`).forEach((b) => b.addEventListener('click', () => {
        const id = b.getAttribute(`data-${prefix}-remove`) || '';
        const s = customStamps().find((x) => x.id === id);
        if (s && window.confirm(`Remove the stamp "${s.name}"?`)) {
            removeCustomStamp(id);
            onChange();
        }
    }));
    const q = (id) => /** @type {HTMLInputElement | null} */ (root.querySelector(`#${prefix}-${id}`));
    /** @type {File | null} */
    let file = null;
    /** @type {string} */
    let previewUrl = '';
    q('pick')?.addEventListener('click', () => q('file')?.click());
    q('file')?.addEventListener('change', () => {
        file = q('file')?.files?.[0] || null;
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            previewUrl = '';
        }
        const preview = root.querySelector(`#${prefix}-preview`);
        if (preview) {
            if (file) {
                previewUrl = URL.createObjectURL(file);
                preview.innerHTML = `<img src="${previewUrl}" alt="">`;
            } else {
                preview.textContent = '?';
            }
        }
        const nameInput = q('name');
        if (file && nameInput && !nameInput.value.trim()) {
            nameInput.value = file.name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_-]+/g, ' ').slice(0, 40);
        }
    });
    const save = q('save');
    save?.addEventListener('click', async () => {
        const name = String(q('name')?.value || '').trim();
        const description = String(q('desc')?.value || '').trim();
        if (!file) {
            stampToast(false, 'Choose a PNG first.');
            return;
        }
        if (!name) {
            stampToast(false, 'Give the stamp a name.');
            q('name')?.focus();
            return;
        }
        if (save.disabled) {
            return;
        }
        save.disabled = true;
        const label = save.textContent;
        save.textContent = 'Uploading…';
        try {
            const url = await uploadStampFile(file, name);
            save.textContent = 'Checking…';
            await checkImageUrl(url);
            const entry = addCustomStamp({ name, description: description || name, url });
            stampToast(true, `"${entry.name}" added to your stamps.`);
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
            }
            onChange();
        } catch (err) {
            console.warn('[Phone Trigger] stamp not saved', err);
            stampToast(false, `Couldn't save "${name}": ${err?.message || err}`);
            save.disabled = false;
            save.textContent = label;
        }
    });
}
