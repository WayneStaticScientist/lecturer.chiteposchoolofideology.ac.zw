export interface LiveChatMention {
  identity: string;
  name: string;
}

export interface LiveChatAttachment {
  url: string;
  name: string;
  mimeType: string;
  size: number;
  kind: "image" | "pdf" | "doc" | "file";
}

export interface LiveChatReplyRef {
  id: string;
  senderName: string;
  excerpt: string;
}

export interface LiveChatPayload {
  __chitepoChat: 1;
  id: string;
  text: string;
  replyTo?: LiveChatReplyRef;
  mentions?: LiveChatMention[];
  attachment?: LiveChatAttachment;
}

export interface ParsedLiveChatMessage {
  id: string;
  text: string;
  replyTo?: LiveChatReplyRef;
  mentions: LiveChatMention[];
  attachment?: LiveChatAttachment;
}

export interface LiveChatPreferences {
  disableLiveChatPopupsInPresentation: boolean;
  notifyOnLiveMentionDuringPresentation: boolean;
}

export const DEFAULT_LIVE_PREFS: LiveChatPreferences = {
  disableLiveChatPopupsInPresentation: false,
  notifyOnLiveMentionDuringPresentation: true,
};

export const LIVE_PREFS_STORAGE_KEY = "chitepo_live_prefs";

export function readCachedLivePreferences(): LiveChatPreferences {
  if (typeof window === "undefined") return DEFAULT_LIVE_PREFS;
  try {
    const raw = window.localStorage.getItem(LIVE_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_LIVE_PREFS;
    const parsed = JSON.parse(raw) as Partial<LiveChatPreferences>;
    return {
      disableLiveChatPopupsInPresentation: Boolean(parsed.disableLiveChatPopupsInPresentation),
      notifyOnLiveMentionDuringPresentation:
        parsed.notifyOnLiveMentionDuringPresentation !== false,
    };
  } catch {
    return DEFAULT_LIVE_PREFS;
  }
}

export function writeCachedLivePreferences(prefs: LiveChatPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LIVE_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function createChatMessageId(): string {
  return `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function encodeLiveChatMessage(input: {
  text: string;
  replyTo?: LiveChatReplyRef;
  mentions?: LiveChatMention[];
  attachment?: LiveChatAttachment;
}): string {
  const payload: LiveChatPayload = {
    __chitepoChat: 1,
    id: createChatMessageId(),
    text: input.text,
    ...(input.replyTo ? { replyTo: input.replyTo } : {}),
    ...(input.mentions && input.mentions.length > 0 ? { mentions: input.mentions } : {}),
    ...(input.attachment ? { attachment: input.attachment } : {}),
  };
  return JSON.stringify(payload);
}

export function parseLiveChatMessage(raw: string, fallbackId: string): ParsedLiveChatMessage {
  const trimmed = (raw || "").trim();
  if (trimmed.startsWith("{") && trimmed.includes('"__chitepoChat"')) {
    try {
      const obj = JSON.parse(trimmed) as Partial<LiveChatPayload>;
      if (obj && obj.__chitepoChat === 1) {
        return {
          id: typeof obj.id === "string" && obj.id ? obj.id : fallbackId,
          text: typeof obj.text === "string" ? obj.text : "",
          replyTo:
            obj.replyTo && typeof obj.replyTo.senderName === "string"
              ? {
                  id: String(obj.replyTo.id || ""),
                  senderName: obj.replyTo.senderName,
                  excerpt: String(obj.replyTo.excerpt || ""),
                }
              : undefined,
          mentions: Array.isArray(obj.mentions)
            ? obj.mentions.filter(
                (m): m is LiveChatMention =>
                  Boolean(m && typeof m.identity === "string" && typeof m.name === "string"),
              )
            : [],
          attachment:
            obj.attachment && typeof obj.attachment.url === "string"
              ? obj.attachment
              : undefined,
        };
      }
    } catch {
      // fall through to plain text
    }
  }
  return {
    id: fallbackId,
    text: raw,
    mentions: [],
  };
}

export function messageMentionsUser(
  parsed: ParsedLiveChatMessage,
  localIdentity?: string,
  localName?: string,
): boolean {
  const normalizedName = (localName || "").trim().toLowerCase();
  const normalizedText = (parsed.text || "").toLowerCase();

  if (parsed.mentions.some((m) => m.identity === "all" || m.name.toLowerCase() === "everyone")) {
    return true;
  }
  if (localIdentity && parsed.mentions.some((m) => m.identity === localIdentity)) {
    return true;
  }
  if (normalizedText.includes("@everyone") || normalizedText.includes("@all")) {
    return true;
  }
  if (normalizedName && normalizedText.includes(`@${normalizedName}`)) {
    return true;
  }
  return false;
}

export function resolveUploadUrl(url: string): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  const apiBase =
    (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_API_URL : "") || "";
  const origin = apiBase.replace(/\/api\/v1\/?$/, "");
  if (!origin) return url;
  return `${origin}${url.startsWith("/") ? url : `/${url}`}`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function summarizeForReply(parsed: ParsedLiveChatMessage): string {
  const txt = parsed.text.trim();
  if (txt) return txt.length > 80 ? `${txt.slice(0, 77)}...` : txt;
  if (parsed.attachment) return `Attachment: ${parsed.attachment.name}`;
  return "Message";
}

export interface MentionSegment {
  text: string;
  isMention: boolean;
  isMe: boolean;
}

export function splitTextByMentions(
  text: string,
  mentions: LiveChatMention[],
  localName?: string,
): MentionSegment[] {
  if (!text) return [];
  const tokenCandidates = new Set<string>(["@everyone", "@all"]);
  for (const m of mentions) {
    if (m.name.trim()) tokenCandidates.add(`@${m.name.trim()}`);
  }
  if (localName?.trim()) {
    tokenCandidates.add(`@${localName.trim()}`);
  }

  const escaped = Array.from(tokenCandidates)
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

  if (escaped.length === 0) return [{ text, isMention: false, isMe: false }];

  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);
  const normalizedLocal = localName?.trim().toLowerCase() || "";

  return parts
    .filter((p) => p.length > 0)
    .map((part) => {
      const lower = part.toLowerCase();
      const isMention = Array.from(tokenCandidates).some((c) => c.toLowerCase() === lower);
      const isMe =
        isMention &&
        (lower === "@everyone" ||
          lower === "@all" ||
          (normalizedLocal.length > 0 && lower === `@${normalizedLocal}`));
      return { text: part, isMention, isMe };
    });
}

export function isParticipantHost(participant?: { metadata?: string; name?: string } | null): boolean {
  if (!participant) return false;
  try {
    if (participant.metadata) {
      const meta = JSON.parse(participant.metadata) as { role?: string; roles?: string[] };
      if (meta.role === "lecturer" || meta.role === "admin") return true;
      if (Array.isArray(meta.roles) && (meta.roles.includes("lecturer") || meta.roles.includes("admin"))) {
        return true;
      }
    }
  } catch {
    if (participant.name?.toLowerCase().includes("lecturer")) return true;
  }
  return false;
}

export function playMentionChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, gainPeak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    playTone(659.25, now, 0.14, 0.07);
    playTone(880, now + 0.11, 0.2, 0.08);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 500);
  } catch {
    // ignore audio restrictions
  }
}
