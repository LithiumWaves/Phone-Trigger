# ![Phone Trigger](assets/phone-trigger-logo.png)

A SillyTavern extension that recreates the Steins;Gate **Phone Trigger** system from both the original game and 0: open a phone UI, customize wallpaper and sounds, exchange dialogue-focused e-mail and RINE with characters.

## ![Features - General](assets/features-general.png)
- **System menu** — Fully customize your experience by accessing the full configuration menu via the cogwheel icon on the mail chip, the system wand or the extension drawer. Nearly everything is able to be configured.
- **Phone skins** — 24 fashion styles to pick from with further customization options: four bodies, prints, finishes, key styles, rhinestones, charms and draggable stickers on the cover, front and keypad. You can also allow your API of choice to design a phone for you or characters.
- **Other people's phones** — grab a character's phone through the system menu or an app to read, edit or delete their mail, check their call log, or send mail and make calls as them; characters can show you their phone themselves with a `<phone>` tag
- **Phone UI** — draggable MAIL chip, Extensions wand menu, `/phone`
- **Story Clock** — You are able to set and progress a fictional time through the clock app.

## ![Features - Phone](assets/features-phone-glow-dark.gif)

- **Mail App** — inbox / outbox / read and compose; optional tap-to-reply phrases in blue; you can edit and delete mails. On the system menu you can access configurations such as editing or changing prompts, which API will handle the generations, consequences for ignoring a mail and memory.

- **Calls** — dial a character and talk in the phone UI. ■ Stop cuts a reply off, tap a line for ✕ delete.

- **Character initiative** — optional setting where characters may mail or call you by their own with interval, chance, idle, caps, quiet hours, and contact rules (off by default)

- **Guided Generations** — each and every app where a character may contact you (emails, calls, RINE...) have a hidden guided generation button where you may request them to contact you. For E-Mails, RINE and calls it is the signal bars on the top right.

- **RINE** — a modern-style messenger app where you can create group chats, send stickers and more.

- **@channel** — browse the infamous Japanese board site.

## ![Features - Time Travel](assets/features-time-travel-glow-dark.gif)

- **Time travel switch** — Menu → *Time Travel* hides D-Mail, the Time Leap Machine, the divergence meter, the worldline map, SERN and other such things, and takes their tabs out of the menu. D-Mail and the Time Leap Machine each have their own switch at the top of their tab

- **D-Mail** — When on, you have a permanent contact for the **PhoneWave (name subject to change)**. When emailing it, you'll have a limited 36 characters by default to compose a message that will be sent to the past. In the system menu you may choose what a D-Mail does: just the cutscene (**Spectacle**), or real changes to a lorebook of your choosing and the character's card (which is backed up, and you can make a copy of the original) — either **soft**, where you approve each change yourself, or **hard**, where it's all written without asking so you're caught by surprise.

When you change the past via a D-Mail the Divergence Meter will move and you will shift through Worldlines. You may see each one you've been through on the Worldline Map app, which is also where you configure Convergence and details about Reading Steiner.

Convergence points are events that always repeat as long as you are in the same Attractor Field. You may escape one with the right D-Mail. To undo a D-Mail, simply send a contradicting one.

D-Mails are an unpredictable way to change the past. Abusing them can lead to devastating consequences, not only through butterfly effect, but someone may be tracking what you send...

- **Time Leap Machine** — Call the **PhoneWave (name subject to change)** to open the TLM.EXE application; you or a character will leap back through time to a chosen message, creating a chat branch, and only the leaper remembers the abandoned future through a summarized version of the chat.

Time leaping is a far more secure way of changing the future, but it does not avoid convergence.

- **SERN / ECHELON** (optional, off by default) — D-Mails can be intercepted and kept in SERN's database; SERN's attention grows with what it holds (told to the AI as narrator knowledge); the **SERN DB** app lets a hacker delete records, which can shift the worldline; the first D-Mail is always caught and lands in the alpha field; hold enough and SERN's **Rounders** raid the lab (character cards can be marked commander, leader, mercenary or a role you write yourself). To slip past ECHELON, you may opt to send a D-RINE.

- **Omega attractor field** — too many drastic D-Mails in effect and the next one throws the worldline below zero, with drastic consequences. 

## ![Features - Amadeus](assets/features-amadeus-glow-dark.gif)

- **Amadeus** — an AI made from a backup of someone's memories (Menu → Amadeus; works with or without time travel). Pick a character card and where the backup ends; the copy remembers only up to there, knows it's a copy and learns only what you tell it. Talk over a video call: its face follows its expression (Character Expressions sprites, or a neuro-visualizer), and it may ring you about what's on its mind.

- **Roles** — be its *System administrator* (copies, backups, logs, access; behind a login you set up), a *User* who can only talk with it, or *Unrelated*. Characters can be given roles too, with a position you write yourself.

- **On a call** — stop, swipe, delete and guide its replies like any call. Leave the call screen without hanging up, share your screen, or put it on speaker so the characters in the scene hear it (and find out it exists).

- **Story** (off by default) — factions want Amadeus, more the more it's used and known. The canon ones, or factions you write yourself, with character cards as their members. Eventually one takes it over and the copies' calls become theirs. Take it back by hacking them, deleting the copies' data or wiping the whole program, and expect the worldline to shift.

## Multiplayer

Works with [ST-Multiplayer](https://github.com/LithiumWaves/ST-Muliplayer) **1.6.0 or newer**. Every player needs Phone Trigger installed.

- **Contacts, mail, RINE and calls** — every other player in the room is in your address book. Mail and RINE them (no AI reply: they write back themselves), put them in RINE groups with characters, or call them and type to each other live.
- **D-Mail** — anyone can send one. The host works it out and makes it true at once (no approval screen), and everyone's meter follows. Others see the cutscene or just the vertigo (Menu → D-Mail).
- **Time Leap** — anyone can leap. The host branches the chat and the room follows; only the leaper remembers. Others see nothing but the rewound chat, or the cutscene (Menu → Time Leap).
- **Worldline map** — players see the host's worldline, read only.
- D-Mails and leaps only go through the host in the room's shared chat; in a chat of your own they stay local.

## Installation

Extensions → Install extension → `https://github.com/LithiumWaves/Phone-Trigger`

### Works with

All optional:

- **Character Expressions** (built into SillyTavern) — Amadeus's face follows the copy's expression sprites.
- **[Dynamic Audio](https://github.com/SillyTavern/Extension-Audio)** — menu music and Lab Radio.
- **[Presence](https://github.com/lackyas/SillyTavern-Presence)** — knows exactly which characters were in the scene when Amadeus was on speaker, and so who has heard of it.
- **[ST-Multiplayer](https://github.com/LithiumWaves/ST-Muliplayer)** (1.6.0+) — the other players join your address book, RINE and calls, and share your D-Mails and time leaps. See [Multiplayer](#multiplayer).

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
| `/rounder [name role]` (`/rounders`) | List the character cards marked as SERN's Rounders, or mark one (`/rounder Moeka leader`: commander, leader, mercenary, none; write your own role in Menu → SERN) |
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

### Menu music

With the [Dynamic Audio](https://github.com/SillyTavern/Extension-Audio) extension installed, System → **Menu music** has Dynamic Audio play a song from its library (`assets/bgm`) while the Phone Trigger menu is open, at its music volume. It plays only in the menu: closing the menu puts Dynamic Audio back to what it was playing before, or to silence.

### Lab Radio

With Dynamic Audio installed, **Lab Radio** slides in while music plays. It is the Divergence Meter's sibling: the meter's own nixie tubes stand on a perfboard deck showing the track number and time (`03.01:27`), with the board on an aluminium box. A recessed window in the box holds the title in an amber VFD tube and a neon bargraph for the position (click or drag along it to jump). Below that are push buttons for previous / play-pause / next with a neon lamp that lights while playing, a toggle switch for play in order / shuffle / repeat one, a white trimmer knob for Dynamic Audio's volume (drag or scroll), and LIST for the song list: Dynamic Audio's library (plus any character songs it lists), a search box, and playlists you make yourself (＋ New, then ＋ on a song to add it). The list you pick from becomes the queue.

Songs play on Dynamic Audio's own player, picked through its song list, and Dynamic Audio is locked onto your pick so it doesn't switch by expression. Drag the panel by its tape label, fold it to a strip with the top rocker switch, or hide it with the bottom one (it comes back with the next song). System → Lab Radio turns it off, opens it with nothing playing, or resets its position; `/music` opens it too.

## Copyright

Phone Trigger is made by LithiumWaves. Steins;Gate and every concept and visual it borrows belong to MAGES. and Nitroplus. This is a fan project, not affiliated with or endorsed by MAGES., Nitroplus or anyone involved with Steins;Gate.
