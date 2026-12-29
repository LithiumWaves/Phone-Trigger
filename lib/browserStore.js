/**
 * The phone's web browser: what it has loaded, kept per chat (so Time Leap prunes it).
 *
 * meta.browser = {
 *   pages: { [url]: Page },            every page loaded (oldest dropped past MAX_PAGES)
 *   sites: { [domain]: Site },          who a site is: its name, kind and look stay put
 *   history: string[], index: number,   back / forward
 *   visits: Visit[],                    what you looked at (for the chat), newest last
 *   bookmarks: { url, title }[],
 *   shown: { url, title, by, at }[],    pages characters showed you
 * }
 */
import { getMailStore, persistMailStore } from './store.js';

/**
 * @typedef {{ url: string, kind: string, data: any, title: string, summary: string, at: number,
 *   storyTime?: string, wl: string, brief?: string }} Page
 * @typedef {{ name: string, kind: string, skin: number, color: string, about: string }} Site
 * @typedef {{ url: string, title: string, site: string, summary: string, at: number, storyTime?: string }} Visit
 */

const MAX_PAGES = 120;
const MAX_VISITS = 40;

export function browserData() {
    const m = getMailStore();
    if (!m.browser || typeof m.browser !== 'object') {
        m.browser = {};
    }
    const b = m.browser;
    b.pages = b.pages && typeof b.pages === 'object' ? b.pages : {};
    b.sites = b.sites && typeof b.sites === 'object' ? b.sites : {};
    b.history = Array.isArray(b.history) ? b.history : [];
    b.index = Number.isInteger(b.index) ? Math.min(b.index, b.history.length - 1) : b.history.length - 1;
    b.visits = Array.isArray(b.visits) ? b.visits : [];
    b.bookmarks = Array.isArray(b.bookmarks) ? b.bookmarks : [];
    b.shown = Array.isArray(b.shown) ? b.shown : [];
    return b;
}

export async function saveBrowser() {
    await persistMailStore();
}

/**
 * "https://www.Example.com/a/b/?x=1#top" → "example.com/a/b?x=1". Bare words are not addresses.
 * @param {string} raw
 */
export function normalizeUrl(raw) {
    let u = String(raw || '').trim();
    u = u.replace(/^[a-z]+:\/\//i, '').replace(/^www\./i, '').replace(/#.*$/, '');
    const slash = u.indexOf('/');
    const host = (slash < 0 ? u : u.slice(0, slash)).toLowerCase();
    let path = slash < 0 ? '' : u.slice(slash);
    path = path.replace(/\/+(\?|$)/, '$1');
    return `${host}${path}`;
}

/** @param {string} url */
export function domainOf(url) {
    return normalizeUrl(url).split(/[/?]/)[0];
}

/** Does what was typed look like an address (not a search)? @param {string} text */
export function looksLikeUrl(text) {
    const t = String(text || '').trim();
    return /^[a-z]+:\/\//i.test(t) || (!/\s/.test(t) && /^[^/?#.]+(\.[^/?#.]+)+([/?#].*)?$/i.test(t) && /\.[a-z]{2,}(?:[/?#:]|$)/i.test(t));
}

/** @param {string} url @returns {Page | null} */
export function getPage(url) {
    return browserData().pages[normalizeUrl(url)] || null;
}

/** @param {Page} page */
export function putPage(page) {
    const b = browserData();
    page.url = normalizeUrl(page.url);
    b.pages[page.url] = page;
    const urls = Object.keys(b.pages);
    if (urls.length > MAX_PAGES) {
        const keep = new Set([...b.bookmarks.map((x) => normalizeUrl(x.url)), ...b.history.slice(-20)]);
        urls.filter((u) => !keep.has(u))
            .sort((x, y) => (b.pages[x].at || 0) - (b.pages[y].at || 0))
            .slice(0, urls.length - MAX_PAGES)
            .forEach((u) => delete b.pages[u]);
    }
}

/** @param {string} domain @returns {Site | null} */
export function getSite(domain) {
    return browserData().sites[String(domain || '').toLowerCase()] || null;
}

/** @param {string} domain @param {Site} site */
export function putSite(domain, site) {
    browserData().sites[String(domain || '').toLowerCase()] = site;
}

/** Go to a new address: forward history is dropped. @param {string} url */
export function pushHistory(url) {
    const b = browserData();
    const u = normalizeUrl(url);
    b.history = b.history.slice(0, b.index + 1);
    if (b.history[b.history.length - 1] !== u) {
        b.history.push(u);
    }
    if (b.history.length > 60) {
        b.history.splice(0, b.history.length - 60);
    }
    b.index = b.history.length - 1;
}

/** @param {Visit} v */
export function noteVisit(v) {
    const b = browserData();
    b.visits = b.visits.filter((x) => x.url !== v.url);
    b.visits.push(v);
    if (b.visits.length > MAX_VISITS) {
        b.visits.splice(0, b.visits.length - MAX_VISITS);
    }
}

/** @param {string} url @param {string} title @returns {boolean} now bookmarked */
export function toggleBookmark(url, title) {
    const b = browserData();
    const u = normalizeUrl(url);
    const had = b.bookmarks.some((x) => normalizeUrl(x.url) === u);
    b.bookmarks = had ? b.bookmarks.filter((x) => normalizeUrl(x.url) !== u) : [...b.bookmarks, { url: u, title: String(title || u).slice(0, 80) }];
    return !had;
}

/** @param {string} url */
export function isBookmarked(url) {
    const u = normalizeUrl(url);
    return browserData().bookmarks.some((x) => normalizeUrl(x.url) === u);
}

/**
 * Time leap: pages loaded after the arrival were never loaded.
 * @param {any} meta the chat's phone metadata
 * @param {number} anchorTs real time of the message the leap went back to
 */
export function pruneBrowserAfter(meta, anchorTs) {
    const b = meta?.browser;
    if (!b || typeof b !== 'object' || !Number.isFinite(anchorTs)) {
        return;
    }
    for (const [u, p] of Object.entries(b.pages || {})) {
        if ((Number(p?.at) || 0) > anchorTs) {
            delete b.pages[u];
        }
    }
    b.visits = (b.visits || []).filter((v) => (Number(v.at) || 0) <= anchorTs);
    b.shown = (b.shown || []).filter((v) => (Number(v.at) || 0) <= anchorTs);
    b.history = (b.history || []).filter((u) => b.pages[u]);
    b.index = b.history.length - 1;
}
