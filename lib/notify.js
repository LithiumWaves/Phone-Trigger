const HOST_ID = 'pp-notify-host';
const MAX_TOASTS = 4;

function readNotifyFlag() {
    try {
        const ctx = typeof SillyTavern !== 'undefined' ? SillyTavern.getContext?.() : null;
        const store = ctx?.extensionSettings ?? window.extension_settings ?? {};
        const s = store['phone-trigger'] || store.PenumbraPhantasm || {};
        return s.notifyInChat !== false;
    } catch {
        return true;
    }
}

/**
 * Ensure the fixed notification host exists (toasts + mail alerts).
 * @returns {HTMLElement}
 */
export function ensureNotifyHost() {
    let host = document.getElementById(HOST_ID);
    if (host) {
        return host;
    }
    host = document.createElement('div');
    host.id = HOST_ID;
    host.className = 'pp-notify-host';
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
    return host;
}

/**
 * Steins;Gate-styled toast — replaces default toastr for this extension.
 * @param {string} message
 * @param {'info'|'success'|'warning'|'error'|'mail'|'sound'|'rine'|'amadeus'} [type]
 * @param {string} [title]
 * @param {{ duration?: number, onClick?: () => void, from?: string, subject?: string, key?: string }} [opts]
 *   key = replaces a toast with the same key that is still showing (instead of stacking)
 */
export function toast(message, type = 'info', title = 'PHONE TRIGGER', opts = {}) {
    // Mail alerts respect the notification toggle; other UI feedback always shows.
    if ((type === 'mail' || type === 'rine') && !readNotifyFlag()) {
        return;
    }

    const host = ensureNotifyHost();
    if (opts.key) {
        host.querySelectorAll('.pp-toast').forEach((t) => {
            if (/** @type {HTMLElement} */ (t).dataset.key === opts.key) {
                t.remove();
            }
        });
    }
    while (host.querySelectorAll('.pp-toast').length >= MAX_TOASTS) {
        host.querySelector('.pp-toast')?.remove();
    }

    const el = document.createElement('div');
    const kind = ['info', 'success', 'warning', 'error', 'mail', 'sound', 'rine', 'amadeus'].includes(type) ? type : 'info';
    el.className = `pp-toast pp-toast-${kind}`;
    el.setAttribute('role', 'status');
    if (opts.key) {
        el.dataset.key = opts.key;
    }

    const head = title || (kind === 'mail' ? 'MAIL RECEIVED' : 'PHONE TRIGGER');
    const from = opts.from ? escapeHtml(opts.from) : '';
    const subject = opts.subject ? escapeHtml(opts.subject) : '';
    const body = escapeHtml(String(message || ''));

    el.innerHTML = kind === 'rine' ? rinePillHtml(title) : kind === 'amadeus' ? amadeusPillHtml(title) : `
        <div class="pp-toast-rail" aria-hidden="true"></div>
        <div class="pp-toast-main">
            <div class="pp-toast-head">
                <span class="pp-toast-sig">${kind === 'sound' ? '♪ ▂▄▆█' : kind === 'rine' ? '◖◗ ▂▄▆█' : '▂▄▆█'}</span>
                <span class="pp-toast-title">${escapeHtml(head)}</span>
                <button type="button" class="pp-toast-x" aria-label="Dismiss">×</button>
            </div>
            ${kind === 'mail' ? `
                <div class="pp-toast-mail">
                    ${from ? `<div class="pp-toast-from">FROM ${from}</div>` : ''}
                    ${subject ? `<div class="pp-toast-subj">${subject}</div>` : ''}
                    ${body && body !== subject ? `<div class="pp-toast-msg">${body}</div>` : ''}
                </div>
            ` : `<div class="pp-toast-msg">${body}</div>`}
        </div>
    `;

    const dismiss = () => {
        el.classList.add('pp-toast-out');
        window.setTimeout(() => el.remove(), 280);
    };

    el.querySelector('.pp-toast-x')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        dismiss();
    });

    if (typeof opts.onClick === 'function') {
        el.classList.add('pp-toast-clickable');
        el.addEventListener('click', () => {
            opts.onClick();
            dismiss();
        });
    }

    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('pp-toast-in'));

    const duration = Number.isFinite(opts.duration)
        ? opts.duration
        : (kind === 'mail' || kind === 'rine' ? 6000 : kind === 'error' ? 5000 : 3200);
    if (duration > 0) {
        window.setTimeout(dismiss, duration);
    }
}

/**
 * Incoming mail alert — themed toast + optional click-through.
 * @param {{ from: string, subject: string, onOpen?: () => void }} mail
 */
export function notifyIncomingMail(mail) {
    if (!readNotifyFlag()) {
        return;
    }
    toast(mail.subject || 'New message', 'mail', 'MAIL RECEIVED', {
        from: mail.from,
        subject: mail.subject,
        onClick: typeof mail.onOpen === 'function' ? mail.onOpen : undefined,
        duration: 7000,
    });
}

/**
 * Take down a toast that is still showing (one shown with that key).
 * @param {string} key
 */
export function dismissToast(key) {
    document.getElementById(HOST_ID)?.querySelectorAll('.pp-toast').forEach((t) => {
        const el = /** @type {HTMLElement} */ (t);
        if (el.dataset.key === key) {
            el.classList.add('pp-toast-out');
            window.setTimeout(() => el.remove(), 280);
        }
    });
}

/** Amadeus's "A" (the logo's letter alone, as on its incoming-call alert in the game). */
const AMADEUS_MARK = `<svg class="pp-ama-pill-mark" viewBox="0 0 40 40" aria-hidden="true">
    <path fill-rule="evenodd" d="M2 34 L27 3 H31 V26 H38.5 L35 31 H31 V39.5 L26 34.5 V31 H7.5 Z M13.5 26 H26 V10.5 Z" fill="#fff"/>
</svg>`;

/**
 * Amadeus is calling: an orange pill with its mark that pulses while it rings.
 * @param {string} who
 */
function amadeusPillHtml(who) {
    const name = escapeHtml(String(who || '').trim());
    return `<span class="pp-ama-pill" aria-label="Amadeus${name ? `: ${name}` : ''} is calling">
        ${AMADEUS_MARK}
        ${name ? `<span class="pp-ama-pill-who">${name}</span>` : ''}
    </span>`;
}

/** RINE's bubble-and-glasses mark. */
const RINE_MARK = `<svg class="pp-rine-pill-mark" viewBox="0 0 40 36" aria-hidden="true">
    <path d="M6 2H34Q38 2 38 6V24Q38 28 34 28H17L10 34V28H6Q2 28 2 24V6Q2 2 6 2Z" fill="#fff"/>
    <path d="M7.5 12.5H32.5" stroke="#4d5866" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="8.5" y="11.5" width="9.5" height="8" rx="2.6" fill="none" stroke="#4d5866" stroke-width="2.6"/>
    <rect x="22" y="11.5" width="9.5" height="8" rx="2.6" fill="none" stroke="#4d5866" stroke-width="2.6"/>
</svg>`;

/**
 * A RINE notification, as on the phones in the game: a lit pill with the RINE mark — and here,
 * who wrote (never what).
 * @param {string} who
 */
function rinePillHtml(who) {
    const name = escapeHtml(String(who || '').trim());
    return `<span class="pp-rine-pill" aria-label="New RINE${name ? ` from ${name}` : ''}">
        ${RINE_MARK}
        ${name ? `<span class="pp-rine-pill-who">${name}</span>` : ''}
    </span>`;
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
