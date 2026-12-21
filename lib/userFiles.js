/**
 * Upload files to SillyTavern's user files (user/files) — used by your sounds and your stamps.
 */
import { getContext } from './settings.js';

/**
 * A file name SillyTavern accepts: letters, digits, _ and - only, plus the extension.
 * @param {string} name
 * @param {File} file
 * @param {string} [fallbackExt]
 */
export function uploadFileName(name, file, fallbackExt = 'mp3') {
    const ext = (String(file?.name || '').match(/\.([a-z0-9]{2,4})$/i)?.[1] || fallbackExt).toLowerCase();
    const slug = String(name || file?.name || 'file')
        .replace(/\.[a-z0-9]{2,4}$/i, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40) || 'file';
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
 * Upload a file; returns its link.
 * @param {File} file
 * @param {{ name: string, maxBytes: number, types: string[], typeError: string, fallbackExt?: string }} opts
 *   types = accepted MIME prefixes / exact types (e.g. ['audio/'] or ['image/png', 'image/gif'])
 * @returns {Promise<string>}
 */
export async function uploadUserFile(file, opts) {
    if (!file) {
        throw new Error('no file picked');
    }
    if (file.size > opts.maxBytes) {
        throw new Error(`the file is ${(file.size / 1048576).toFixed(1)} MB — the limit is ${opts.maxBytes / 1048576} MB`);
    }
    if (file.type && !opts.types.some((t) => (t.endsWith('/') ? file.type.startsWith(t) : file.type === t))) {
        throw new Error(opts.typeError);
    }
    const ctx = getContext();
    const headers = typeof ctx.getRequestHeaders === 'function'
        ? ctx.getRequestHeaders()
        : { 'Content-Type': 'application/json' };
    const res = await fetch('/api/files/upload', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: uploadFileName(opts.name, file, opts.fallbackExt), data: await fileToBase64(file) }),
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
