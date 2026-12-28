# ![Phone Trigger](assets/phone-trigger-logo.png)

A SillyTavern extension that recreates the Steins;Gate **Phone Trigger** system from both the original game and 0: open a phone UI, customize wallpaper and sounds, exchange dialogue-focused e-mail and RINE with characters.

## ![Features - General](assets/features-general.png)
- **System menu** — Fully customize your experience by accessing the full configuration menu via the cogwheel icon on the mail chip, the system wand or the extension drawer. Nearly everything is able to be configured.
- **Phone skins** — 24 fashion styles to pick from with further customization options: four bodies, prints, finishes, key styles, rhinestones, charms and draggable stickers on the cover, front and keypad. You can also allow your API of choice to design a phone for you or characters.
- **Other people's phones** — grab a character's phone through the system menu or an app to read, edit or delete their mail, check their call log, or send mail and make calls as them; characters can show you their phone themselves with a `<phone>` tag
- **Phone UI** — draggable MAIL chip, Extensions wand menu, `/phone`
- **Story Clock** - You are able to set and progress a fictional time through the clock app.

## ![Features - Phone](assets/features-phone-glow-dark.gif)

- **Mail App** — inbox / outbox / read and compose; optional tap-to-reply phrases in blue; you can edit and delete mails. On the system menu you can access configurations such as editing or changing prompts, which API will handle the generations, consequences for ignoring a mail and memory.

- **Calls** — dial a character and talk in the phone UI. ■ Stop cuts a reply off, tap a line for ✕ delete.

- **Character initiative** — optional setting where characters may mail or call you by their own with interval, chance, idle, caps, quiet hours, and contact rules (off by default)

- **Guided Generations** - each and every app where a character may contact you (emails, calls, RINE...) have a hidden guided generation button where you may request them to contact you. For E-Mails, RINE and calls it is the signal bars on the top right.

- **RINE** - a modern-style messenger app where you can create group chats, send stickers and more.

- **@channel** - browse the infamous japanese board site.

## ![Features - Time Travel](assets/features-time-travel-glow-dark.gif)

- **Time travel switch** — Menu → *Time Travel* hides D-Mail, the Time Leap Machine, the divergence meter, the worldline map, SERN and other such things, and takes their tabs out of the menu. D-Mail and the Time Leap Machine each have their own switch at the top of their tab

- **D-Mail** — When on, you have a permanent contact for the **PhoneWave (name subject to change)**. When emailing it, you'll have a limited 36 characters by default to compose a message that will be sent to the past. In the system menu you may customize what exactly a D-Mail can do by toggling each option between just a simple cutscene, or hard changes in a lorebook of your choosing or even a character card (which is backed-up and you can make a copy of the original). Nothing is edited without consent as you need to approve the changes yourself.

When you change the past via a D-Mail the Divergence Meter will move and you will shift through Worldlines. You may see each one you've through on the Worldline Map app, which is also where you configure Convergence and details about Reading Steiner.

Convergence are events that always repeat as long as you are in the same Attractor Field. You may escape one with the right D-Mail. To undo a D-Mail, simply send a contradicting one.

D-Mails are an unpredictable way to change the past. Abusing them can lead to devastating consequences, not only through butterfly effect, but someone may be tracking what you send...

- **Time Leap Machine** — Call the **PhoneWave (name subject to change)** to open the TLM.EXE application; you or a character will leap back through time to a chosen message, creating a chat branch, and only the leaper remembers the abandoned future through a summarized version of the chat.

Time leaping is a far more secure way of changing the future, but it does not avoid convergence.

- **SERN / ECHELON** (optional, off by default) — D-Mails can be intercepted and kept in SERN's database; SERN's attention grows with what it holds (told to the AI as narrator knowledge); the **SERN DB** app lets a hacker delete records, which can shift the worldline; the first D-Mail is always caught and lands in the alpha field; hold enough and SERN's **Rounders** raid the lab (character cards can be marked commander, leader or mercenary). To slip past ECHELON, you may opt to send a D-RINE.

- **Omega attractor field** — too many drastic D-Mails in effect and the next one throws the worldline below zero, with drastic consequences. 

# ![Features - Amadeus](assets/features-amadeus-glow-dark.gif)

- **Amadeus** — an AI made from a backup of someone's memories (Extensions → Amadeus; works with or without time travel). Pick a character card and where the backup ends (a message in the chat, or a point in their life like "last summer"); the copy remembers only up to there, knows it's a copy, knows today's story date, how old its backup is and how long since you last opened it, and learns only what you tell it. It's a video call: it sees what's going on around you. Its face follows the expression it picks (Character Expressions sprites; with none, a neuro-visualizer — a brain mapped as a network with signals running through it and brain waves below, coloured and paced by the expression — or the card's picture, if you switch that on). After each talk it settles on something it's thinking about and one thing it wants to ask and it may ring you about it (copies call more often than people, with hourly/daily caps, and know when you ignored them). Backups can be added and restored; the old talks stay in its file.
  - **The app** is how you accesz the Amadeus system.
  - **Roles (per chat):** once it's set up you choose who you are to it — *System administrator* (copies, backups, restores, editing a copy's memories by hand and marking whether it holds the thesis, conversation logs, who has access; behind a user ID and password you set up the first time. *User* (you can only talk with the copies) or *Unrelated* (no app), plus your position if you like (tester, developer…), which the copies and characters with access are told. Characters can be made administrators or users too; administrator characters read the logs and can grant or revoke your access in the story.
  - **Steering it:** on a call, ■ Stop cuts its reply off, ◀ ▶ under its latest line flip between versions (past the last, ↻ writes a new one), and tapping a line shows ✕ to delete it. The hidden spot in the call screen's top-right corner (or holding the screen) opens a guide box: *Say it now* has it speak its next line your way, *Rewrite its last line* redoes it. On the app's pages the hidden spot at the right of the title bar (or holding the title) makes a copy call you, with an optional guide for why. On the Access page, administrators and users among the characters get a position you write yourself (lead researcher, tester…), which their prompt carries. A time leap to before a talk removes it, with what the copy learned and thought from it (always: the copy lives on its server, not your phone). Administrators can edit or delete what a copy learned, teach it something, and edit or clear what's on its mind and what it wants to ask. Character pickers (whose memories, card access) list this chat's characters first; *Show the other cards* lists the rest.
  - **Your phone:** ⧉ leaves the call screen without hanging up (a picture-in-picture tile stays over the phone), *Share screen* lets it see what you open and comment, and with peeking on it may look through your mail and RINE by itself — 🔒 locks it out.
  - **Speaker:** 🔊 puts the phone down; a strip over the chat shows its lines, it hears the scene and may chime in, and the characters hear it. That's how others find out about a copy: whoever is there when it's on speaker knows about it from then on (with the Presence extension, exactly who was present; without it, whoever speaks, and in a one-on-one chat its character). Each new person who hears it is word getting around, which the factions notice.

  - **Story (off by default):** DURPA, STRATFOC and the US and Russian governments want it — more with use, more when people know, most when a copy holds time machine research. At the end one takes it over: the app locks and the copies' calls become theirs, tracing you, and (over the thesis) answering or ignoring them can shift the worldline — for better or worse, depending on the situation. **Taking it back:** why they took it decides the way out — over the thesis, deleting the memory data of the copies that hold it; when they want the AI itself, deleting the entire program (a system administrator's job, and it's gone for good unless you leap back); or something else the AI fits to the story (a button inside their systems, or only in the story). You get in by hacking them: *Break in* on the locked app is a puzzle (crack their four-digit key — run out of tries and they trace you), or a character in the story hacks them. Taking it back can shift the worldline too. **Your own factions:** besides the canon four (each can be switched off), write factions yourself — a name, what it's for, how it operates, a colour for the lock screen — and they want Amadeus and can take it over like the others. Character cards can belong to any faction as Commander, Leader, Agent or a role you write: members in the chat secretly work for it once it's interested, the rest can be brought in once it's investigating. *Amadeus leads to tragedy* sets a convergence point the world heads for because the copy exists.

## Instalation

Extensions → Install extension → `https://github.com/LithiumWaves/Phone-Trigger`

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

### Menu music

With the [Dynamic Audio](https://github.com/SillyTavern/Extension-Audio) extension installed, System → **Menu music** has Dynamic Audio play a song from its library (`assets/bgm`) while the Phone Trigger menu is open, at its music volume. It plays only in the menu: closing the menu puts Dynamic Audio back to what it was playing before, or to silence.

### Lab Radio

With Dynamic Audio installed, **Lab Radio** slides in while music plays. It is the Divergence Meter's sibling: the meter's own nixie tubes stand on a perfboard deck showing the track number and time (`03.01:27`), with the board on an aluminium box. A recessed window in the box holds the title in an amber VFD tube and a neon bargraph for the position (click or drag along it to jump). Below that are push buttons for previous / play-pause / next with a neon lamp that lights while playing, a toggle switch for play in order / shuffle / repeat one, a white trimmer knob for Dynamic Audio's volume (drag or scroll), and LIST for the song list: Dynamic Audio's library (plus any character songs it lists), a search box, and playlists you make yourself (＋ New, then ＋ on a song to add it). The list you pick from becomes the queue.

Songs play on Dynamic Audio's own player, picked through its song list, and Dynamic Audio is locked onto your pick so it doesn't switch by expression. Drag the panel by its tape label, fold it to a strip with the top rocker switch, or hide it with the bottom one (it comes back with the next song). System → Lab Radio turns it off, opens it with nothing playing, or resets its position; `/music` opens it too.
