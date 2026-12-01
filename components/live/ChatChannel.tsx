"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useChat, useLocalParticipant, useParticipants } from "@livekit/components-react";
import {
  AtSign,
  BellOff,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  MessageSquareOff,
  Minimize2,
  Paperclip,
  Reply,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";

import {
  encodeLiveChatMessage,
  formatBytes,
  isParticipantHost,
  LiveChatAttachment,
  LiveChatMention,
  LiveChatReplyRef,
  messageMentionsUser,
  parseLiveChatMessage,
  resolveUploadUrl,
  splitTextByMentions,
  summarizeForReply,
} from "./live-chat-codec";
import { uploadLiveChatAttachment } from "@/services/api";

interface ChatChannelProps {
  scheduleId: string;
  isOpen: boolean;
  onClose: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  currentUserName?: string;
  replyTarget?: LiveChatReplyRef | null;
  onClearReplyTarget?: () => void;
  popupsMutedInPresentation?: boolean;
  isHost?: boolean;
  commentsDisabled?: boolean;
  onToggleComments?: () => void;
}

const QUICK_REACTIONS = ["👍", "❤️", "😂", "👏", "🔥", "🎉"];

function ChatAttachmentCard({ attachment }: { attachment: LiveChatAttachment }) {
  const href = resolveUploadUrl(attachment.url);

  if (attachment.kind === "image") {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 block overflow-hidden rounded-xl border border-zinc-700/70 bg-zinc-950/70 transition hover:border-zinc-500"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={href}
          alt={attachment.name}
          className="max-h-56 w-full object-cover"
        />
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] text-zinc-300">
          <span className="truncate font-medium">{attachment.name}</span>
          <span className="shrink-0 text-zinc-500">{formatBytes(attachment.size)}</span>
        </div>
      </a>
    );
  }

  const isPdf = attachment.kind === "pdf";
  const isSheet = /\.(xls|xlsx|csv)$/i.test(attachment.name);
  const Icon = isSheet ? FileSpreadsheet : FileText;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      download={attachment.name}
      className="mt-2 flex items-center gap-2.5 rounded-xl border border-zinc-700/70 bg-zinc-950/60 px-3 py-2 text-left transition hover:border-zinc-500 hover:bg-zinc-900"
    >
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
          isPdf
            ? "bg-rose-500/15 text-rose-400"
            : isSheet
              ? "bg-emerald-500/15 text-emerald-400"
              : "bg-sky-500/15 text-sky-400"
        }`}
      >
        <Icon size={16} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-zinc-100">{attachment.name}</p>
        <p className="text-[10px] text-zinc-400">
          {attachment.kind.toUpperCase()} · {formatBytes(attachment.size)}
        </p>
      </div>
      <Download size={14} className="shrink-0 text-zinc-400" />
    </a>
  );
}

export const ChatChannel: React.FC<ChatChannelProps> = ({
  scheduleId,
  isOpen,
  onClose,
  isFullscreen = false,
  onToggleFullscreen,
  currentUserName,
  replyTarget: externalReplyTarget,
  onClearReplyTarget,
  popupsMutedInPresentation = false,
  isHost = false,
  commentsDisabled = false,
  onToggleComments,
}) => {
  const { chatMessages, send, isSending } = useChat();
  const { localParticipant } = useLocalParticipant();
  const participants = useParticipants();

  const [messageText, setMessageText] = useState("");
  const [replyTarget, setReplyTarget] = useState<LiveChatReplyRef | null>(null);
  const [selectedMentions, setSelectedMentions] = useState<LiveChatMention[]>([]);
  const [pendingAttachment, setPendingAttachment] = useState<LiveChatAttachment | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (externalReplyTarget) {
      setReplyTarget(externalReplyTarget);
      if (
        externalReplyTarget.senderName &&
        !messageText.toLowerCase().includes(`@${externalReplyTarget.senderName.toLowerCase()}`)
      ) {
        setMessageText((prev) => `@${externalReplyTarget.senderName} ${prev}`);
      }
      inputRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalReplyTarget]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chatMessages, isOpen]);

  const mentionCandidates = useMemo(() => {
    const others = participants
      .filter((p) => p.identity !== localParticipant.identity)
      .map((p) => ({
        identity: p.identity,
        name: p.name || p.identity,
        isHost: isParticipantHost(p),
      }));

    const list = [
      { identity: "all", name: "Everyone", isHost: false },
      ...others,
    ];

    if (!mentionQuery) return list;
    const q = mentionQuery.toLowerCase();
    return list.filter((p) => p.name.toLowerCase().includes(q));
  }, [participants, localParticipant.identity, mentionQuery]);

  if (!isOpen) return null;

  const localDisplayName = currentUserName || localParticipant.name;
  const isLockedForMe = Boolean(commentsDisabled && !isHost);

  const handleInputChange = (val: string) => {
    setMessageText(val);
    const match = val.match(/(?:^|\s)@([a-zA-Z0-9._ -]{0,24})$/);
    if (match) {
      setMentionQuery(match[1]);
      setMentionActiveIdx(0);
    } else {
      setMentionQuery(null);
    }
  };

  const insertMention = (candidate: { identity: string; name: string }) => {
    const updatedText = messageText.replace(
      /(?:^|\s)@[a-zA-Z0-9._ -]{0,24}$/,
      (full) => `${full.startsWith(" ") ? " " : ""}@${candidate.name} `,
    );
    setMessageText(
      updatedText === messageText
        ? `${messageText}${messageText && !messageText.endsWith(" ") ? " " : ""}@${candidate.name} `
        : updatedText,
    );
    setSelectedMentions((prev) =>
      prev.some((m) => m.identity === candidate.identity)
        ? prev
        : [...prev, { identity: candidate.identity, name: candidate.name }],
    );
    setMentionQuery(null);
    inputRef.current?.focus();
  };

  const handleUploadFile = async (file: File) => {
    if (!scheduleId) return;
    setUploadingFile(true);
    try {
      const res = await uploadLiveChatAttachment(scheduleId, file);
      setPendingAttachment(res.attachment);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Failed to upload attachment";
      toast.error(msg);
    } finally {
      setUploadingFile(false);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) await handleUploadFile(file);
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await handleUploadFile(file);
          break;
        }
      }
    }
  };

  const clearReply = () => {
    setReplyTarget(null);
    onClearReplyTarget?.();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedForMe) return;
    const trimmed = messageText.trim();
    if ((!trimmed && !pendingAttachment) || isSending || uploadingFile) return;

    try {
      const activeMentions = selectedMentions.filter((m) =>
        trimmed.toLowerCase().includes(`@${m.name.toLowerCase()}`),
      );
      const payload = encodeLiveChatMessage({
        text: trimmed,
        replyTo: replyTarget ?? undefined,
        mentions: activeMentions.length > 0 ? activeMentions : undefined,
        attachment: pendingAttachment ?? undefined,
      });
      await send(payload);
      setMessageText("");
      setPendingAttachment(null);
      setSelectedMentions([]);
      setMentionQuery(null);
      clearReply();
    } catch (err) {
      console.error("Failed to send chat message:", err);
      toast.error("Failed to send message");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (mentionQuery !== null && mentionCandidates.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionActiveIdx((i) => (i + 1) % mentionCandidates.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionActiveIdx((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length);
      } else if (e.key === "Tab" || e.key === "Enter") {
        e.preventDefault();
        insertMention(mentionCandidates[mentionActiveIdx] || mentionCandidates[0]);
      } else if (e.key === "Escape") {
        setMentionQuery(null);
      }
    }
  };

  const handleQuickReaction = async (emoji: string) => {
    if (isSending || isLockedForMe) return;
    try {
      await send(encodeLiveChatMessage({ text: emoji }));
    } catch (err) {
      console.error("Failed to send reaction:", err);
    }
  };

  const panelSizeClass = isFullscreen
    ? "w-full h-[100dvh] z-[115] fixed inset-0 bg-zinc-900"
    : "absolute inset-0 md:relative md:inset-auto z-40 w-full md:w-80 lg:w-96 shrink-0 h-full";

  return (
    <div
      className={`flex flex-col min-h-0 bg-zinc-900 border-l border-zinc-800 shadow-2xl overflow-hidden transition-all duration-300 ${panelSizeClass}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800 bg-zinc-950/60 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <MessageSquare size={18} className="text-primary shrink-0" />
          <h3 className="text-sm font-semibold text-white tracking-wide truncate">
            Live Chat
          </h3>
          <span className="text-[11px] bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded-full font-mono">
            {chatMessages.length}
          </span>
          {popupsMutedInPresentation && (
            <span
              className="hidden sm:inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800/80 px-2 py-0.5 text-[10px] font-medium text-zinc-300"
              title="Message popups are muted during presentation mode in your Settings"
            >
              <BellOff size={10} /> Popups muted
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isHost && onToggleComments && (
            <button
              type="button"
              onClick={onToggleComments}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                commentsDisabled
                  ? "bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30"
                  : "bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-700"
              }`}
              title={
                commentsDisabled
                  ? "Enable comments for students"
                  : "Disable comments for students"
              }
            >
              {commentsDisabled ? <MessageSquareOff size={13} /> : <MessageSquare size={13} />}
              <span className="hidden sm:inline">
                {commentsDisabled ? "Muted" : "Comments On"}
              </span>
            </button>
          )}
          {onToggleFullscreen && (
            <button
              onClick={onToggleFullscreen}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              title={isFullscreen ? "Exit Fullscreen Chat" : "Expand Chat Fullscreen"}
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          )}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            title="Close Chat"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Messages Container */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 scrollbar-thin scrollbar-thumb-zinc-800 scrollbar-track-transparent"
      >
        {chatMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-zinc-500 py-10 px-4">
            <MessageSquare size={32} className="text-zinc-700 mb-3 opacity-60" />
            <p className="text-sm font-medium text-zinc-300">No messages yet</p>
            <p className="text-xs text-zinc-500 mt-1 max-w-[230px]">
              Say hello, type <span className="text-zinc-300 font-semibold">@name</span> to tag
              someone, reply, or share images, PDFs, and Word docs!
            </p>
          </div>
        ) : (
          chatMessages.map((msg, idx) => {
            const isLocal = msg.from?.identity === localParticipant.identity;
            const senderName = msg.from?.name || (isLocal ? localDisplayName : "Unknown") || "Participant";
            const fromHost = isParticipantHost(msg.from);
            const fallbackId = msg.id || `${msg.timestamp}_${idx}`;
            const parsed = parseLiveChatMessage(msg.message, fallbackId);
            const isTaggedMe =
              !isLocal &&
              messageMentionsUser(parsed, localParticipant.identity, localDisplayName);

            const timeString = new Date(msg.timestamp).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });

            const segments = splitTextByMentions(
              parsed.text,
              parsed.mentions,
              localDisplayName,
            );

            return (
              <div
                key={msg.id || parsed.id || idx}
                className={`group flex flex-col ${isLocal ? "items-end" : "items-start"}`}
              >
                <div className="flex items-center gap-1.5 mb-1 px-1">
                  <span className={`text-xs font-semibold ${isLocal ? "text-blue-400" : "text-zinc-300"}`}>
                    {isLocal ? "You" : senderName}
                  </span>
                  {fromHost && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      <ShieldCheck size={9} /> HOST
                    </span>
                  )}
                  {isTaggedMe && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-400 text-zinc-950">
                      <AtSign size={9} /> TAGGED YOU
                    </span>
                  )}
                  <span className="text-[10px] text-zinc-500">{timeString}</span>
                </div>

                <div className={`relative max-w-[88%] ${isLocal ? "items-end" : "items-start"} flex flex-col`}>
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                      isTaggedMe
                        ? "bg-amber-500/10 text-zinc-100 border border-amber-400/60 rounded-tl-sm"
                        : isLocal
                          ? "bg-primary text-white rounded-tr-sm"
                          : "bg-zinc-800/90 text-zinc-200 border border-zinc-700/50 rounded-tl-sm"
                    }`}
                  >
                    {parsed.replyTo && (
                      <div
                        className={`mb-2 rounded-lg border-l-2 px-2.5 py-1 text-[11px] ${
                          isLocal
                            ? "border-white/60 bg-black/20 text-white/90"
                            : "border-primary bg-zinc-950/60 text-zinc-300"
                        }`}
                      >
                        <span className="font-bold">Replying to {parsed.replyTo.senderName}</span>
                        <p className="truncate opacity-80">{parsed.replyTo.excerpt}</p>
                      </div>
                    )}

                    {parsed.text && (
                      <div className="break-words leading-relaxed whitespace-pre-wrap">
                        {segments.map((seg, segIdx) =>
                          seg.isMention ? (
                            <span
                              key={segIdx}
                              className={`mx-0.5 inline-block rounded px-1.5 py-0.5 text-xs font-bold ${
                                isLocal
                                  ? "bg-black/25 text-white"
                                  : seg.isMe
                                    ? "bg-amber-400/25 text-amber-300 ring-1 ring-amber-400/40"
                                    : "bg-sky-500/20 text-sky-300"
                              }`}
                            >
                              {seg.text}
                            </span>
                          ) : (
                            <React.Fragment key={segIdx}>{seg.text}</React.Fragment>
                          ),
                        )}
                      </div>
                    )}

                    {parsed.attachment && <ChatAttachmentCard attachment={parsed.attachment} />}
                  </div>

                  {/* Quick reply action under bubble */}
                  {!isLockedForMe && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTarget({
                          id: parsed.id,
                          senderName,
                          excerpt: summarizeForReply(parsed),
                        });
                        if (!isLocal && msg.from?.identity) {
                          setSelectedMentions((prev) =>
                            prev.some((m) => m.identity === msg.from!.identity)
                              ? prev
                              : [...prev, { identity: msg.from!.identity, name: senderName }],
                          );
                          setMessageText((prev) =>
                            prev.toLowerCase().includes(`@${senderName.toLowerCase()}`)
                              ? prev
                              : `@${senderName} ${prev}`,
                          );
                        }
                        inputRef.current?.focus();
                      }}
                      className="mt-1 inline-flex items-center gap-1 px-1 text-[10px] font-medium text-zinc-500 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 hover:text-zinc-200 transition"
                    >
                      <Reply size={10} /> Reply
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Host notice when student comments are disabled */}
      {isHost && commentsDisabled && (
        <div className="flex items-center justify-between gap-2 border-t border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200 shrink-0">
          <span className="truncate font-medium">
            Student comments are disabled
          </span>
          {onToggleComments && (
            <button
              type="button"
              onClick={onToggleComments}
              className="shrink-0 font-bold text-rose-300 hover:text-white underline"
            >
              Enable
            </button>
          )}
        </div>
      )}

      {isLockedForMe ? (
        <div className="flex items-center justify-center gap-2 border-t border-zinc-800 bg-zinc-950/90 px-4 py-4 text-xs text-zinc-400 shrink-0">
          <Lock size={14} className="text-rose-400 shrink-0" />
          <span>Comments have been disabled by the presenter</span>
        </div>
      ) : (
        <>
          {/* Quick Emoji Reactions */}
          <div className="px-3 py-1.5 border-t border-zinc-800/60 bg-zinc-900/40 flex items-center justify-between gap-1 shrink-0">
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => void handleQuickReaction(emoji)}
                className="text-base hover:scale-125 active:scale-95 transition-transform p-1.5 rounded-lg hover:bg-zinc-800/70"
                title={`Send ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* Composer Stack (Mentions Popover + Reply Bar + Pending File + Input) */}
          <div className="relative p-3 bg-zinc-950/75 border-t border-zinc-800 shrink-0 space-y-2">
        {/* @Mention Autocomplete Popover */}
        {mentionQuery !== null && mentionCandidates.length > 0 && (
          <div className="absolute bottom-full left-3 right-3 mb-2 max-h-48 overflow-y-auto rounded-xl border border-zinc-700 bg-zinc-900 p-1.5 shadow-2xl z-20">
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Tag participant
            </p>
            {mentionCandidates.map((cand, idx) => (
              <button
                key={cand.identity}
                type="button"
                onClick={() => insertMention(cand)}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                  idx === mentionActiveIdx
                    ? "bg-primary text-white"
                    : "text-zinc-200 hover:bg-zinc-800"
                }`}
              >
                <span className="flex items-center gap-1.5 truncate font-medium">
                  <AtSign size={12} className="shrink-0 opacity-70" />
                  {cand.name}
                </span>
                {cand.isHost && (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                    HOST
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Active Reply Banner */}
        {replyTarget && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-700/80 bg-zinc-900 px-3 py-1.5 text-xs">
            <div className="min-w-0">
              <span className="font-semibold text-primary">Replying to {replyTarget.senderName}</span>
              <p className="truncate text-[11px] text-zinc-400">{replyTarget.excerpt}</p>
            </div>
            <button
              type="button"
              onClick={clearReply}
              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Pending Attachment Preview */}
        {pendingAttachment && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <Paperclip size={13} className="shrink-0 text-primary" />
              <span className="truncate font-medium text-zinc-100">{pendingAttachment.name}</span>
              <span className="shrink-0 text-[10px] text-zinc-400">
                {formatBytes(pendingAttachment.size)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPendingAttachment(null)}
              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
        )}

        <form onSubmit={handleSend} className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv"
            onChange={handleFileInputChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={uploadingFile}
            onClick={() => fileInputRef.current?.click()}
            title="Send image, PDF, Word doc, or spreadsheet"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-300 transition hover:border-zinc-500 hover:text-white disabled:opacity-50"
          >
            {uploadingFile ? <Loader2 size={16} className="animate-spin" /> : <Paperclip size={16} />}
          </button>

          <button
            type="button"
            onClick={() => {
              const nextVal = messageText.endsWith(" ") || !messageText
                ? `${messageText}@`
                : `${messageText} @`;
              handleInputChange(nextVal);
              inputRef.current?.focus();
            }}
            title="Tag a participant (@mention)"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-300 transition hover:border-zinc-500 hover:text-white"
          >
            <AtSign size={16} />
          </button>

          <input
            ref={inputRef}
            type="text"
            value={messageText}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder="Message or @tag..."
            className="h-10 min-w-0 flex-1 bg-zinc-900 text-sm text-white caret-white placeholder:text-zinc-400 px-3.5 rounded-xl border border-zinc-600/80 focus:outline-none focus:border-primary focus:bg-zinc-950 focus:ring-1 focus:ring-primary/50 [color-scheme:dark] transition-all"
            disabled={isSending}
          />

          <button
            type="submit"
            disabled={(!messageText.trim() && !pendingAttachment) || isSending || uploadingFile}
            className="flex h-10 w-10 shrink-0 items-center justify-center bg-primary hover:bg-primary/90 disabled:opacity-40 text-white rounded-xl transition-all active:scale-95 shadow-md"
          >
            {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </form>
      </div>
        </>
      )}
    </div>
  );
};
