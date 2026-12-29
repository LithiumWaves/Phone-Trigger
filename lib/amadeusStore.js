/**
 * Amadeus memory copies, kept per chat (chat metadata, beside mail and RINE).
 *
 * A copy is made from a character card and a backup: their memories up to a cutoff (a chat
 * message, or a point in their life like "last summer"). After that, what the copy knows comes
 * only from talking to you: what it learned, what you claimed (so it can catch you out), and
 * the talks themselves. Restoring an older backup archives everything after it; nothing is
 * thrown away.
 *
 * @typedef {{ kind: 'message', index: number, sendDate?: number, text?: string } | { kind: 'text', text: string }} Cutoff
 * @typedef {{
 *   id: string, label: string, cutoff: Cutoff,
 *   storyDate: string,            // when the backup was taken, story time (YYYY-MM-DDTHH:MM, '' = unknown)
 *   memory: string,               // the compressed memories
 *   memoryByFact?: Record<string, string>, // the memory before each worldline rewrite
 *   rewrittenFor?: string[],      // fact ids already folded into `memory`
 *   createdAt: number,            // real time
 *   takenAt: string,              // story time it was made
 * }} Backup
 * @typedef {{ id: string, backupId: string, startedAt: string, endedAt: string, direction: 'in'|'out',
 *   turns: Array<{ role: string, text: string, expr?: string }>, summary: string, archived?: boolean,
 *   hungUpBy?: 'you'|'copy', }} Talk
 * @typedef {{ id: string, text: string, at: string, from: 'you'|'share'|'peek'|'speaker'|'net'|'note', talkId?: string, backupId: string, archived?: boolean }} Learned
 * @typedef {{
 *   id: string, key: string, name: string, avatar: string,
 *   backups: Backup[], activeBackupId: string,
 *   talks: Talk[], learned: Learned[], claims: Learned[],
 *   restores: Array<{ at: string, backupId: string }>,
 *   rings: Array<{ at: string, outcome: 'missed'|'declined'|'answered', about: string, archived?: boolean }>,
 *   lastTalkAt: string, thinking: { about: string, question: string, at: string } | null,
 *   share: boolean, peekLock: boolean, holder: string | null,
 *   thesis?: boolean, createdAt: number, takenAt: string,
 *   history?: string, lastSeen?: string,
 * }} Copy
 */
import { getMailStore, persistMailStore } from './store.js';
import { getStoryClock, isStoryClockActive } from './storyClock.js';
import { getContext } from './settings.js';

export function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Story now as a stamp (real time when the chat keeps no clock). */
export function storyNow() {
    return getStoryClock();
}

/** Whether story stamps mean anything in this chat (else they're real time). */
export function storyClockOn() {
    return isStoryClockActive();
}

/** @returns {{ copies: Copy[], speaker: { copyId: string, since: number } | null, factions: any, ringLog: number[] }} */
export function amadeusData() {
    const m = getMailStore();
    if (!m.amadeus || typeof m.amadeus !== 'object') {
        m.amadeus = {};
    }
    const a = m.amadeus;
    if (!Array.isArray(a.copies)) {
        a.copies = [];
    }
    if (a.speaker === undefined) {
        a.speaker = null;
    }
    if (!a.factions || typeof a.factions !== 'object') {
        a.factions = {};
    }
    if (!Array.isArray(a.ringLog)) {
        a.ringLog = [];
    }
    for (const c of a.copies) {
        for (const k of ['backups', 'talks', 'learned', 'claims', 'restores', 'rings']) {
            if (!Array.isArray(c[k])) {
                c[k] = [];
            }
        }
    }
    return a;
}

export async function saveAmadeus() {
    await persistMailStore();
}

/** @returns {Copy[]} */
export function listCopies() {
    return amadeusData().copies;
}

/** @param {string} id @returns {Copy | null} */
export function getCopy(id) {
    return listCopies().find((c) => c.id === id) || null;
}

/** @param {Copy} copy @returns {Backup | null} */
export function activeBackup(copy) {
    return copy?.backups.find((b) => b.id === copy.activeBackupId) || copy?.backups[0] || null;
}

/** The character card a copy was made from (null if it's gone from the list). */
export function copyCard(copy) {
    const chars = getContext().characters || [];
    return chars.find((c) => c?.avatar === copy?.avatar) || chars.find((c) => c?.name === copy?.name) || null;
}

/**
 * @param {{ key: string, name: string, avatar: string, backup: Omit<Backup, 'id'|'createdAt'|'takenAt'> }} o
 * @returns {Promise<Copy>}
 */
export async function createCopy(o) {
    const backup = { ...o.backup, id: uid('bk'), createdAt: Date.now(), takenAt: storyNow() };
    /** @type {Copy} */
    const copy = {
        id: uid('ama'),
        key: o.key,
        name: o.name,
        avatar: o.avatar,
        backups: [backup],
        activeBackupId: backup.id,
        talks: [],
        learned: [],
        claims: [],
        restores: [],
        rings: [],
        lastTalkAt: '',
        thinking: null,
        share: false,
        peekLock: false,
        holder: null,
        createdAt: Date.now(),
        takenAt: storyNow(),
    };
    amadeusData().copies.push(copy);
    await saveAmadeus();
    return copy;
}

/** @param {Copy} copy @param {Omit<Backup, 'id'|'createdAt'|'takenAt'>} b */
export async function addBackup(copy, b) {
    const backup = { ...b, id: uid('bk'), createdAt: Date.now(), takenAt: storyNow() };
    copy.backups.push(backup);
    await saveAmadeus();
    return backup;
}

/**
 * Deleted copies are remembered (the last few) so a leap to before the deletion brings them back.
 * @param {string} id
 */
export async function deleteCopy(id) {
    const a = amadeusData();
    const gone = a.copies.find((c) => c.id === id);
    if (gone) {
        a.erased = [...(Array.isArray(a.erased) ? a.erased : []), { at: storyNow(), ms: Date.now(), copy: gone }].slice(-6);
    }
    a.copies = a.copies.filter((c) => c.id !== id);
    if (a.speaker?.copyId === id) {
        a.speaker = null;
    }
    await saveAmadeus();
}

/**
 * Delete the entire program: every copy, backup, log and setting of it in this chat. It's gone
 * for good — unless a leap takes you to before this (the old state is kept for that).
 */
export async function wipeAmadeus() {
    const m = getMailStore();
    const snapshot = JSON.stringify(amadeusData());
    m.amadeus = { copies: [], speaker: null, factions: {}, ringLog: [], wiped: { at: storyNow(), ms: Date.now(), snapshot } };
    await saveAmadeus();
}

/** Whether Amadeus was deleted in this chat. */
export function isWiped() {
    try {
        return Boolean(amadeusData().wiped);
    } catch {
        return false;
    }
}

/** Its calls to you that went unanswered since it last talked to you (it knows). */
export function unansweredRings(copy) {
    const since = String(copy.lastTalkAt || '');
    return copy.rings.filter((r) => !r.archived && r.outcome !== 'answered' && String(r.at) >= since);
}

/** What the copy currently knows (not archived by a restore), for its prompt. */
export function liveTalks(copy) {
    return copy.talks.filter((t) => !t.archived);
}
export function liveLearned(copy) {
    return copy.learned.filter((l) => !l.archived);
}
export function liveClaims(copy) {
    return copy.claims.filter((l) => !l.archived);
}

/**
 * Restore: the copy goes back to `backupId`. Everything it picked up since that backup was
 * taken (talks, what it learned, your claims) is archived: kept in its file, out of its head.
 * A backup taken before you ever spoke means it has no idea you did.
 * @param {Copy} copy
 * @param {string} backupId
 * @param {{ fresh?: boolean }} [opts] fresh = a new backup from the chat: none of what the copy
 *   picked up from you is in it, so all of it is archived
 */
export async function restoreBackup(copy, backupId, opts = {}) {
    const b = copy.backups.find((x) => x.id === backupId);
    if (!b) {
        return false;
    }
    const since = opts.fresh ? '' : String(b.takenAt || '');
    const after = (stamp) => !since || String(stamp || '') >= since;
    for (const t of copy.talks) {
        if (after(t.startedAt)) {
            t.archived = true;
        }
    }
    for (const l of [...copy.learned, ...copy.claims, ...copy.rings]) {
        if (after(l.at)) {
            l.archived = true;
        }
    }
    copy.activeBackupId = b.id;
    copy.thinking = null;
    copy.lastTalkAt = liveTalks(copy).map((t) => t.endedAt).sort().pop() || '';
    copy.restores.push({ at: storyNow(), ms: Date.now(), backupId: b.id });
    await saveAmadeus();
    return true;
}

/**
 * A time leap back to `toTime` (story): what the copy got after the arrival never happened.
 * Backups taken after it, talks, learned things, claims, restores and its current thought go.
 * Called on the metadata carried to the new branch (lib/timeleap.js).
 * @param {any} meta the chat's phone metadata
 * @param {string} toTime story time arrived at
 */
export function pruneAmadeusAfter(meta, toTime, anchorMs = null) {
    const a = meta?.amadeus;
    if (!a || !Array.isArray(a.copies) || (!toTime && anchorMs == null)) {
        return;
    }
    const keep = (stamp) => !stamp || !toTime || String(stamp) <= toTime;
    // What happened after the message the leap goes back to never happened: by real time when
    // it's known (the branch starts there), else by story time.
    const ms = Number.isFinite(Number(anchorMs)) && anchorMs != null ? Number(anchorMs) : null;
    const kept = (x, stamp) => keep(stamp) && (ms == null || !Number.isFinite(Number(x?.ms ?? x?.createdAt)) || Number(x.ms ?? x.createdAt) <= ms);
    // Back to before the program was deleted: it's all there again.
    if (a.wiped && !kept(a.wiped, a.wiped.at)) {
        try {
            const snap = JSON.parse(a.wiped.snapshot || '{}');
            for (const k of Object.keys(a)) {
                delete a[k];
            }
            Object.assign(a, snap, { copies: Array.isArray(snap.copies) ? snap.copies : [] });
        } catch {
            delete a.wiped;
        }
    }
    // Copies deleted after the arrival were never deleted.
    if (Array.isArray(a.erased)) {
        for (const e of a.erased.filter((x) => !kept(x, x.at))) {
            if (e.copy && !a.copies.some((c) => c.id === e.copy.id)) {
                a.copies.push(e.copy);
            }
        }
        a.erased = a.erased.filter((x) => kept(x, x.at));
    }
    a.copies = a.copies.filter((c) => kept(c, c.takenAt));
    for (const c of a.copies) {
        c.backups = (c.backups || []).filter((b) => kept(b, b.takenAt));
        if (!c.backups.some((b) => b.id === c.activeBackupId)) {
            c.activeBackupId = c.backups[c.backups.length - 1]?.id || '';
        }
        c.talks = (c.talks || []).filter((t) => kept(t, t.startedAt));
        const talks = new Set(c.talks.map((t) => t.id));
        const fromKeptTalk = (l) => !l.talkId || talks.has(l.talkId);
        c.learned = (c.learned || []).filter((l) => kept(l, l.at) && fromKeptTalk(l));
        c.claims = (c.claims || []).filter((l) => kept(l, l.at) && fromKeptTalk(l));
        c.restores = (c.restores || []).filter((r) => kept(r, r.at));
        c.rings = (c.rings || []).filter((r) => kept(r, r.at));
        if (c.thinking && (!kept(c.thinking, c.thinking.at) || !fromKeptTalk(c.thinking))) {
            // It thinks about what its last remaining talk left it with (or nothing).
            c.thinking = null;
        }
        c.lastTalkAt = c.talks.filter((t) => !t.archived).map((t) => t.endedAt).sort().pop() || '';
    }
    a.copies = a.copies.filter((c) => c.backups.length);
    // What drew the factions after the arrival never happened, nor a takeover after it.
    const f = a.factions;
    if (f && typeof f === 'object') {
        // Taken back after the arrival: they still hold it (and still want it).
        if (f.lastRelease && !kept(f.lastRelease, f.lastRelease.at)) {
            f.holder = f.lastRelease.holder;
            f.events = [...(Array.isArray(f.events) ? f.events : []), ...(f.lastRelease.events || [])];
            for (const c of a.copies) {
                c.holder = f.holder?.faction || null;
            }
            delete f.lastRelease;
        }
        if (f.holder && f.holder.breachedAt && !keep(f.holder.breachedAt)) {
            f.holder.breached = false;
            delete f.holder.breachedAt;
        }
        f.events = (Array.isArray(f.events) ? f.events : []).filter((e) => keep(e.at));
        if (f.holder && !keep(f.holder.at)) {
            f.holder = null;
            for (const c of a.copies) {
                c.holder = null;
            }
        }
    }
    if (a.speaker && !a.copies.some((c) => c.id === a.speaker.copyId)) {
        a.speaker = null;
    }
    a.ringLog = [];
}
