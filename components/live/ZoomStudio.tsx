"use client";
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
    useLocalParticipant,
    useParticipants,
    useRoomContext,
    useChat,
} from "@livekit/components-react";
import { RoomEvent } from "livekit-client";
import { Hand, X } from "lucide-react";
import { toast } from "react-hot-toast";

import { StudioHeader } from "./StudioHeader";
import { StudioStage } from "./StudioStage";
import { StudioControlBar } from "./StudioControlBar";
import { STUDIO_DOCK_SPACER_CLASS } from "./studio-dock-layout";
import { ChatChannel } from "./ChatChannel";
import { LiveMessagePopup, LivePopupItem } from "./LiveMessagePopup";
import {
    DEFAULT_LIVE_PREFS,
    encodeLiveChatMessage,
    isParticipantHost,
    LiveChatAttachment,
    LiveChatPreferences,
    LiveChatReplyRef,
    messageMentionsUser,
    parseLiveChatMessage,
    playMentionChime,
    readCachedLivePreferences,
    summarizeForReply,
    writeCachedLivePreferences,
} from "./live-chat-codec";
import { ParticipantsPanel } from "./ParticipantsPanel";
import { ConfirmModal } from "./ConfirmModal";

import { removeLiveParticipant, endLiveSchedule, getAuthMe, updateLiveSchedule, uploadLiveChatAttachment } from "@/services/api";

interface ZoomStudioProps {
    courseId: string;
    scheduleId: string;
    scheduleTitle?: string;
    isHost?: boolean;
    initialCommentsDisabled?: boolean;
}

export const ZoomStudio: React.FC<ZoomStudioProps> = ({
    courseId,
    scheduleId,
    scheduleTitle = "Live Studio",
    isHost = true,
    initialCommentsDisabled = false,
}) => {
    const router = useRouter();
    const room = useRoomContext();
    const {
        isMicrophoneEnabled,
        isCameraEnabled,
        isScreenShareEnabled,
        localParticipant,
    } = useLocalParticipant();

    const participants = useParticipants();
    const { chatMessages, send } = useChat();

    // Studio UI state
    const [viewMode, setViewMode] = useState<"presentation" | "gallery">("presentation");
    const [pinnedTrackId, setPinnedTrackId] = useState<string | null>(null);

    const [isChatOpen, setIsChatOpen] = useState(false);
    const [isChatFullscreen, setIsChatFullscreen] = useState(false);
    const [isParticipantsOpen, setIsParticipantsOpen] = useState(false);

    const [unreadCount, setUnreadCount] = useState(0);
    const prevMessagesLength = useRef(chatMessages.length);
    const [popups, setPopups] = useState<LivePopupItem[]>([]);
    const [chatReplyTarget, setChatReplyTarget] = useState<LiveChatReplyRef | null>(null);
    const [livePrefs, setLivePrefs] = useState<LiveChatPreferences>(DEFAULT_LIVE_PREFS);

    const [isHandRaised, setIsHandRaised] = useState(false);
    const [raisedHands, setRaisedHands] = useState<Record<string, boolean>>({});

    const [isFullscreen, setIsFullscreen] = useState(false);

    // Recording State
    const [isRecording, setIsRecording] = useState(false);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const recordedChunksRef = useRef<Blob[]>([]);

    // Modal state
    const [modalConfig, setModalConfig] = useState<{
        isOpen: boolean;
        title: string;
        description: string;
        confirmText: string;
        isDangerous: boolean;
        isLoading?: boolean;
        action: () => Promise<void> | void;
    }>({
        isOpen: false,
        title: "",
        description: "",
        confirmText: "",
        isDangerous: true,
        action: () => {},
    });

    // Load presentation popup preferences and keep synced across tabs
    useEffect(() => {
        setLivePrefs(readCachedLivePreferences());
        let mounted = true;
        const syncPrefs = async () => {
            try {
                const res = await getAuthMe();
                const serverPrefs = res?.user?.preferences as Partial<LiveChatPreferences> | undefined;
                if (mounted && serverPrefs) {
                    const next: LiveChatPreferences = {
                        disableLiveChatPopupsInPresentation: Boolean(
                            serverPrefs.disableLiveChatPopupsInPresentation,
                        ),
                        notifyOnLiveMentionDuringPresentation:
                            serverPrefs.notifyOnLiveMentionDuringPresentation !== false,
                    };
                    setLivePrefs(next);
                    writeCachedLivePreferences(next);
                }
            } catch {
                // rely on cached prefs
            }
        };
        void syncPrefs();
        const onStorageOrFocus = () => setLivePrefs(readCachedLivePreferences());
        window.addEventListener("storage", onStorageOrFocus);
        window.addEventListener("focus", onStorageOrFocus);
        return () => {
            mounted = false;
            window.removeEventListener("storage", onStorageOrFocus);
            window.removeEventListener("focus", onStorageOrFocus);
        };
    }, []);

    // Handle Unread Chat Messages & Rich Live Popups
    useEffect(() => {
        if (chatMessages.length > prevMessagesLength.current) {
            const newMessages = chatMessages.slice(prevMessagesLength.current);
            const fromOthers = newMessages.filter(
                (msg) => msg.from?.identity !== localParticipant.identity,
            );

            if (!isChatOpen && fromOthers.length > 0) {
                setUnreadCount((prev) => prev + fromOthers.length);
            }

            const incomingPopups: LivePopupItem[] = [];
            fromOthers.forEach((msg, idx) => {
                const fallbackId = msg.id || `${msg.timestamp}_${idx}`;
                const parsed = parseLiveChatMessage(msg.message, fallbackId);
                const senderName = msg.from?.name || "Participant";
                const isMentioned = messageMentionsUser(
                    parsed,
                    localParticipant.identity,
                    localParticipant.name,
                );

                if (isMentioned) {
                    playMentionChime();
                    if (
                        typeof window !== "undefined" &&
                        "Notification" in window &&
                        Notification.permission === "granted" &&
                        document.hidden
                    ) {
                        try {
                            new Notification(`${senderName} tagged you in live lecture`, {
                                body: summarizeForReply(parsed),
                            });
                        } catch {
                            // ignore notification errors
                        }
                    }
                }

                if (isChatOpen) return;

                const suppressPopup =
                    viewMode === "presentation" &&
                    livePrefs.disableLiveChatPopupsInPresentation &&
                    !(isMentioned && livePrefs.notifyOnLiveMentionDuringPresentation);

                if (!suppressPopup) {
                    incomingPopups.push({
                        popupId: `pop_${parsed.id}_${Date.now()}_${idx}`,
                        messageId: parsed.id,
                        senderIdentity: msg.from?.identity || "",
                        senderName,
                        fromHost: isParticipantHost(msg.from),
                        timestamp: msg.timestamp || Date.now(),
                        parsed,
                        isMentioned,
                    });
                }
            });

            if (incomingPopups.length > 0) {
                setPopups((prev) => [...prev, ...incomingPopups].slice(-3));
            }
        }
        prevMessagesLength.current = chatMessages.length;
    }, [
        chatMessages,
        isChatOpen,
        localParticipant.identity,
        localParticipant.name,
        viewMode,
        livePrefs,
    ]);

    const handleDismissPopup = useCallback((popupId: string) => {
        setPopups((prev) => prev.filter((p) => p.popupId !== popupId));
    }, []);

    const handlePopupUpload = useCallback(
        async (file: File) => {
            if (!scheduleId) return null;
            try {
                const res = await uploadLiveChatAttachment(scheduleId, file);
                return res.attachment;
            } catch (err: unknown) {
                const msg =
                    (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
                    "Failed to upload attachment";
                toast.error(msg);
                return null;
            }
        },
        [scheduleId],
    );

    const handlePopupQuickReply = useCallback(
        async (
            item: LivePopupItem,
            replyText: string,
            attachment?: LiveChatAttachment,
        ) => {
            try {
                const payload = encodeLiveChatMessage({
                    text: replyText,
                    replyTo: {
                        id: item.parsed.id,
                        senderName: item.senderName,
                        excerpt: summarizeForReply(item.parsed),
                    },
                    mentions: item.senderIdentity
                        ? [{ identity: item.senderIdentity, name: item.senderName }]
                        : undefined,
                    attachment,
                });
                await send(payload);
                toast.success(`Reply sent to ${item.senderName}`);
            } catch {
                toast.error("Failed to send reply");
            }
        },
        [send],
    );

    const handleOpenChatFromPopup = useCallback((replyToItem?: LivePopupItem) => {
        if (replyToItem) {
            setChatReplyTarget({
                id: replyToItem.parsed.id,
                senderName: replyToItem.senderName,
                excerpt: summarizeForReply(replyToItem.parsed),
            });
        }
        setIsParticipantsOpen(false);
        setUnreadCount(0);
        setPopups([]);
        setIsChatOpen(true);
    }, []);

    const handleToggleChat = useCallback(() => {
        setIsChatOpen((prev) => {
            if (!prev) {
                setUnreadCount(0);
                setPopups([]);
            }
            return !prev;
        });
        // On mobile, close participants if chat opens
        if (window.innerWidth < 768) {
            setIsParticipantsOpen(false);
        }
    }, []);

    const handleToggleParticipants = useCallback(() => {
        setIsParticipantsOpen((prev) => !prev);
        // On mobile, close chat if participants opens
        if (window.innerWidth < 768) {
            setIsChatOpen(false);
        }
    }, []);

    // Fullscreen handler
    const handleToggleFullscreen = useCallback(() => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch((err) => {
                console.error("Failed to enter fullscreen:", err);
            });
        } else {
            document.exitFullscreen().catch((err) => {
                console.error("Failed to exit fullscreen:", err);
            });
        }
    }, []);

    useEffect(() => {
        const onFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener("fullscreenchange", onFullscreenChange);
        return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
    }, []);

    // Recording Logic
    const handleToggleRecording = useCallback(async () => {
        if (isRecording) {
            // Stop Recording
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
                mediaRecorderRef.current.stop();
                mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
                toast.success("Recording stopped and downloading...");
            }
            return;
        }

        // Start Recording
        try {
            const stream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: true,
            });

            recordedChunksRef.current = [];
            const mediaRecorder = new MediaRecorder(stream, { mimeType: "video/webm" });

            mediaRecorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) {
                    recordedChunksRef.current.push(e.data);
                }
            };

            mediaRecorder.onstop = () => {
                const blob = new Blob(recordedChunksRef.current, { type: "video/webm" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.style.display = "none";
                a.href = url;
                a.download = `recording-${scheduleId}.webm`;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);
                setIsRecording(false);
            };

            // Listen for when the user clicks "Stop Sharing" on the browser's native control
            stream.getVideoTracks()[0].onended = () => {
                if (mediaRecorder.state !== "inactive") {
                    mediaRecorder.stop();
                }
            };

            mediaRecorderRef.current = mediaRecorder;
            mediaRecorder.start(1000); // collect 1s chunks
            setIsRecording(true);
            toast.success("Recording started");
        } catch (err: any) {
            console.error("Recording error:", err);
            toast.error("Failed to start recording. Permission may have been denied.");
            setIsRecording(false);
        }
    }, [isRecording, scheduleId]);

    // Audio & Video Toggles
    const handleToggleMic = useCallback(async () => {
        try {
            await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
        } catch (err: any) {
            toast.error(err?.message || "Could not toggle microphone");
        }
    }, [localParticipant, isMicrophoneEnabled]);

    const handleToggleCam = useCallback(async () => {
        try {
            await localParticipant.setCameraEnabled(!isCameraEnabled);
        } catch (err: any) {
            toast.error(err?.message || "Could not toggle camera");
        }
    }, [localParticipant, isCameraEnabled]);

    const handleToggleScreenShare = useCallback(async () => {
        try {
            await localParticipant.setScreenShareEnabled(!isScreenShareEnabled);
            if (!isScreenShareEnabled) {
                setViewMode("presentation");
            }
        } catch (err: any) {
            toast.error(err?.message || "Could not toggle screen share");
        }
    }, [localParticipant, isScreenShareEnabled]);

    // Data messaging for hand raises & kick notices
    const [commentsDisabled, setCommentsDisabled] = useState(initialCommentsDisabled);
    const commentsDisabledRef = useRef(commentsDisabled);
    useEffect(() => {
        commentsDisabledRef.current = commentsDisabled;
    }, [commentsDisabled]);

    const isHandRaisedRef = useRef(isHandRaised);
    useEffect(() => {
        isHandRaisedRef.current = isHandRaised;
    }, [isHandRaised]);

    const broadcastData = useCallback(async (payload: object) => {
        try {
            if (!room?.localParticipant || room.state !== "connected") return;
            const encoder = new TextEncoder();
            const data = encoder.encode(JSON.stringify(payload));
            await room.localParticipant.publishData(data, { reliable: true });
        } catch (err) {
            console.error("Failed to broadcast data message:", err);
        }
    }, [room]);

    // Handle Hand Raise
    const handleToggleHand = useCallback(() => {
        const nextState = !isHandRaised;
        setIsHandRaised(nextState);
        setRaisedHands((prev) => ({
            ...prev,
            [localParticipant.identity]: nextState,
        }));
        void broadcastData({
            type: "HAND_RAISE",
            identity: localParticipant.identity,
            name: localParticipant.name || "Host",
            isRaised: nextState,
        });
        toast(nextState ? "Hand raised ✋" : "Hand lowered", { icon: nextState ? "✋" : "👌" });
    }, [isHandRaised, localParticipant.identity, localParticipant.name, broadcastData]);

    const handleLowerParticipantHand = useCallback((targetIdentity: string) => {
        setRaisedHands((prev) => ({ ...prev, [targetIdentity]: false }));
        if (targetIdentity === localParticipant.identity) {
            setIsHandRaised(false);
        }
        void broadcastData({ type: "HAND_LOWER", targetIdentity });
    }, [localParticipant.identity, broadcastData]);

    const handleToggleComments = useCallback(async () => {
        const nextDisabled = !commentsDisabled;
        setCommentsDisabled(nextDisabled);
        void broadcastData({ type: "COMMENTS_TOGGLE", disabled: nextDisabled });
        toast(nextDisabled ? "Student comments disabled" : "Student comments enabled");
        try {
            await updateLiveSchedule(scheduleId, { commentsDisabled: nextDisabled });
        } catch {
            toast.error("Failed to save comment setting");
        }
    }, [commentsDisabled, broadcastData, scheduleId]);

    // Listen to Room Data Messages
    useEffect(() => {
        const handleDataReceived = (
            payload: Uint8Array,
            participant?: { identity?: string; name?: string },
        ) => {
            try {
                const decoder = new TextDecoder();
                const str = decoder.decode(payload);
                const data = JSON.parse(str);

                if (data.type === "HAND_RAISE") {
                    const targetId = String(data.identity || participant?.identity || "");
                    if (!targetId) return;
                    const isRaised = Boolean(data.isRaised);
                    setRaisedHands((prev) => ({
                        ...prev,
                        [targetId]: isRaised,
                    }));
                    if (targetId !== localParticipant.identity && isRaised) {
                        const senderName = data.name || participant?.name || "Student";
                        playMentionChime();
                        toast(`✋ ${senderName} raised their hand`, {
                            duration: 6000,
                            style: {
                                background: "#18181b",
                                color: "#fbbf24",
                                border: "1px solid rgba(251, 191, 36, 0.45)",
                                borderRadius: "12px",
                                fontWeight: 600,
                            },
                        });
                    }
                } else if (data.type === "HAND_LOWER") {
                    const targetId = String(data.targetIdentity || "");
                    if (!targetId) return;
                    setRaisedHands((prev) => ({ ...prev, [targetId]: false }));
                    if (targetId === localParticipant.identity) {
                        setIsHandRaised(false);
                    }
                } else if (data.type === "KICK_NOTICE") {
                    if (data.identity === localParticipant.identity) {
                        toast.error("You have been removed from this live lecture by the host.", {
                            duration: 6000,
                        });
                        room.disconnect();
                        router.push(`/courses/${courseId}`);
                    }
                }
            } catch {
                // Ignore non-json data
            }
        };

        const handleParticipantConnected = () => {
            if (isHandRaisedRef.current && localParticipant.identity) {
                window.setTimeout(() => {
                    void broadcastData({
                        type: "HAND_RAISE",
                        identity: localParticipant.identity,
                        name: localParticipant.name || "Host",
                        isRaised: true,
                    });
                }, 600);
            }
            if (isHost && commentsDisabledRef.current) {
                window.setTimeout(() => {
                    void broadcastData({
                        type: "COMMENTS_TOGGLE",
                        disabled: true,
                    });
                }, 700);
            }
        };

        const handleParticipantDisconnected = (participant?: { identity?: string }) => {
            if (!participant?.identity) return;
            setRaisedHands((prev) => {
                if (!prev[participant.identity!]) return prev;
                const copy = { ...prev };
                delete copy[participant.identity!];
                return copy;
            });
        };

        room.on(RoomEvent.DataReceived, handleDataReceived);
        room.on(RoomEvent.ParticipantConnected, handleParticipantConnected);
        room.on(RoomEvent.ParticipantDisconnected, handleParticipantDisconnected);
        return () => {
            room.off(RoomEvent.DataReceived, handleDataReceived);
            room.off(RoomEvent.ParticipantConnected, handleParticipantConnected);
            room.off(RoomEvent.ParticipantDisconnected, handleParticipantDisconnected);
        };
    }, [room, localParticipant.identity, localParticipant.name, router, courseId, broadcastData]);

    const raisedHandList = useMemo(() => {
        return Object.entries(raisedHands)
            .filter(([, raised]) => Boolean(raised))
            .map(([identity]) => {
                if (identity === localParticipant.identity) {
                    return { identity, name: `${localParticipant.name || "You"} (You)` };
                }
                const found = participants.find((p) => p.identity === identity);
                return { identity, name: found?.name || "Participant" };
            });
    }, [raisedHands, participants, localParticipant.identity, localParticipant.name]);

    // Remove Participant (Host Action)
    const handleRemoveParticipant = useCallback((identity: string, name: string) => {
        setModalConfig({
            isOpen: true,
            title: `Remove ${name}?`,
            description: `Are you sure you want to remove ${name} from this live lecture? They will be immediately disconnected from the room.`,
            confirmText: "Remove Participant",
            isDangerous: true,
            action: async () => {
                try {
                    setModalConfig((prev) => ({ ...prev, isLoading: true }));
                    await removeLiveParticipant(scheduleId, identity);
                    // Broadcast kick notice
                    broadcastData({ type: "KICK_NOTICE", identity });
                    toast.success(`${name} was removed from the lecture`);
                    setModalConfig((prev) => ({ ...prev, isOpen: false, isLoading: false }));
                } catch (err: any) {
                    toast.error(err?.response?.data?.error || "Failed to remove participant");
                    setModalConfig((prev) => ({ ...prev, isLoading: false }));
                }
            },
        });
    }, [scheduleId, broadcastData]);

    // End Broadcast (Host) or Leave Meeting (Student)
    const handleEndOrLeave = useCallback(() => {
        if (isHost) {
            setModalConfig({
                isOpen: true,
                title: "End Broadcast for Everyone?",
                description: "This will disconnect all attendees and mark this live lecture as completed.",
                confirmText: "End Broadcast",
                isDangerous: true,
                action: async () => {
                    try {
                        setModalConfig((prev) => ({ ...prev, isLoading: true }));
                        await endLiveSchedule(scheduleId);
                        toast.success("Broadcast ended successfully");
                        room.disconnect();
                        router.push(`/schedules`);
                    } catch (err: any) {
                        toast.error(err?.response?.data?.error || "Failed to end broadcast");
                        setModalConfig((prev) => ({ ...prev, isLoading: false }));
                    }
                },
            });
        } else {
            setModalConfig({
                isOpen: true,
                title: "Leave Live Session?",
                description: "Are you sure you want to leave this lecture? You can rejoin at any time while it is live.",
                confirmText: "Leave Lecture",
                isDangerous: false,
                action: () => {
                    room.disconnect();
                    router.push(`/courses/${courseId}`);
                },
            });
        }
    }, [isHost, scheduleId, room, router, courseId]);

    return (
        <div className="flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-zinc-950 text-white select-none">
            {/* Top Zoom Header */}
            <StudioHeader
                courseId={courseId}
                title={scheduleTitle}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                isFullscreen={isFullscreen}
                onToggleFullscreen={handleToggleFullscreen}
                onEndOrLeave={handleEndOrLeave}
                isHost={isHost}
                isRecording={isRecording}
            />

            {/* Middle Main Content Area (Stage + Sidebars) */}
            <div className="flex-1 min-h-0 flex relative overflow-hidden">
                {/* Raised Hands Floating Host Banner */}
                {raisedHandList.length > 0 && (
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[35] flex items-center gap-2 rounded-full border border-amber-400/60 bg-zinc-900/95 px-3.5 py-1.5 text-xs font-semibold text-amber-300 shadow-xl backdrop-blur-md">
                        <Hand size={14} className="animate-bounce text-amber-400 shrink-0" />
                        <button
                            type="button"
                            onClick={() => {
                                setIsChatOpen(false);
                                setIsParticipantsOpen(true);
                            }}
                            className="truncate max-w-[200px] sm:max-w-[340px] hover:underline"
                        >
                            {raisedHandList.map((h) => h.name).join(", ")}{" "}
                            {raisedHandList.length === 1 ? "raised hand" : "raised hands"}
                        </button>
                        {isHost && (
                            <button
                                type="button"
                                onClick={() => raisedHandList.forEach((h) => handleLowerParticipantHand(h.identity))}
                                title="Lower all raised hands"
                                className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/35"
                            >
                                <X size={11} className="inline mr-0.5" />Lower
                            </button>
                        )}
                    </div>
                )}

                {/* Stage (Presentation or Gallery Grid) */}
                <StudioStage
                    viewMode={viewMode}
                    onViewModeChange={setViewMode}
                    pinnedTrackId={pinnedTrackId}
                    onPinTrack={setPinnedTrackId}
                    onRemoveParticipant={isHost ? handleRemoveParticipant : undefined}
                    isHost={isHost}
                    raisedHands={raisedHands}
                />

                {/* Participants Sidebar */}
                <ParticipantsPanel
                    isOpen={isParticipantsOpen}
                    onClose={() => setIsParticipantsOpen(false)}
                    onRemoveParticipant={isHost ? handleRemoveParticipant : undefined}
                    isHost={isHost}
                    raisedHands={raisedHands}
                />

                {/* Message Channel (Chat) Sidebar / Fullscreen */}
                <ChatChannel
                    scheduleId={scheduleId}
                    isOpen={isChatOpen}
                    onClose={() => setIsChatOpen(false)}
                    isFullscreen={isChatFullscreen}
                    onToggleFullscreen={() => setIsChatFullscreen((prev) => !prev)}
                    currentUserName={localParticipant.name}
                    replyTarget={chatReplyTarget}
                    onClearReplyTarget={() => setChatReplyTarget(null)}
                    popupsMutedInPresentation={
                        viewMode === "presentation" && livePrefs.disableLiveChatPopupsInPresentation
                    }
                    isHost={isHost}
                    commentsDisabled={commentsDisabled}
                    onToggleComments={isHost ? () => void handleToggleComments() : undefined}
                />
            </div>

            {/* Modern Live Message Popup Notifications */}
            <LiveMessagePopup
                popups={popups}
                localUserName={localParticipant.name}
                onDismiss={handleDismissPopup}
                onQuickReply={handlePopupQuickReply}
                onOpenChat={handleOpenChatFromPopup}
                onUploadAttachment={handlePopupUpload}
                canReply={isHost || !commentsDisabled}
            />

            <div aria-hidden className={STUDIO_DOCK_SPACER_CLASS} />

            {/* Bottom Zoom Control Dock */}
            <StudioControlBar
                isMicEnabled={isMicrophoneEnabled}
                onToggleMic={handleToggleMic}
                isCamEnabled={isCameraEnabled}
                onToggleCam={handleToggleCam}
                isScreenShareEnabled={isScreenShareEnabled}
                onToggleScreenShare={handleToggleScreenShare}
                viewMode={viewMode}
                onToggleViewMode={() => setViewMode(viewMode === "presentation" ? "gallery" : "presentation")}
                isParticipantsOpen={isParticipantsOpen}
                onToggleParticipants={handleToggleParticipants}
                participantCount={participants.length}
                isChatOpen={isChatOpen}
                onToggleChat={handleToggleChat}
                unreadCount={unreadCount}
                isHandRaised={isHandRaised}
                onToggleHand={handleToggleHand}
                raisedHandCount={raisedHandList.length}
                isFullscreen={isFullscreen}
                onToggleFullscreen={handleToggleFullscreen}
                onEndOrLeave={handleEndOrLeave}
                isHost={isHost}
                isRecording={isRecording}
                onToggleRecording={handleToggleRecording}
            />

            {/* Confirmation Modal */}
            <ConfirmModal
                isOpen={modalConfig.isOpen}
                title={modalConfig.title}
                description={modalConfig.description}
                confirmText={modalConfig.confirmText}
                isDangerous={modalConfig.isDangerous}
                isLoading={modalConfig.isLoading}
                onConfirm={() => modalConfig.action()}
                onCancel={() => setModalConfig((prev) => ({ ...prev, isOpen: false }))}
            />
        </div>
    );
};
