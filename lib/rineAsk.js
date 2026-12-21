/**
 * "Does this story have RINE?" — asked the first time the phone opens in a new chat
 * (after the address-book question). Until it's answered, RINE stays quiet in that chat.
 */
import { getSettings, saveSettings, toast } from './settings.js';
import { rinePending, setRineOn } from './rineStore.js';
import { updateRinePrompts } from './rineChat.js';

let asking = false;

/** Ask if this chat is waiting for an answer; resolves once answered (or at once). */
export async function maybeAskRine() {
    if (asking || !rinePending()) {
        return;
    }
    asking = true;
    try {
        const on = await askRine();
        await setRineOn(on);
        updateRinePrompts();
        if (!on) {
            toast('RINE is off in this chat (Settings → RINE turns it back on).', 'info', 'RINE');
        }
    } finally {
        asking = false;
    }
}

/** @returns {Promise<boolean>} */
function askRine() {
    return new Promise((resolve) => {
        document.getElementById('pp-rine-ask')?.remove();
        const dlg = document.createElement('dialog');
        dlg.id = 'pp-rine-ask';
        dlg.className = 'pp-sg-prompt pp-wa-ask pp-rine-ask';
        dlg.innerHTML = `
            <div class="pp-sg-panel pp-wa-frame">
                <span class="pp-sg-corner pp-sg-tl"></span><span class="pp-sg-corner pp-sg-tr"></span>
                <span class="pp-sg-corner pp-sg-bl"></span><span class="pp-sg-corner pp-sg-br"></span>
                <div class="pp-wa-head">RINE · NEW CHAT</div>
                <div class="pp-wa-sub">Do people in this story text each other on RINE, the chat messenger? Without it, the phone keeps mail and calls, and characters never send RINE messages here.</div>
                <div class="pp-wa-actions">
                    <button type="button" class="pp-wa-btn" data-rine="off">No RINE here</button>
                    <button type="button" class="pp-wa-btn pp-wa-go" data-rine="on">Use RINE</button>
                </div>
                <label class="pp-wa-quiet"><input type="checkbox" id="pp-rine-noask" /> Don't ask in new chats (RINE stays on)</label>
                <div class="pp-wa-note">Change it any time: phone Settings → RINE, or Menu → RINE.</div>
            </div>`;
        document.body.appendChild(dlg);
        const finish = (on) => {
            if (/** @type {HTMLInputElement | null} */ (dlg.querySelector('#pp-rine-noask'))?.checked) {
                getSettings().rineAskOnNewChat = false;
                saveSettings();
                const box = /** @type {HTMLInputElement | null} */ (document.getElementById('pp_rine_ask'));
                if (box) {
                    box.checked = false;
                }
            }
            try {
                dlg.close();
            } catch {
                /* ignore */
            }
            dlg.remove();
            resolve(on);
        };
        dlg.querySelector('[data-rine="on"]')?.addEventListener('click', () => finish(true));
        dlg.querySelector('[data-rine="off"]')?.addEventListener('click', () => finish(false));
        dlg.addEventListener('cancel', (e) => {
            e.preventDefault();
            finish(true);
        });
        try {
            dlg.showModal();
        } catch {
            dlg.setAttribute('open', '');
        }
    });
}
