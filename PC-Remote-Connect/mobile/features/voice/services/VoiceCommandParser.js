import { VOICE_INTENT_TYPES } from '@pc-remote-connect/shared';

const EN_PATTERNS = [
  { regex: /^(open|go to|show)\s+(home|dashboard)$/, intent: VOICE_INTENT_TYPES.OPEN_HOME },
  { regex: /^(open|go to|show)\s+(touchpad|mouse)$/, intent: VOICE_INTENT_TYPES.OPEN_TOUCHPAD },
  { regex: /^(open|go to|show)\s+(keyboard|typing)$/, intent: VOICE_INTENT_TYPES.OPEN_KEYBOARD },
  { regex: /^(open|go to|show)\s+(screen|screen preview|mirror)$/, intent: VOICE_INTENT_TYPES.OPEN_SCREEN },
  { regex: /^(play|pause|play pause|toggle playback|resume media)$/, intent: VOICE_INTENT_TYPES.MEDIA_PLAY_PAUSE },
  { regex: /^(next|next track|skip|skip track)$/, intent: VOICE_INTENT_TYPES.MEDIA_NEXT },
  { regex: /^(previous|previous track|prev|go back track)$/, intent: VOICE_INTENT_TYPES.MEDIA_PREVIOUS },
  { regex: /^(volume up|turn up volume|louder|increase volume)$/, intent: VOICE_INTENT_TYPES.VOLUME_UP },
  { regex: /^(volume down|turn down volume|quieter|decrease volume)$/, intent: VOICE_INTENT_TYPES.VOLUME_DOWN },
  { regex: /^(mute|mute volume|silence)$/, intent: VOICE_INTENT_TYPES.MUTE },
  { regex: /^(unmute|unmute volume)$/, intent: VOICE_INTENT_TYPES.UNMUTE },
  { regex: /^(scroll up|page up)$/, intent: VOICE_INTENT_TYPES.SCROLL_UP },
  { regex: /^(scroll down|page down)$/, intent: VOICE_INTENT_TYPES.SCROLL_DOWN },
  { regex: /^(pc status|check status|system status|how is my pc)$/, intent: VOICE_INTENT_TYPES.PC_STATUS },
  {
    regex: /^(disconnect pc|disconnect from pc|end session)$/,
    intent: VOICE_INTENT_TYPES.DISCONNECT_PC,
    requiresConfirmation: true,
  },
];

// Extensible Amharic command phrase dictionary (ready when am-ET ASR engine is selected on device)
const AM_PATTERNS = [
  { regex: /^(መነሻ|ዋና ገጽ)(\s*ክፈት)?$/, intent: VOICE_INTENT_TYPES.OPEN_HOME },
  { regex: /^(ተችፓድ|ማውዝ)(\s*ክፈት)?$/, intent: VOICE_INTENT_TYPES.OPEN_TOUCHPAD },
  { regex: /^(ኪቦርድ)(\s*ክፈት)?$/, intent: VOICE_INTENT_TYPES.OPEN_KEYBOARD },
  { regex: /^(ስክሪን|እስክሪን)(\s*ክፈት)?$/, intent: VOICE_INTENT_TYPES.OPEN_SCREEN },
  { regex: /^(አጫውት|አቁም|ለውጥ)$/, intent: VOICE_INTENT_TYPES.MEDIA_PLAY_PAUSE },
  { regex: /^(ቀጣይ|ቀጣይ ትራክ)$/, intent: VOICE_INTENT_TYPES.MEDIA_NEXT },
  { regex: /^(ቀዳሚ|ተመለስ ትራክ)$/, intent: VOICE_INTENT_TYPES.MEDIA_PREVIOUS },
  { regex: /^(ድምፅ ጨምር|ድምጽ ጨምር)$/, intent: VOICE_INTENT_TYPES.VOLUME_UP },
  { regex: /^(ድምፅ ቀንስ|ድምጽ ቀንስ)$/, intent: VOICE_INTENT_TYPES.VOLUME_DOWN },
  { regex: /^(ድምፅ አጥፋ|ድምጽ ዝጋ)$/, intent: VOICE_INTENT_TYPES.MUTE },
  { regex: /^(ወደ ላይ ሸብልል)$/, intent: VOICE_INTENT_TYPES.SCROLL_UP },
  { regex: /^(ወደ ታች ሸብልል)$/, intent: VOICE_INTENT_TYPES.SCROLL_DOWN },
  { regex: /^(የፒሲ ሁኔታ|ሁኔታ)$/, intent: VOICE_INTENT_TYPES.PC_STATUS },
  {
    regex: /^(ፒሲ አቋርጥ|ግንኙነት አቋርጥ)$/,
    intent: VOICE_INTENT_TYPES.DISCONNECT_PC,
    requiresConfirmation: true,
  },
];

export const VOICE_SUPPORTED_COMMANDS = Object.freeze([
  'Open Home',
  'Open Touchpad',
  'Open Keyboard',
  'Open Screen Preview',
  'Play / Pause',
  'Next Track',
  'Previous Track',
  'Volume Up',
  'Volume Down',
  'Mute / Unmute',
  'Scroll Up / Scroll Down',
  'PC Status',
  'Disconnect PC',
]);

/**
 * Strictly parses recognized speech against an explicit allowlist of safe app/remote intents.
 * Rejects arbitrary sentences or shell-like phrases safely.
 */
export function parseVoiceCommand(rawTranscript, locale = 'en') {
  if (typeof rawTranscript !== 'string') {
    return { matched: false, intent: null, transcript: '' };
  }

  const normalized = rawTranscript
    .toLowerCase()
    .replace(/[.,!?;:'"()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) {
    return { matched: false, intent: null, transcript: '' };
  }

  const patterns = locale === 'am' ? [...AM_PATTERNS, ...EN_PATTERNS] : [...EN_PATTERNS, ...AM_PATTERNS];
  for (const entry of patterns) {
    if (entry.regex.test(normalized)) {
      return {
        matched: true,
        intent: entry.intent,
        requiresConfirmation: Boolean(entry.requiresConfirmation),
        transcript: rawTranscript.trim(),
      };
    }
  }

  return {
    matched: false,
    intent: null,
    requiresConfirmation: false,
    transcript: rawTranscript.trim(),
  };
}
