# Phone Trigger

SillyTavern extension that recreates the Steins;Gate **Phone Trigger** loop: open a handset UI, customize wallpaper and sounds, exchange dialogue-focused e-mail with characters.

## Features

- **System menu** — every setting in a Steins;Gate-style full-screen menu (Extensions drawer → **Open Phone Trigger menu**, the wand menu, `/phonemenu`, or phone Settings → Full menu)
- **Designed phones** — 24 fashion styles (Jirai-kei, Scene, Gyaru, Gothic Lolita, Decora…) or an AI design to suit you or any character: four bodies, prints, finishes, key styles, rhinestones, charms and draggable stickers on the cover, front and keypad; phones open shut so you see the cover, and swipe up to flip them open
- **Other people's phones** — grab a character's phone (or anyone's, like FB) to read, edit or delete their mail, check their call log, or send mail and make calls as them; characters can show you their phone with a `<phone>` tag
- **Phone UI** — draggable MAIL chip, Extensions wand menu, `/phone`
- **Handset chassis** — Okabe Rintarou's SG001 (truss crown, grey screen panel, gunmetal barrel hinge, wedge-key cluster, kana-printed keypad) with working multi-tap keypad (T9-style Latin), or a **smartphone** — plain, or his red Steins;Gate 0 one (angular corner caps, speaker grilles, round home button, strap knob, the "Xp" status bar with notification icons, glossy app icons you can replace with your own, and a blue blueprint wallpaper; turned over it shows his phone's back — the black V with the camera, two black diamonds and the rising wedge between red corner caps) — or **Maho's WOKIA** smartphone from Steins;Gate 0 (the silver body flaring out to the bottom of the glass and narrowing into two feet, navy below with mint neon stripes and the neon U between the feet, the WOKIA mark under the glass and the navy home key in its recessed tray, with her daisy wallpaper; its back, which the game never shows, is our own). On a smartphone, **Menu** opens a scrolling app drawer; the dock's **Home** and **Back** do what they show
- **Mobile** — `<dialog showModal()>` top layer + scale-to-fit (S25 Ultra–safe)
- **PC side dock** — optional: on a computer the phone stands large on the right, like in the VN, with no dimming; the chat stays usable (Phones → Phone on the right side)
- **Mail** — inbox / outbox / read / compose; optional tap-to-reply phrases; trash on open mail
- **Calls** — dial a character and talk in the phone UI (not the main chat); optional call initiative (incoming rings); generation via unique prompt, main chat presets, or both. On a call: ◀ ▶ swipe their latest line, ■ Stop cuts a reply off, tap a line for ✕ delete; the faint signal bars in the call header (or holding their name) open a guide box — *Say it now* has them speak your way, *Rewrite their last line* redoes it
- **Character initiative** — optional VN-style unsolicited mail with interval, chance, idle, caps, quiet hours, and contact rules (off by default)
- **Time travel switch** — Menu → System → *Time travel* (or phone Settings → Time travel) hides D-Mail, the Time Leap Machine, the divergence meter, the worldline map and characters reaching into the past, for a plain phone; D-Mail and Time Leap can also be switched off one at a time
- **D-Mail** — permanent contact **PhoneWave (name subject to change)** (can be switched off); Spectacle (FX only) / Worldline / Propose / Apply; clearable worldline facts
- **Time Leap Machine** — call **PhoneWave** to open TLM.EXE; you or a character leaps back to a chosen message (48 h per leap; further back chains several leaps, each counted), the chat branches there, and only the leaper remembers the abandoned future; **Original** or **Progressive** cutscene; before it, the **discharge phenomenon** (lightning building over the chat into a flash and black), on by default for your leaps and characters' separately
- **Divergence meter** — per-chat divergence picked by the AI for each D-Mail; choose the **Original** cutscene (default) or a **Progressive** nixie-tube remake that lands on the new value (asked once on first boot); meter on the phone home screen The D-Mail ends in a **worldline vertigo**: the picture swims, sways and splits into double vision as reality shifts.
- **Reduce flashing** — photosensitivity option, asked on first boot (Menu → System): softer lightning, cutscene flashes and vertigo, dimmer clips; also follows your system's reduced-motion setting
- **Strong Apply** — optional lorebook (pick which book) + optional smooth character-card rewrite (confirm screens; no chat paste, no worldline block dump)
- **Card history** — before a D-Mail or D-RINE rewrites a card, a copy of the whole card is kept (Menu → D-Mail → Card history): roll back to any of them whenever you want, or make one a proper new character in your list
- **Call memory** — persist finished calls; optional inject; summarize on hang-up (or per-call Σ) for token-friendly recollection
- **Do not reply** — compose toggle skips the AI reply so mail threads do not loop
- **Notifications** — Steins;Gate-styled mail alerts + chip unread badge
- **Send animation** — compose shows an e-mail-client send sequence
- **Wallpaper & sounds** — presets (the default **SG-001** is a vector remake of Okabe's blueprint wallpaper; **Maho's daisy** rebuilds hers from measurements — a fitted colour field, the crossing light bands and the scanlines) or custom URLs
- **Standby screen & main menu** — a clean standby screen (clock, date, meter, notifications) and a 3×3 pixel-icon menu on OK / MENU
- **Character → user** — characters can mail you straight from the chat whenever it fits (`<email subject="…">…</email>` tags or the `send_email` tool); on by default (Context → *Characters can e-mail you from the chat*)
- **User → character** — compose in-phone or `/mailsend`
- **Independent replies** — mail generation uses raw/OpenRouter (not the active chat turn), with a configurable delay and editable prompt template; or turn on Menu → Mail → **Write mail like a regular chat message** to send character mail through SillyTavern's normal pipeline (preset, lorebooks, author's note, full card and chat history; Main LLM backend), with the mail prompt as a "pause the roleplay, write only an e-mail" instruction. Mail prompts include the character card and its example dialogue so mail keeps the character's voice. With OpenRouter, paste any model id or openrouter.ai model link
- **Active-chat To:** — PhoneWave plus group members (or the solo chat character) appear in compose
- **Context toggles** — optional chat→mail summary; optional mail→chat memory with a phone **Memory** picker per character; optional worldline inject after D-Mail
- **Guided receive** — faint signal bars on Inbox open a From / Guide panel to force inbound mail
- **Story clock** — the chat keeps its own date and time (chat messages show their story time beside the real timestamp); manual, real-time or per-message flow; Pass time and Sleep; **Re-date history…** (under the story log) moves an older chat's real-time dates onto the story calendar, all at once or one event at a time
- **Phone Trigger keywords** — character mail underlines a few words; tap one and your reply is written about it
- **Photo mail** — attach photos to mail; characters can send described photos (developed by `/sd` when installed)
- **Undoing D-Mails** — a D-Mail that contradicts an earlier one cancels it and the meter goes back
- **Worldline map** — every D-Mail, undo and leap on an oscilloscope-style chart of attractor fields (**1.048596**, the Steins;Gate worldline, gets its own gold band between β and α — and there no convergence point binds); **⚡ Shift** moves the worldline from the map itself: write what changes and it goes through like a D-Mail (cards and lorebooks edited per your D-Mail settings, then the meter), or leave it empty and the meter just plays and the worldline moves — either way you can name the reading or let the meter pick, and say whether a D-Mail caused it (the default) or something else (named, or left unknown — then it isn't counted or described as a D-Mail); **Add by hand** (in its log) adds a D-Mail fact without moving the meter; a worldline shift without a fact, either *now* (the meter moves) or *earlier*, slotted in after any point on the timeline while the meter stays put; or the chat's starting point. Hand-added entries can be removed with ×
- **Convergence & milestones** — outcomes the worldline keeps reaching; field crossings and a target reading
- **Reading Steiner for characters** — each character can keep a trace of abandoned worldlines: **Déjà vu**, **Flashes** or **Full**; every D-Mail, undone D-Mail or shift leaves one for whoever had it at that moment (not time leaps: only the leaper remembers those), and only the speaker's goes into the prompt
- **SERN / ECHELON** (optional, off by default) — D-Mails can be intercepted and kept in SERN's database; SERN's attention grows with what it holds (told to the AI as narrator knowledge); the **SERN DB** app lets a hacker delete records, which can shift the worldline; the first D-Mail is always caught and lands in the alpha field; hold enough and SERN's **Rounders** raid the lab (character cards can be marked commander, leader or mercenary)
- **Omega attractor field** — too many drastic D-Mails in effect and the next one throws the worldline below zero (the meter shows it without its first digit), with a drastic change the AI comes up with (or, if you choose, the sender's life undone at the root, leaving them another)
- **Manner mode & battery** (optional, each off by default) — the phone vibrates instead of ringing; the battery drains with story time and calls, and at 0% the phone is dead until you plug it in
- **RINE** — a chat messenger app laid out like the one in Steins;Gate 0 (silver header with the members' pictures, names over white bubbles, little reader pictures under each message, round stamp and send buttons, a **wallpaper per conversation**): one-on-one and group chats with the people in your address book in short bubbles (typing dots, read pictures, stamps — built-in or your own PNGs); characters text you on their own and from the main chat, the story remembers it, and D-RINE sends D-Mails from it. **Hold a contact** (or right-click it) to pick their profile picture: their character card picture (the default, moved and zoomed inside the frame), the first letter of their name, or a picture you upload and crop; hold your own picture in a chat to set yours (your persona's picture by default). **Force a RINE** with the faint signal bars in RINE's top bar (or hold its title): pick who writes and what about — on the chats list it arrives in your latest chat with them, inside a chat (groups too) it arrives there; or `/forcerine Name guidance`. **Write RINE like a regular chat message** (Menu → RINE) sends RINE through SillyTavern's normal pipeline — preset, lorebooks, author's note, full card and chat history — on its own switch, separate from mail's
- **@channel** — an anonymous textboard app where characters post too
- **Address book** — per chat: pick who starts in your phone, save them under your own names (the story keeps real names), add the rest later from their mail or call; each contact can have its own ringtone and mail tone
- **Data folder** — every photo sent or received by mail; keep copies that survive deletion and worldline shifts, or make one the chat's wallpaper
- **Amadeus** — an AI made from a backup of someone's memories (Extensions → Amadeus; works with or without time travel). Pick a character card and where the backup ends (a message in the chat, or a point in their life like "last summer"); the copy remembers only up to there, knows it's a copy, knows today's story date, how old its backup is and how long since you last opened it, and learns only what you tell it — it calls you out when you contradict yourself. It's a video call: it sees what's going on around you (with *Calls use the chat preset*, on by default, its lines are written like regular messages with the whole chat; off, it only gets the latest moments). Its face follows the expression it picks (Character Expressions sprites; with none, a neuro-visualizer — a brain mapped as a network with signals running through it and brain waves below, coloured and paced by the expression — or the card's picture, if you switch that on), on the game's call screens: *Call from …* with CONNECT, the call over the lab's data screen, *Disconnected.* After each talk it settles on something it's thinking about and one thing it wants to ask: that's what you walk in on, and it may ring you about it (copies call more often than people, with hourly/daily caps, and know when you ignored them). Backups can be added and restored; the old talks stay in its file.
  - **The app** is the Amadeus system, after its login screen: black screen, grid, binary readouts, gold serif lettering. Opening it plays the system's boot sequence (not if you closed it moments ago). On the smartphone its orange tile takes D-Mail's place on the home screen.
  - **Roles (per chat):** once it's set up you choose who you are to it — *System administrator* (copies, backups, restores, editing a copy's memories by hand and marking whether it holds the thesis, conversation logs, who has access; behind a user ID and password you set up the first time, with *Remember me*, and the game's boot sequence after logging in — flair, not security), *User* (you can only talk with the copies) or *Unrelated* (no app), plus your position if you like (tester, developer…), which the copies and characters with access are told. Characters can be made administrators or users too; administrator characters read the logs and can grant or revoke your access in the story.
  - **Steering it:** on a call, ■ Stop cuts its reply off, ◀ ▶ under its latest line flip between versions (past the last, ↻ writes a new one), and tapping a line shows ✕ to delete it. The hidden spot in the call screen's top-right corner (or holding the screen) opens a guide box: *Say it now* has it speak its next line your way, *Rewrite its last line* redoes it. On the app's pages the hidden spot at the right of the title bar (or holding the title) makes a copy call you, with an optional guide for why. On the Access page, administrators and users among the characters get a position you write yourself (lead researcher, tester…), which their prompt carries. A time leap to before a talk removes it, with what the copy learned and thought from it (always: the copy lives on its server, not your phone). Administrators can edit or delete what a copy learned, teach it something, and edit or clear what's on its mind and what it wants to ask. Character pickers (whose memories, card access) list this chat's characters first; *Show the other cards* lists the rest.
  - **Your phone:** ⧉ leaves the call screen without hanging up (a picture-in-picture tile stays over the phone), *Share screen* lets it see what you open and comment, and with peeking on it may look through your mail and RINE by itself — 🔒 locks it out.
  - **Speaker:** 🔊 puts the phone down; a strip over the chat shows its lines, it hears the scene and may chime in, and the characters hear it. That's how others find out about a copy: whoever is there when it's on speaker knows about it from then on (with the Presence extension, exactly who was present; without it, whoever speaks, and in a one-on-one chat its character). Each new person who hears it is word getting around, which the factions notice.
  - **Time travel:** a leap drops what a copy got after the arrival point (unless *Keep future phone*); a D-Mail rewrites its memories at its next talk and undoing it brings them back — or, with *Memories survive worldline shifts*, it's the one who remembers the old world.
  - **Story (off by default):** DURPA, STRATFOC and the US and Russian governments want it — more with use, more when people know, most when a copy holds time machine research. At the end one takes it over: the app locks and the copies' calls become theirs, tracing you, and (over the thesis) answering or ignoring them can shift the worldline — for better or worse, depending on the situation. **Taking it back:** why they took it decides the way out — over the thesis, deleting the memory data of the copies that hold it; when they want the AI itself, deleting the entire program (a system administrator's job, and it's gone for good unless you leap back); or something else the AI fits to the story (a button inside their systems, or only in the story). You get in by hacking them: *Break in* on the locked app is a puzzle (crack their four-digit key — run out of tries and they trace you), or a character in the story hacks them. Taking it back can shift the worldline too. **Your own factions:** besides the canon four (each can be switched off), write factions yourself — a name, what it's for, how it operates, a colour for the lock screen — and they want Amadeus and can take it over like the others. Character cards can belong to any faction as Commander, Leader, Agent or a role you write: members in the chat secretly work for it once it's interested, the rest can be brought in once it's investigating. *Amadeus leads to tragedy* sets a convergence point the world heads for because the copy exists.
- **Machine completed** — optional per-chat date (none by default): nobody can time leap to before the Time Leap Machine existed
- **Multiplayer** — with [ST-Multiplayer](https://github.com/LithiumWaves/ST-Muliplayer) 1.6.0+, the other players are in your address book: mail, RINE and call them (live typed calls, no AI). Anyone can send a D-Mail or time leap; the host runs it and everyone's chat follows. You choose what someone else's D-Mail looks like on your screen (the cutscene, or just the vertigo) and someone else's leap (nothing but the rewound chat, or the cutscene). See [Multiplayer](#multiplayer)
- **Fake call**, **TIPS** glossary, **lab members**, and optional consequences for ignored mail and calls

## Multiplayer

Works with [ST-Multiplayer](https://github.com/LithiumWaves/ST-Muliplayer) **1.6.0 or newer** (it adds the extension channel Phone Trigger uses). Every player needs Phone Trigger installed.

- **Contacts** — while you're in a room, every other player appears in your address book, compose *To:* and call list under their persona name. You can save them under your own name like any contact.
- **Mail** — goes straight to that player's inbox (with photos). No AI reply: they write back themselves.
- **RINE** — other players are in RINE's Friends list: text them one-on-one (read receipts and typing dots both ways; start as many separate chats with the same player as you like, and they stay separate on both phones), or put them in a group with characters. A group with players in it is shared; whoever made it owns it, and only the owner's phone writes the characters' replies (then everyone gets them), so characters never answer twice. Only the owner can rename it or change its members. Your own stamps reach the others as pictures.
- **Calls** — their phone rings with your ringtone settings; once they answer, both of you type lines into the call screen. Busy, declined, missed and hang-up all work both ways.
- **D-Mail** — any player can send one. The host's Phone Trigger works out the worldline change with the host's model and keeps the record (a player's D-Mail is made true at once, no Propose screen); everybody's meter follows.
  - The sender always gets the full cutscene.
  - Everyone else: **Menu → D-Mail → When another player sends a D-Mail** — *Play the cutscene* (default) or *Vertigo only* (the page swims and washes out, no clip). Reduce flashing applies.
- **Time Leap** — any player can leap. The host compresses the memories, branches the chat at the same message and the room follows into the branch. Only the leaper remembers: on the host the memories are filed under that player's name.
  - The leaper gets the discharge and cutscene as usual.
  - Everyone else: **Menu → Time Leap → When another player time leaps** — *Nothing, just the rewound chat* (default) or *Play the cutscene*.
- **Worldline map** — a player's map shows the host's worldline: every D-Mail, undo, leap and hand-added entry, the meter reading and convergence points. It's read only (the host makes the changes) and an open map follows them as they happen.
- D-Mails and leaps only go through the host while you're in the room's shared chat; in a chat of your own they stay local as before.

## Install

1. Extensions → Install extension → `https://github.com/LithiumWaves/Phone-Trigger`
2. Enable **Phone Trigger**
3. Folder should be `scripts/extensions/third-party/Phone-Trigger` (legacy `Penumbra-Phantasm` still works for assets/settings fallback)
4. Divergence clip: `lib/vid/divmeter.mp4` (the Original cutscene; also the Progressive cutscene's soundtrack)
5. Time leap clip: `lib/vid/timeleap.mp4` (same roles for the time leap)

## Commands

| Command | Action |
|--------|--------|
| `/phone` | Toggle phone |
| `/mail` | Open inbox |
| `/mailsend subject="Hi" Hello` | Send mail (`reply=off` to skip AI reply) |
| `/timeleap` (`/tlm`) | Open the Time Leap Machine |
| `/grabphone <name>` (`/snoop`) | Take someone's phone and look through it |
| `/chardmail <name> [guidance]` | Make a character send a D-Mail now |
| `/charleap <name> [guidance]` | Make a character time leap now |
| `/worldcheck [name]` | Ask now whether a character would send a D-Mail or time leap |
| `/music` (`/radio`) | Open Lab Radio, the music player (needs Dynamic Audio) |
| `/phonemenu` (`/ptmenu`) | Open the settings menu |
| `/storytime` (`/clock`) | Story clock: `pass 2h`, `sleep`, `set 2010-08-13 19:56`, `stamp` (date older messages), `history` (re-date) (no argument reports it) |
| `/worldlines` (`/wlmap`) | Open the worldline map |
| `/board [name]` (`/atchannel`) | Open @channel (optionally a board, e.g. `/board occult`) |
| `/fakecall [who]` | Take a fake call |
| `/tips` | Open the TIPS glossary |
| `/cardundo [name]` | Roll a character card back to before Phone Trigger's last rewrite |
| `/forcerine <name> [guidance]` (`/rineforce`) | Make a character RINE you now |
| `/labmem [name number title]` | List lab members, or set one (`/labmem Kurisu 4 Assistant`) |
| `/steiner [name level]` | List characters' Reading Steiner, or set one (`/steiner Kurisu flashes`: none, deja vu, flashes, full) |
| `/rounder [name role]` (`/rounders`) | List the character cards marked as SERN's Rounders, or mark one (`/rounder Moeka leader`: commander, leader, mercenary, none) |
| `/raid [start\|end\|reset]` | Where SERN's raid stands; send the Rounders now, end the raid, or forget it |

## Character mail

**Tool:** `send_email` (`subject`, `body`, optional `replies`).

**Tag:**

```text
<email subject="Subject" replies="A|B|C">
Body
</email>
```

Mail replies are generated independently of the main chat character (To: contact card + editable prompt). A short delay (default 3–8s) runs before the reply arrives. Optional chat→mail summary keeps replies story-aware; optional mail→chat injection can be limited to the speaking character so group members do not share private mail.

Mail to **PhoneWave (name subject to change)** is a D-Mail: no character reply. **Spectacle** plays the divergence meter cutscene (video + audio) in the browser top layer and does not create worldline facts. **Propose** opens an edit gate before writers run. **Worldline (soft)** injects facts into the LLM prompt only; **Apply (hard)** optionally confirms a lorebook write and/or a smooth character-card rewrite. Soft and hard can both be on; Propose delays writers until you confirm. Compose shows sender/participants, selectable past context, **36-character ASCII** limit (on by default), **redirect phone** (own inbox, a character's mail memory, or **someone else — no inbox**: name who receives it, e.g. an NPC with no card; nothing lands on any phone here, only the worldline changes), and optional **arrival datetime**. Deliveries are always **three split parts** (e.g. 36 → 12+12+12). Character-routed D-Mails land in that character’s Mail memory and stay unchecked by default. They stay out of the Outbox unless **Show in outbox** is enabled.

### Divergence meter

Each chat has a divergence reading (starts at `1.130426`). When a D-Mail produces a worldline fact, the AI picks the new value — small personal changes move only the last digits, drastic ones cross attractor fields (`0.x` ↔ `1.x`). Two cutscenes are available, chosen on first boot in a side-by-side comparison (re-open it from **Compare cutscenes** in the extension drawer or the phone's D-Mail settings):

- **Original** (default) — the `divmeter.mp4` clip as-is. Its numbers are fixed (`1.130426 → 0.571024`), but the chat's divergence still updates and shows on the home screen.
- **Progressive** — rendered live, shot for shot like the clip: out of the dark on a blurred close-up of the tubes, the row flares, every tube rolls and they lock left → right onto the new value, while handwritten field equations fly at the camera through a tunnel of red ribbons and binary; then the row sinks back into the dark. Timed to the clip's soundtrack.

Spectacle alone rolls back to the same reading. With **Propose**, the value is editable on the review screen and only committed on Continue. The phone's home screen shows the current reading; D-Mail settings can set it by hand or hide it.

### Phones

**Menu → Phones** lists your phone and every character in the chat.

- **Styles** — 25 looks from 2010 fashion and subcultures: Jirai-kei, Yami-kawaii, Scene (MySpace-era neon green and hot pink, RAWR dinos), J-Scene, Emo, Gyaru, Hime-gyaru, Decoden, Sweet Lolita, Gothic Lolita, Visual-kei, Decora, Fairy-kei, Mori-kei, Punk, Cyber-goth, Otaku, Y2K chrome, Kawaii mascot, Sporty, Rugged, Business, Lab, Retro cream, Plain. Click one to roll a phone in that style; **🎲 Shuffle** rolls another.
- **Design with AI** (optionally add a hint) — the dropdown chooses how: **AI picks a style** (it may also answer "custom" and design freely), **Freeform** (no styles at all; it invents everything), or a specific style. Menu → Phones → *AI design starts on* sets the default.
- **This chat or every chat** — a design you make in a chat is that chat's own (the card says *This chat only*). **🌐 Use in every chat** makes it the default every chat starts with, for your phone or that character's; **Use default** drops this chat's look again. Designs made before this update are already the default everywhere.
- **⇪ Share code / ⇩ Import code** — copy a design as a short text code (`PT1.…`) and paste it into anyone's phone card to wear it. The code holds only the look, no names, chat or settings; imports are checked field by field against the known options and colours, text is stripped of markup, and oversized or tampered codes are refused.
- **★ Save design** keeps the current look in that phone's **Wardrobe**; every reroll, AI design or reset also keeps the previous look under **Recent** (last 10). Click any thumbnail to wear it again; × deletes, double-click a saved name to rename.
- **Smartphones** — in **Edit → Look**, *Body → touch* gives a plain touchscreen smartphone and *Frame → SG-001* puts it in the angular bumper frame of Okabe's phone from Steins;Gate 0 (your own colours stay), just as *Body → flip* with *Crown → SG-001* adds the truss to a flip phone. The **Okabe's Flip / Smartphone** switch on each phone's card jumps straight to either of his phones in full — the SG001, or the SG0 smartphone with his frame, brick-red colours and the blue blueprint wallpaper (Wallpaper → *SG0 smartphone*, also usable on any phone) — and back. *Frame → WOKIA* turns a touchscreen into Maho Hiyajo's WOKIA, with her colours and daisy wallpaper (Wallpaper → *Maho's daisy*); recolour it afterwards if you like (Shell = the silver, *Lower body* = the navy, Screen → *Highlight* = the neon). Each switch is saved like any other look, so the previous one is under **Recent**.
- **Smartphone home screen** — a row of glossy app icons over the wallpaper (Phone, RINE, D-Mail, Settings) and a dock with Home · Mail · Menu; the status bar shows icons for new mail, new RINE and missed calls. **Hold an icon** (or phone Settings → *Home screen icons*) to choose which app each of the four spots opens, rename it, or **upload your own icon** (any picture, up to 2 MB; it's used in the app drawer too). *Default home screen* puts the original four back.
- **Edit → Look** — body (flip, candybar, slider, touchscreen), colours, shell print (zebra, leopard, tartan, lace, hearts, hazard, galaxy… 27 in all, on the shell, the cover or both), finish (gloss, matte, metallic, pearl, glitter, holo, candy, rubber, chrome, velvet), key style (candy, metal, rainbow, pearl, neon, gem), rhinestones, pearl trim, studs, cover print, outer display (or none), screen colours/font/style, the home-screen divergence meter (on for your phone, off for other people's by default), wallpaper and up to three charms.
- **Edit → Stickers** — drag stickers around the cover (or back), the front and the keypad; use the corner handle, a pinch or the mouse wheel to resize and turn them; tap × or double-click to remove; add from a sheet of ~50 (the style's own first), recolour, or re-scatter a side in style.

Opening the phone yourself shows it **shut first**: the decorated cover with its outer display (clock, unread mail, who is calling). Tap it, press any key, or swipe up — the lid follows your finger. Tap the phone's top edge (or long-press home on a touchscreen) to fold it shut again. Candybar, slider and touchscreen phones show their back and turn over instead. Turn this off with System → **Open shut first**.

Your designed phone replaces the SG001 everywhere — mail, calls, D-Mail and Time Leap all work on it. Wallpaper → **This phone's** uses the design's own wallpaper. Everything the model writes is validated, so a bad answer can't break the handset.

### Other people's phones

**Grab a phone** on your home screen (or `/grabphone Moeka`) takes a character's phone — or anyone named in the story, such as `FB`. It opens in its owner's own handset. The first time in each chat it fills with mail threads and a call log written for that person from their card and the story; your own mail with them shows up from their side. **Check for new mail** adds more.

On their phone you can read everything and **send mail as them**. Mail to you lands in your inbox as from them; mail to anyone else goes in their Sent, and that person's reply arrives in their inbox.

**Calls** (or the green key) opens their dialer and call log. Calling from it **pretends to be them**: their number shows, so whoever picks up thinks it is the owner unless you give yourself away. Pick someone they know, tap a call-log entry to ring back, or choose *Someone else…* for anyone in the story. The call goes in their call log, and (with *Tell the chat what you saw* on) the chat learns you made it; it stays out of your own call memory.

Open any of their mails to **Edit** or **Delete** it. Your own mail with them changes only on their phone; your copy stays. With **Tell the chat what you saw** on, each edit or delete asks whether to tell the chat (it goes in the note of what you did on their phone) or keep it a hidden action; with it off, it is always hidden. The red key hands the phone back.

### Characters reaching into the past

Characters can send D-Mails and time leap too:

- **From their phone.** Grab it and mail **PhoneWave** for a D-Mail, or call **PhoneWave** from their Calls screen for the Time Leap Machine, just like on yours. Their Time Leap Machine only lets them leap.
- **When you make them.** Settings → Time Leap → *Make them do it*, or `/chardmail Kurisu stop Mayuri taking the train` / `/charleap Kurisu`. Guidance is optional.
- **On their own** (off by default). Every few character messages, a short check asks whether someone in the chat — usually whoever just spoke, sometimes someone who isn't — has a real reason: they know the technology exists, and something urgent needs preventing or undoing. The answer is almost always no.
- **Who knows about time leaping** (per chat). Settings → Time Leap: tick the characters who know. Each reply, they get a two-line note on how to leap: ending the reply with `<timeleap back="N" why="…"/>` (N = how many messages ago to return to). When they do, the marker is removed and they leap (with the usual *Let them leap* prompt if that is on).
- **Check now.** *Check now* in the same panel (or `/worldcheck Kurisu`) runs that check immediately, skipping the cooldown. It is still their call, so usually nothing happens The latest messages are read in full, so an event at the end of a long message is not missed.

When a character's D-Mail shifts the worldline, only you notice (Reading Steiner); the sender doesn't remember sending it. The change is still saved and injected, and the note allows that a strong push can stir memories of other worldlines. A character's own leap first shows a prompt to let it happen or stop it (turn that off to let leaps just happen). Once they go, the discharge starts right away and its electricity crackles on while their memories are compressed; only then does it build into the flash and drop into the cutscene. Once the chat has branched, the arrival sound plays. The cutscenes for character D-Mails and leaps can each be turned off; without the cutscene, a short Reading Steiner note tells you the worldline shifted.

Characters can show you their phone. They are told (unless you turn it off) that they may write:

```text
<phone owner="Moeka"><mail from="FB" subject="M3">Retrieve it. Tonight.</mail></phone>
<phone owner="Moeka" show="latest"/>
```

The tag is removed from the message and the phone pops open on that mail. What you read or send on other people's phones is noted for the main chat ("Okabe read mail from FB on Moeka's phone…"); the owners only know if the story says so. Time leaps drop anything on those phones that has not happened yet.

### Time Leap Machine

Mail to PhoneWave is a D-Mail; **calling** PhoneWave (green ☎ → PhoneWave) boots **TLM.EXE**, the machine's configuration app:

- **CONFIG** — the leaper (you or any character in the chat), the message to arrive at, the story-time **NOW** and **DESTINATION** (with −1/3/12/24/48 h steps and a flip-clock readout), the ΔT gauge against the 48-hour limit, and the cutscene.
- **MEMORY** — **Compress memories** summarizes everything after the arrival message (chat, plus mail and calls from that future) into what the leaper remembers. Edit it, then **Execute time leap**.
- **LOG** — past leaps on this timeline (forget one or all) and machine toggles.

Executing plays the cutscene, then branches the chat at the arrival message (SillyTavern's `/branch-create`), so the abandoned future stays in its own chat file. The new branch keeps the worldline, divergence, D-Mails and earlier leaps; mail and calls from after the arrival point are dropped unless **Keep future phone** is on.

Memories are injected per leaper: yours are always in the prompt, marked as known only to you. A character's are only present while that character is speaking, so the rest of the cast (and you) don't know unless they tell you. Leaps stack, as Okabe's do. Contradicting an earlier D-Mail is done the canonical way: send another D-Mail.

Cutscenes (chosen on first boot, or **Compare cutscenes** under Extensions → Time Leap, or COMPARE in TLM.EXE):

- **Original** (default) — `timeleap.mp4` as-is; its clock always reads `8/13 19:56 → 16:56`.
- **Progressive** — rendered live: the flip clock counts back from your NOW to your DESTINATION (dates and weekdays roll over), with the HUD showing the leap's readout, timed to the clip's soundtrack.

### Character initiative

Optional VN-style unsolicited mail (Extensions drawer → **Character initiative**). Off by default. When enabled, the extension periodically rolls chance against idle / generation / phone-open / quiet-hours / unread / hourly-daily caps, then generates inbound mail with a dedicated prompt (or the Forced mail prompt). Use **Send initiative now** to test without waiting on chance.

### Calls

Calls live in the phone UI: green ☎ → pick a contact → talk in the call screen. The character always speaks first: they answer when you call, and when they call you they open with why (set an optional reason under Call initiative). To make someone ring you, tap the faint signal bars on the Call screen (or long-press its title), pick the caller and optionally guide why they call, then **Ring me**. Keep talking while they reply — lines said mid-reply get answered next — and they can hang up on you. A reply still generating when a call ends is dropped. Generation mode can be **unique call prompt**, **main chat completion presets** (`generateQuietPrompt`), or **both** (presets + full call template). Optional **Call initiative** rings you with mail-style throttling. Hang up with red ☎ or soft **End**.

Mail is stored in chat metadata. Wallpaper / sounds / reply prompt are extension settings.

### Standby screen and main menu

Opening the phone shows its standby screen: the wallpaper, a big clock with the date, a slim divergence meter, and small chips only when something is waiting (new mail, missed calls, a call in progress, a worldline shift — tap one to go there). Press **OK** (or the **MENU** soft key) for the main menu: a 3×3 grid of pixel icons for Mail, Call, Grab a phone, @channel, Clock, Worldline map, Time Leap, D-Mail and Settings, with a second page for the Address book and Data folder. The D-pad moves through it (on the SG-001 the big side wedges are left/right while the menu is open, and the red End key returns to standby), number keys 1–9 jump straight to an item on the page you're on, and Back from any item returns to the menu.

### Address book

Menu (page 2) → **Address book**. The first time the phone opens in a new chat (no mail or calls yet) it asks who is already in your phone, and under what name (Phones → *Ask who's in my phone when a chat starts*; off means everyone starts as a contact). Saved names show everywhere on the handset — inbox, read view, calls, the outer display, notifications — while prompts and the story keep everyone's real name. PhoneWave can be renamed too.

People who aren't in your phone can still mail and call you: they show as *not in contacts* with **＋ Add to contacts**. The Address book's **＋ Add** lists everyone in the chat you haven't added. Compose and the dialer only list your contacts (and whoever you're replying to).

Each contact can have its own **ringtone** and **mail tone** (presets or a URL, with Test buttons). These follow the character across chats; everyone else uses Settings → Sounds.

**Sounds** (phone Settings → Sounds) has three lists — **Notification** (mail), **Ringtone** and **RINE** — each with the built-in sounds and your own: give a sound a name and paste a link or upload an .mp3, and it joins that list. Tap a sound to hear it, tap again to stop. Each list ends with its **Test** row (**Test notification**, **Test ringtone**, **Test RINE tone**), which works the same way, and **Custom sound…**, which opens the add form for that list (tap it again to fold it away): press again to stop (closing the phone stops them too); so do the Test buttons in the Address book and ▶ next to the RINE tone in Menu → RINE.

**Sound effects** (`assets/sfx`): a chime when the "Mail sent" icon shows after you send mail, the ring in your ear while you call someone (it rings at least once before they pick up), a click when a call is picked up and another when it ends (not for a call you missed). Menu → System → *Phone sound effects* turns them off; they also follow *Sounds*.

### Data folder

Menu (page 2) → **Data folder**: a grid of every photo that came or went by mail. Open one for **Keep**, **Set as wallpaper** and Save. A kept copy stays even if the mail is deleted or a D-Mail erases it from this worldline. *Set as wallpaper* is for this chat only; Settings → Wallpaper shows it and can stop using it, and picking any other wallpaper replaces it.

### Machine completed

TLM.EXE → CONFIG → **MACHINE COMPLETED** (or Extensions → Time Leap): the story time the Time Leap Machine was finished in this chat. Nobody can leap to before it: TLM.EXE says so and won't execute, and a character's leap that far is refused. Empty (the default) means no limit. **NOW** sets it to the current story time, **NO LIMIT** clears it.

### Card history

When D-Mail Apply rewrites a character card, the text it replaced is kept (and the original is always kept) so you can undo it: Menu → D-Mail → **Card history** shows each change with a diff, **Undo this change** and **Restore original**. Undoing a D-Mail also offers to restore the card it changed. History lives only in this SillyTavern's extension settings — never inside the card file, so exporting or sharing a card doesn't carry it. `/cardundo [name]`.

### Story clock

Each chat keeps its own date and time (Menu → **Clock**, or tap the clock on the phone's home screen). Set the date and time directly; **Pass time** (+15 m, +1 h, +3 h or any amount) and **Sleep** (until the wake hour). Choose how it flows: **Manual**, **Real time** (X real minutes = 1 story hour, only while the chat is open) or **Messages** (X messages = 1 story hour). Phone clocks, mail dates and the menu follow it, time leaps move it back, and **Tell the AI** (Menu → Clock, or *The AI knows the time* in the phone's Clock app; on by default) sends the story date, hour and part of the day (morning, evening…) with every prompt — in the chat before each reply, and in mail, call and RINE prompts — so characters know what day and time it is (the real date and time until a story time is set). A **story log** records mail, calls, D-Mails, leaps and sleeps with their story time. The clock follows the chat: a message you send takes the story time of the message before it (unless you've passed time since), and the clock flows on from there in any mode. Click a message's story stamp to change it (optionally moving the later ones with it); changing the latest one moves the clock to it; messages without one show a faint **+ story time** on hover. Chats started before Phone Trigger can stamp all their older messages at once from **Re-date history…** (real gaps, capped at 12 h, or a fixed spacing) or `/storytime stamp`.

### Mail on the handset

As in the VN, character mail underlines a few **keywords** — tap one and your reply is written about it (drafted for you to edit, or sent right away). The inbox shows sealed/opened envelopes, replies, photos and D-Mail parts; new mail plays a short *Receiving…* bar; the read view has prev/next through the conversation, forward, and a **conversation view**.

On the SG-001 the mail screens use the VN's **Classic** look by default: white screens with a blue title bar, one-line inbox rows (`8/ 2  Sender`), red To/frm/sub tags, and the *Sending mail → Mail sent.* animation. Pick **Dark** (Mail settings → *Mail screen theme*, or the phone's Settings → *Mail theme*) for the navy LCD. Smartphones (generic and SG-001) have their own choice — also **Classic** by default, or navy **Dark** (Mail settings → *Mail screen theme (smartphones)*, or the phone's Settings → *Mail theme* while using one). Other custom phones keep their own screen colours.

**Inject context** (Phone Trigger menu → *Inject context*) decides what mail and calls know about each other. It has three feeds: **E-mails → calls**, **Past calls → mail replies** and **Past calls → new calls**. Each one is *Auto* (only items with the same person, newest first, with adjustable caps), *Manual* (exactly the mails or calls you tick in the menu's list, for everyone) or *Off*. Picks are saved per chat. Call templates can place the blocks with `{{mail_context}}` and `{{call_memory}}`; otherwise they're added at the end.

Can't find the menu? In SillyTavern's wand list, **Phone Trigger · Menu** has a red accent and **Phone Trigger · Time leap check** an amber one — it asks right now whether the speaking character would send a D-Mail or time leap (Menu → System can set both back to plain), and the MAIL chip has a small ⚙ that opens the menu (it can be turned off there too).

**Photos:** attach one from the compose screen (it's shrunk to fit the chat file; add a caption so they know what it shows). With *Characters can send photos* on, they sometimes attach one: SillyTavern's image generation (`/sd`) develops it when installed, otherwise its description shows.

**People notice** (optional, Mail settings): mail left unread and calls not returned for a few story hours become a note for the AI, and characters may mail you about it. **Closeness** (optional) moves with the words you tap, your replies and the tone of their mail.

### Undoing D-Mails

Send a D-Mail that contradicts an earlier one — from your phone or anyone's (grab FB's phone and tell the past to stop the search) — and that change is undone: it stops being true and the meter returns to its reading from before it. With **Propose**, the review screen lists what will be undone.

**Phone records follow the worldline** (optional): after a D-Mail, recent mail is rewritten to the new past. You still remember the old versions — ◇ on a mail shows them, and mail that never existed hides at the bottom of the inbox. Undoing the D-Mail puts it all back. (Time leaps already drop mail from after the arrival point.)

### Worldline map

D-Mail screen → **Worldline map**, Menu → D-Mail, or `/worldlines`. D-Mails and leaps from before 0.9 are included; their readings weren't recorded then, so they're estimated from the ones that were (marked *est.*). **Check for earlier D-Mails** (D-Mail settings, the phone's D-Mail screen, or `/worldlines check`) lists every D-Mail the chat kept — even ones whose fact an older version saved without its link — lets you show or hide each on the map, and **Estimate readings with AI** gives old D-Mails plausible jumps that end on today's reading. Divergence is split into attractor-field bands; your path is a glowing trace, D-Mails are lightning jumps, undone D-Mails leave ghost branches, time leaps curl back with the abandoned future trailing off, and convergence points lie across their field. The rail's **Convergence** section (collapsed by default) adds and edits points right there. Drag, scroll or pinch; arrow keys step through events; the side rail (a bottom sheet on phones) lists everything.

**⚡ Shift** (top right) shifts the worldline by hand. *What changes* (optional): written, it is sent like a D-Mail — the change is worked out, Propose / lorebook / card screens follow your D-Mail settings, the meter plays and the worldline moves (even with the tiers on Spectacle only); left empty, nothing in the story changes, the meter plays and the worldline moves. *Land on* (optional): a reading such as 0.571024 (the gold chip fills in 1.048596), or empty to let the meter pick one that fits the change. *Caused by*: **D-Mail** (the default) or **Something else**, with an optional *What caused it* (empty = unknown). A shift from something else isn't recorded as a D-Mail: the map labels it with its cause (*Worldline shift · a SERN experiment*, *· unknown cause*), it doesn't count toward D-Mails or appear under *Earlier D-Mails*, and the AI is told that change didn't come from a D-Mail and what (if anything) caused it.

### Convergence & milestones

**Convergence points** (D-Mail settings or the phone's D-Mail screen) are outcomes the worldline reaches however anyone tries to stop them — until the divergence crosses into another attractor field, or reaches the Steins;Gate worldline (1.048596), where nothing is fated. Each point has a **Knows** row: tap you or a chat character to mark who knows it's fated; by default nobody does, so the AI treats it as narrator knowledge and doesn't write anyone as having lived through it before. Optionally count how often each is reached (checked after each time leap). **Milestones** (optional): crossing a field makes the meter's first tube hesitate, and a target reading of your choice makes the home meter glow.

### Reading Steiner (characters)

You always remember the worldline from before a shift. Characters can too (Menu → Time Leap → *Reading Steiner*, the worldline map's **Reading Steiner** section, or `/steiner`), at one of four levels per chat:

- **None** (the default) — they live in the new worldline and remember nothing else.
- **Déjà vu** — now and then (25% of their replies by default) a passing sense that something should be different, never a clear memory.
- **Flashes** — fragments they can't place, surfacing when the scene echoes them.
- **Full** — they remember the worldline before the shift, as you do.

Every D-Mail, undone D-Mail and shift by hand leaves a trace for whoever had a Reading Steiner at that moment (time leaps don't: only the leaper remembers the future they left); the map lists who sensed each shift (◉). Only the speaking character's traces go into the prompt. Raising someone's level later doesn't give them older traces, lowering it dulls what they have, and déjà vu and flashes fade after a few more shifts (Full keeps four times as many). *Everyone else* sets a level for all characters without their own: **Déjà vu** for everyone means the whole cast keeps a faint trace.

### SERN / ECHELON

Off by default (Menu → **SERN**, its own category; the tab shows while D-Mail is on). D-Mails are ordinary text mail on the way, so ECHELON can catch them (100% by default) and SERN keeps what it catches. As the records SERN holds pile up (1, 3, 6), a narrator-only note tells the AI that SERN has **logged** anomalous mails, is **investigating**, then is **acting**. Characters only know if the story shows them; @channel threads that follow the story pick up rumors from *investigating* on. Shifts by hand from something other than a D-Mail aren't intercepted.

The **SERN DB** app (menu page 2, or the app drawer) is a terminal on SERN's records, with how far its attention has gone. Pick a **hacker** (you or anyone in the chat) and **Delete** a record — only if the lab can read SERN's legacy format (*legacy decoder (IBN 5100)*, per chat). With *Deleting a record can shift the worldline* on, the worldline map then opens **⚡ Shift** filled in (caused by *SERN record deleted*): send it or cancel. **undo** puts a deleted record back. An undone D-Mail was never sent, so its record goes too.

**The first D-Mail.** As in canon, with ECHELON on the first D-Mail that changes the worldline is always caught (whatever the intercept chance), and the worldline lands in the **alpha attractor field** (0.x; 0.571024 if the meter gives nothing usable). A reading typed by hand (⚡ Shift's *Land on*) is never overruled.

**D-Mails always land in alpha** (off by default, SERN tab). As in the original game: while the worldline is anywhere but alpha or Omega (beta, Steins;Gate…), a D-Mail that would stay in the field it's in lands in alpha instead. One that would reach a new attractor field altogether still goes there (so does a fall into Omega). Omega holds on: there's no pull out of it, so leaving takes an undo or a drastic D-Mail.

**D-RINEs are never intercepted.** RINE isn't mail, and slipping past ECHELON is the point: a D-RINE leaves no record in SERN's database, doesn't count as "the first D-Mail", and SERN's pull toward alpha doesn't apply to it.

**SERN's Rounders.** Once SERN holds enough records (*Records SERN must hold*, 8 by default) it sends the Rounders, its armed field unit, to capture whoever is building the time machine. The AI is told, as narrator knowledge, in three phases counted in character replies: **imminent** (signs only, for *Replies of warning*, 2 by default), **underway** (the raid hits now, for *Replies the raid lasts*, 4), then **over** (what came of it is what the story showed). Deleting records while it is still imminent calls it off; a time leap to before it was ordered undoes it (and if SERN still holds enough, it is ordered again from there). The SERN DB app shows it and can **DEPLOY** the Rounders now, **END RAID** or **reset** it; so can `/raid`.

**A raid can create a convergence point** (on by default). When a raid is over, the AI reads how the story told it and decides, strictly, whether it produced an outcome history would converge on: the time machine destroyed or seized, someone killed, someone taken for good (the way Mayuri's death shaped everything after it). Injuries, escapes, fights and near misses don't count, and most raids produce nothing. If one does, it becomes a **convergence point** in the current attractor field, dated to when it happened: leap back to before the raid and the outcome comes again, another way, until the worldline leaves that field (or reaches Steins;Gate, where no raid can make one).

Mark character cards as Rounders in Menu → SERN → *SERN's Rounders* (the chat's cast, plus *Another card…* for any card), or with `/rounder`. The mark belongs to the card, in every chat. A **Commander** gives the orders from afar (by phone or mail) and never gets involved, like FB; a **Leader** leads the squad on the ground and takes part in the violence, like Moeka; a **Mercenary** does the dirty work. A role without a card is written as unnamed story NPCs. Once SERN is *investigating*, the narrator is also told which characters in the chat are secretly Rounders, so they can act on SERN's behalf without anyone knowing.

Besides **Commander**, **Leader** and **Mercenary**, *Custom…* gives a card a role you write yourself: its name (Hacker, Infiltrator…) and what they do. The squad and the sleeper line in the prompt carry it.

### Omega attractor field

On by default (Menu → D-Mail → *Omega attractor field*). A D-Mail is **drastic** when it crosses an attractor field or moves the meter by 0.25 or more. Once enough drastic D-Mails are in effect (the 4th by default, counting the new one), the latest one doesn't land where the meter would have put it: it throws the worldline into the **Omega attractor field**, a negative reading (e.g. −0.275349) that the meter can only show with its first tube dark (` .275349`). The fall brings its own drastic change, written after the D-Mail's, and it goes through your Propose / lorebook / card screens like any change. By default the AI decides what it is: history turned, someone dead who was alive, a city changed past recognition, or the sender's life undone at the root. *What the fall changes* → *Always undo the sender's life* makes it always the last. An undone life still leaves the sender a life: someone who never forgot them, a bond that formed instead, work, a passion (one friend who remembers, and on this worldline he's her boyfriend and her tournament partner). While there, the AI is told the worldline is drastically, wrongly different. The map draws Omega as its own violet **Ω** band below alpha. Undoing one of those D-Mails, or a drastic D-Mail that escapes, gets you out; shifts by hand from other causes and readings typed by hand never fall.

### Manner mode and battery

Both off by default (Menu → System), and both can be switched on or off from the phone's own Settings too.

- **Manner mode** (phone Settings → *Manner mode*): mail tones, RINE tones and ringtones become a vibration (the phone and the MAIL chip shake; phones that can vibrate do), with an icon in the status bar.
- **Battery**: your phone's battery drains as story time passes (2% per story hour) and faster during calls (0.5% per minute). It shows in the status bar and blinks red at 15%; the AI is told when it's low. At 0% the phone is dead: it opens on an empty battery, incoming calls are missed, mail and RINE arrive unseen, `/mailsend` refuses, and the AI is told your phone is off. Phone Settings → *Battery* turns it on or off; **Plug in** (the dead screen or phone Settings → *Charger*) charges it and brings it back on, with a note of what came in while it was off. Sleeping (Clock → Sleep) charges it fully. Other people's phones are never affected.

### RINE

A chat messenger on the phone (menu → **RINE**). Your RINE friends are your **address book**: everyone on your phone is there, under the name you saved them as, and characters who aren't in it don't show on RINE (their chats are kept and come back if you add them again), can't text you there and mail you instead. Tap a friend to open your latest chat with them, or **＋** to start a new one: pick one person for a fresh one-on-one chat (you can have several with the same person, each with an optional name in its settings (the person icon at the top right), and a new one still knows the gist of the earlier ones) or several for a group. Send a line and they read it, type, and answer in a few short bubbles in their own voice; in a group only the ones who'd answer do, and they talk to each other. They answer once you've stopped sending for a moment (3 seconds by default; Menu → RINE → *Wait before they answer*), so you can send several bubbles or a stamp first — and typing holds them off too. **■** stops a reply, while it waits or while they're writing it (bubbles not yet delivered never arrive); with *Write RINE like a regular chat message* on, it is SillyTavern's own Stop). Keep writing while they type — what you add is answered next. **↻** writes the last reply again. **Hold a message** (or right-click it) to **Edit** or **Delete** it — yours or anyone's; edited ones say *edited*, and the characters remember what it says now. **Hold a chat** in the list for its profile picture, settings, or **Delete chat**. **Wallpaper:** the person icon (**≡** in PhoneWave) at the top right of a conversation opens its settings, where *Wallpaper* sets the picture behind that conversation only — the misty winter trees (the default), snowfall, sky, dusk, night, plain, the phone's own wallpaper, a photo from your Data folder, or one you upload; *Use this wallpaper in every chat* makes it the default for chats without their own. The round smiley opens the stamps; **＋** at the end of the drawer adds your own (PNG, also GIF/WebP, up to 2 MB, with a meaning the characters pick it by — also in Menu → RINE). To **hide stamps** from chats, hold one of yours there, tap any others, then **Hide** (**Show** brings them back): hidden stamps leave the drawer and characters stop using them, but messages that already have them still show them. New messages show a RINE notification — a small blue pill with the RINE mark and who wrote (never what; a reply in several bubbles is one notification, and you can click it to open the chat) — play the RINE tone and badge the menu icon.

Characters reach out too: a share of **Character initiative** (default 50%) arrives on RINE instead of mail, and in the roleplay they can write `<rine>message</rine>` (one line per bubble; `from="Name"`, `to="Group name"`) or `<rine stamp="heart"/>`, which is delivered and removed from the message. Recent RINE lines with whoever is speaking go into the prompt, into their mail replies and into calls (Menu → Inject context). D-Mail record rewrites can change or erase RINE messages, and a time leap drops what was written after the leap point. Replies are generated like mail (presets toggle and OpenRouter apply). Settings: Menu → **RINE**.

Not every story has a messenger: switch RINE off **per chat** (Menu → RINE → *RINE in this chat*) and the app disappears and characters never text there; what was written is kept for when you turn it back on. The first time you open the phone in a new chat it asks whether that story has RINE (right after the address-book question; turn off *Ask in new chats* to skip it). Menu → RINE → *RINE (all chats)* turns it off everywhere.

**D-RINE.** While D-Mail is on, a **PhoneWave** chat sits on top of RINE. What you write there is a D-Mail sent through RINE: 36 characters (with the D-Mail limit on), **To:** yourself, a character in your address book, or someone without a phone. It reaches the past in three parts — as three bubbles from PhoneWave when it's to you, or as three lines from you in your latest chat with that character — and shifts the worldline exactly like a D-Mail (same meter, cutscene, Propose / lorebook / card screens; with *D-Mail memory unchecked* the character doesn't "remember" those lines). D-RINEs are never rewritten by later shifts. Turn it off in Menu → RINE → *D-RINE*.

### @channel

A 2ch-style textboard app on the phone (home screen, or `/board`). Nothing is written in the background: opening a board writes its threads, opening a thread writes 4–6 replies, **Load more** writes more. Steer a board or thread, post yourself, start threads, or **＋ New board** with a topic that shapes everything posted there.

**Characters post too** (on by default): their cards decide whether they'd use the site and under what handle, or anonymously (editable in Menu → @channel). **Post as…** makes anyone post a reply or a new thread. Optional: threads react to the story, and a tripcode poster claims to be from the future. The ◎ Who toggle shows you who wrote what.

### Fake call

Dial screen → **☏ Fake call** (or `/fakecall the Organization`): talk into the phone with nobody on the line. Afterwards the people around you hear your side — as a hidden note for the next reply, or a narrator line — and **Let them react** asks for one now.

### TIPS and lab members

**TIPS** (optional, Menu → TIPS): terms the story mentions get a short glossary entry, as in the VN. Choose what's explained — science, otaku and internet terms by default — search, edit, or explain a term yourself. Reader-only.

**Lab members** (Menu → Phones, or `/labmem`): member numbers and titles, shown as badges on their mail and optionally told to the AI.

## Keypad

Focus a subject/body field, then use the chassis keys:

- **2–9** multi-tap letters (classic phone timing)
- **Long-press** inserts the digit
- **0** space (long-press = `0`)
- **\*** toggles Aa / aa
- **Lower-centre wedge** (below the OK square) = backspace
- **Upper-left / upper-right wedges** = soft keys (captions show at the bottom of the screen)

### Menu music

With the [Dynamic Audio](https://github.com/SillyTavern/Extension-Audio) extension installed, System → **Menu music** has Dynamic Audio play a song from its library (`assets/bgm`) while the Phone Trigger menu is open, at its music volume. It plays only in the menu: closing the menu puts Dynamic Audio back to what it was playing before, or to silence.

### Lab Radio

With Dynamic Audio installed, **Lab Radio** slides in while music plays. It is the Divergence Meter's sibling: the meter's own nixie tubes stand on a perfboard deck showing the track number and time (`03.01:27`), with the board on an aluminium box. A recessed window in the box holds the title in an amber VFD tube and a neon bargraph for the position (click or drag along it to jump). Below that are push buttons for previous / play-pause / next with a neon lamp that lights while playing, a toggle switch for play in order / shuffle / repeat one, a white trimmer knob for Dynamic Audio's volume (drag or scroll), and LIST for the song list: Dynamic Audio's library (plus any character songs it lists), a search box, and playlists you make yourself (＋ New, then ＋ on a song to add it). The list you pick from becomes the queue.

Songs play on Dynamic Audio's own player, picked through its song list, and Dynamic Audio is locked onto your pick so it doesn't switch by expression. Drag the panel by its tape label, fold it to a strip with the top rocker switch, or hide it with the bottom one (it comes back with the next song). System → Lab Radio turns it off, opens it with nothing playing, or resets its position; `/music` opens it too.
