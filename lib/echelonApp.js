/**
 * SERN DB — a terminal into SERN's database of intercepted D-Mails (lib/echelon.js).
 * Shows what ECHELON caught, how far SERN's attention has gone, and lets a hacker delete
 * records (with a way to read SERN's legacy format).
 */
import { getSettings, toast } from './settings.js';
import { registerPhoneApp, refreshIfOpen } from './phone.js';
import {
    echelonOn, listIntercepts, liveIntercepts, awarenessStage, STAGE_NAMES, AWARENESS_STEPS,
    hasDecoder, setDecoder, deleteIntercept, restoreIntercept, listHackers,
} from './echelon.js';
import { raidPhase, raidThreshold, raidOn, launchRaid, endRaid, resetRaid, checkRaid, listRounders, raidConvergence } from './rounders.js';

/** Who's at the keyboard (kept while the app is open). */
let hackerKey = '';
/** A deletion in progress: its record id. */
let purging = '';

function stamp(it) {
    const t = it.storyTime ? String(it.storyTime).replace('T', ' ').slice(0, 16) : new Date(it.at).toISOString().replace('T', ' ').slice(0, 16);
    return t;
}

function meterHtml(stage) {
    return `<span class="pp-sern-meter" aria-label="Awareness: ${STAGE_NAMES[stage]}">${[1, 2, 3].map((i) => `<i class="${i <= stage ? 'pp-on' : ''}"></i>`).join('')}</span>`;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const PHASE_TEXT = {
    none: 'STANDING BY',
    imminent: 'DEPLOYED — MOVING IN',
    underway: 'RAID IN PROGRESS',
    over: 'RAID CONCLUDED',
};

/** The Rounders: who they are and where the raid stands. */
function raidHtml(a, live) {
    const phase = raidPhase();
    const squad = listRounders();
    const role = { commander: 'CMDR', leader: 'LEAD', mercenary: 'MERC' };
    const auto = raidOn() && phase === 'none' ? `<br>&gt; raid ordered at ${raidThreshold()} records (${Math.max(0, raidThreshold() - live)} to go)` : '';
    return `
        <div class="pp-sern-raid pp-sern-raid-${phase}">
            &gt; ROUNDERS: <b>${a.escapeHtml(PHASE_TEXT[phase])}</b>${auto}
            ${raidConvergence() ? `<br>&gt; CONVERGENCE: ${a.escapeHtml(raidConvergence())}` : ''}
            ${squad.length ? `<br>&gt; ${squad.map((r) => `${a.escapeHtml(role[r.role] || String(r.title || 'OPR').toUpperCase().slice(0, 12))} ${a.escapeHtml(r.name)}`).join(' · ')}` : '<br>&gt; personnel: unassigned'}
            <div class="pp-sern-rec-act">
                ${phase === 'none' ? '<button type="button" class="pp-sern-btn pp-sern-del" data-raid="start">DEPLOY</button>' : ''}
                ${phase === 'imminent' || phase === 'underway' ? '<button type="button" class="pp-sern-btn" data-raid="end">END RAID</button>' : ''}
                ${phase !== 'none' ? '<button type="button" class="pp-sern-btn" data-raid="reset" title="Forget the raid: SERN can send them again">reset</button>' : ''}
            </div>
        </div>`;
}

registerPhoneApp('sern', {
    title: 'SERN DB',
    icon: '◉',
    menuIcon: 'sern',
    home: () => echelonOn(),
    render(view, a) {
        a.setSoftLabels('', 'Back');
        view.style.background = '#030805';
        view.className = 'pp-view pp-view-app pp-app-sern';
        const all = listIntercepts();
        const live = liveIntercepts();
        const stage = awarenessStage(live.length);
        const next = AWARENESS_STEPS.find((s) => s > live.length);
        const hackers = listHackers();
        if (!hackers.some((h) => h.key === hackerKey)) {
            hackerKey = hackers[0]?.key || '';
        }
        const decoder = hasDecoder();
        view.innerHTML = `
            <div class="pp-sern">
                <div class="pp-sern-head">
                    <span>SERN // ECHELON</span>
                    ${meterHtml(stage)}
                </div>
                <div class="pp-sern-status">
                    &gt; ${live.length} anomalous record${live.length === 1 ? '' : 's'} held · status: <b>${a.escapeHtml(STAGE_NAMES[stage].toUpperCase())}</b>
                    ${next ? `<br>&gt; next escalation at ${next}` : ''}
                </div>
                ${raidHtml(a, live.length)}
                <div class="pp-scroll pp-sern-list">
                    ${all.length ? all.slice().reverse().map((it) => `
                        <div class="pp-sern-rec ${it.deleted ? 'pp-sern-purged' : ''} ${purging === it.id ? 'pp-sern-busy' : ''}">
                            <div class="pp-sern-rec-top"><span>#${a.escapeHtml(it.id.slice(-5).toUpperCase())}</span><span>${a.escapeHtml(stamp(it))}</span></div>
                            <div class="pp-sern-rec-from">FROM ${a.escapeHtml(it.sender || '?')}${it.subject ? ` · ${a.escapeHtml(it.subject)}` : ''}</div>
                            <div class="pp-sern-rec-body">${a.escapeHtml(it.text || '(empty)')}</div>
                            ${it.deleted
                                ? `<div class="pp-sern-rec-act"><span>PURGED by ${a.escapeHtml(it.deletedBy || '?')}</span><button type="button" class="pp-sern-btn" data-sern-restore="${a.escapeHtml(it.id)}" title="Undo">undo</button></div>`
                                : `<div class="pp-sern-rec-act"><button type="button" class="pp-sern-btn pp-sern-del" data-sern-del="${a.escapeHtml(it.id)}" ${purging ? 'disabled' : ''}>${purging === it.id ? 'PURGING…' : 'DELETE'}</button></div>`}
                        </div>`).join('') : '<div class="pp-sern-empty">&gt; no intercepted D-Mails on record_</div>'}
                </div>
                <div class="pp-sern-foot">
                    <label>HACKER <select id="pp-sern-hacker">${hackers.map((h) => `<option value="${a.escapeHtml(h.key)}" ${h.key === hackerKey ? 'selected' : ''}>${a.escapeHtml(h.name)}</option>`).join('')}</select></label>
                    <label class="pp-sern-ibn" title="SERN keeps these records in an old format: reading them needs a machine that can (an IBN 5100 or the like)."><input type="checkbox" id="pp-sern-ibn" ${decoder ? 'checked' : ''}> legacy decoder (IBN 5100)</label>
                </div>
            </div>`;
        view.querySelector('[data-raid="start"]')?.addEventListener('click', () => {
            if (confirm('Send SERN\'s Rounders in now?')) {
                void launchRaid().then(() => a.isActive() && a.render());
            }
        });
        view.querySelector('[data-raid="end"]')?.addEventListener('click', () => void endRaid().then(() => a.isActive() && a.render()));
        view.querySelector('[data-raid="reset"]')?.addEventListener('click', () => void resetRaid().then(() => {
            checkRaid();
            if (a.isActive()) {
                a.render();
            }
        }));
        view.querySelector('#pp-sern-hacker')?.addEventListener('change', (e) => {
            hackerKey = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
        });
        view.querySelector('#pp-sern-ibn')?.addEventListener('change', (e) => {
            void setDecoder(/** @type {HTMLInputElement} */ (e.currentTarget).checked).then(() => a.isActive() && a.render());
        });
        view.querySelectorAll('[data-sern-restore]').forEach((b) => b.addEventListener('click', () => {
            void restoreIntercept(b.getAttribute('data-sern-restore') || '').then(() => a.isActive() && a.render());
        }));
        view.querySelectorAll('[data-sern-del]').forEach((b) => b.addEventListener('click', async () => {
            const id = b.getAttribute('data-sern-del') || '';
            const it = all.find((x) => x.id === id);
            const hacker = hackers.find((h) => h.key === hackerKey) || hackers[0];
            if (!it || purging) {
                return;
            }
            if (!hasDecoder()) {
                toast('ERROR: record format unreadable. SERN keeps these in a legacy encoding: you need a machine that reads it (an IBN 5100).', 'warning', 'SERN DB');
                return;
            }
            if (!confirm(`${hacker?.name || 'You'} breaks into SERN and deletes this record?`)) {
                return;
            }
            purging = id;
            a.render();
            await wait(1600); // breaking in
            const res = await deleteIntercept(id, hacker?.name || '');
            purging = '';
            if (!res.ok) {
                toast(res.reason, 'warning', 'SERN DB');
                if (a.isActive()) {
                    a.render();
                }
                return;
            }
            toast(`${hacker?.name || 'You'} deleted the record from SERN's database.`, 'info', 'SERN DB');
            if (a.isActive()) {
                a.render();
            }
            if (getSettings().echelonDeleteShifts !== false) {
                const what = it.subject || it.text.slice(0, 40);
                const { openWorldlineMap } = await import('./worldlineMap.js');
                openWorldlineMap({
                    shift: {
                        why: 'SERN record deleted',
                        text: `SERN never learned of the D-Mail "${what}": its intercepted copy was deleted from SERN's database by ${hacker?.name || 'a hacker'}.`,
                    },
                });
            }
        }));
    },
});

// Records came in or went: an open SERN DB follows.
document.addEventListener('pt:echelon', () => {
    const view = document.querySelector('.pp-app-sern');
    if (view && !purging) {
        refreshIfOpen();
    }
});
