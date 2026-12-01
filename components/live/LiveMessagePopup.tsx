"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AtSign,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  MessageSquare,
  Paperclip,
  Reply,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  formatBytes,
  LiveChatAttachment,
  ParsedLiveChatMessage,
  resolveUploadUrl,
  splitTextByMentions,
  summarizeForReply,
} from "./live-chat-codec";

export interface LivePopupItem {
  popupId: string;
  messageId: string;
  senderIdentity: string;
  senderName: string;
  fromHost: boolean;
  timestamp: number;
  parsed: ParsedLiveChatMessage;
  isMentioned: boolean;
}

interface LiveMessagePopupProps {
  popups: LivePopupItem[];
  localUserName?: string;
  onDismiss: (popupId: string) => void;
  onQuickReply: (
    item: LivePopupItem,
    replyText: string,
    attachment?: LiveChatAttachment,
  ) => Promise<void>;
  onOpenChat: (replyTo?: LivePopupItem) => void;
  onUploadAttachment?: (file: File) => Promise<LiveChatAttachment | null>;
  canReply?: boolean;
}

function AttachmentBadge({ attachment }: { attachment: LiveChatAttachment }) {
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
          className="max-h-36 w-full object-cover"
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
      className="mt-2 flex items-center gap-2.5 rounded-xl border border-zinc-700/70 bg-zinc-950/70 px-3 py-2 text-left transition hover:border-zinc-500 hover:bg-zinc-900"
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

function LivePopupCard({
  item,
  localUserName,
  onDismiss,
  onQuickReply,
  onOpenChat,
  onUploadAttachment,
  canReply = true,
}: {
  item: LivePopupItem;
  localUserName?: string;
  onDismiss: (popupId: string) => void;
  onQuickReply: LiveMessagePopupProps["onQuickReply"];
  onOpenChat: LiveMessagePopupProps["onOpenChat"];
  onUploadAttachment?: LiveMessagePopupProps["onUploadAttachment"];
  canReply?: boolean;
}) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState(`@${item.senderName} `);
  const [pendingAttachment, setPendingAttachment] = useState<LiveChatAttachment | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [hovered, setHovered] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const replyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (replyOpen) replyInputRef.current?.focus();
  }, [replyOpen]);

  useEffect(() => {
    if (hovered || replyOpen || sending || uploading) return;
    const timeoutMs = item.isMentioned ? 12000 : 8000;
    const timer = window.setTimeout(() => {
      onDismiss(item.popupId);
    }, timeoutMs);
    return () => window.clearTimeout(timer);
  }, [hovered, replyOpen, sending, uploading, item.isMentioned, item.popupId, onDismiss]);

  const segments = splitTextByMentions(
    item.parsed.text,
    item.parsed.mentions,
    localUserName,
  );

  const initials = item.senderName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join("") || "?";

  const timeLabel = new Date(item.timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onUploadAttachment) return;
    setUploading(true);
    try {
      const uploaded = await onUploadAttachment(file);
      if (uploaded) setPendingAttachment(uploaded);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!replyText.trim() && !pendingAttachment) || sending || uploading) return;
    setSending(true);
    try {
      await onQuickReply(item, replyText.trim(), pendingAttachment ?? undefined);
      onDismiss(item.popupId);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`pointer-events-auto w-[340px] sm:w-[375px] overflow-hidden rounded-2xl border p-3.5 shadow-2xl backdrop-blur-xl transition-all duration-200 animate-in slide-in-from-right-5 fade-in ${
        item.isMentioned
          ? "border-amber-400/70 bg-zinc-900/95 ring-1 ring-amber-400/30 shadow-amber-950/30"
          : "border-zinc-700/80 bg-zinc-900/95 shadow-black/50"
      }`}
    >
      {/* Top Meta Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
              item.isMentioned
                ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40"
                : item.fromHost
                  ? "bg-amber-500/15 text-amber-300"
                  : "bg-primary/20 text-primary"
            }`}
          >
            {initials}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-xs font-bold text-white">
                {item.senderName}
              </span>
              {item.fromHost && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300">
                  <ShieldCheck size={9} /> Host
                </span>
              )}
              {item.isMentioned && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-zinc-950">
                  <AtSign size={9} /> Tagged you
                </span>
              )}
            </div>
            <p className="text-[10px] text-zinc-400">{timeLabel} · Live Lecture Chat</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onDismiss(item.popupId)}
          className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
          title="Dismiss notification"
        >
          <X size={14} />
        </button>
      </div>

      {/* Quoted reply reference */}
      {item.parsed.replyTo && (
        <div className="mt-2 rounded-lg border-l-2 border-primary/80 bg-zinc-950/70 px-2.5 py-1.5 text-[11px]">
          <span className="font-semibold text-primary">
            Replying to {item.parsed.replyTo.senderName}
          </span>
          <p className="truncate text-zinc-400">{item.parsed.replyTo.excerpt}</p>
        </div>
      )}

      {/* Message Text */}
      {item.parsed.text && (
        <p className="mt-2 break-words text-[13px] leading-relaxed text-zinc-100">
          {segments.map((seg, idx) =>
            seg.isMention ? (
              <span
                key={idx}
                className={`mx-0.5 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                  seg.isMe
                    ? "bg-amber-400/25 text-amber-300 ring-1 ring-amber-400/40"
                    : "bg-sky-500/20 text-sky-300"
                }`}
              >
                {seg.text}
              </span>
            ) : (
              <React.Fragment key={idx}>{seg.text}</React.Fragment>
            ),
          )}
        </p>
      )}

      {/* Attachment Preview */}
      {item.parsed.attachment && <AttachmentBadge attachment={item.parsed.attachment} />}

      {/* Actions */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
        <div className="flex items-center gap-1.5">
          {canReply && (
            <button
              type="button"
              onClick={() => setReplyOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                replyOpen
                  ? "bg-primary text-white"
                  : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
              }`}
            >
              <Reply size={12} />
              Quick Reply
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onOpenChat(item);
              onDismiss(item.popupId);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800/70 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
          >
            <MessageSquare size={12} />
            Open Chat
          </button>
        </div>

        <span className="text-[10px] text-zinc-500">
          {summarizeForReply(item.parsed) ? "" : ""}
        </span>
      </div>

      {/* Inline Quick Reply Form */}
      {replyOpen && (
        <form onSubmit={handleSubmitReply} className="mt-2.5 space-y-2 border-t border-zinc-800 pt-2.5">
          {pendingAttachment && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-200">
              <span className="truncate">{pendingAttachment.name}</span>
              <button
                type="button"
                onClick={() => setPendingAttachment(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X size={12} />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {onUploadAttachment && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  title="Attach image, PDF, or Word document"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50"
                >
                  {uploading ? <Loader2 size={13} className="animate-spin" /> : <Paperclip size={13} />}
                </button>
              </>
            )}

            <input
              ref={replyInputRef}
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to ${item.senderName}...`}
              className="h-8 min-w-0 flex-1 rounded-lg border border-zinc-600/80 bg-zinc-900 px-2.5 text-xs text-white caret-white placeholder:text-zinc-400 outline-none focus:border-primary focus:bg-zinc-950 [color-scheme:dark]"
            />

            <button
              type="submit"
              disabled={sending || uploading || (!replyText.trim() && !pendingAttachment)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white transition hover:bg-primary/90 disabled:opacity-40"
              title="Send quick reply"
            >
              {sending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function LiveMessagePopup({
  popups,
  localUserName,
  onDismiss,
  onQuickReply,
  onOpenChat,
  onUploadAttachment,
  canReply = true,
}: LiveMessagePopupProps) {
  if (popups.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 top-16 z-[95] flex flex-col items-end gap-2.5">
      {popups.map((item) => (
        <LivePopupCard
          key={item.popupId}
          item={item}
          localUserName={localUserName}
          onDismiss={onDismiss}
          onQuickReply={onQuickReply}
          onOpenChat={onOpenChat}
          onUploadAttachment={onUploadAttachment}
          canReply={canReply}
        />
      ))}
    </div>
  );
}
