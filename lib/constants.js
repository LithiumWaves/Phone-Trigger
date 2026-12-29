import { sg001WallpaperCss } from './wallpaperSg001.js';
import { sg0WallpaperCss } from './wallpaperSg0.js';
import { mahoWallpaperCss } from './wallpaperMaho.js';

/** @typedef {'home'|'mail'|'inbox'|'outbox'|'read'|'compose'|'settings'|'wallpaper'|'sounds'|'memory'|'dmail'|'dmail-propose'|'dmail-lore'|'dmail-card'|'call-dial'|'call'|'call-memory'|'timeleap'} PhoneScreen */

export const MODULE_NAME = 'phone-trigger';
export const LEGACY_MODULE_NAME = 'Penumbra-Phantasm';
/** Installed folder under scripts/extensions/third-party/ (matches GitHub repo). */
export const EXTENSION_FOLDER = 'scripts/extensions/third-party/Phone-Trigger';
/** Previous install folder name — still tried for assets/settings fallback. */
export const LEGACY_EXTENSION_FOLDER = 'scripts/extensions/third-party/Penumbra-Phantasm';

export const META_KEY = 'phone_trigger';
export const LEGACY_META_KEY = 'penumbra_phantasm';
export const PROMPT_KEY = 'phone_trigger_mail';
export const MAIL_SEND_PROMPT_KEY = 'phone_trigger_mail_send';
export const RINE_PROMPT_KEY = 'phone_trigger_rine';
export const RINE_SEND_PROMPT_KEY = 'phone_trigger_rine_send';
export const CALL_PROMPT_KEY = 'phone_trigger_call';
export const TIMELEAP_PROMPT_KEY = 'phone_trigger_timeleap';
export const TIMELEAP_AWARE_PROMPT_KEY = 'phone_trigger_timeleap_aware';
/** Marker comments — stripped on smooth rewrite; no longer appended. */
export const WORLDLINE_CARD_START = '⟦Phone Trigger Worldline⟧';
export const WORLDLINE_CARD_END = '⟦/Phone Trigger Worldline⟧';
/** Default lorebook name when Apply creates a dedicated book. */
export const WORLDLINE_LOREBOOK_NAME = 'Phone Trigger Worldline';
export const WORLDLINE_LOREBOOK_COMMENT = 'Phone Trigger · always-on worldline';

/** Default call-memory inject template. */
export const DEFAULT_CALL_MEMORY_PROMPT = [
    '[Phone Trigger — call memory]',
    '{{call_list}}',
].join('\n');

/** Orbital / radar schematic like the VN standby screen. */
const ORBITAL_CSS = [
    '#061530',
    'radial-gradient(circle at 50% 48%, transparent 12%, rgba(220,235,255,0.2) 12.5%, transparent 13%)',
    'radial-gradient(circle at 50% 48%, transparent 22%, rgba(220,235,255,0.18) 22.5%, transparent 23%)',
    'radial-gradient(circle at 50% 48%, transparent 34%, rgba(220,235,255,0.14) 34.5%, transparent 35%)',
    'radial-gradient(circle at 50% 48%, transparent 48%, rgba(220,235,255,0.1) 48.5%, transparent 49%)',
    'linear-gradient(90deg, transparent 49.5%, rgba(220,235,255,0.22) 49.5%, rgba(220,235,255,0.22) 50.5%, transparent 50.5%)',
    'linear-gradient(0deg, transparent 47.5%, rgba(220,235,255,0.18) 47.5%, rgba(220,235,255,0.18) 52.5%, transparent 52.5%)',
    'linear-gradient(35deg, transparent 49.6%, rgba(200,220,255,0.12) 49.6%, rgba(200,220,255,0.12) 50.4%, transparent 50.4%)',
    'linear-gradient(145deg, transparent 49.6%, rgba(200,220,255,0.1) 49.6%, rgba(200,220,255,0.1) 50.4%, transparent 50.4%)',
    'radial-gradient(circle at 72% 28%, rgba(255,255,255,0.55) 0 1.2px, transparent 1.5px)',
    'radial-gradient(circle at 28% 62%, rgba(255,255,255,0.45) 0 1px, transparent 1.3px)',
    'radial-gradient(circle at 64% 70%, rgba(255,255,255,0.4) 0 1px, transparent 1.3px)',
    'radial-gradient(circle at 38% 30%, rgba(255,255,255,0.35) 0 0.8px, transparent 1.1px)',
].join(', ');

/** Built-in wallpapers (CSS backgrounds). */
export const WALLPAPERS = Object.freeze([
    {
        id: 'orbital',
        name: 'SG-001',
        css: sg001WallpaperCss(),
    },
    {
        id: 'sg0',
        name: 'SG0 smartphone',
        css: sg0WallpaperCss(),
    },
    {
        id: 'maho',
        name: 'Maho\'s daisy',
        css: mahoWallpaperCss(),
    },
    {
        id: 'orbital-css',
        name: 'Orbital (simple)',
        css: ORBITAL_CSS,
    },
    {
        id: 'divergence',
        name: 'Divergence',
        css: 'linear-gradient(165deg, #0a1628 0%, #123048 42%, #0d3d4a 70%, #061018 100%)',
    },
    {
        id: 'labmem',
        name: 'Lab Mem',
        css: 'radial-gradient(ellipse at 30% 20%, #1a4a5c 0%, transparent 55%), radial-gradient(ellipse at 80% 90%, #3a1a28 0%, transparent 50%), linear-gradient(180deg, #0c1018, #141820)',
    },
    {
        id: 'night',
        name: 'Night',
        css: 'linear-gradient(135deg, #1a0a14 0%, #2a1030 35%, #0e2038 70%, #081018 100%)',
    },
    {
        id: 'solid',
        name: 'Solid',
        css: '#0a1a38',
    },
]);

/** Built-in synth presets for ringtone / notification. */
export const SOUND_PRESETS = Object.freeze([
    { id: 'chirp', name: 'Chirp', kind: 'notify' },
    { id: 'ping', name: 'Ping', kind: 'notify' },
    { id: 'blip', name: 'Blip', kind: 'notify' },
    { id: 'trill', name: 'Trill', kind: 'notify' },
    { id: 'double', name: 'Double Ping', kind: 'notify' },
    { id: 'ring-classic', name: 'Classic Ring', kind: 'ringtone' },
    { id: 'ring-soft', name: 'Soft Pulse', kind: 'ringtone' },
    { id: 'ring-trill', name: 'Trill Ring', kind: 'ringtone' },
    { id: 'ring-chime', name: 'Chime', kind: 'ringtone' },
    { id: 'ring-bell', name: 'Old Bell', kind: 'ringtone' },
    { id: 'silent', name: 'Silent', kind: 'both' },
]);

/** Style line of the default mail templates. */
const MAIL_STYLE_LINE = "Style: write in {{char}}'s own voice — their speech patterns, vocabulary, quirks and attitude from the card and example dialogue below. A short phone mail (2–8 sentences), not a story reply.";
/** The style line before character voice was stressed (to migrate untouched saved copies). */
const LEGACY_MAIL_STYLE_LINE = 'Style: natural dialogue / personal messaging. Keep it concise (2–8 short sentences).';

/**
 * A default mail template as it was before the voice-focused style line.
 * @param {string} template
 */
export function legacyMailPrompt(template) {
    return template.replace(MAIL_STYLE_LINE, LEGACY_MAIL_STYLE_LINE);
}

/** Lines added to the reply template so the character answers what was actually written. */
const REPLY_THREAD_LINES = ['{{thread}}', ''];
const REPLY_ANSWER_LINES = ['', 'Answer what {{user}} actually wrote above — respond to their questions and points, in character.'];

/**
 * Editable template for independent mail reply generation.
 * Placeholders: {{char}} {{user}} {{subject}} {{body}} {{from}} {{to}}
 * {{description}} {{personality}} {{scenario}} {{char_card}} {{examples}} {{chat_summary}}
 * {{thread}} (the earlier mails of this conversation)
 */
export const DEFAULT_MAIL_REPLY_PROMPT = [
    'You compose a short e-mail reply for a Phone Trigger handset.',
    'Write ONLY the e-mail — no narration, no stage directions, no asterisks.',
    MAIL_STYLE_LINE,
    'You may optionally end with: REPLIES: option1 | option2 | option3',
    '',
    'You are {{char}}, writing from their phone.',
    '{{char_card}}',
    '',
    '{{chat_summary}}',
    '',
    ...REPLY_THREAD_LINES,
    'Compose a short e-mail reply.',
    '',
    'From: {{char}}',
    'To: {{user}}',
    'Regarding subject: {{subject}}',
    '',
    'Their message (the one you are answering):',
    '{{body}}',
    ...REPLY_ANSWER_LINES,
    '',
    'Format your response exactly as:',
    'SUBJECT: <subject line>',
    'BODY:',
    '<email body>',
].join('\n');

/**
 * Earlier shipped versions of each default mail template, newest first (untouched saved
 * copies of any of them are migrated to the current default).
 */
export function previousMailDefaults(key) {
    if (key === 'mailReplyPrompt') {
        const beforeThread = DEFAULT_MAIL_REPLY_PROMPT
            .replace(`${REPLY_THREAD_LINES.join('\n')}\n`, '')
            .replace('Their message (the one you are answering):', 'Their message:')
            .replace(`${REPLY_ANSWER_LINES.join('\n')}\n`, '');
        return [beforeThread, legacyMailPrompt(beforeThread)];
    }
    const current = key === 'mailForcePrompt' ? DEFAULT_MAIL_FORCE_PROMPT : DEFAULT_MAIL_INITIATIVE_PROMPT;
    return [legacyMailPrompt(current)];
}

/**
 * Editable template for forced / unsolicited inbound mail (guided).
 * Placeholders: {{char}} {{user}} {{guidance}} {{subject}}
 * {{description}} {{personality}} {{scenario}} {{char_card}} {{chat_summary}}
 */
export const DEFAULT_MAIL_FORCE_PROMPT = [
    'You compose a short unsolicited e-mail for a Phone Trigger handset.',
    'Write ONLY the e-mail — no narration, no stage directions, no asterisks.',
    MAIL_STYLE_LINE,
    'You may optionally end with: REPLIES: option1 | option2 | option3',
    '',
    'You are {{char}}, writing from their phone to {{user}}.',
    '{{char_card}}',
    '',
    '{{chat_summary}}',
    '',
    'Author guidance (follow this intent; stay in character; do not quote the guidance):',
    '{{guidance}}',
    '',
    'Suggested subject focus (optional): {{subject}}',
    '',
    'Format your response exactly as:',
    'SUBJECT: <subject line>',
    'BODY:',
    '<email body>',
].join('\n');

/**
 * Editable template injected into the main chat when a character speaks.
 * Only mail to/from that character is listed (unless scope is "all").
 * Placeholders: {{char}} {{user}} {{inbox}} {{outbox}} {{mail_list}}
 * {{unread_count}} {{mail_count}} {{send_instructions}}
 */
export const DEFAULT_MAIL_MEMORY_PROMPT = [
    '[Phone Trigger — {{char}}\'s mail]',
    'These are private e-mails involving {{char}} and {{user}} only.',
    'Other characters do not know this mail unless they were on the thread.',
    'Treat them as {{char}}\'s phone memory — do not narrate checking the phone unless it fits.',
    '',
    '{{send_instructions}}',
    '',
    'Unread involving {{char}}: {{unread_count}}',
    '',
    'Inbox (to {{char}} / from others → {{user}} as relevant):',
    '{{inbox}}',
    '',
    'Outbox (from {{user}} → {{char}}):',
    '{{outbox}}',
].join('\n');

/** One line / block per mail in the memory injection. */
export const DEFAULT_MAIL_MEMORY_ENTRY = '- [{{status}}] {{from}} → {{to}} | {{subject}}: {{preview}}';

export const DEFAULT_MAIL_SEND_INSTRUCTIONS = [
    'To send mail you may either:',
    '1) Call the send_email function tool, OR',
    '2) Include: <email subject="Subject" replies="A|B|C">Body</email>',
].join('\n');

/**
 * Editable template for character-initiative (unsolicited) inbound mail.
 * Placeholders match forced mail: {{char}} {{user}} {{guidance}} {{subject}}
 * {{description}} {{personality}} {{scenario}} {{char_card}} {{chat_summary}}
 */
export const DEFAULT_MAIL_INITIATIVE_PROMPT = [
    'You compose a short unsolicited e-mail for a Phone Trigger handset.',
    'This is character initiative — {{char}} decided on their own to write {{user}},',
    'the way people spontaneously mail each other in Steins;Gate.',
    'Write ONLY the e-mail — no narration, no stage directions, no asterisks.',
    MAIL_STYLE_LINE,
    'You may optionally end with: REPLIES: option1 | option2 | option3',
    '',
    'You are {{char}}, writing from their phone to {{user}}.',
    '{{char_card}}',
    '',
    '{{chat_summary}}',
    '',
    'Optional mood / topic hint (follow if present; stay in character; do not quote it):',
    '{{guidance}}',
    '',
    'Suggested subject focus (optional): {{subject}}',
    '',
    'Format your response exactly as:',
    'SUBJECT: <subject line>',
    'BODY:',
    '<email body>',
].join('\n');

/**
 * Editable template for live phone-call turns (handset UI, not main chat).
 * Placeholders: {{char}} {{user}} {{transcript}} {{last_user}} {{guidance}}
 * {{description}} {{personality}} {{scenario}} {{char_card}} {{chat_summary}}
 */
/** Pre-{{cue}} default — saved copies of it are migrated to DEFAULT_CALL_PROMPT. */
export const LEGACY_CALL_PROMPT = [
    'You are on a live phone call inside a Phone Trigger handset UI.',
    'You are {{char}}, speaking to {{user}} over the phone.',
    'Reply with ONLY what {{char}} says aloud — no narration, no stage directions, no asterisks, no quotation marks around the whole line.',
    'Keep it conversational and concise (1–4 short sentences). Sound like a phone call, not an essay.',
    '',
    '{{char_card}}',
    '',
    '{{chat_summary}}',
    '',
    'Optional mood / topic hint (follow if present; do not quote it):',
    '{{guidance}}',
    '',
    'Call so far:',
    '{{transcript}}',
    '',
    '{{user}} just said:',
    '{{last_user}}',
    '',
    'Respond as {{char}} on the call now:',
].join('\n');

export const DEFAULT_CALL_PROMPT = [
    'You are on a live phone call inside a Phone Trigger handset UI.',
    'You are {{char}}, speaking to {{user}} over the phone.',
    'Reply with ONLY what {{char}} says aloud — no narration, no stage directions, no asterisks, no quotation marks around the whole line.',
    'Keep it conversational and concise (1–4 short sentences). Sound like a phone call, not an essay.',
    '',
    '{{char_card}}',
    '',
    '{{chat_summary}}',
    '',
    'Optional mood / topic hint (follow if present; do not quote it):',
    '{{guidance}}',
    '',
    'Call so far:',
    '{{transcript}}',
    '',
    '{{cue}}',
    '',
    'Speak as {{char}} on the call now:',
].join('\n');

export const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    /** Compact MAIL chip — primary launcher (draggable). Hide via settings if undesired. */
    showMailChip: true,
    /** True after the user has dragged the chip at least once. */
    mailChipPlaced: false,
    /** Chip left edge as % of viewport width (0–100). */
    mailChipX: null,
    /** Chip top edge as % of viewport height (0–100). */
    mailChipY: null,
    showWandMenuItem: true,
    /** Wand menu "Phone Trigger menu" item: 'standout' (red SG001 accent) or 'plain'. */
    wandMenuStyle: 'standout',
    /** Small ⚙ on the MAIL chip that opens the Phone Trigger menu. */
    chipMenuGear: true,
    enableSlashCommand: true,
    soundEnabled: true,
    /** Phone sound effects: mail sent, ringing someone, pick-up, hang-up (assets/sfx). */
    sfxEnabled: true,
    /**
     * When a character speaks, inject mail to/from them into the chat prompt.
     * Off by default.
     */
    injectPrompt: false,
    /**
     * Tell the main chat that characters can e-mail {{user}} whenever it fits (an <email> tag in
     * their reply). On by default: without it they only mail through initiative.
     */
    charMailInChat: true,
    /**
     * After a D-Mail to PhoneWave (name subject to change), inject worldline facts into chat.
     * @deprecated Prefer dmailWorldline; kept in sync for older settings panels.
     */
    injectWorldline: true,
    /**
     * What a D-Mail does (lib/dmail.js getDmailMode): 'spectacle' (cutscene only), 'soft' (the
     * past changes; you approve each step) or 'hard' (everything is written without asking).
     * Not set by default so older settings can be carried over on first read.
     */
    /** Old separate switches, read once to pick dmailMode. */
    dmailSpectacle: true,
    /** Inject worldline facts into the chat prompt (always on since dmailMode). */
    dmailWorldline: true,
    dmailPropose: false,
    dmailApply: false,
    /** In the soft and hard modes: write the worldline into a lorebook. */
    dmailApplyLorebook: true,
    /** In the soft and hard modes: rewrite the character's card to match. */
    dmailApplyCard: true,
    /** Lorebook file name Apply writes into (picker / create-if-missing). */
    dmailLorebookName: WORLDLINE_LOREBOOK_NAME,
    /**
     * Cap D-Mail body at 36 printable ASCII (English) characters — Steins;Gate phone limit.
     * On by default.
     */
    dmailLimit36: true,
    /**
     * Where PhoneWave “delivers” the D-Mail cosmetically.
     * - self: appear in the user’s inbox (as a received D-Mail)
     * - otherwise a mail-contact key: character’s phone (no user inbox entry)
     */
    dmailRedirectKey: 'self',
    /**
     * When true (default), character-routed D-Mails are added to that character’s
     * mail memory list but left unchecked (manual mode excluding those ids).
     */
    dmailMemoryUnchecked: true,
    /**
     * When true, D-Mails also appear in the user’s outbox (debug).
     * Default off — D-Mails are transmissions, not normal sent mail.
     */
    dmailShowInOutbox: false,
    /** Extension prompt depth for worldline overlay (nearer recent turns when higher). */
    worldlinePromptDepth: 2,
    /**
     * D-Mail: PhoneWave (name subject to change) in the To: picker.
     * Off = plain mail-only mode (no D-Mail contact, no character D-Mails).
     */
    showPhoneWave: true,
    /**
     * Master switch for everything time travel: D-Mail, the Time Leap Machine, the divergence
     * meter, the worldline map and characters reaching into the past. Off = a plain phone.
     */
    timeTravelEnabled: true,
    /**
     * @deprecated Kept for migration; speaker-scoped injection is always used when scope is "speaker".
     */
    injectMailOwnOnly: true,
    /**
     * Who's mail appears in the chat injection when a character has no manual picks.
     * - speaker: e-mails to/from the speaking character (auto)
     * - all: every mail in this chat
     * Manual picks on the phone Memory screen always override for that character.
     * @type {'speaker'|'all'}
     */
    mailMemoryScope: 'speaker',
    /** Wrapper template for chat mail memory. */
    mailMemoryPrompt: DEFAULT_MAIL_MEMORY_PROMPT,
    /** Per-message line/block inside {{inbox}} / {{outbox}} / {{mail_list}}. */
    mailMemoryEntryTemplate: DEFAULT_MAIL_MEMORY_ENTRY,
    /** Optional send-tool blurb for {{send_instructions}}. */
    mailMemorySendInstructions: DEFAULT_MAIL_SEND_INSTRUCTIONS,
    /** Max inbox + outbox entries each when building memory. */
    mailMemoryMax: 6,
    /** Body preview length per entry. */
    mailMemoryPreviewLength: 140,
    /** SillyTavern extension prompt position (1 = in-chat). */
    mailMemoryPromptPosition: 1,
    /** SillyTavern extension prompt depth. */
    mailMemoryPromptDepth: 0,
    /**
     * Inject a short recent-chat summary into the independent mail reply prompt
     * so characters are aware of the current story.
     */
    injectChatIntoMail: true,
    /** How many recent chat messages to include in the mail-prompt summary. */
    chatSummaryMessages: 12,
    autoOpenOnMail: false,
    notifyInChat: true,
    wallpaperId: 'orbital',
    customWallpaperUrl: '',
    notificationSoundId: 'chirp',
    ringtoneId: 'ring-classic',
    customNotificationUrl: '',
    customRingtoneUrl: '',
    /** Your own named sounds (link or uploaded file): [{ id: 'cs_…', name, url, kind: 'ringtone'|'notify' }]. */
    customSounds: [],
    /** Per-contact sounds: { [characterKey]: { ring, mail, ringUrl, mailUrl } } (follow the character across chats). */
    contactSounds: {},
    /** RINE profile pictures: { [contactKey]: { mode: 'letter'|'card'|'custom', card?: crop, custom?: crop + url } } (follow the character across chats). */
    rineAvatars: {},
    /** Address book app on the phone (per-chat contacts and saved names). */
    addressBookEnabled: true,
    /** First time the phone opens in a chat, ask who starts in the address book. */
    contactsAskOnStart: true,
    /** Data folder app: photos from mail, kept copies, chat wallpaper. */
    dataFolderEnabled: true,
    /** @type {'main'|'openrouter'} */
    mailBackend: 'main',
    openRouterApiKey: '',
    openRouterModel: 'openai/gpt-4o-mini',
    /** Full prompt template used for mail replies (independent of main chat). */
    mailReplyPrompt: DEFAULT_MAIL_REPLY_PROMPT,
    /** Prompt template for forced / guided inbound mail. */
    mailForcePrompt: DEFAULT_MAIL_FORCE_PROMPT,
    /** Minimum delay before a character replies (seconds). */
    mailReplyDelayMin: 3,
    /** Maximum delay before a character replies (seconds). */
    mailReplyDelayMax: 8,

    // —— Character initiative (unsolicited mail) ——
    /** Master switch — off by default so it never surprises. */
    mailInitiativeEnabled: false,
    /** Seconds between initiative checks (min). */
    mailInitiativeIntervalMin: 180,
    /** Seconds between initiative checks (max). */
    mailInitiativeIntervalMax: 480,
    /** Probability (0–1) that a check actually sends mail. */
    mailInitiativeChance: 0.25,
    /** Extra seconds after enable / chat change before the first eligible check. */
    mailInitiativeStartupGraceSec: 90,
    /** Minimum seconds after a successful initiative send before another can fire. */
    mailInitiativeCooldownSec: 300,
    /** Require recent chat quiet time before sending. */
    mailInitiativeOnlyWhenIdle: true,
    /** Seconds since last chat activity to count as idle. */
    mailInitiativeIdleSeconds: 60,
    /** Skip while SillyTavern is generating. */
    mailInitiativePauseDuringGeneration: true,
    /** Skip while the Phone Trigger handset dialog is open. */
    mailInitiativePauseWhilePhoneOpen: true,
    /** Skip when the browser tab is hidden. */
    mailInitiativeRequireTabVisible: true,
    /** Max successful initiative mails in any rolling 60 minutes (0 = unlimited). */
    mailInitiativeMaxPerHour: 2,
    /** Max successful initiative mails in any rolling 24 hours (0 = unlimited). */
    mailInitiativeMaxPerDay: 6,
    /** Do not queue a new initiative job if this many force/initiative jobs are already pending. */
    mailInitiativeMaxPending: 1,
    /** Skip if the inbox has any unread mail. */
    mailInitiativeSkipIfUnread: false,
    /** Skip if the chosen sender already has unread mail to the user. */
    mailInitiativeSkipIfUnreadFromSender: true,
    /**
     * Who may initiate.
     * - active: only the active solo / speaking chat character
     * - all: any non-PhoneWave contact in this chat (group members)
     * - weighted: prefer active (~70%), else another chat contact
     * @type {'active'|'all'|'weighted'}
     */
    mailInitiativeContacts: 'active',
    /** Soft quiet hours (local clock) — no initiative while inside the window. */
    mailInitiativeQuietHoursEnabled: false,
    /** Quiet-hours start hour (0–23, inclusive). */
    mailInitiativeQuietStart: 23,
    /** Quiet-hours end hour (0–23, exclusive). Wraps past midnight. */
    mailInitiativeQuietEnd: 8,
    /** Optional mood/topic hint for auto sends (fed as {{guidance}}). */
    mailInitiativeGuidance: '',
    /**
     * Prompt for initiative mail. Empty → use DEFAULT_MAIL_INITIATIVE_PROMPT.
     * Set mailInitiativeUseForcePrompt to reuse the Forced mail template instead.
     */
    mailInitiativePrompt: DEFAULT_MAIL_INITIATIVE_PROMPT,
    /** When true, ignore mailInitiativePrompt and reuse mailForcePrompt. */
    mailInitiativeUseForcePrompt: false,

    // —— Phone calls ——
    /** Master switch for the call feature. */
    callEnabled: true,
    /** Max prior turns fed into the call reply prompt. */
    callContextTurns: 16,
    /** Brief “dialing…” delay before connected (ms). */
    callDialDelayMs: 900,
    /** Optional topic/mood hint for the callee ({{guidance}}). */
    callGuidance: '',
    /** Prompt template for in-call character turns. */
    callPrompt: DEFAULT_CALL_PROMPT,
    /**
     * How call lines are generated.
     * - unique: isolated call prompt (generateRaw / OpenRouter mail backend)
     * - main: SillyTavern chat completion presets via generateQuietPrompt
     * - both: quiet prompt = full unique call template (presets + call prompt together)
     * @type {'unique'|'main'|'both'}
     */
    callGenerationMode: 'unique',
    /**
     * How character mail is written (replies, forced and initiative mail, replies on other
     * people's phones):
     * - unique: the mail prompt alone (generateRaw / OpenRouter), as before
     * - preset: through SillyTavern's chat pipeline (generateQuietPrompt) with your active chat
     *   preset, the mail prompt as the instruction. Main LLM backend only; falls back to unique.
     * @type {'unique'|'preset'}
     */
    mailGenerationMode: 'unique',
    /**
     * How RINE messages are written: 'preset' = through SillyTavern's chat pipeline (like a chat
     * message), 'unique' = the RINE prompt alone, '' = the same as mail (mailGenerationMode).
     * @type {''|'unique'|'preset'}
     */
    rineGenerationMode: '',
    /** Wallpaper behind RINE conversations that don't have their own: a preset id, 'phone' or 'url:<link>'. */
    rineWallpaper: 'trees',
    /** Play synth / video audio during D-Mail spectacle. */
    dmailSpectacleSound: true,
    /**
     * D-Mail cutscene.
     * - original: the divmeter.mp4 clip as-is (fixed numbers)
     * - progressive: live-rendered meter that lands on the AI-picked divergence
     * @type {'original'|'progressive'}
     */
    dmailCutscene: 'original',
    /** First-boot cutscene chooser has been answered (or dismissed). */
    dmailCutsceneChosen: false,
    /**
     * Multiplayer: what you see when another player sends a D-Mail.
     * - cutscene: the D-Mail cutscene, as for your own
     * - vertigo: only the worldline vertigo, over the whole page
     * @type {'cutscene'|'vertigo'}
     */
    mpOthersDmail: 'cutscene',
    /** Photosensitivity: soften flashes, flicker and the worldline vertigo (also follows reduced motion). */
    reduceFlashing: false,
    /** The first-boot photosensitivity question has been answered. */
    reduceFlashingAsked: false,
    /** Show the chat's divergence as nixie tubes on the phone home screen. */
    homeDivergenceMeter: true,

    // —— Phones (lib/phoneSpec.js, lib/phoneData.js) ——
    /** Opening the phone yourself shows it shut first (cover, outer display); tap or swipe up to open. */
    openShutFirst: true,
    /** PC only: the phone stands on the right side of the screen and the chat stays lit and usable. */
    phoneSideDock: false,
    /** Designed handsets by owner ('user' or a character avatar key). */
    phoneModels: {},
    /** Saved designs and recent looks by owner: { saved: [...], recent: [...] }. */
    phoneWardrobe: {},
    /** What "Design with AI" starts on: 'style' (the model picks a style pack) or 'free' (no styles). */
    phoneAiMode: 'style',
    /** "Grab a phone" on the home screen and /grabphone. */
    phoneGrab: true,
    /** Characters may show their phone with a <phone> tag (and are told how). */
    phoneShowTag: true,
    /** Tell the main chat what you saw or sent on other people's phones. */
    snoopInject: true,
    /** Most recent phone actions kept in that note. */
    snoopInjectMax: 8,
    /** In-chat depth of that note. */
    snoopPromptDepth: 3,

    // —— Time Leap Machine (call PhoneWave) ——
    /** Calling PhoneWave opens the Time Leap Machine. */
    timeleapEnabled: true,
    /**
     * Time leap cutscene.
     * - original: the timeleap.mp4 clip as-is (fixed 8/13 19:56 → 16:56)
     * - progressive: live-rendered clock that counts back to your destination
     * @type {'original'|'progressive'}
     */
    timeleapCutscene: 'original',
    /** Time leap cutscene chooser has been answered (or dismissed). */
    timeleapCutsceneChosen: false,
    /**
     * Multiplayer: what you see when another player time leaps.
     * - none: nothing but the rewound chat (and a short note), like the VN — only the leaper remembers
     * - cutscene: the time leap cutscene
     * @type {'none'|'cutscene'}
     */
    mpOthersLeap: 'none',
    /** Play the clip's soundtrack during the leap. */
    timeleapSound: true,
    /** Furthest a leap may reach back, in story hours (0 = unlimited). The machine's limit is 48. */
    timeleapLimitHours: 48,
    /** Inject leap memories into the main chat prompt. */
    timeleapInject: true,
    /** In-chat depth for the leap-memory inject. */
    timeleapPromptDepth: 2,
    /** Leap memories per leaper kept in the inject (newest first). */
    timeleapMaxMemories: 5,
    /** Keep mail / calls from the abandoned future on the new branch (off = they have not happened yet). */
    timeleapKeepFuturePhone: false,

    // —— Characters: D-Mail & Time Leap ——
    /** Characters may decide on their own to send a D-Mail or time leap — only when the story gives them reason. */
    worldInitiativeEnabled: false,
    /** Initiative may end in a D-Mail. */
    worldInitiativeDmail: true,
    /** Initiative may end in a time leap. */
    worldInitiativeLeap: true,
    /** Minimum seconds between "does this make sense?" checks. */
    worldInitiativeCooldownSec: 600,
    /** Character messages needed between checks. */
    worldInitiativeEveryMessages: 4,
    /** Chance a check considers someone in the chat who is not speaking right now (group chats). */
    worldInitiativeOthersChance: 0.3,
    /** Ask (stylized prompt) before a character's own time leap branches the chat. */
    charLeapAsk: true,
    /** Play the time leap cutscene when a character leaps. */
    charLeapCutscene: true,
    /** The discharge phenomenon (lightning building over the chat) before a character's leap. */
    charLeapDischarge: true,
    /** The discharge phenomenon before your own leap (the phone closes; it plays on the chat). */
    timeleapDischarge: true,
    /** Play the divergence-meter cutscene when a character sends a D-Mail. */
    charDmailCutscene: true,

    // —— SERN / ECHELON (optional) ——
    /** ECHELON intercepts D-Mails and SERN keeps them (the SERN DB app, an awareness note). */
    echelonEnabled: false,
    /** Chance (%) each D-Mail is intercepted. */
    echelonInterceptChance: 100,
    /** Tell the AI, as narrator knowledge, how far SERN's attention has gone. */
    echelonAwarenessNotes: true,
    /** After deleting a record, open ⚡ Shift on the worldline map filled in. */
    echelonDeleteShifts: true,
    /** Away from alpha, a D-Mail that stays in its field lands in alpha instead (as in the original game). */
    echelonAlphaPull: false,
    /** SERN sends its Rounders to capture the time machine's makers once it holds enough records. */
    sernRaidEnabled: true,
    /** Records SERN must hold before the raid is ordered. */
    sernRaidAt: 8,
    /** Character replies of warning signs before the raid hits. */
    sernRaidWarnReplies: 2,
    /** Character replies the raid lasts (in the prompt) before it's over. */
    sernRaidReplies: 4,
    /** When a raid is over, the AI may make a truly pivotal outcome (the machine destroyed, a death) a convergence point. */
    sernRaidConvergence: true,
    // Which character cards are Rounders lives in `rounders` ({ avatar: role }), made on first use.

    // —— Omega attractor field ——
    /** Too many drastic D-Mails still in effect throw the worldline into the Omega field. */
    omegaEnabled: true,
    /** Drastic D-Mails in effect at which the latest one falls into Omega. */
    omegaDrasticDmails: 4,
    /** What the fall changes: 'creative' (the AI picks) or 'life' (always undo the sender's life, leaving them another). */
    omegaStyle: 'creative',

    // —— Phone power (optional) ——
    /** Manner mode is offered (phone Settings and the status bar). */
    mannerModeFeature: false,
    /** Manner mode is on: the phone vibrates instead of ringing or chiming. */
    mannerMode: false,
    /** Your phone has a battery that drains with story time. */
    batteryEnabled: false,
    /** Battery drained per story hour, in % (idle). */
    batteryDrainPerHour: 2,
    /** Extra battery drained per minute of call, in %. */
    batteryCallDrainPerMin: 0.5,
    /** Sleeping (story clock) charges the phone fully. */
    batterySleepCharges: true,

    // —— Reading Steiner (characters) ——
    /** Characters can have a Reading Steiner of their own (levels per chat). */
    readingSteinerEnabled: true,
    /** Level for characters without their own: 0 none, 1 déjà vu (everyone keeps a faint trace), 2 flashes, 3 full. */
    readingSteinerDefault: 0,
    /** Déjà vu and flashes fade after this many later shifts (a full Reading Steiner keeps four times as many). */
    readingSteinerFadeShifts: 3,
    /** Chance (%) per reply that a déjà vu surfaces at all. */
    dejaVuChance: 25,

    // —— Menu music (needs the Dynamic Audio extension) ——
    /** Play a song while the Phone Trigger menu is open. */
    menuSongEnabled: false,
    /** Asset path of the song (Dynamic Audio's assets/bgm). */
    menuSong: '',

    // —— Lab Radio (music player over Dynamic Audio) ——
    /** Show the player panel while Dynamic Audio plays music. */
    musicPlayerEnabled: true,
    /** Panel folded down to a slim strip. */
    musicPlayerCollapsed: false,
    /** @type {'order' | 'shuffle' | 'loop'} */
    musicPlayMode: 'order',
    /** Playlist used as the queue ('all' = the whole library). */
    musicPlaylist: 'all',
    /** @type {Array<{ id: string, name: string, tracks: string[] }>} your playlists */
    musicPlaylists: [],

    // —— Call initiative (incoming rings) ——
    /** Characters may call the user unsolicited. Off by default. */
    callInitiativeEnabled: false,
    callInitiativeIntervalMin: 240,
    callInitiativeIntervalMax: 600,
    callInitiativeChance: 0.2,
    callInitiativeStartupGraceSec: 120,
    callInitiativeCooldownSec: 420,
    callInitiativeOnlyWhenIdle: true,
    callInitiativeIdleSeconds: 90,
    callInitiativePauseDuringGeneration: true,
    callInitiativePauseWhilePhoneOpen: false,
    callInitiativeRequireTabVisible: true,
    callInitiativeMaxPerHour: 1,
    callInitiativeMaxPerDay: 4,
    /** Skip if already on a call / ringing. */
    callInitiativeSkipIfBusy: true,
    /**
     * Who may call.
     * @type {'active'|'all'|'weighted'}
     */
    callInitiativeContacts: 'active',
    callInitiativeQuietHoursEnabled: false,
    callInitiativeQuietStart: 23,
    callInitiativeQuietEnd: 8,
    /** Seconds to ring before auto-decline (0 = ring until answered/declined). */
    callInitiativeRingTimeoutSec: 45,
    /** Open the handset when an incoming call starts. */
    callInitiativeAutoOpen: true,
    /** Optional mood hint for who is calling / why (future first line). */
    callInitiativeGuidance: '',

    // —— Call memory (persist / inject / summarize) ——
    /** Inject recent call summaries into the main chat prompt. */
    injectCallMemory: false,
    /** Max stored call records kept in chat metadata. */
    callMemoryMax: 8,
    /** Max call entries injected into the prompt. */
    callMemoryInjectMax: 4,
    /** After hang-up, LLM-summarize the call and keep summary (drops full turns for tokens). */
    callSummarizeOnEnd: false,
    /** Wrapper template for call memory inject. Placeholders: {{call_list}} {{char}} {{user}} */
    callMemoryPrompt: DEFAULT_CALL_MEMORY_PROMPT,
    /** SillyTavern extension prompt position for call memory. */
    callMemoryPromptPosition: 1,
    /** SillyTavern extension prompt depth for call memory. */
    callMemoryPromptDepth: 1,

    // —— Inject context (Menu → Inject context): 'off' | 'auto' | 'manual' ——
    /** E-mails with that person feed into call prompts. */
    ctxMailToCall: 'auto',
    /** Max e-mails per call prompt (Auto). */
    ctxMailToCallMax: 6,
    /** Past calls with that person feed into their mail replies. */
    ctxCallToMail: 'auto',
    /** Past calls with that person feed into new calls. */
    ctxCallToCall: 'auto',
    /** Max past calls per prompt (Auto, both call feeds). */
    ctxCallMax: 3,
    /** Recent RINE messages with that person feed into their mail / calls: 'off' | 'auto'. */
    ctxRineToMail: 'auto',
    ctxRineToCall: 'auto',
    /** Max RINE lines per prompt. */
    ctxRineMax: 10,

    // —— Story clock ——
    /** manual | realtime (X real minutes = 1 story hour) | messages (X messages = 1 story hour) */
    storyClockFlow: 'manual',
    storyClockRealMinutes: 10,
    storyClockMessages: 4,
    /** Hour Sleep wakes you at. */
    storyClockWakeHour: 7,
    /** Tell the AI the story date and time. */
    /** Send the story date and time with every prompt (chat, mail, calls, RINE). */
    storyClockInject: true,
    storyClockInjectDepth: 1,
    /** Phone clocks show story time when this chat has one. */
    storyClockOnPhone: true,
    /** Chat messages carry their story time, shown beside the real timestamp. */
    storyClockOnMessages: true,

    // —— Mail immersion ——
    /** Ask for tappable [[keywords]] in character mail (the VN's Phone Trigger). */
    mailKeywords: true,
    /** prefill: tapping a keyword drafts your reply in compose; send: sends it right away. */
    keywordTapMode: 'prefill',
    /** "Receiving…" bar when mail arrives with the phone open. */
    mailReceiveAnim: true,
    /** SG001 mail screens: 'classic' (the VN's white look) or 'dark' (navy LCD) */
    mailTheme: 'classic',
    /** Smartphone mail screens (generic and SG-001): 'classic' (the VN's white look) or 'dark' (navy LCD) */
    smartMailTheme: 'classic',
    /** Characters may send photos (PHOTO: lines; rendered by image generation if available). */
    charPhotos: false,
    /** Max stored size of an attached photo, in KB. */
    mailPhotoMaxKb: 300,

    // —— Worldline mechanics ——
    /** A D-Mail that contradicts an earlier one cancels it (divergence returns). */
    dmailCancels: true,
    /** After a D-Mail changes the past, rewrite recent mail to match (old versions kept as Reading Steiner ghosts). */
    dmailRewriteRecords: false,
    /** After the past changes, rewrite the chat's last messages to match (old text kept, ◇ shows it; undone with the change). */
    /** The worldline map's Shift: play the meter cutscene, and change the story (soft: you approve each step). */
    manualShiftCutscene: true,
    manualShiftStory: true,
    dmailRewriteChat: false,
    /** How many of the chat's last messages that rewrite looks at. */
    dmailRewriteChatCount: 8,
    /** Count how many times each convergence point was reached (updated on leaps). */
    convergenceLog: false,
    /** Field crossings and a target reading get a quiet flourish. */
    divergenceMilestones: false,
    /** Optional target reading, e.g. "1.048596" (empty = none). */
    divergenceTarget: '',

    // —— Consequences & closeness ——
    /** Note mail you leave unread and calls you miss (story hours). */
    ignoreConsequences: false,
    ignoreThresholdHours: 3,
    /** Track closeness per contact from your mail choices. */
    mailCloseness: false,

    // —— Fake call ——
    fakeCallEnabled: true,
    /** hidden (prompt note for the next turn) | visible (/comment line) */
    fakeCallNote: 'hidden',

    // —— Amadeus (memory copies) ——
    amadeusEnabled: true,
    /** Copies' calls go through the chat preset (they see the story as it happens around you). */
    amadeusChatPreset: true,
    // No expression sprites: show the card's picture on calls (off: the neuro-visualizer).
    amadeusCardFeed: false,
    /** Copies call you on their own (more often than people do), even with call initiative off. */
    amadeusInitiative: true,
    /** After a talk, a copy may ring you about the thing it wanted to ask. */
    amadeusRingAbout: true,
    /** Caps on copies ringing you (all copies together). */
    amadeusRingPerHour: 2,
    amadeusRingPerDay: 6,
    /** Copies glance at your phone (mail, RINE) during a call unless you lock it. */
    amadeusPeek: false,
    /** Worldline shifts leave a copy's memories as they were (it remembers the old world). */
    amadeusMemoriesSurviveShift: false,
    /** DURPA, STRATFOC and governments want Amadeus. */
    amadeusFactions: false,
    /** Making a copy sets a convergence point toward a tragedy tied to whose memories it holds. */
    amadeusTragedy: false,

    // —— RINE (messenger app) ——
    rineEnabled: true,
    /** New chats ask (when the phone first opens) whether the story has RINE. */
    rineAskOnNewChat: true,
    /** D-RINE: a PhoneWave chat in RINE for D-Mails (while D-Mail is on). */
    drineEnabled: true,
    /** Most bubbles in one reply (groups may go a little over). */
    rineMaxBubbles: 4,
    /** 1 = normal typing pace, 2 = twice as fast, 0 = instant. */
    rineTypingSpeed: 1,
    /** Seconds of quiet after your last bubble (or keystroke) before characters answer. 0 = at once. */
    rineReplyDelay: 3,
    /** Sound for new RINE messages: a synth id, 'mail' (the mail tone) or one of your sounds. */
    rineToneId: 'blip',
    /** Your uploaded stamps: [{ id, name, description, url }]. */
    rineStamps: [],
    /** % of character initiative that arrives as a RINE message instead of a mail. */
    rineInitiativeShare: 50,
    /** Characters can send RINE messages from the main chat with <rine> tags. */
    rineInChat: true,
    /** Recent RINE lines with the speaking character go into the main chat's prompt. */
    rineMemory: true,
    rineMemoryLines: 8,
    rineMemoryDepth: 2,

    // —— Board (textboard app) ——
    boardEnabled: true,
    browserEnabled: true,
    browserEngine: 'Kensaku',
    browserCharacters: true,
    browserDesign: false,
    browserDesignLevel: 'light',
    browserInject: true,
    browserShowTag: true,
    boardName: '@channel',
    /** Board generation knows the story (chat summary, worldline, clock). */
    boardStoryAware: false,
    /** A recurring poster who claims to be from the future. */
    boardTraveler: false,
    boardTravelerHandle: 'Traveler◆T1t0r',
    /** Characters post too (in their own voice, under their own handles). */
    boardCharacters: true,

    // —— TIPS ——
    tipsEnabled: false,
    /** Enabled category ids (see TIPS_CATEGORIES in lib/tips.js). */
    tipsCategories: ['science', 'otaku', 'internet'],
    /** Comma-separated extra categories. */
    tipsCustomCategories: '',
    /** Check for new terms every N character messages. */
    tipsEvery: 4,

    // —— Lab members ——
    labMembersInject: false,
});

export const FLIP_MS = 680;
