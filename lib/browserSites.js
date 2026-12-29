/**
 * The browser's kinds of site. Each kind is a module: what the model is asked to write (a JSON
 * shape), and how a page of that kind is drawn. Every kind has three looks (skins); a site keeps
 * the one it was given (from its address), and the page's "Aa" button changes it.
 */

/**
 * @typedef {{
 *   esc: (s: any) => string,
 *   link: (url: string, title: string, inner: string, cls?: string) => string,
 *   avatar: (name: string, by?: string, cls?: string) => string,
 *   thumb: (seed: string, label?: string, cls?: string) => string,
 *   domain: string,
 *   persona: string,
 *   compose: string,
 *   nav: string[],
 *   year: string,
 * }} RenderCtx
 * compose = your post box, placed where the kind's comments are ('' when it has none).
 * @typedef {{
 *   id: string,
 *   label: string,
 *   skins: string[],
 *   shape: string,
 *   rules: string,
 *   comments?: { label: string, list: (d: any) => any[] | null, stars?: boolean },
 *   nav: string[],
 *   cls: string,
 *   render: (d: any, c: RenderCtx, skin: number) => string,
 * }} SiteKind
 */

const COMMENT = '{"author":"display name","handle":"@handle (optional)","text":"...","ago":"3h","likes":12,"by":"story character\'s name, only if one of them wrote it"}';

/** Numbers as sites show them: 1.2K, 34K, 1.1M. @param {any} n */
export function compact(n) {
    if (typeof n === 'string' && !/^\d+$/.test(n.trim())) {
        return n;
    }
    const v = Number(n) || 0;
    if (v >= 1e6) {
        return `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M`;
    }
    if (v >= 1e3) {
        return `${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace(/\.0$/, '')}K`;
    }
    return String(v);
}

/** @param {any} v @returns {any[]} */
const arr = (v) => (Array.isArray(v) ? v : []);

/** @param {RenderCtx} c @param {any[]} list @param {string} cls */
function commentsHtml(c, list, cls = 'pw-cmt') {
    return arr(list).map((m) => `
        <div class="${cls}${m.mine ? ' pw-mine' : ''}">
            ${c.avatar(m.author || 'Anonymous', m.by, 'pw-av pw-av-s')}
            <div class="pw-cmt-main">
                <div class="pw-cmt-head"><b>${c.esc(m.author || 'Anonymous')}</b>${m.handle ? ` <span class="pw-dim">${c.esc(m.handle)}</span>` : ''}${m.ago ? ` <span class="pw-dim">· ${c.esc(m.ago)}</span>` : ''}</div>
                <div class="pw-cmt-text">${c.esc(m.text)}</div>
                ${m.likes != null && m.likes !== '' ? `<div class="pw-cmt-foot"><span class="pw-like">▲ ${c.esc(compact(m.likes))}</span><span class="pw-dim">Reply</span></div>` : ''}
            </div>
        </div>`).join('');
}

/** A picture the page shows: a tinted frame with what's in it. @param {RenderCtx} c */
function figure(c, desc, seed, cls = 'pw-fig') {
    return desc ? `<figure class="${cls}">${c.thumb(seed || desc, '', 'pw-fig-img')}<figcaption>${c.esc(desc)}</figcaption></figure>` : '';
}

/** @type {Record<string, SiteKind>} */
export const KINDS = {};

// —— Search results (the browser's own search engine) ——
KINDS.search = {
    id: 'search',
    cls: '.pw-se-head .pw-se-logo .pw-se-form .pw-se-hit .pw-se-title .pw-se-snip',
    nav: [],
    label: 'search engine',
    skins: ['Clean', 'Portal', 'Retro'],
    shape: '{"results":[{"title":"...","url":"site.tld/path","site":"site name","kind":"video|social|forum|news|wiki|shop|blog|other","snippet":"two lines from the page","date":"optional"}],"related":["related searches"]}',
    rules: 'Write 6-8 results from different sites of this world that someone searching this would find: a mix of kinds (videos, posts, forums, news, wiki, shops, blogs) when it fits. Sites with addresses and names of their own (in-world; if a real-world site fits, its version in this story). Results about the story\'s people or events only if the search is about them.',
    render(d, c) {
        const q = c.esc(d.query || '');
        return `
            <div class="pw-se-head">
                <div class="pw-se-logo">${logoLetters(c.esc(d.site?.name || 'Search'))}</div>
                <form class="pw-se-form" data-pw-search><input name="q" value="${q}" autocomplete="off"><button type="submit" aria-label="Search">⌕</button></form>
                <div class="pw-se-tabs"><span class="pw-on">All</span><span>Images</span><span>Videos</span><span>News</span></div>
            </div>
            <div class="pw-se-count pw-dim">About ${c.esc(compact(Math.round(1e4 + (q.length * 7919) % 9e5)))} results</div>
            ${arr(d.results).map((r) => `
                <div class="pw-se-hit">
                    ${c.link(r.url, r.title, `
                        <span class="pw-se-src">${c.thumb(r.site || r.url, '', 'pw-fav')}<span><b>${c.esc(r.site || '')}</b><small>${c.esc(r.url || '')}</small></span></span>
                        <span class="pw-se-title">${c.esc(r.title)}</span>`, 'pw-se-link')}
                    <div class="pw-se-snip">${r.date ? `<span class="pw-dim">${c.esc(r.date)} — </span>` : ''}${c.esc(r.snippet || '')}</div>
                    <span class="pw-se-kind">${c.esc(r.kind || '')}</span>
                </div>`).join('') || '<p class="pw-empty">No results.</p>'}
            <div class="pw-se-pages" aria-hidden="true"><b>1</b><span>2</span><span>3</span><span>4</span><span>5</span><span>Next ›</span></div>
            ${arr(d.related).length ? `<div class="pw-se-rel"><h4>Related searches</h4>${arr(d.related).map((r) => `<button type="button" class="pw-chip" data-pw-q="${c.esc(r)}">⌕ ${c.esc(r)}</button>`).join('')}</div>` : ''}`;
    },
};

/** A logo whose letters take turns in the colours (the clean skin), or plain (others). */
function logoLetters(name) {
    return [...name].map((ch, i) => `<span style="--i:${i}">${ch}</span>`).join('');
}

// —— Video ——
KINDS.video = {
    id: 'video',
    cls: '.pw-player (the video) .pw-player-btn (play) .pw-v-info .pw-v-title .pw-v-stats .pw-v-acts span (like/share) .pw-v-chan (channel row) .pw-sub (subscribe) .pw-v-desc .pw-v-rel-item (related) .pw-dur .pw-like',
    nav: ['Home', 'Trending', 'Music', 'Gaming', 'Live'],
    label: 'video site',
    skins: ['Tube', 'Danmaku', 'Retro'],
    shape: `{"title":"video title","channel":"channel name","handle":"@channel","subscribers":12000,"by":"story character if it's their channel","views":53000,"date":"2 days ago","duration":"12:34","likes":2100,"description":"the description box","scene":"what is seen and heard in the video, 2-4 sentences","comments":[${COMMENT}],"related":[{"title":"...","url":"...","channel":"...","views":1000,"duration":"3:21"}],"ad":"optional: one short in-world ad that would run here"}`,
    rules: 'One video page: 6-9 comments in the voices people really use under videos (jokes, timestamps, arguments), 4-6 related videos on the same site.',
    comments: { label: 'Add a comment…', list: (d) => (d.comments = arr(d.comments)) },
    render(d, c, skin) {
        const danmaku = skin === 1 ? arr(d.comments).slice(0, 10).map((m, i) => `<span class="pw-dm" style="--row:${i % 5};--delay:${(i * 1.7) % 9}s">${c.esc(String(m.text || '').slice(0, 40))}</span>`).join('') : '';
        return `
            ${siteBar(c, d, 'pw-vbar')}
            <div class="pw-player" data-pw-play role="button" tabindex="0" aria-label="Play">
                ${c.thumb(d.title, d.title, 'pw-player-img')}
                <div class="pw-player-scene">${c.esc(d.scene || d.description || '')}</div>
                ${danmaku ? `<div class="pw-dm-layer" aria-hidden="true">${danmaku}</div>` : ''}
                <span class="pw-player-btn" aria-hidden="true"></span>
                <div class="pw-player-ui"><span class="pw-player-prog"><i></i></span><span class="pw-player-time">0:00 / ${c.esc(d.duration || '3:00')}</span></div>
            </div>
            <div class="pw-v-info">
                <h1 class="pw-v-title">${c.esc(d.title)}</h1>
                <div class="pw-v-stats pw-dim">${c.esc(compact(d.views))} views · ${c.esc(d.date || '')}</div>
                <div class="pw-v-acts"><span>▲ ${c.esc(compact(d.likes))}</span><span>▼</span><span>↗ Share</span><span>＋ Save</span></div>
                <div class="pw-v-rate" aria-hidden="true">★★★★☆ <small>${c.esc(compact(d.likes))} ratings</small></div>
                <div class="pw-v-chan">
                    ${c.avatar(d.channel || 'Channel', d.by, 'pw-av')}
                    <div><b>${c.esc(d.channel || '')}</b><small class="pw-dim">${c.esc(compact(d.subscribers))} subscribers</small></div>
                    <span class="pw-sub">Subscribe</span>
                </div>
                ${d.description ? `<div class="pw-v-desc">${c.esc(d.description)}</div>` : ''}
            </div>
            ${adBox(c, d)}
            <h3 class="pw-sec">Comments <span class="pw-dim">${arr(d.comments).length}</span></h3>
            <div class="pw-cmts">${commentsHtml(c, d.comments)}</div>
            ${c.compose}
            ${arr(d.related).length ? `<h3 class="pw-sec">Up next</h3><div class="pw-v-rel">${arr(d.related).map((r) => c.link(r.url, r.title, `
                ${c.thumb(r.title, r.title, 'pw-v-rel-img')}<span class="pw-dur">${c.esc(r.duration || '')}</span>
                <span class="pw-v-rel-t"><b>${c.esc(r.title)}</b><small class="pw-dim">${c.esc(r.channel || '')} · ${c.esc(compact(r.views))} views</small></span>`, 'pw-v-rel-item')).join('')}</div>` : ''}
            ${siteFooter(c, d)}`;
    },
};

// —— Social network ——
KINDS.social = {
    id: 'social',
    cls: '.pw-prof (profile) .pw-prof-banner .pw-av-l .pw-follow .pw-prof-name .pw-prof-bio .pw-prof-stats .pw-tabs .pw-feed .pw-post .pw-post-head .pw-post-text .pw-post-acts .pw-replies .pw-reply .pw-trends .pw-trend',
    nav: ['Home', 'Explore', 'Notifications', 'Messages'],
    label: 'social network',
    skins: ['Chirp', 'Book', 'Night'],
    shape: `{"profile":{"name":"...","handle":"@...","bio":"...","followers":1200,"following":300,"joined":"March 2009","by":"story character if it's their account"} or null,"posts":[{"author":"...","handle":"@...","text":"...","ago":"2h","likes":40,"reposts":3,"image":"optional photo description","by":"story character if theirs","replies":[${COMMENT}]}],"trends":["#tag or topic"],"ad":"optional: one short in-world ad that would run here"}`,
    rules: 'A profile (when the address is someone\'s page) or a feed / a single post: 4-7 posts in real social media voice, some with 1-3 replies, 3-5 trends.',
    comments: { label: 'Post your reply', list: (d) => { const p = arr(d.posts)[0]; return p ? (p.replies = arr(p.replies)) : null; } },
    render(d, c) {
        const p = d.profile;
        return `
            ${siteBar(c, d, 'pw-sbar')}
            ${p ? `<div class="pw-prof">
                ${c.thumb(`${p.handle}-banner`, '', 'pw-prof-banner')}
                <div class="pw-prof-row">${c.avatar(p.name || 'User', p.by, 'pw-av pw-av-l')}<span class="pw-follow">Follow</span></div>
                <div class="pw-prof-name"><b>${c.esc(p.name)}</b> <span class="pw-dim">${c.esc(p.handle || '')}</span></div>
                ${p.bio ? `<div class="pw-prof-bio">${c.esc(p.bio)}</div>` : ''}
                <div class="pw-prof-stats pw-dim"><span><b>${c.esc(compact(p.following))}</b> Following</span><span><b>${c.esc(compact(p.followers))}</b> Followers</span>${p.joined ? `<span>Joined ${c.esc(p.joined)}</span>` : ''}</div>
                <div class="pw-tabs"><span class="pw-on">Posts</span><span>Replies</span><span>Media</span><span>Likes</span></div>
            </div>` : '<div class="pw-tabs"><span class="pw-on">For you</span><span>Following</span></div>'}
            ${adBox(c, d)}
            <div class="pw-feed">${arr(d.posts).map((m, i) => `
                <article class="pw-post">
                    ${c.avatar(m.author || 'User', m.by, 'pw-av')}
                    <div class="pw-post-main">
                        <div class="pw-post-head"><b>${c.esc(m.author)}</b> <span class="pw-dim">${c.esc(m.handle || '')} · ${c.esc(m.ago || '')}</span></div>
                        <div class="pw-post-text">${hashtags(c.esc(m.text))}</div>
                        ${figure(c, m.image, `${m.handle}${i}`, 'pw-post-fig')}
                        <div class="pw-post-acts pw-dim"><span>↩ ${arr(m.replies).length}</span><span>⟲ ${c.esc(compact(m.reposts))}</span><span>♥ ${c.esc(compact(m.likes))}</span></div>
                        ${arr(m.replies).length ? `<div class="pw-replies">${commentsHtml(c, m.replies, 'pw-reply')}</div>` : ''}
                    </div>
                </article>`).join('')}</div>
            ${c.compose}
            ${arr(d.trends).length ? `<div class="pw-trends"><h4>Trending</h4>${arr(d.trends).map((t, i) => `<div class="pw-trend"><small class="pw-dim">${i + 1} · Trending</small><b>${c.esc(t)}</b></div>`).join('')}</div>` : ''}
            ${siteFooter(c, d)}`;
    },
};

/** @param {string} html escaped text */
function hashtags(html) {
    return html.replace(/(^|\s)([#@][\w\u3040-\u30ff\u4e00-\u9faf]+)/g, '$1<span class="pw-tag">$2</span>');
}

// —— Forum / Q&A ——
KINDS.forum = {
    id: 'forum',
    cls: '.pw-crumbs .pw-f-title .pw-f-meta .pw-f-posts .pw-f-post .pw-op (first post) .pw-f-vote .pw-f-side (author column) .pw-f-head .pw-f-name .pw-f-no .pw-f-text .pw-ref .pw-green .pw-list-row',
    nav: ['Hot', 'New', 'Top', 'Boards'],
    label: 'forum',
    skins: ['Cards', 'Classic', 'Textboard'],
    shape: `{"forum":"forum name","board":"sub-forum","title":"thread title","posts":[{"author":"...","text":"...","ago":"5h","score":24,"by":"story character if theirs"}],"related":[{"title":"...","url":"...","replies":31}],"ad":"optional: one short in-world ad that would run here"}`,
    rules: 'One thread: the opening post then 6-10 replies, with forum manners (quotes like >>2 or "@name", in-jokes, someone off-topic), 3-5 related threads.',
    comments: { label: 'Write a reply…', list: (d) => (d.posts = arr(d.posts)) },
    render(d, c) {
        return `
            ${siteBar(c, d, 'pw-fbar')}
            <div class="pw-crumbs pw-dim">${c.esc(d.forum || d.site?.name || '')} › ${c.esc(d.board || 'General')}</div>
            <h1 class="pw-f-title">${c.esc(d.title)}</h1>
            <div class="pw-f-meta pw-dim"><span>${arr(d.posts).length} posts</span><span>${c.esc(compact(arr(d.posts).reduce((n, m) => n + (Number(m.score) || 0), 0) * 7 + 120))} views</span></div>
            <div class="pw-f-posts">${arr(d.posts).map((m, i) => `
                <div class="pw-f-post${i ? '' : ' pw-op'}${m.mine ? ' pw-mine' : ''}">
                    <div class="pw-f-vote"><span>▲</span><b>${c.esc(compact(m.score ?? 0))}</b><span>▼</span></div>
                    <div class="pw-f-side">${c.avatar(m.author || 'Anonymous', m.by, 'pw-av')}<b>${c.esc(m.author || 'Anonymous')}</b><small class="pw-dim">${i ? 'Member' : 'Thread starter'}</small></div>
                    <div class="pw-f-body">
                        <div class="pw-f-head"><span class="pw-f-no">${i + 1}</span> <b class="pw-f-name">${c.esc(m.author || 'Anonymous')}</b> <span class="pw-dim">${c.esc(m.ago || '')}</span></div>
                        <div class="pw-f-text">${quotes(c.esc(m.text))}</div>
                    </div>
                </div>`).join('')}</div>
            ${c.compose}
            ${arr(d.related).length ? `<h3 class="pw-sec">Similar threads</h3><div class="pw-list">${arr(d.related).map((r) => c.link(r.url, r.title, `<span>${c.esc(r.title)}</span><small class="pw-dim">${c.esc(r.replies ?? '')} replies</small>`, 'pw-list-row')).join('')}</div>` : ''}
            ${adBox(c, d)}
            ${siteFooter(c, d)}`;
    },
};

/** >>2 and > greentext. @param {string} html escaped */
function quotes(html) {
    return html.replace(/&gt;&gt;(\d+)/g, '<span class="pw-ref">&gt;&gt;$1</span>').replace(/(^|\n)(&gt;[^\n]*)/g, '$1<span class="pw-green">$2</span>');
}

// —— News ——
KINDS.news = {
    id: 'news',
    cls: '.pw-n-ticker .pw-n-sec .pw-n-head (headline) .pw-n-deck .pw-n-by .pw-n-fig .pw-n-share .pw-n-body p .pw-drop (first paragraph) .pw-n-rel-item',
    nav: ['Top', 'World', 'Tokyo', 'Business', 'Tech', 'Sports'],
    label: 'news site',
    skins: ['Broadsheet', 'Portal', 'Tabloid'],
    shape: `{"outlet":"outlet name","section":"Science","headline":"...","deck":"one-line standfirst","author":"...","date":"...","image":"photo description","body":["paragraph", "..."],"comments":[${COMMENT}],"related":[{"title":"...","url":"..."}],"ad":"optional: one short in-world ad that would run here"}`,
    rules: 'One article in that outlet\'s voice: 4-6 paragraphs, quotes from people, 0-5 reader comments, 4-6 related headlines.',
    comments: { label: 'Join the discussion…', list: (d) => (d.comments = arr(d.comments)) },
    render(d, c) {
        return `
            ${siteBar(c, d, 'pw-nbar')}
            <div class="pw-n-ticker"><span>BREAKING</span><marquee scrollamount="3">${arr(d.related).map((r) => c.esc(r.title)).join('  ◆  ')}</marquee></div>
            <div class="pw-n-sec">${c.esc(d.section || 'News')}</div>
            <h1 class="pw-n-head">${c.esc(d.headline || d.title)}</h1>
            ${d.deck ? `<p class="pw-n-deck">${c.esc(d.deck)}</p>` : ''}
            <div class="pw-n-by pw-dim">By <b>${c.esc(d.author || 'Staff')}</b> · ${c.esc(d.date || '')}</div>
            ${figure(c, d.image, d.headline, 'pw-n-fig')}
            <div class="pw-n-share" aria-hidden="true"><i></i><i></i><i></i><span>Share</span></div>
            <div class="pw-n-body">${arr(d.body).map((p, i) => `<p${i ? '' : ' class="pw-drop"'}>${c.esc(p)}</p>`).join('')}</div>
            ${adBox(c, d)}
            ${arr(d.related).length ? `<div class="pw-n-rel"><h3 class="pw-sec">More stories</h3>${arr(d.related).map((r) => c.link(r.url, r.title, `${c.thumb(r.title, '', 'pw-n-rel-img')}<span>${c.esc(r.title)}</span>`, 'pw-n-rel-item')).join('')}</div>` : ''}
            <h3 class="pw-sec">Comments <span class="pw-dim">${arr(d.comments).length}</span></h3>
            <div class="pw-cmts">${commentsHtml(c, d.comments)}</div>
            ${c.compose}
            ${siteFooter(c, d)}`;
    },
};

// —— Wiki ——
KINDS.wiki = {
    id: 'wiki',
    cls: '.pw-w-tabs .pw-w-title .pw-w-from .pw-w-box (infobox) .pw-w-box caption th td .pw-w-lead .pw-w-toc .pw-w-h (headings) .pw-w-see .pw-w-cats',
    nav: ['Main page', 'Contents', 'Random', 'Help'],
    label: 'wiki',
    skins: ['Pedia', 'Fandom', 'Classic'],
    shape: '{"title":"article title","summary":"lead paragraph","image":"optional picture description","infobox":[{"k":"Born","v":"..."}],"sections":[{"heading":"...","text":"..."}],"seeAlso":[{"title":"...","url":"..."}]}',
    rules: 'An encyclopedic article, as this world\'s wiki knows it (it can be wrong, or know only what the public knows): a lead, 4-8 infobox rows, 3-5 sections, 3-6 See also links.',
    render(d, c) {
        const toc = arr(d.sections);
        return `
            ${siteBar(c, d, 'pw-wbar')}
            <div class="pw-w-tabs" aria-hidden="true"><span class="pw-on">Article</span><span>Talk</span><i></i><span class="pw-on">Read</span><span>Edit</span><span>History</span></div>
            <h1 class="pw-w-title">${c.esc(d.title)}</h1>
            <div class="pw-w-from pw-dim">From ${c.esc(d.site?.name || 'the wiki')}, the free encyclopedia</div>
            ${arr(d.infobox).length || d.image ? `<table class="pw-w-box"><caption>${c.esc(d.title)}</caption>
                ${d.image ? `<tr><td colspan="2">${figure(c, d.image, d.title, 'pw-w-fig')}</td></tr>` : ''}
                ${arr(d.infobox).map((r) => `<tr><th>${c.esc(r.k)}</th><td>${c.esc(r.v)}</td></tr>`).join('')}</table>` : ''}
            <p class="pw-w-lead">${c.esc(d.summary || '')}</p>
            ${toc.length > 1 ? `<div class="pw-w-toc"><b>Contents</b>${toc.map((s, i) => `<span>${i + 1} ${c.esc(s.heading)}</span>`).join('')}</div>` : ''}
            ${toc.map((s) => `<h2 class="pw-w-h">${c.esc(s.heading)}</h2><p>${c.esc(s.text)}</p>`).join('')}
            ${arr(d.seeAlso).length ? `<h2 class="pw-w-h">See also</h2><ul class="pw-w-see">${arr(d.seeAlso).map((r) => `<li>${c.link(r.url, r.title, c.esc(r.title))}</li>`).join('')}</ul>` : ''}
            <div class="pw-w-cats">Categories: ${arr(d.infobox).slice(0, 3).map((r) => `<span>${c.esc(r.v)}</span>`).join(' | ') || `<span>${c.esc(d.title)}</span>`}</div>
            ${siteFooter(c, d)}`;
    },
};

// —— Shop ——
KINDS.shop = {
    id: 'shop',
    cls: '.pw-sh-gallery .pw-sh-img .pw-sh-badge .pw-sh-info .pw-sh-name .pw-sh-rate .pw-stars .pw-sh-price .pw-sh-stock .pw-sh-btns .pw-sh-cart .pw-sh-buy .pw-sh-desc .pw-sh-specs .pw-sh-perks span .pw-sh-rev .pw-sh-rel-item',
    nav: ['Deals', 'Electronics', 'Hobby', 'Books', 'Fashion'],
    label: 'online shop',
    skins: ['Mall', 'Boutique', 'Auction'],
    shape: `{"store":"store name","product":{"name":"...","price":"¥3,980","was":"¥4,500 (optional)","rating":4.3,"reviews":128,"stock":"In stock","description":"...","image":"what it looks like","specs":[{"k":"Size","v":"..."}]},"reviews":[{"author":"...","stars":4,"text":"...","ago":"1 week ago","by":"story character if theirs"}],"related":[{"title":"...","url":"...","price":"..."}],"ad":"optional: one short in-world ad that would run here"}`,
    rules: 'A product page in this world\'s currency: 3-6 specs, 3-5 customer reviews (mixed), 4-6 related products.',
    comments: { label: 'Write a review…', list: (d) => (d.reviews = arr(d.reviews)), stars: true },
    render(d, c) {
        const p = d.product || {};
        const stars = (n) => `<span class="pw-stars" style="--s:${Math.max(0, Math.min(5, Number(n) || 0))}">★★★★★</span>`;
        return `
            ${siteBar(c, d, 'pw-shbar')}
            <div class="pw-sh-gallery">${c.thumb(p.name || d.title, '', 'pw-sh-img')}<span class="pw-sh-badge">SALE</span><div class="pw-sh-dots"><i class="pw-on"></i><i></i><i></i></div></div>
            <div class="pw-sh-info">
                <h1 class="pw-sh-name">${c.esc(p.name || d.title)}</h1>
                <div class="pw-sh-rate">${stars(p.rating)} <span class="pw-dim">${c.esc(p.rating ?? '')} · ${c.esc(compact(p.reviews))} reviews</span></div>
                <div class="pw-sh-price"><b>${c.esc(p.price || '')}</b>${p.was ? ` <s class="pw-dim">${c.esc(p.was)}</s>` : ''}</div>
                <div class="pw-sh-bid pw-dim">Current bid · <b>${c.esc(p.price || '')}</b> · 14 bids · 2d 4h left</div>
                <div class="pw-sh-stock">${c.esc(p.stock || 'In stock')}</div>
                <div class="pw-sh-btns"><span class="pw-sh-cart">Add to cart</span><span class="pw-sh-buy">Buy now</span></div>
                ${p.image ? `<p class="pw-sh-look pw-dim">${c.esc(p.image)}</p>` : ''}
                <p class="pw-sh-desc">${c.esc(p.description || '')}</p>
                ${arr(p.specs).length ? `<table class="pw-sh-specs">${arr(p.specs).map((r) => `<tr><th>${c.esc(r.k)}</th><td>${c.esc(r.v)}</td></tr>`).join('')}</table>` : ''}
            </div>
            ${adBox(c, d)}
            <div class="pw-sh-perks" aria-hidden="true"><span>Free delivery</span><span>Easy returns</span><span>Secure checkout</span></div>
            <h3 class="pw-sec">Customer reviews</h3>
            <div class="pw-sh-revs">${arr(d.reviews).map((r) => `<div class="pw-sh-rev${r.mine ? ' pw-mine' : ''}">
                <div class="pw-sh-rev-head">${c.avatar(r.author || 'Customer', r.by, 'pw-av pw-av-s')}<b>${c.esc(r.author)}</b></div>
                ${stars(r.stars)} <span class="pw-dim">${c.esc(r.ago || '')}</span>
                <p>${c.esc(r.text)}</p></div>`).join('')}</div>
            ${c.compose}
            ${arr(d.related).length ? `<h3 class="pw-sec">You may also like</h3><div class="pw-sh-rel">${arr(d.related).map((r) => c.link(r.url, r.title, `${c.thumb(r.title, '', 'pw-sh-rel-img')}<span>${c.esc(r.title)}</span><b>${c.esc(r.price || '')}</b>`, 'pw-sh-rel-item')).join('')}</div>` : ''}
            ${siteFooter(c, d)}`;
    },
};

// —— Blog ——
KINDS.blog = {
    id: 'blog',
    cls: '.pw-b-head .pw-b-name .pw-b-tag .pw-b-nav .pw-b-post .pw-b-date .pw-b-title .pw-b-author .pw-b-body p .pw-b-tags span .pw-b-side .pw-b-arch .pw-b-counter .pw-b-marq .pw-b-construct (the last three are hidden: display:block shows them)',
    nav: ['Home', 'About', 'Archive', 'Contact'],
    label: 'blog',
    skins: ['Diary', 'Minimal', 'Homepage'],
    shape: `{"blog":"blog name","author":"...","by":"story character if it's their blog","about":"one line about the author","title":"post title","date":"...","body":["paragraph","..."],"tags":["..."],"comments":[${COMMENT}],"archive":[{"title":"older post","url":"..."}],"ad":"optional: one short in-world ad that would run here"}`,
    rules: 'One blog post in the author\'s own voice (personal, specific), 3-6 paragraphs, 0-5 comments, 3-6 older posts in the archive.',
    comments: { label: 'Leave a comment…', list: (d) => (d.comments = arr(d.comments)) },
    render(d, c) {
        return `
            <div class="pw-b-stars" aria-hidden="true"></div>
            <header class="pw-b-head">
                <marquee class="pw-b-marq" scrollamount="2">★ Welcome to ${c.esc(d.blog || d.site?.name || 'my page')}! ★ Thanks for visiting ★</marquee>
                <div class="pw-b-name">${c.esc(d.blog || d.site?.name || '')}</div>
                ${d.site?.tagline ? `<div class="pw-b-tag">${c.esc(d.site.tagline)}</div>` : ''}
                ${c.nav.length ? `<nav class="pw-nav pw-b-nav">${c.nav.map((n, i) => c.link(`/${slug(n)}`, n, c.esc(n), i ? 'pw-nav-a' : 'pw-nav-a pw-nav-on')).join('')}</nav>` : ''}
            </header>
            <article class="pw-b-post">
                <div class="pw-b-date">${c.esc(d.date || '')}</div>
                <h1 class="pw-b-title">${c.esc(d.title)}</h1>
                <div class="pw-b-author">${c.avatar(d.author || 'Author', d.by, 'pw-av pw-av-s')}<span>${c.esc(d.author || '')}</span></div>
                <div class="pw-b-body">${arr(d.body).map((p) => `<p>${c.esc(p)}</p>`).join('')}</div>
                ${arr(d.tags).length ? `<div class="pw-b-tags">${arr(d.tags).map((t) => `<span>#${c.esc(String(t).replace(/^#/, ''))}</span>`).join('')}</div>` : ''}
            </article>
            ${adBox(c, d)}
            <div class="pw-b-counter" aria-hidden="true">You are visitor <span>${String(1000 + ((String(d.title || '').length * 7331) % 89999)).padStart(6, '0')}</span></div>
            <div class="pw-b-construct" aria-hidden="true">UNDER CONSTRUCTION</div>
            <h3 class="pw-sec">Comments <span class="pw-dim">${arr(d.comments).length}</span></h3>
            <div class="pw-cmts">${commentsHtml(c, d.comments)}</div>
            ${c.compose}
            <aside class="pw-b-side">
                <h4>About</h4><p>${c.esc(d.about || '')}</p>
                ${arr(d.archive).length ? `<h4>Archive</h4>${arr(d.archive).map((r) => c.link(r.url, r.title, c.esc(r.title), 'pw-b-arch')).join('')}` : ''}
            </aside>
            ${siteFooter(c, d)}`;
    },
};

// —— Anything else ——
KINDS.other = {
    id: 'other',
    cls: '.pw-o-hero .pw-o-hero-img .pw-o-hero h1 .pw-o-secs section .pw-o-secs h2 .pw-o-links a',
    nav: ['Home', 'About', 'News', 'Contact'],
    label: 'website',
    skins: ['Corporate', 'Document', 'Terminal'],
    shape: '{"heading":"the big heading","intro":"...","sections":[{"heading":"...","text":"..."}],"links":[{"title":"...","url":"..."}],"ad":"optional: one short in-world ad that would run here"}',
    rules: 'Whatever this site is (a company, a lab, a game, a personal page, a government office…): a heading, an intro, 3-5 sections and 4-8 links to its other pages.',
    render(d, c) {
        return `
            ${siteBar(c, d, 'pw-obar')}
            <div class="pw-o-hero">${c.thumb(d.heading || d.title, '', 'pw-o-hero-img')}<h1>${c.esc(d.heading || d.title)}</h1>${d.intro ? `<p>${c.esc(d.intro)}</p>` : ''}</div>
            <div class="pw-o-secs">${arr(d.sections).map((s) => `<section><h2>${c.esc(s.heading)}</h2><p>${c.esc(s.text)}</p></section>`).join('')}</div>
            ${arr(d.links).length ? `<nav class="pw-o-links">${arr(d.links).map((r) => c.link(r.url, r.title, c.esc(r.title))).join('')}</nav>` : ''}
            ${adBox(c, d)}
            ${siteFooter(c, d)}`;
    },
};

/** A menu item's address on this site. @param {string} name */
function slug(name) {
    return String(name || '').toLowerCase().replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'home';
}

/** One or two letters for the site's logo. @param {string} name */
function initials(name) {
    const words = String(name || '?').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
    const caps = String(name || '').match(/\p{Lu}/gu) || [];
    if (caps.length >= 2 && caps.length <= 3 && String(name).length > 4) {
        return caps.slice(0, 2).join('');
    }
    return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 1)).toUpperCase();
}

/**
 * The site's own header: logo, name, tagline, search and log-in, and its menu.
 * @param {RenderCtx} c @param {any} d @param {string} cls
 */
function siteBar(c, d, cls) {
    const name = d.site?.name || c.domain;
    const menu = c.nav.length ? `<nav class="pw-nav">${c.nav.map((n, i) => c.link(`/${slug(n)}`, n, c.esc(n), i ? 'pw-nav-a' : 'pw-nav-a pw-nav-on')).join('')}</nav>` : '';
    return `<header class="pw-site ${cls}">
        <div class="pw-site-row">
            <span class="pw-site-logo pw-mark" aria-hidden="true">${c.esc(initials(name))}</span>
            <span class="pw-site-txt"><span class="pw-site-name">${c.esc(name)}</span>${d.site?.tagline ? `<span class="pw-site-tag">${c.esc(d.site.tagline)}</span>` : ''}</span>
            <span class="pw-site-acts" aria-hidden="true"><i class="pw-i-search"></i><span class="pw-signin">Log in</span><span class="pw-site-menu">☰</span></span>
        </div>
        ${menu}
    </header>`;
}

/** An in-world ad, when the page has one. @param {RenderCtx} c @param {any} d */
function adBox(c, d) {
    const text = typeof d.ad === 'string' ? d.ad.trim() : '';
    if (!text || /^optional/i.test(text)) {
        return '';
    }
    return `<aside class="pw-ad">${c.thumb(text, '', 'pw-ad-img')}<span class="pw-ad-txt"><small class="pw-ad-tag">Sponsored</small>${c.esc(text)}</span></aside>`;
}

/** The site's footer: its logo, a row of links, the copyright. @param {RenderCtx} c @param {any} d */
function siteFooter(c, d) {
    const name = d.site?.name || c.domain;
    const links = ['About', 'Help', 'Press', 'Careers', 'Terms', 'Privacy'];
    return `<footer class="pw-foot">
        <div class="pw-foot-brand"><span class="pw-mark pw-mark-s" aria-hidden="true">${c.esc(initials(name))}</span><b>${c.esc(name)}</b></div>
        <div class="pw-foot-links">${links.map((l) => c.link(`/${slug(l)}`, `${name} — ${l}`, c.esc(l))).join('')}</div>
        <div class="pw-foot-social" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <small>© ${c.esc(c.year)} ${c.esc(name)}. All rights reserved.</small>
    </footer>`;
}

export const KIND_IDS = ['video', 'social', 'forum', 'news', 'wiki', 'shop', 'blog', 'other'];

/**
 * What kind of site an address looks like, before asking anyone ('' = can't tell).
 * @param {string} url normalized
 */
export function guessKind(url) {
    const u = String(url || '').toLowerCase();
    const tests = [
        ['video', /tube|video|watch\?|\/watch|nico|vimeo|stream|\/v\/|clip/],
        ['social', /social|chirp|tweet|twitter|facebook|book\b|insta|\/status\/|\/u\/|\/@|mixi|profile/],
        ['forum', /forum|board|thread|reddit|\/r\/|bbs|chan\b|answers|q&a|\/t\//],
        ['news', /news|times|post\.|herald|daily|journal|shimbun|press|\/article/],
        ['wiki', /wiki|pedia/],
        ['shop', /shop|store|market|mart|buy|amazon|auction|rakuten|item|product/],
        ['blog', /blog|diary|journal\.|ameba|\/post\/|livejournal|tumblr/],
    ];
    for (const [kind, re] of tests) {
        if (re.test(u)) {
            return kind;
        }
    }
    return '';
}
