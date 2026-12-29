/**
 * The phone's web browser. Nothing here is the real internet: a search writes a results page,
 * and opening a result or typing an address writes that page, as data for one of the site kinds
 * in browserSites.js (each drawn its own way, in one of three looks). A page is written once and
 * kept in the chat; ↻ writes it again. Links on a page open more pages the same way.
 *
 * The story feeds it: the story time (nothing dated after it), the worldline (a page you return
 * to after a shift is rewritten for the new world), and the characters, who can have accounts,
 * channels and posts of their own. What you looked at is passed to the chat for a few messages,
 * and characters can show you a page with <web url="…">what it is</web>.
 */
import { getContext, getSettings, timeTravelOn, toast } from './settings.js';
import { listMailContacts, getPersonaName } from './store.js';
import { isPhoneWaveContact, getWorldlineFacts } from './dmail.js';
import { registerPhoneApp, openPhoneApp, phoneIsTouch } from './phone.js';
import { storyStamp, isStoryClockActive, storyNowText, getStoryDate } from './storyClock.js';
import { characterCardText, esc, parseJsonLoose, recentChatLines, setPrompt, bindToggle, bindValue } from './ui.js';
import { generateMailText } from './generate.js';
import { rineAvatarHtml } from './rineAvatars.js';
import { KINDS, KIND_IDS, guessKind } from './browserSites.js';
import { LOOK_SPEC, LOOK_SPEC_RICH, DESIGN_LEVELS, CSS_COMMON, parseLook, lookStyle, lookAttrs, scopeSiteCss } from './browserLook.js';
import {
    browserData, saveBrowser, normalizeUrl, domainOf, looksLikeUrl, getPage, putPage, getSite, putSite,
    pushHistory, noteVisit, toggleBookmark, isBookmarked,
} from './browserStore.js';

const PROMPT_KEY = 'phone_trigger_browser';
/** How many chat messages a page you looked at stays in the chat's prompt. */
const INJECT_FOR = 8;

/**
 * view: start = the home page, page = an address, list = history and bookmarks.
 * @type {{ view: 'start' | 'page' | 'list', editing: boolean, busy: string, error: string, errorUrl: string, posting: boolean, played: boolean, stars: number }}
 */
const nav = { view: 'start', editing: false, info: false, infoLevel: '', infoGuide: '', busy: '', error: '', errorUrl: '', posting: false, played: false, stars: 5 };
/** @type {import('./phone.js').PhoneAppApi | null} */
let api = null;
/** Keeps the scroll position when a page is drawn again. */
let keepScroll = 0;
/** After you post: show the post box (and what came in above it). */
let toCompose = false;
let loadToken = 0;

/** Sites write their own design, once per site (off unless switched on). */
function designOn() {
    return getSettings().browserDesign === true;
}

/** How much of its design a site writes: light (one line), rich (a longer line), full (a stylesheet). */
function designLevel() {
    const l = String(getSettings().browserDesignLevel || 'light');
    return DESIGN_LEVELS.includes(l) ? l : 'light';
}

/** Does this site's design need writing (none yet, or made at a lower level)? @param {any} site */
function needsDesign(site) {
    if (!designOn()) {
        return false;
    }
    if (!site?.look) {
        return true;
    }
    // One you asked for yourself (padlock → Design with AI) is kept as it is.
    if (site.manual) {
        return false;
    }
    // A cast member's blog whose design was made before anyone knew it was theirs.
    if (site.kind === 'blog' && site.owner && site.lookOwner !== site.owner) {
        return true;
    }
    return DESIGN_LEVELS.indexOf(site.lookLevel || 'light') < DESIGN_LEVELS.indexOf(designLevel());
}

/**
 * Whose blog this is, if it belongs to one of the cast: what the site already knows, who
 * linked or showed it, who wrote its pages, or a name in its address.
 * @param {string} domain
 * @param {Record<string, any> | null} [hint]
 * @returns {string} the cast member's name, or ''
 */
function blogOwner(domain, hint = null) {
    const site = getSite(domain);
    if (site?.owner && castMember(site.owner)) {
        return castMember(site.owner)?.name || '';
    }
    for (const who of [hint?.by, hint?.author, hint?.shownBy]) {
        const c = castMember(who);
        if (c) {
            return c.name;
        }
    }
    for (const p of Object.values(browserData().pages)) {
        if (domainOf(p.url) === domain && p.kind === 'blog') {
            const c = castMember(p.data?.by);
            if (c) {
                return c.name;
            }
        }
    }
    const addr = domain.toLowerCase().replace(/[^a-z0-9]/g, '');
    const named = cast().find((c) => {
        const parts = c.name.toLowerCase().split(/\s+/).map((x) => x.replace(/[^a-z0-9]/g, '')).filter((x) => x.length >= 3);
        return parts.some((x) => addr.includes(x));
    });
    return named?.name || '';
}

/**
 * The owner's card, for designing their blog.
 * @param {string} owner
 */
function ownerLines(owner) {
    const card = characterCardText(owner, 1400);
    return [
        '',
        `[Whose blog this is] ${owner}'s own blog.${card ? ` Their character card:\n${card}` : ''}`,
        `Design it the way ${owner} would make it: their taste, age, hobbies, favourite things and colours, how good they are with computers and what was in fashion for them.`,
    ];
}

/** The look a site shows: 0-2 built in, 3 its own design (only while designs are on). @param {any} site */
function skinOf(site) {
    const n = Number(site?.skin) || 0;
    if (n === 3) {
        return site?.look && (designOn() || site.manual) ? 3 : 0;
    }
    return Math.abs(n) % 3;
}

/** A site's menu as the model wrote it. @param {any} v @returns {string[]} */
function cleanNav(v) {
    return (Array.isArray(v) ? v : []).map((x) => String(x || '').trim().slice(0, 18)).filter(Boolean).slice(0, 6);
}

function engineName() {
    return String(getSettings().browserEngine || 'Kensaku').trim() || 'Kensaku';
}

function engineDomain() {
    return `${engineName().toLowerCase().replace(/[^a-z0-9]+/g, '') || 'kensaku'}.net`;
}

/** @param {string} url */
function isSearchUrl(url) {
    const u = normalizeUrl(url);
    return domainOf(u) === engineDomain() && /^[^/]+\/search\?/.test(u);
}

/** @param {string} url */
function queryOf(url) {
    const m = normalizeUrl(url).match(/[?&]q=([^&]*)/);
    try {
        return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
    } catch {
        return m ? m[1] : '';
    }
}

/** @param {string} q */
function searchUrl(q) {
    return `${engineDomain()}/search?q=${encodeURIComponent(String(q).trim()).replace(/%20/g, '+')}`;
}

function currentUrl() {
    const b = browserData();
    return nav.view === 'page' ? b.history[b.index] || '' : '';
}

function rerender() {
    if (api?.isActive()) {
        api.render();
    }
}

/** Small stable number from text. @param {string} s */
function hash(s) {
    let h = 2166136261;
    for (const ch of String(s || '')) {
        h ^= ch.codePointAt(0) || 0;
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

/** The people of the story (never PhoneWave). */
function cast() {
    return listMailContacts().filter((c) => c && c.name && !isPhoneWaveContact(c.key));
}

/** @param {string} name */
function castMember(name) {
    const n = String(name || '').trim().toLowerCase();
    if (!n) {
        return null;
    }
    return cast().find((c) => c.name.toLowerCase() === n) || cast().find((c) => c.name.toLowerCase().split(/\s+/)[0] === n.split(/\s+/)[0]) || null;
}

/** What the worldline is right now, so a page from another world can be told apart. */
function worldlineSig() {
    if (!timeTravelOn()) {
        return '';
    }
    return getWorldlineFacts().map((f) => f.id || f.text).join('|');
}

// —— Drawing helpers handed to the site kinds ——

/** @param {string} url relative or absolute, as the model wrote it @param {string} title */
function resolveUrl(url, title) {
    let u = String(url || '').trim();
    const here = domainOf(currentUrl() || nav.busy || engineDomain());
    if (!u) {
        u = `${here}/${String(title || 'page').toLowerCase().replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'page'}`;
    } else if (u.startsWith('/')) {
        u = `${here}${u}`;
    } else if (!/\./.test(u.split(/[/?]/)[0])) {
        u = `${here}/${u}`;
    }
    return normalizeUrl(u);
}

/** @type {import('./browserSites.js').RenderCtx} */
const ctxBase = {
    esc,
    link(url, title, inner, cls = '') {
        const u = resolveUrl(url, title);
        return `<a href="#" class="pw-a${cls ? ` ${cls}` : ''}" data-pw-url="${esc(u)}" title="${esc(u)}">${inner}</a>`;
    },
    avatar(name, by, cls = 'pw-av') {
        const who = castMember(by);
        if (who) {
            return `<span class="${cls} pw-av-cast">${rineAvatarHtml(who.key, who.name, 'pw-av-img')}</span>`;
        }
        if (by === 'user' || by === getPersonaName()) {
            return `<span class="${cls} pw-av-me">${esc(String(getPersonaName() || 'Me').slice(0, 1).toUpperCase())}</span>`;
        }
        const h = hash(name);
        return `<span class="${cls}" style="--av:${h % 360}">${esc(String(name || '?').replace(/^@/, '').slice(0, 1).toUpperCase())}</span>`;
    },
    thumb(seed, label = '', cls = '') {
        const h = hash(seed);
        return `<span class="pw-thumb ${cls}" data-p="${h % 5}" style="--h1:${h % 360};--h2:${(h >>> 9) % 360};--ang:${(h >>> 3) % 180}deg" aria-hidden="true">${label ? `<span class="pw-thumb-label">${esc(String(label).slice(0, 60))}</span>` : ''}</span>`;
    },
    domain: '',
    persona: '',
    compose: '',
};

/** @param {string} domain */
function siteFor(domain) {
    const known = getSite(domain);
    if (known) {
        return known;
    }
    if (domain === engineDomain()) {
        return { name: engineName(), kind: 'search', skin: hash(domain) % 3, color: '#4c7cf0', about: 'the search engine' };
    }
    return null;
}

/** @param {string} c */
function safeColor(c) {
    return /^#[0-9a-f]{3,8}$/i.test(String(c || '').trim()) ? String(c).trim() : '';
}

// —— Writing pages ——

/**
 * Anything the page you came from said about the address (its title, snippet, kind…).
 * @param {any} data @param {string} url
 * @returns {Record<string, any> | null}
 */
function hintFrom(data, url) {
    let found = null;
    const walk = (v, depth) => {
        if (found || !v || typeof v !== 'object' || depth > 5) {
            return;
        }
        if (Array.isArray(v)) {
            v.forEach((x) => walk(x, depth + 1));
            return;
        }
        if (typeof v.url === 'string' && resolveUrl(v.url, v.title) === url) {
            found = v;
            return;
        }
        Object.values(v).forEach((x) => walk(x, depth + 1));
    };
    walk(data, 0);
    return found;
}

/** The world block every page prompt starts with. */
function worldBlock() {
    const lines = [];
    if (isStoryClockActive()) {
        lines.push(`Today in the story: ${storyNowText()}. Nothing on the page is dated later, and it knows nothing that happens after this moment. A page about something from the story is dated after it happened.`);
    }
    const chat = recentChatLines(10, 240);
    if (chat.length) {
        lines.push('', '[The story so far, most recent last]', ...chat);
    }
    const facts = timeTravelOn() ? getWorldlineFacts().slice(-8) : [];
    if (facts.length) {
        lines.push('', '[What is true in this world (the worldline)]', ...facts.map((f) => `- ${f.text || f.change || ''}`));
    }
    const people = getSettings().browserCharacters !== false ? cast().slice(0, 8) : [];
    if (people.length) {
        lines.push('', '[People in the story] They can turn up on pages — their own account, channel, blog, shop or posts, in their own voice — only where it fits who they are and what they would do online. Mark anything one of them wrote with "by": their name. Most of the internet is strangers.');
        for (const c of people) {
            const card = characterCardText(c.name, 260);
            lines.push(`- ${c.name}${card ? `: ${card.replace(/\s+/g, ' ')}` : ''}`);
        }
    }
    const me = getPersonaName();
    if (me) {
        lines.push('', `${me} is the one browsing. Never write anything as ${me}.`);
    }
    return lines;
}

/**
 * @param {string} url normalized
 * @param {{ hint?: Record<string, any> | null, from?: { url: string, title: string } | null, previous?: any }} o
 */
function pagePrompt(url, o) {
    const domain = domainOf(url);
    const site = siteFor(domain);
    const search = isSearchUrl(url);
    const kindId = search ? 'search' : site?.kind || (KIND_IDS.includes(o.hint?.kind) ? o.hint.kind : '') || guessKind(url);
    const kind = KINDS[kindId];
    const known = getSite(domain);
    // The site itself is asked for only once (and its design once, if it has none yet).
    const needSite = !search && (!known || needsDesign(known));
    const lines = [
        'You write one page of a website in the world of an ongoing story, for the web browser on a phone. It is not the real internet: every site, person and post belongs to the story\'s world — its era, its country, its technology (no smartphones-era sites in 1995, no 1995 sites in 2030). A real-world site that would exist there appears as its own in-world version, with its own name.',
        ...worldBlock(),
        '',
        `Address: ${url}`,
    ];
    if (search) {
        lines.push(`This is ${engineName()}, the search engine, showing results for: "${queryOf(url)}"`);
    } else if (site) {
        lines.push(`The site: ${site.name} — a ${KINDS[site.kind]?.label || 'website'}.${site.about ? ` ${site.about}` : ''}`);
        if (needSite) {
            lines.push(known?.look ? 'Give it a new, more detailed web design ("look") and its menu ("nav").' : 'It has no web design yet: give it one ("look") and its menu ("nav").');
        }
    } else {
        lines.push(`Nobody has opened this site before: decide from its address what it is (its name and kind), give it a tagline and a brand colour${designOn() ? ', its own web design ("look") and its menu ("nav")' : ''}.`);
    }
    if (o.hint) {
        const h = o.hint;
        lines.push(`How they got here: a link "${h.title || h.name || ''}"${h.snippet ? ` — "${h.snippet}"` : ''}${h.channel ? ` (by ${h.channel})` : ''}${h.price ? ` (${h.price})` : ''}${o.from ? ` on ${o.from.title || o.from.url}` : ''}. The page must be what that link promised.`);
    }
    if (o.hint?.shownBy) {
        lines.push(`${o.hint.shownBy} is showing this page to ${getPersonaName() || 'them'}: it is the page they meant${o.hint.about ? ` — "${o.hint.about}"` : ''}.`);
    }
    if (!search) {
        const siblings = Object.values(browserData().pages).filter((p) => domainOf(p.url) === domain && p.url !== url).slice(-4);
        if (siblings.length) {
            lines.push('', '[Other pages already seen on this site — stay consistent with them]', ...siblings.map((p) => `- ${p.title}: ${p.summary || ''}`));
        }
    }
    if (o.previous) {
        lines.push('', `[This page before the world changed] "${o.previous.title}": ${o.previous.summary || ''}`, 'The world has changed since (see what is true now): write the page as it reads in this world. Whatever the change does not touch stays as it was.');
    }
    lines.push('', 'Rules:', '- Write like the real thing: the site\'s own voice, real people\'s slang, jokes and typos. No meta commentary, no placeholders.', '- Links ("url") are addresses on this site or other sites of this world, written like "site.tld/path" (no https://).', '- Counts (views, likes, followers) are plain numbers.');
    const design = needSite && designOn() ? designLevel() : '';
    const owner = design && (kindId === 'blog' || !kind) ? blogOwner(domain, o.hint) : '';
    if (design) {
        lines.push(...designRules(design, kind));
        if (owner) {
            lines.push(...(kindId === 'blog' ? ownerLines(owner) : [`- If this is ${owner}'s blog, design it the way ${owner} would make it.`]));
        }
    }
    const lookField = design === 'light' ? LOOK_SPEC : LOOK_SPEC_RICH;
    const siteHead = needSite
        ? `"site":{"name":"...","tagline":"...","color":"#hex"${design ? `,"look":"${lookField}","nav":["..."]${design === 'full' ? ',"css":"…"' : ''}` : ''}},`
        : '';
    const head = `${siteHead}"title":"the page title","summary":"one sentence on what the page says"`;
    if (kind) {
        lines.push(`- ${kind.rules}`, '', 'Reply with JSON only, one object:', `{${head},${kind.shape.slice(1)}`);
    } else {
        lines.push('', 'Pick the kind of site that fits the address, then reply with JSON only, one object:', `{"kind":"one of ${KIND_IDS.join('|')}",${head}, …the fields of that kind…}`, '', 'The fields of each kind:', ...KIND_IDS.map((k) => `${k} (${KINDS[k].rules}): ${KINDS[k].shape}`));
    }
    return { prompt: lines.join('\n'), kindId: kind ? kindId : '', needSite, design, owner };
}

/**
 * How the model is told to write a design, at a level.
 * @param {string} design light | rich | full
 * @param {any} kind the site's kind (or null: any)
 */
function designRules(design, kind) {
    const what = design === 'light'
        ? 'colours, font, corners, background pattern and header'
        : 'colours, fonts, corners, pattern, header, menu style, cards, borders, weight, letter case, spacing, decoration, logo, buttons and dividers';
    const lines = [`- "look" is the site's own web design in that one line: ${what} that fit what the site is, who runs it and its era (a 1990s fan page, a sleek company, a dark gaming forum, a cute diary, a government office…). Make it distinctive. "nav" is its menu: 3-5 short items.`];
    if (design === 'full') {
        const classes = kind ? kind.cls : KIND_IDS.map((k) => KINDS[k].cls).join(' ');
        lines.push(`- "css" is the site's own stylesheet (20-50 rules, one string): restyle its pages so they look like no other site — layout, backgrounds, gradients, fonts, borders, shadows, shapes, spacing, hover effects, small animations. No url(), no @import, no position:fixed. Style these: ${CSS_COMMON} ${classes}. Its colours are var(--pw-c) (accent), var(--pw-c2), var(--pw-bg), var(--pw-ink), var(--pw-card), var(--pw-line).`);
    }
    return lines;
}

/**
 * Keep a design the model wrote for a site.
 * @param {string} domain @param {any} site @param {any} res the model's "site" object @param {string} design
 */
function applyDesign(domain, site, res, design, owner = '', manual = false) {
    const look = parseLook(res?.look);
    if (!look) {
        return false;
    }
    site.look = look;
    site.lookOwner = owner;
    site.manual = manual;
    site.lookLevel = design;
    site.css = design === 'full' ? scopeSiteCss(res?.css, `s${hash(domain).toString(36)}`) : '';
    site.skin = 3;
    const navList = cleanNav(res?.nav);
    if (navList.length) {
        site.nav = navList;
    }
    putSite(domain, site);
    return true;
}

/** Sites whose design is being written now. */
const designing = new Set();

/**
 * Write only a site's design (a short request, no page): a site you return to that has none yet,
 * or one made at a lower level, or a blog found to be a cast member's — or any site, on request.
 * @param {string} domain
 * @param {{ force?: boolean, level?: string, guide?: string }} [o] force: asked for by you (works with designs
 *   switched off too), a new design even if it has one; level: how detailed; guide: what you want it to look like
 * @returns {Promise<boolean>} whether a new design was kept
 */
async function designSite(domain, o = {}) {
    const site = getSite(domain);
    if (!site || site.kind === 'search' || designing.has(domain) || (!o.force && (!designOn() || !needsDesign(site)))) {
        return false;
    }
    designing.add(domain);
    if (o.force) {
        rerender();
    }
    const design = DESIGN_LEVELS.includes(String(o.level)) ? String(o.level) : designLevel();
    const guide = String(o.guide || '').trim().slice(0, 400);
    const kind = KINDS[site.kind] || null;
    const owner = site.kind === 'blog' ? blogOwner(domain) : '';
    const pages = Object.values(browserData().pages).filter((p) => domainOf(p.url) === domain).slice(-3);
    const old = o.force && site.look
        ? `Its design until now (make a clearly different one — a fresh take, not a tweak): ${Object.entries(site.look).filter(([k]) => k !== 'rich').map(([k, v]) => `${k}:${v}`).join(' ')}`
        : '';
    const prompt = [
        'Design a website of a story\'s world, for the web browser on a phone.',
        isStoryClockActive() ? `The story takes place: ${storyNowText()}.` : '',
        `The site: ${site.name} (${domain}) — a ${kind?.label || 'website'}.${site.about ? ` ${site.about}` : ''}`,
        pages.length ? `Its pages: ${pages.map((p) => p.title).join('; ')}` : '',
        old,
        ...(owner ? ownerLines(owner) : []),
        '',
        ...designRules(design, kind),
        guide ? `- What it should look like (follow this): ${guide}` : '',
        '',
        'Reply with JSON only:',
        `{"look":"${design === 'light' ? LOOK_SPEC : LOOK_SPEC_RICH}","nav":["..."]${design === 'full' ? ',"css":"…"' : ''}}`,
    ].filter((l) => l !== '').join('\n');
    let kept = false;
    try {
        const res = parseJsonLoose(await generateMailText(prompt, { responseLength: design === 'full' ? 1400 : 300 }));
        kept = applyDesign(domain, site, res, design, owner, !!o.force);
        if (kept) {
            await saveBrowser();
        } else if (o.force) {
            toast('The new design came back unreadable', 'warning', site.name);
        }
    } catch (err) {
        console.warn('[Phone Trigger] browser design failed', err);
        if (o.force) {
            toast(String(err?.message || err), 'error', 'Redesign failed');
        }
    } finally {
        designing.delete(domain);
    }
    if (domainOf(currentUrl()) === domain && (kept || o.force)) {
        keepScroll = /** @type {HTMLElement | null} */ (document.querySelector('.pw-scroll'))?.scrollTop || 0;
        rerender();
    }
    return kept;
}

/**
 * Write a page and keep it.
 * @param {string} url normalized
 * @param {{ hint?: any, from?: any, previous?: any }} o
 */
async function writePage(url, o) {
    const { prompt, kindId, needSite, design, owner } = pagePrompt(url, o);
    // A stylesheet needs room of its own.
    const res = parseJsonLoose(await generateMailText(prompt, { responseLength: design === 'full' ? 3000 : design === 'rich' ? 2000 : 1800 }));
    if (!res || typeof res !== 'object' || Array.isArray(res)) {
        throw new Error('The page came back unreadable');
    }
    const domain = domainOf(url);
    const kind = kindId || (KIND_IDS.includes(String(res.kind || '').toLowerCase()) ? String(res.kind).toLowerCase() : 'other');
    let site = siteFor(domain);
    const navList = cleanNav(res.site?.nav);
    if (!site || !getSite(domain)) {
        const name = String(res.site?.name || site?.name || domain.split('.')[0]).slice(0, 40);
        site = {
            name,
            kind: site?.kind || kind,
            skin: site?.skin ?? hash(domain) % 3,
            color: safeColor(res.site?.color) || site?.color || `hsl(${hash(domain) % 360} 62% 46%)`,
            about: String(res.site?.tagline || '').slice(0, 120),
            look: null,
            lookLevel: '',
            css: '',
            nav: navList,
        };
        putSite(domain, site);
    }
    // Its own design (new, or more detailed than the one it had).
    if (design && applyDesign(domain, site, res.site, design, kind === 'blog' ? owner : '')) {
        site.color = site.look.accent;
    }
    // A cast member's blog: remember whose (their card shapes its design).
    const by = kind === 'blog' ? castMember(res.by) : null;
    if (by && site.owner !== by.name) {
        site.owner = by.name;
        putSite(domain, site);
    }
    const data = { ...res };
    delete data.site;
    delete data.kind;
    if (kind === 'search') {
        data.query = queryOf(url);
    }
    const page = {
        url,
        kind: site.kind === 'search' ? 'search' : kind,
        data,
        title: String(res.title || res.headline || res.product?.name || res.query || domain).slice(0, 120),
        summary: String(res.summary || res.deck || res.description || '').slice(0, 300),
        at: Date.now(),
        storyTime: storyStamp(),
        wl: worldlineSig(),
    };
    putPage(page);
    return page;
}

/**
 * Go to an address (writing the page if it's new).
 * @param {string} raw
 * @param {{ hint?: any, fresh?: boolean, noHistory?: boolean }} [o]
 */
export async function goTo(raw, o = {}) {
    const url = normalizeUrl(raw);
    if (!url) {
        return;
    }
    const fromUrl = currentUrl();
    const from = fromUrl ? getPage(fromUrl) : null;
    const hint = o.hint || (from ? hintFrom(from.data, url) : null);
    if (!o.noHistory) {
        pushHistory(url);
    }
    nav.view = 'page';
    nav.editing = false;
    nav.info = false;
    nav.error = '';
    nav.played = false;
    keepScroll = 0;
    const cached = getPage(url);
    const stale = cached && !o.fresh && timeTravelOn() && (cached.wl || '') !== worldlineSig();
    if (cached && !o.fresh && !stale) {
        nav.busy = '';
        visit(cached);
        await saveBrowser();
        rerender();
        void designSite(domainOf(url));
        return;
    }
    nav.busy = url;
    const token = ++loadToken;
    rerender();
    try {
        const page = await writePage(url, { hint, from: from ? { url: from.url, title: from.title } : null, previous: stale ? cached : null });
        if (token === loadToken) {
            nav.busy = '';
            visit(page);
        }
        await saveBrowser();
        // Found out it's a cast member's blog only now: its design is redone from their card.
        void designSite(domainOf(url));
    } catch (err) {
        console.warn('[Phone Trigger] browser page failed', err);
        if (token === loadToken) {
            nav.busy = '';
            nav.error = String(err?.message || err || 'No answer');
            nav.errorUrl = url;
        }
    }
    if (token === loadToken) {
        rerender();
    }
}

/** @param {any} page */
function visit(page) {
    const site = siteFor(domainOf(page.url));
    noteVisit({
        url: page.url,
        title: page.title,
        site: site?.name || domainOf(page.url),
        summary: page.summary,
        at: Date.now(),
        storyTime: storyStamp(),
        msg: chatLength(),
    });
    updateBrowserPrompt();
}

/** Typed into the address bar: an address, or a search. @param {string} text */
function submitBar(text) {
    const t = String(text || '').trim();
    if (!t) {
        return;
    }
    void goTo(looksLikeUrl(t) ? t : searchUrl(t));
}

// —— Posting ——

/** A JSON list from a reply (an array, {replies: […]}, or one object). @param {string} raw @returns {any[]} */
function parseList(raw) {
    const text = String(raw || '').replace(/```(?:json)?/gi, '');
    const a = text.indexOf('[');
    const z = text.lastIndexOf(']');
    if (a >= 0 && z > a && (text.indexOf('{') < 0 || a < text.indexOf('{'))) {
        try {
            const list = JSON.parse(text.slice(a, z + 1));
            if (Array.isArray(list)) {
                return list;
            }
        } catch {
            // fall through
        }
    }
    const one = parseJsonLoose(text);
    return Array.isArray(one) ? one : Array.isArray(one?.replies) ? one.replies : one ? [one] : [];
}

const REPLY_SHAPES = {
    forum: '{"author":"...","text":"...","ago":"just now","score":3,"by":"story character, only if one of them wrote it"}',
    shop: '{"author":"...","stars":4,"text":"...","ago":"just now","by":"story character, only if one of them wrote it"}',
};

/** @param {string} text */
async function postComment(text) {
    const url = currentUrl();
    const page = getPage(url);
    const kind = page && KINDS[page.kind];
    const list = kind?.comments?.list(page.data);
    const t = String(text || '').trim();
    if (!page || !list || !t || nav.posting) {
        return;
    }
    const me = getPersonaName() || 'Me';
    /** @type {any} */
    const mine = { author: me, text: t, ago: 'just now', likes: 0, score: 1, by: 'user', mine: true };
    if (kind.comments?.stars) {
        mine.stars = nav.stars;
    }
    list.push(mine);
    const b = browserData();
    const v = b.visits.find((x) => x.url === url);
    if (v) {
        // @ts-ignore
        v.posted = t.slice(0, 200);
        v.msg = chatLength();
    }
    nav.posting = true;
    toCompose = true;
    await saveBrowser();
    updateBrowserPrompt();
    rerender();
    try {
        const shape = REPLY_SHAPES[page.kind] || '{"author":"...","handle":"@... (optional)","text":"...","ago":"just now","likes":2,"by":"story character, only if one of them wrote it"}';
        const prompt = [
            'People on a website react to a new post.',
            ...worldBlock(),
            '',
            `The page: ${page.title} (${url}) — ${page.summary}`,
            `Recent posts there: ${list.slice(-6, -1).map((m) => `${m.author}: ${String(m.text).slice(0, 140)}`).join(' / ') || '(none)'}`,
            `${me} just posted: "${t}"`,
            '',
            'Write 1-3 replies from people on the site, in their own voices (agreeing, mocking, asking, arguing — whatever that post would really get). A story character replies only if they would be on this page.',
            `Reply with JSON only: an array of ${shape}`,
        ].join('\n');
        const res = parseList(await generateMailText(prompt, { responseLength: 600 }));
        const replies = res.filter((r) => r && typeof r === 'object' && r.text).slice(0, 3);
        for (const r of replies) {
            list.push({ ...r, ago: r.ago || 'just now', by: r.by && castMember(r.by) ? castMember(r.by)?.name : '' });
        }
        await saveBrowser();
    } catch (err) {
        console.warn('[Phone Trigger] browser replies failed', err);
    }
    nav.posting = false;
    toCompose = true;
    rerender();
}

// —— Screens ——

function toolbarHtml(url) {
    const b = browserData();
    const page = url ? getPage(url) : null;
    const host = url ? domainOf(url) : '';
    const rest = url ? url.slice(host.length) : '';
    const bar = nav.editing || !url
        ? `<form class="pw-bar-form" data-pw-bar><input class="pw-bar-input" name="u" value="${esc(url && !isSearchUrl(url) ? url : url ? queryOf(url) : '')}" placeholder="Search or type an address" autocomplete="off" spellcheck="false" enterkeyhint="go"></form>`
        : `<div class="pw-bar-show"><button type="button" class="pw-lock-btn${nav.info ? ' pw-on' : ''}" data-pw-info aria-label="About this site" aria-expanded="${nav.info}" ${page ? '' : 'disabled'}><span class="pw-lock" aria-hidden="true"></span></button><button type="button" class="pw-bar-edit" data-pw-edit><span class="pw-bar-host">${esc(host)}</span><span class="pw-bar-rest">${esc(rest)}</span></button></div>`;
    return `
        <div class="pw-top">
            ${bar}
            ${url ? `<button type="button" class="pw-ico pw-reload${nav.busy ? ' pw-spin' : ''}" data-pw-reload aria-label="Reload" title="Write the page again"></button>` : ''}
        </div>
        <div class="pw-progress${nav.busy || designing.has(host) ? ' pw-going' : ''}" aria-hidden="true"><i></i></div>
        ${nav.info && page ? siteInfoHtml(url) : ''}
        <nav class="pw-bottom" data-no-digest>
            <button type="button" class="pw-ico pw-back" data-pw-back aria-label="Back" ${b.index > 0 || nav.view !== 'start' ? '' : 'disabled'}></button>
            <button type="button" class="pw-ico pw-fwd" data-pw-fwd aria-label="Forward" ${b.index < b.history.length - 1 ? '' : 'disabled'}></button>
            <button type="button" class="pw-ico pw-home" data-pw-home aria-label="Home"></button>
            <button type="button" class="pw-ico pw-star${page && isBookmarked(url) ? ' pw-on' : ''}" data-pw-star aria-label="Bookmark" ${page ? '' : 'disabled'}></button>
            <button type="button" class="pw-ico pw-skin" data-pw-skin aria-label="Change the look" title="Change the site's look" ${page ? '' : 'disabled'}>Aa</button>
            <button type="button" class="pw-ico pw-tabs" data-pw-list aria-label="History and bookmarks"></button>
        </nav>`;
}

/** The padlock's panel: what this site is, and a redesign. @param {string} url */
function siteInfoHtml(url) {
    const domain = domainOf(url);
    const site = siteFor(domain);
    const page = getPage(url);
    const kind = KINDS[page?.kind || site?.kind || ''] || KINDS.other;
    const skin = skinOf(site);
    const owned = site?.kind === 'blog' ? blogOwner(domain) : '';
    const level = { light: 'Light', rich: 'Rich', full: 'Full' };
    const lookText = skin === 3
        ? `${site?.manual ? 'Your AI design' : 'Its own design'} (${level[site?.lookLevel || 'light'] || 'Light'})`
        : `${kind.skins[skin] || 'Built-in'} look`;
    const busy = designing.has(domain);
    const canDesign = kind.id !== 'search' && !!getSite(domain);
    let action = '';
    if (canDesign) {
        const pick = DESIGN_LEVELS.includes(nav.infoLevel) ? nav.infoLevel : designLevel();
        const tip = { light: '~40 tokens', rich: '~120 tokens', full: '~600–1000 tokens: its own stylesheet' };
        action = `
            <div class="pw-info-levels" role="radiogroup" aria-label="Design detail">${DESIGN_LEVELS.map((l) => `<button type="button" role="radio" aria-checked="${l === pick}" class="${l === pick ? 'pw-on' : ''}" data-pw-level="${l}" title="${tip[l]}" ${busy ? 'disabled' : ''}>${level[l]}</button>`).join('')}</div>
            <textarea class="pw-info-guide" data-pw-guide rows="2" maxlength="400" placeholder="Guide the design (optional)… e.g. a 90s fan page, lots of pink" ${busy ? 'disabled' : ''}>${esc(nav.infoGuide)}</textarea>
            <button type="button" class="pw-info-btn" data-pw-redesign ${busy ? 'disabled' : ''}>${busy ? 'Designing…' : site?.look ? 'Redesign with AI' : 'Design with AI'}</button>
            <small>${tip[pick]}${owned ? ` · from ${esc(owned)}'s card` : ''}${designOn() ? '' : ' · just this site'}</small>`;
    }
    return `
        <div class="pw-info" data-no-digest>
            <div class="pw-info-head"><span class="pw-lock" aria-hidden="true"></span><b>${esc(site?.name || domain)}</b></div>
            <div class="pw-info-row"><span>${esc(domain)}</span><span>${esc(kind.label)}</span></div>
            ${owned ? `<div class="pw-info-row"><span>Run by</span><span>${esc(owned)}</span></div>` : ''}
            <div class="pw-info-row"><span>Look</span><span>${esc(lookText)}</span></div>
            ${action ? `<div class="pw-info-act">${action}</div>` : ''}
        </div>`;
}

const START_TILES = [
    ['video', 'Videos', 'popular videos'],
    ['news', 'News', 'news today'],
    ['social', 'Social', 'trending posts'],
    ['forum', 'Forums', 'forum discussions'],
    ['wiki', 'Wiki', 'encyclopedia'],
    ['shop', 'Shop', 'online shopping'],
];

function startHtml() {
    const b = browserData();
    const name = engineName();
    const recent = [...b.visits].reverse().slice(0, 8);
    const shown = [...b.shown].reverse().slice(0, 4);
    return `
        <div class="pw-start">
            <div class="pw-start-logo">${[...name].map((ch, i) => `<span style="--i:${i}">${esc(ch)}</span>`).join('')}</div>
            <form class="pw-start-form" data-pw-search><input name="q" placeholder="Search ${esc(name)} or type an address" autocomplete="off" enterkeyhint="search"><button type="submit" aria-label="Search"></button></form>
            ${shown.length ? `<h4 class="pw-start-h">Shown to you</h4><div class="pw-start-list">${shown.map((s) => `<a href="#" class="pw-a pw-start-row pw-shown" data-pw-url="${esc(normalizeUrl(s.url))}"><span class="pw-start-by">${ctxBase.avatar(s.by, s.by, 'pw-av pw-av-s')}</span><span><b>${esc(s.title || s.url)}</b><small>${esc(s.by)} · ${esc(normalizeUrl(s.url))}</small></span></a>`).join('')}</div>` : ''}
            <div class="pw-start-tiles">
                ${(b.bookmarks.length ? b.bookmarks.slice(0, 8).map((x) => `<a href="#" class="pw-a pw-tile" data-pw-url="${esc(normalizeUrl(x.url))}">${ctxBase.thumb(domainOf(x.url), '', 'pw-tile-ico')}<span>${esc(siteFor(domainOf(x.url))?.name || x.title)}</span></a>`)
        : START_TILES.map(([k, label, q]) => `<button type="button" class="pw-tile pw-tile-${k}" data-pw-q="${esc(q)}"><span class="pw-tile-ico pw-k-${k}" aria-hidden="true"></span><span>${label}</span></button>`)).join('')}
            </div>
            ${recent.length ? `<h4 class="pw-start-h">Recently visited</h4><div class="pw-start-list">${recent.map((v) => `<a href="#" class="pw-a pw-start-row" data-pw-url="${esc(v.url)}">${ctxBase.thumb(domainOf(v.url), '', 'pw-fav')}<span><b>${esc(v.title)}</b><small>${esc(v.site)} · ${esc(v.url)}</small></span></a>`).join('')}</div>` : '<p class="pw-start-note">Everything you find is written for this story as you open it.</p>'}
        </div>`;
}

function listHtml() {
    const b = browserData();
    return `
        <div class="pw-listpage">
            <h3 class="pw-start-h">Bookmarks</h3>
            ${b.bookmarks.length ? `<div class="pw-start-list">${b.bookmarks.map((x) => `<div class="pw-start-row-wrap"><a href="#" class="pw-a pw-start-row" data-pw-url="${esc(normalizeUrl(x.url))}">${ctxBase.thumb(domainOf(x.url), '', 'pw-fav')}<span><b>${esc(x.title)}</b><small>${esc(x.url)}</small></span></a><button type="button" class="pw-x" data-pw-unstar="${esc(normalizeUrl(x.url))}" aria-label="Remove">×</button></div>`).join('')}</div>` : '<p class="pw-start-note">Tap ☆ on a page to keep it here.</p>'}
            <h3 class="pw-start-h">History</h3>
            ${b.visits.length ? `<div class="pw-start-list">${[...b.visits].reverse().map((v) => `<a href="#" class="pw-a pw-start-row" data-pw-url="${esc(v.url)}">${ctxBase.thumb(domainOf(v.url), '', 'pw-fav')}<span><b>${esc(v.title)}</b><small>${esc(v.site)} · ${esc(v.url)}</small></span></a>`).join('')}</div>
            <button type="button" class="pw-plain-btn" data-pw-clear>Clear history</button>` : '<p class="pw-start-note">Nothing yet.</p>'}
        </div>`;
}

/** The skeleton shown while a page is written (shaped like what's coming). @param {string} url */
function loadingHtml(url) {
    const site = siteFor(domainOf(url));
    const kind = isSearchUrl(url) ? 'search' : site?.kind || guessKind(url) || 'other';
    const row = (w) => `<i class="pw-sk" style="width:${w}%"></i>`;
    const block = kind === 'video' ? '<i class="pw-sk pw-sk-media"></i>' : kind === 'shop' ? '<i class="pw-sk pw-sk-square"></i>' : '';
    return `
        <div class="pw-loading pw-k-${kind}">
            <div class="pw-load-host">${ctxBase.thumb(domainOf(url), '', 'pw-fav')}<span>${esc(site?.name || domainOf(url))}</span></div>
            ${block}
            ${[92, 70, 84, 40, 96, 66, 78, 52].map(row).join('')}
            <p class="pw-load-note">Connecting…</p>
        </div>`;
}

function errorHtml() {
    return `
        <div class="pw-err">
            <div class="pw-err-ico" aria-hidden="true"></div>
            <h3>This site can't be reached</h3>
            <p><b>${esc(nav.errorUrl)}</b> took too long to respond.</p>
            <small class="pw-dim">${esc(nav.error)}</small>
            <button type="button" class="pw-plain-btn" data-pw-retry>Retry</button>
        </div>`;
}

/** @param {string} url @param {boolean} [lite] a flip phone's text browser (no stylesheets) */
function pageHtml(url, lite = false) {
    const page = getPage(url);
    if (!page) {
        return errorHtml();
    }
    const domain = domainOf(url);
    const site = siteFor(domain) || { name: domain, kind: page.kind, skin: 0, color: '#4c7cf0', about: '' };
    const kind = KINDS[page.kind] || KINDS.other;
    const skin = skinOf(site);
    const look = skin === 3 ? site.look : null;
    const box = kind.comments ? `
        <form class="pw-compose" data-pw-post>
            ${kind.comments.stars ? `<div class="pw-compose-stars">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-pw-stars="${n}" class="${n <= nav.stars ? 'pw-on' : ''}" aria-label="${n} stars">★</button>`).join('')}</div>` : ''}
            <div class="pw-compose-row">${ctxBase.avatar(getPersonaName() || 'Me', 'user', 'pw-av pw-av-s')}<textarea name="t" rows="1" placeholder="${esc(kind.comments.label)}" ${nav.posting ? 'disabled' : ''}></textarea><button type="submit" ${nav.posting ? 'disabled' : ''}>${nav.posting ? '…' : 'Post'}</button></div>
        </form>` : '';
    const year = String((isStoryClockActive() ? getStoryDate() : new Date()).getFullYear());
    const c = { ...ctxBase, domain, persona: getPersonaName(), compose: box, nav: cleanNav(site.nav).length ? cleanNav(site.nav) : kind.nav, year };
    let body = '';
    try {
        body = kind.render({ ...page.data, site: { name: site.name, tagline: site.about } }, c, skin);
    } catch (err) {
        console.warn('[Phone Trigger] browser render failed', err);
        body = `<p class="pw-empty">${esc(page.summary || page.title)}</p>${box}`;
    }
    if (look) {
        // The full level: the site's own stylesheet, already locked to its pages.
        const own = site.css && !lite ? `<style>${String(site.css).replace(/<\/?style/gi, '')}</style>` : '';
        const cssAttr = own ? ` data-css="s${hash(domain).toString(36)}"` : '';
        return `<div class="pw-page pw-${kind.id} pw-skin-own${nav.played ? ' pw-playing' : ''}"${cssAttr} ${lookAttrs(look)} style="${esc(lookStyle(look))}">${own}${body}</div>`;
    }
    return `<div class="pw-page pw-${kind.id} pw-skin-${skin}${nav.played ? ' pw-playing' : ''}" style="--pw-c:${esc(site.color || '#4c7cf0')}">${body}</div>`;
}

/** @param {HTMLElement} view @param {import('./phone.js').PhoneAppApi} a */
function renderBrowser(view, a) {
    api = a;
    const touch = phoneIsTouch();
    a.setSoftLabels(touch ? '' : 'Go', 'Back');
    const url = currentUrl();
    let inner;
    if (nav.view === 'list') {
        inner = listHtml();
    } else if (nav.view === 'start' || !url) {
        inner = startHtml();
    } else if (nav.busy === url) {
        inner = loadingHtml(url);
    } else if (nav.error && nav.errorUrl === url) {
        inner = errorHtml();
    } else {
        inner = pageHtml(url, !touch);
    }
    const old = view.querySelector('.pw-scroll');
    const prevScroll = old ? old.scrollTop : 0;
    const sameUrl = view.getAttribute('data-pw-at') === `${nav.view}|${url}`;
    view.setAttribute('data-pw-at', `${nav.view}|${url}`);
    view.innerHTML = `<div class="pw-app${touch ? '' : ' pw-lite'}">${toolbarHtml(nav.view === 'page' ? url : '')}<div class="pw-scroll">${inner}</div></div>`;
    const scroller = /** @type {HTMLElement} */ (view.querySelector('.pw-scroll'));
    if (keepScroll) {
        scroller.scrollTop = keepScroll;
        keepScroll = 0;
    } else if (sameUrl) {
        scroller.scrollTop = prevScroll;
    }
    if (toCompose) {
        toCompose = false;
        const box = /** @type {HTMLElement | null} */ (view.querySelector('.pw-compose'));
        if (box) {
            scroller.scrollTop = Math.max(0, box.offsetTop - scroller.clientHeight + box.offsetHeight + 4);
        }
    }
    bindBrowser(view);
    if (nav.editing) {
        const input = /** @type {HTMLInputElement | null} */ (view.querySelector('.pw-bar-input'));
        input?.focus();
        input?.select();
    }
}

/** @param {HTMLElement} view */
function bindBrowser(view) {
    const on = (sel, fn) => view.querySelectorAll(sel).forEach((el) => el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn(/** @type {HTMLElement} */ (el), e);
    }));
    view.querySelectorAll('[data-pw-bar], [data-pw-search]').forEach((f) => f.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = /** @type {HTMLInputElement | null} */ (f.querySelector('input'));
        const text = input?.value || '';
        if (f.hasAttribute('data-pw-search') && !looksLikeUrl(text)) {
            if (text.trim()) {
                void goTo(searchUrl(text));
            }
            return;
        }
        submitBar(text);
    }));
    const barInput = view.querySelector('.pw-bar-input');
    barInput?.addEventListener('blur', () => {
        if (nav.editing && currentUrl()) {
            setTimeout(() => {
                if (nav.editing) {
                    nav.editing = false;
                    rerender();
                }
            }, 150);
        }
    });
    on('[data-pw-edit]', () => {
        nav.editing = true;
        nav.info = false;
        rerender();
    });
    on('[data-pw-info]', () => {
        nav.info = !nav.info;
        keepScroll = /** @type {HTMLElement | null} */ (view.querySelector('.pw-scroll'))?.scrollTop || 0;
        rerender();
    });
    on('[data-pw-level]', (el) => {
        nav.infoLevel = el.getAttribute('data-pw-level') || '';
        keepScroll = /** @type {HTMLElement | null} */ (view.querySelector('.pw-scroll'))?.scrollTop || 0;
        rerender();
    });
    view.querySelector('[data-pw-guide]')?.addEventListener('input', (e) => {
        nav.infoGuide = /** @type {HTMLTextAreaElement} */ (e.target).value;
    });
    on('[data-pw-redesign]', () => {
        const domain = domainOf(currentUrl());
        const level = DESIGN_LEVELS.includes(nav.infoLevel) ? nav.infoLevel : designLevel();
        void designSite(domain, { force: true, level, guide: nav.infoGuide }).then((kept) => {
            if (kept) {
                nav.infoGuide = '';
                toast('A new design', 'info', getSite(domain)?.name || domain, { duration: 1400 });
            }
        });
    });
    // Tapping the page closes the padlock's panel.
    view.querySelector('.pw-scroll')?.addEventListener('click', () => {
        if (nav.info) {
            nav.info = false;
            view.querySelector('.pw-info')?.remove();
            view.querySelector('.pw-lock-btn')?.classList.remove('pw-on');
        }
    });
    on('[data-pw-url]', (el) => void goTo(el.getAttribute('data-pw-url') || ''));
    on('[data-pw-q]', (el) => void goTo(searchUrl(el.getAttribute('data-pw-q') || '')));
    on('[data-pw-reload]', () => {
        const u = currentUrl();
        if (u && !nav.busy) {
            void goTo(u, { fresh: true, noHistory: true, hint: getPage(u) ? { title: getPage(u)?.title, snippet: getPage(u)?.summary } : null });
        }
    });
    on('[data-pw-retry]', () => void goTo(nav.errorUrl, { noHistory: true }));
    on('[data-pw-back]', () => {
        if (goBack()) {
            rerender();
        }
    });
    on('[data-pw-fwd]', () => {
        const b = browserData();
        if (b.index < b.history.length - 1) {
            b.index++;
            void goTo(b.history[b.index], { noHistory: true });
        }
    });
    on('[data-pw-home]', () => {
        nav.view = 'start';
        nav.editing = false;
        rerender();
    });
    on('[data-pw-list]', () => {
        nav.view = nav.view === 'list' ? (currentUrl() || browserData().history.length ? 'page' : 'start') : 'list';
        rerender();
    });
    on('[data-pw-star]', () => {
        const u = currentUrl();
        const p = getPage(u);
        if (p) {
            const now = toggleBookmark(u, p.title);
            toast(now ? 'Bookmarked' : 'Bookmark removed', 'info', 'Browser');
            void saveBrowser();
            keepScroll = /** @type {HTMLElement | null} */ (view.querySelector('.pw-scroll'))?.scrollTop || 0;
            rerender();
        }
    });
    on('[data-pw-unstar]', (el) => {
        const u = el.getAttribute('data-pw-unstar') || '';
        toggleBookmark(u, '');
        void saveBrowser();
        rerender();
    });
    on('[data-pw-clear]', () => {
        const b = browserData();
        b.visits = [];
        b.history = [];
        b.index = -1;
        void saveBrowser();
        updateBrowserPrompt();
        rerender();
    });
    on('[data-pw-skin]', () => {
        const u = currentUrl();
        const domain = domainOf(u);
        const site = siteFor(domain);
        if (site) {
            // With a design of its own: own → 1 → 2 → 3 → own.
            const order = site.look && (designOn() || site.manual) ? [3, 0, 1, 2] : [0, 1, 2];
            site.skin = order[(order.indexOf(skinOf(site)) + 1) % order.length];
            putSite(domain, site);
            void saveBrowser();
            const kind = KINDS[getPage(u)?.kind || ''];
            if (kind) {
                toast(site.skin === 3 ? 'Its own design' : `${kind.skins[site.skin]} look`, 'info', site.name, { duration: 1200 });
            }
            keepScroll = /** @type {HTMLElement | null} */ (view.querySelector('.pw-scroll'))?.scrollTop || 0;
            rerender();
        }
    });
    on('[data-pw-play]', (el) => {
        nav.played = !nav.played;
        el.closest('.pw-page')?.classList.toggle('pw-playing', nav.played);
    });
    on('[data-pw-stars]', (el) => {
        nav.stars = Number(el.getAttribute('data-pw-stars')) || 5;
        el.parentElement?.querySelectorAll('button').forEach((x) => x.classList.toggle('pw-on', Number(x.getAttribute('data-pw-stars')) <= nav.stars));
    });
    const post = view.querySelector('[data-pw-post]');
    post?.addEventListener('submit', (e) => {
        e.preventDefault();
        const ta = /** @type {HTMLTextAreaElement | null} */ (post.querySelector('textarea'));
        void postComment(ta?.value || '');
    });
    const ta = /** @type {HTMLTextAreaElement | null} */ (post?.querySelector('textarea'));
    ta?.addEventListener('input', () => {
        ta.style.height = 'auto';
        ta.style.height = `${Math.min(80, ta.scrollHeight)}px`;
    });
    // Keys typed in the browser stay in the browser (not the phone's keypad).
    view.querySelectorAll('input, textarea').forEach((el) => el.addEventListener('keydown', (e) => e.stopPropagation()));
}

/** @returns {boolean} handled */
function goBack() {
    const b = browserData();
    if (nav.view === 'list') {
        nav.view = currentUrlOf(b) ? 'page' : 'start';
        return true;
    }
    if (nav.editing) {
        nav.editing = false;
        return true;
    }
    if (nav.view === 'page' && b.index > 0) {
        b.index--;
        void goTo(b.history[b.index], { noHistory: true });
        return false;
    }
    if (nav.view === 'page') {
        nav.view = 'start';
        return true;
    }
    return false;
}

/** @param {any} b */
function currentUrlOf(b) {
    return b.history[b.index] || '';
}

registerPhoneApp('browser', {
    title: 'Browser',
    icon: '◍',
    menuIcon: 'browser',
    home: () => getSettings().browserEnabled !== false,
    render(view, a) {
        renderBrowser(view, a);
    },
    back() {
        if (goBack()) {
            return 'stay';
        }
        return nav.view === 'page' ? 'stay' : undefined;
    },
    softLeft() {
        nav.editing = true;
        if (nav.view === 'list') {
            nav.view = currentUrl() ? 'page' : 'start';
        }
        rerender();
        const input = /** @type {HTMLInputElement | null} */ (document.querySelector('.pw-bar-input, .pw-start-form input'));
        input?.focus();
    },
});

/**
 * Open the browser (optionally at an address or a search).
 * @param {string} [what]
 * @param {any} [hint]
 */
export async function openBrowser(what = '', hint = null) {
    openPhoneApp('browser');
    const t = String(what || '').trim();
    if (t) {
        await goTo(looksLikeUrl(t) ? t : searchUrl(t), { hint });
    } else {
        rerender();
    }
}

export function resetBrowserNav() {
    nav.view = 'start';
    nav.editing = false;
    nav.busy = '';
    nav.error = '';
    nav.posting = false;
    loadToken++;
}

// —— The chat ——

function chatLength() {
    return (getContext().chat || []).length;
}

/** What you looked at lately, and how characters show you a page. */
export function buildBrowserPrompt() {
    const s = getSettings();
    if (s.browserEnabled === false) {
        return '';
    }
    const me = getPersonaName() || '{{user}}';
    const out = [];
    if (s.browserInject !== false) {
        const n = chatLength();
        const recent = browserData().visits.filter((v) => n - (Number(/** @type {any} */ (v).msg) || 0) <= INJECT_FOR).slice(-4);
        if (recent.length) {
            out.push(`[What ${me} just looked at on their phone's browser. The narrator may use it; characters know only if they saw the screen or were told.]`);
            for (const v of recent) {
                // @ts-ignore
                out.push(`- "${v.title}" on ${v.site} (${v.url})${v.summary ? `: ${v.summary}` : ''}${v.posted ? ` — ${me} posted there: "${v.posted}"` : ''}`);
            }
        }
    }
    if (s.browserShowTag !== false) {
        out.push(`[A character can show ${me} a web page on a phone by writing <web url="site.tld/path">what the page is</web> in their reply — only when they really pull one up.]`);
    }
    return out.join('\n');
}

export function updateBrowserPrompt() {
    let value = '';
    try {
        value = buildBrowserPrompt();
    } catch (err) {
        console.warn('[Phone Trigger] browser prompt failed', err);
    }
    setPrompt(PROMPT_KEY, value, 3);
}

/**
 * A character's <web url="…">…</web>: removed from the message, and you're shown the page.
 * @param {number} messageId
 * @param {{ name?: string, key?: string } | null} speaker
 */
export function handleBrowserTags(messageId, speaker) {
    const msg = getContext().chat?.[messageId];
    const re = /<web\s+url\s*=\s*["']([^"']+)["']\s*(?:\/>|>([\s\S]*?)<\/web>)/gi;
    if (!msg || msg.is_user || msg.is_system || !/<web\s+url/i.test(String(msg.mes || ''))) {
        return;
    }
    const found = [...String(msg.mes).matchAll(re)].map((m) => ({ url: normalizeUrl(m[1]), about: String(m[2] || '').trim() }));
    const text = String(msg.mes).replace(re, (_all, _u, about) => (about ? String(about).trim() : '')).replace(/[ \t]{2,}/g, ' ').trim();
    msg.mes = text;
    if (Array.isArray(msg.swipes) && Number.isInteger(msg.swipe_id) && msg.swipes[msg.swipe_id] != null) {
        msg.swipes[msg.swipe_id] = text;
    }
    if (getSettings().browserEnabled === false || getSettings().browserShowTag === false) {
        return;
    }
    const who = speaker?.name || msg.name || 'Someone';
    const b = browserData();
    for (const f of found.filter((x) => x.url)) {
        b.shown.push({ url: f.url, title: f.about.slice(0, 100) || f.url, by: who, at: Date.now() });
        if (b.shown.length > 20) {
            b.shown.shift();
        }
        toast(f.about || f.url, 'info', `${who} shows you a page`, {
            key: `pw-shown-${f.url}`,
            duration: 9000,
            onClick: () => void openBrowser(f.url, { title: f.about, about: f.about, shownBy: who }),
        });
    }
    void saveBrowser();
}

// —— Settings ——

export function initBrowserUi() {
    bindToggle('#pp_browser_on', 'browserEnabled', () => {
        updateBrowserPrompt();
    });
    bindValue('#pp_browser_engine', 'browserEngine');
    bindToggle('#pp_browser_chars', 'browserCharacters');
    bindToggle('#pp_browser_design', 'browserDesign', () => rerender());
    bindValue('#pp_browser_design_level', 'browserDesignLevel', undefined, ['light', 'rich', 'full']);
    document.getElementById('pp_browser_redesign')?.addEventListener('click', async () => {
        const b = browserData();
        for (const site of Object.values(b.sites)) {
            site.look = null;
            site.css = '';
            site.lookLevel = '';
            site.manual = false;
        }
        await saveBrowser();
        rerender();
        toast('Each site writes a new design the next time you open it', 'info', 'Browser');
    });
    bindToggle('#pp_browser_inject', 'browserInject', () => updateBrowserPrompt());
    bindToggle('#pp_browser_show', 'browserShowTag', () => updateBrowserPrompt());
    document.getElementById('pp_browser_forget')?.addEventListener('click', async () => {
        const b = browserData();
        b.pages = {};
        b.sites = {};
        b.history = [];
        b.index = -1;
        b.visits = [];
        b.shown = [];
        resetBrowserNav();
        await saveBrowser();
        updateBrowserPrompt();
        rerender();
        toast('Every page in this chat forgotten', 'info', 'Browser');
    });
}
