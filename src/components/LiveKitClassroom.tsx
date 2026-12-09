"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ConnectionQuality,
  LocalVideoTrack,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type LocalTrackPublication,
  type Participant,
  type RemoteParticipant,
  type RemoteTrack,
} from "livekit-client";
import {
  GraduationCap,
  Radio,
  Mic,
  MicOff,
  Video,
  VideoOff,
  SwitchCamera,
  Loader2,
  MonitorUp,
  LogOut,
  Users,
  Send,
  Clock,
  Lock,
  Unlock,
  ShieldCheck,
  Wifi,
  MessageSquare,
  Pin,
  PinOff,
  X,
  Ghost,
  Sparkles,
  Megaphone,
  Mail,
} from "lucide-react";
import type { HamyarRoom } from "@/components/OnlineClassPanel";
import type { ChatMessageColor } from "@/types/crm";
import type { StreamQuality } from "@/lib/security";
import { CHAT_COLOR_OPTIONS, getChatColorStyle } from "@/lib/chatColors";
import { getClientHintPingMs, getPingBadgeStyle } from "@/lib/netQuality";
import { AttendanceVerificationPrompt } from "@/components/AttendanceVerificationPrompt";

interface LiveKitClassroomProps {
  room: HamyarRoom;
  livekitUrl: string;
  livekitToken: string;
  participantId: string;
  participantName: string;
  isStudentMode: boolean;
  isGhostMode?: boolean;
  checkIntervalMinutes?: number;
  streamQuality?: StreamQuality;
  onSendBroadcast?: () => void;
  onSendLetterTo?: (person: { id: string; name: string }) => void;
  onExit: () => void;
  onToggleLock?: () => void;
}

interface ChatMsg {
  id: string;
  sender: string;
  text: string;
  color?: ChatMessageColor;
  time: string;
}

interface ParticipantInfo {
  identity: string;
  name: string;
  isLocal: boolean;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  isSpeaking: boolean;
  netPercent: number;
}

export function LiveKitClassroom({
  room,
  livekitUrl,
  livekitToken,
  participantId,
  participantName,
  isStudentMode,
  isGhostMode = false,
  checkIntervalMinutes = 10,
  streamQuality = "standard",
  onSendBroadcast,
  onSendLetterTo,
  onExit,
  onToggleLock,
}: LiveKitClassroomProps) {
  const [activeQuality, setActiveQuality] = useState<StreamQuality>(streamQuality);
  const [connState, setConnState] = useState<
    "connecting" | "connected" | "error"
  >("connecting");
  const [connError, setConnError] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [isTouchOrMobile, setIsTouchOrMobile] = useState(false);
  const [cameraSwitchError, setCameraSwitchError] = useState<string | null>(
    null
  );
  const [sideTab, setSideTab] = useState<"participants" | "chat">(
    "participants"
  );
  const [participants, setParticipants] = useState<ParticipantInfo[]>([
    {
      identity: participantId,
      name: participantName,
      isLocal: true,
      micOn: false,
      camOn: false,
      screenOn: false,
      isSpeaking: false,
      netPercent: 100,
    },
  ]);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatColor, setChatColor] = useState<ChatMessageColor>("default");
  const [pinNext, setPinNext] = useState(false);
  const [pinnedMessage, setPinnedMessage] = useState<ChatMsg | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const lkRoomRef = useRef<Room | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteStageRef = useRef<HTMLDivElement>(null);
  const audioContainerRef = useRef<HTMLDivElement>(null);
  const recordIdRef = useRef<string | null>(null);
  const lastPingMsRef = useRef<number | undefined>(undefined);
  const [localPingMs, setLocalPingMs] = useState<number | undefined>(undefined);
  const activeSpeakerIdsRef = useRef<Set<string>>(new Set());
  const switchingCameraRef = useRef(false);

  const refreshVideoDevices = useCallback(async () => {
    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.enumerateDevices
      ) {
        return;
      }
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === "videoinput");
      setHasMultipleCameras(videoInputs.length > 1);
    } catch {
      // Ignore device enumeration errors in restricted environments
    }
  }, []);

  useEffect(() => {
    const coarsePointer =
      typeof window !== "undefined" &&
      window.matchMedia?.("(pointer: coarse)")?.matches;
    const touchPoints =
      typeof navigator !== "undefined" && (navigator.maxTouchPoints ?? 0) > 0;
    const mobileUa =
      typeof navigator !== "undefined" &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const timer = setTimeout(() => {
      setIsTouchOrMobile(Boolean(coarsePointer || touchPoints || mobileUa));
      void refreshVideoDevices();
    }, 0);

    const mediaDevices =
      typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    mediaDevices?.addEventListener?.("devicechange", refreshVideoDevices);
    return () => {
      clearTimeout(timer);
      mediaDevices?.removeEventListener?.("devicechange", refreshVideoDevices);
    };
  }, [refreshVideoDevices]);

  useEffect(() => {
    if (!camOn) return;
    const timer = setTimeout(() => {
      void refreshVideoDevices();
    }, 0);
    return () => clearTimeout(timer);
  }, [camOn, refreshVideoDevices]);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Live Attendance Tracking (Enter + 10s Heartbeat + Exit, skipped in Ghost Mode)
  useEffect(() => {
    if (isGhostMode) return;
    let active = true;
    const enterStart = performance.now();
    fetch("/api/attendance/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "enter",
        roomId: room.id,
        roomTitle: room.title,
        participantId,
        participantName,
        role: isStudentMode ? "student" : "host",
        pingMs: getClientHintPingMs(),
        online: typeof navigator !== "undefined" ? navigator.onLine : true,
        tabVisible:
          typeof document !== "undefined"
            ? document.visibilityState === "visible"
            : true,
        hamyarStatus: room.state || "open",
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok && d.record?.id) {
          recordIdRef.current = d.record.id;
        }
        const rtt = getClientHintPingMs() ?? Math.round(performance.now() - enterStart);
        lastPingMsRef.current = rtt;
        if (active) setLocalPingMs(rtt);
      })
      .catch(() => {});

    const hb = setInterval(() => {
      const hbStart = performance.now();
      fetch("/api/attendance/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "heartbeat",
          recordId: recordIdRef.current || undefined,
          roomId: room.id,
          roomTitle: room.title,
          participantId,
          participantName,
          role: isStudentMode ? "student" : "host",
          pingMs: lastPingMsRef.current ?? getClientHintPingMs(),
          rttMs: lastPingMsRef.current,
          online: typeof navigator !== "undefined" ? navigator.onLine : true,
          tabVisible:
            typeof document !== "undefined"
              ? document.visibilityState === "visible"
              : true,
          hamyarStatus: room.state || "open",
        }),
      })
        .then(() => {
          const rtt = Math.round(performance.now() - hbStart);
          lastPingMsRef.current = rtt;
          if (active) setLocalPingMs(getClientHintPingMs() ?? rtt);
        })
        .catch(() => {});
    }, 10000);

    const sendExit = () => {
      const payload = JSON.stringify({
        action: "exit",
        recordId: recordIdRef.current || undefined,
        roomId: room.id,
        roomTitle: room.title,
        participantId,
        participantName,
        role: isStudentMode ? "student" : "host",
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(
          "/api/attendance/live",
          new Blob([payload], { type: "application/json" })
        );
      }
    };

    // Hydrate persisted room pinned message & chat history
    fetch(`/api/crm/room-chat?roomId=${encodeURIComponent(room.id)}`, {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d.ok) return;
        if (d.pinnedMessage) setPinnedMessage(d.pinnedMessage as ChatMsg);
        if (Array.isArray(d.messages) && d.messages.length > 0) {
          setMessages(d.messages as ChatMsg[]);
        }
      })
      .catch(() => {});

    window.addEventListener("beforeunload", sendExit);
    return () => {
      active = false;
      clearInterval(hb);
      window.removeEventListener("beforeunload", sendExit);
    };
  }, [room.id, room.title, room.state, participantId, participantName, isStudentMode, isGhostMode]);

  // Connect to LiveKit SFU Server with adaptive & quality presets
  useEffect(() => {
    const preset =
      activeQuality === "ultra"
        ? VideoPresets.h1080
        : activeQuality === "high"
        ? VideoPresets.h720
        : VideoPresets.h540;
    const maxBitrate =
      activeQuality === "ultra"
        ? 3_000_000
        : activeQuality === "high"
        ? 1_700_000
        : 800_000;

    const lkRoom = new Room({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: {
        resolution: preset.resolution,
      },
      publishDefaults: {
        simulcast: true,
        videoEncoding: {
          maxBitrate,
          maxFramerate: activeQuality === "standard" ? 24 : 30,
        },
        screenShareEncoding: {
          maxBitrate: activeQuality === "ultra" ? 3_500_000 : 2_000_000,
          maxFramerate: activeQuality === "ultra" ? 30 : 20,
        },
      },
    });
    lkRoomRef.current = lkRoom;

    const extractMediaState = (p: Participant): Omit<ParticipantInfo, "isLocal"> => {
      let hasMic = p.isMicrophoneEnabled;
      let hasCam = p.isCameraEnabled;
      let hasScreen = p.isScreenShareEnabled;

      for (const pub of p.trackPublications.values()) {
        if (pub.isMuted) continue;
        if (pub.kind === Track.Kind.Audio) hasMic = true;
        if (pub.source === Track.Source.Camera) hasCam = true;
        if (pub.source === Track.Source.ScreenShare) hasScreen = true;
      }

      const q = p.connectionQuality;
      const netPercent =
        q === ConnectionQuality.Excellent
          ? 100
          : q === ConnectionQuality.Good
          ? 75
          : q === ConnectionQuality.Poor
          ? 35
          : q === ConnectionQuality.Lost
          ? 0
          : 95;

      return {
        identity: p.identity,
        name: p.name || p.identity,
        micOn: hasMic,
        camOn: hasCam,
        screenOn: hasScreen,
        isSpeaking:
          activeSpeakerIdsRef.current.has(p.identity) || p.isSpeaking,
        netPercent,
      };
    };

    const isGhostIdentity = (id: string) =>
      id.startsWith("ghost-") || id === "sup-ghost";

    const syncParticipants = () => {
      const local = lkRoom.localParticipant;
      const remotes = Array.from(lkRoom.remoteParticipants.values()).filter(
        (rp) => isGhostMode || !isGhostIdentity(rp.identity)
      );
      const list: ParticipantInfo[] = [
        ...(isGhostMode
          ? []
          : [
              {
                ...extractMediaState(local),
                name: participantName,
                isLocal: true,
              },
            ]),
        ...remotes.map((rp) => ({
          ...extractMediaState(rp),
          isLocal: false,
        })),
      ];
      setParticipants(list);
    };

    const attachRemoteTrack = (
      track: RemoteTrack,
      participant: RemoteParticipant
    ) => {
      if (track.kind === Track.Kind.Audio && audioContainerRef.current) {
        if (
          track.sid &&
          audioContainerRef.current.querySelector(
            `[data-audio-sid="${track.sid}"]`
          )
        ) {
          return;
        }
        const el = track.attach();
        if (track.sid) el.dataset.audioSid = track.sid;
        audioContainerRef.current.appendChild(el);
        void lkRoom.startAudio().catch(() => {});
      }
      if (track.kind === Track.Kind.Video && remoteStageRef.current) {
        if (
          track.sid &&
          remoteStageRef.current.querySelector(
            `[data-track-sid="${track.sid}"]`
          )
        ) {
          return;
        }
        const wrapper = document.createElement("div");
        wrapper.className =
          "relative rounded-2xl overflow-hidden bg-black aspect-video border border-white/10";
        wrapper.dataset.trackSid = track.sid || "";
        const el = track.attach();
        el.className = "w-full h-full object-contain";
        const label = document.createElement("span");
        label.className =
          "absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/70 text-white text-xs font-semibold";
        label.textContent = participant.name || participant.identity;
        wrapper.appendChild(el);
        wrapper.appendChild(label);
        remoteStageRef.current.appendChild(wrapper);
      }
    };

    lkRoom.on(RoomEvent.ParticipantConnected, syncParticipants);
    lkRoom.on(RoomEvent.ParticipantDisconnected, syncParticipants);
    lkRoom.on(RoomEvent.TrackPublished, syncParticipants);
    lkRoom.on(RoomEvent.TrackUnpublished, syncParticipants);
    lkRoom.on(RoomEvent.TrackMuted, syncParticipants);
    lkRoom.on(RoomEvent.TrackUnmuted, syncParticipants);
    lkRoom.on(RoomEvent.LocalTrackUnpublished, syncParticipants);
    lkRoom.on(RoomEvent.ConnectionQualityChanged, syncParticipants);

    lkRoom.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
      activeSpeakerIdsRef.current = new Set(speakers.map((s) => s.identity));
      syncParticipants();
    });

    lkRoom.on(
      RoomEvent.TrackSubscribed,
      (track: RemoteTrack, _pub, participant: RemoteParticipant) => {
        attachRemoteTrack(track, participant);
        syncParticipants();
      }
    );

    lkRoom.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
      track.detach().forEach((el) => el.remove());
      if (remoteStageRef.current && track.sid) {
        remoteStageRef.current
          .querySelector(`[data-track-sid="${track.sid}"]`)
          ?.remove();
      }
      if (audioContainerRef.current && track.sid) {
        audioContainerRef.current
          .querySelector(`[data-audio-sid="${track.sid}"]`)
          ?.remove();
      }
      syncParticipants();
    });

    lkRoom.on(
      RoomEvent.LocalTrackPublished,
      (pub: LocalTrackPublication) => {
        if (
          pub.track?.kind === Track.Kind.Video &&
          pub.source === Track.Source.Camera &&
          localVideoRef.current
        ) {
          pub.track.attach(localVideoRef.current);
        }
        syncParticipants();
      }
    );

    lkRoom.on(
      RoomEvent.DataReceived,
      (payload: Uint8Array, participant?: RemoteParticipant) => {
        try {
          const decoded = new TextDecoder().decode(payload);
          const nowTime = new Intl.DateTimeFormat("fa-IR", {
            hour: "2-digit",
            minute: "2-digit",
          }).format(new Date());

          if (decoded.startsWith("{")) {
            const parsed = JSON.parse(decoded) as {
              kind?: string;
              id?: string;
              text?: string;
              sender?: string;
              color?: ChatMessageColor;
              time?: string;
              pinNow?: boolean;
            };
            if (parsed.kind === "unpin") {
              setPinnedMessage(null);
              return;
            }
            if (parsed.kind === "pin" && parsed.text) {
              setPinnedMessage({
                id: parsed.id || `pin-${Date.now()}`,
                sender:
                  parsed.sender ||
                  participant?.name ||
                  participant?.identity ||
                  "مدرس",
                text: parsed.text.replace(/[<>]/g, "").trim(),
                color: parsed.color || "amber",
                time: parsed.time || nowTime,
              });
              return;
            }
            if (parsed.kind === "chat" && parsed.text) {
              const cleanText = parsed.text.replace(/[<>]/g, "").trim();
              if (!cleanText) return;
              const msg: ChatMsg = {
                id: parsed.id || `msg-${Date.now()}-${Math.random()}`,
                sender:
                  participant?.name || participant?.identity || "شرکت‌کننده",
                text: cleanText,
                color: parsed.color || "default",
                time: nowTime,
              };
              setMessages((prev) =>
                prev.some((x) => x.id === msg.id) ? prev : [...prev, msg]
              );
              if (parsed.pinNow) {
                setPinnedMessage(msg);
              }
              return;
            }
          }

          const cleanText = decoded.replace(/[<>]/g, "").trim();
          if (!cleanText) return;
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}-${Math.random()}`,
              sender:
                participant?.name || participant?.identity || "شرکت‌کننده",
              text: cleanText,
              color: "default",
              time: nowTime,
            },
          ]);
        } catch {
          // Ignore malformed data packets
        }
      }
    );

    lkRoom
      .connect(livekitUrl, livekitToken)
      .then(() => {
        setConnState("connected");
        // Attach any remote tracks that were already published before we joined
        for (const remote of lkRoom.remoteParticipants.values()) {
          for (const pub of remote.trackPublications.values()) {
            if (pub.track && pub.isSubscribed) {
              attachRemoteTrack(pub.track as RemoteTrack, remote);
            }
          }
        }
        syncParticipants();
      })
      .catch((err: unknown) => {
        setConnState("error");
        setConnError(
          err instanceof Error
            ? `خطا در اتصال به سرور مدیا: ${err.message}`
            : "عدم اتصال به سرور LiveKit همیار."
        );
      });

    return () => {
      lkRoom.disconnect();
    };
  }, [livekitUrl, livekitToken, participantName, isGhostMode, activeQuality]);

  const toggleMic = async () => {
    if (!lkRoomRef.current) return;
    const next = !micOn;
    await lkRoomRef.current.localParticipant.setMicrophoneEnabled(next);
    setMicOn(next);
  };

  const toggleCam = async () => {
    if (!lkRoomRef.current) return;
    const next = !camOn;
    setCameraSwitchError(null);
    try {
      await lkRoomRef.current.localParticipant.setCameraEnabled(
        next,
        next ? { facingMode } : undefined
      );
      setCamOn(next);
      if (next) {
        const pub = lkRoomRef.current.localParticipant.getTrackPublication(
          Track.Source.Camera
        );
        if (pub?.track instanceof LocalVideoTrack) {
          if (localVideoRef.current) {
            pub.track.attach(localVideoRef.current);
          }
          const detectedFacing =
            pub.track.mediaStreamTrack?.getSettings?.().facingMode;
          if (detectedFacing === "user" || detectedFacing === "environment") {
            setFacingMode(detectedFacing);
          }
        }
        void refreshVideoDevices();
      }
    } catch (err) {
      setCameraSwitchError(
        err instanceof Error && err.message
          ? `خطا در دسترسی به دوربین: ${err.message}`
          : "دسترسی به دوربین با خطا مواجه شد."
      );
    }
  };

  const switchCamera = async () => {
    const lkRoom = lkRoomRef.current;
    if (!lkRoom || !camOn || switchingCameraRef.current) return;

    const camPub = lkRoom.localParticipant.getTrackPublication(
      Track.Source.Camera
    );
    const track = camPub?.track;
    if (!(track instanceof LocalVideoTrack)) {
      setCameraSwitchError("دوربین فعالی برای تغییر یافت نشد.");
      return;
    }

    switchingCameraRef.current = true;
    setSwitchingCamera(true);
    setCameraSwitchError(null);

    const nextFacing: "user" | "environment" =
      facingMode === "user" ? "environment" : "user";
    const previousDeviceId = track.mediaStreamTrack?.getSettings?.().deviceId;

    try {
      let switched = false;

      // Primary: LiveKit LocalVideoTrack.restartTrack({ facingMode })
      // Works reliably on iOS Safari & Android Chrome (including inside iframes)
      // and cleanly stops the old MediaStreamTrack before replacing the sender track.
      try {
        await track.restartTrack({ facingMode: nextFacing });
        const newSettings = track.mediaStreamTrack?.getSettings?.();
        const newDeviceId = newSettings?.deviceId;
        if (
          (newDeviceId && newDeviceId !== previousDeviceId) ||
          newSettings?.facingMode === nextFacing
        ) {
          switched = true;
          setFacingMode(
            newSettings?.facingMode === "environment"
              ? "environment"
              : newSettings?.facingMode === "user"
              ? "user"
              : nextFacing
          );
        }
      } catch {
        // Fall back to explicit videoinput deviceId switching below
      }

      // Fallback: Room.switchActiveDevice("videoinput", targetDeviceId)
      if (!switched && navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === "videoinput");
        setHasMultipleCameras(videoInputs.length > 1);

        if (videoInputs.length > 1) {
          const currentIdx = videoInputs.findIndex(
            (d) => d.deviceId === previousDeviceId
          );
          const targetDevice =
            currentIdx >= 0
              ? videoInputs[(currentIdx + 1) % videoInputs.length]
              : videoInputs.find((d) => d.deviceId !== previousDeviceId) ??
                videoInputs[0];

          if (targetDevice && targetDevice.deviceId !== previousDeviceId) {
            await lkRoom.switchActiveDevice(
              "videoinput",
              targetDevice.deviceId
            );
            switched = true;
            const updatedTrack = lkRoom.localParticipant.getTrackPublication(
              Track.Source.Camera
            )?.track;
            const updatedFacing =
              updatedTrack instanceof LocalVideoTrack
                ? updatedTrack.mediaStreamTrack?.getSettings?.().facingMode
                : undefined;
            setFacingMode(
              updatedFacing === "environment"
                ? "environment"
                : updatedFacing === "user"
                ? "user"
                : nextFacing
            );
          }
        }
      }

      if (!switched) {
        setCameraSwitchError(
          "دوربین دیگری روی این دستگاه در دسترس نیست یا امکان تغییر دوربین وجود ندارد."
        );
        return;
      }

      const activePub = lkRoom.localParticipant.getTrackPublication(
        Track.Source.Camera
      );
      if (
        activePub?.track instanceof LocalVideoTrack &&
        localVideoRef.current
      ) {
        activePub.track.attach(localVideoRef.current);
      }
    } catch (err) {
      const detail =
        err instanceof Error && err.message ? ` (${err.message})` : "";
      setCameraSwitchError(
        `تغییر دوربین ناموفق بود؛ دوربین فعلی فعال باقی ماند.${detail}`
      );
    } finally {
      switchingCameraRef.current = false;
      setSwitchingCamera(false);
    }
  };

  const toggleScreen = async () => {
    if (!lkRoomRef.current) return;
    const next = !screenOn;
    await lkRoomRef.current.localParticipant.setScreenShareEnabled(next);
    setScreenOn(next);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = chatInput.replace(/[<>]/g, "").trim();
    if (!cleanText || !lkRoomRef.current) return;
    const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const shouldPin = !isStudentMode && pinNext;
    const packet = JSON.stringify({
      kind: "chat",
      id: msgId,
      text: cleanText,
      color: chatColor,
      pinNow: shouldPin,
    });
    const data = new TextEncoder().encode(packet);
    await lkRoomRef.current.localParticipant.publishData(data, {
      reliable: true,
    });
    const localMsg: ChatMsg = {
      id: msgId,
      sender: `${participantName} (شما)`,
      text: cleanText,
      color: chatColor,
      time: "اکنون",
    };
    setMessages((prev) => [...prev, localMsg]);
    if (shouldPin) {
      setPinnedMessage(localMsg);
      setPinNext(false);
    }
    setChatInput("");

    fetch("/api/crm/room-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "send",
        roomId: room.id,
        text: cleanText,
        color: chatColor,
        pinNow: shouldPin,
      }),
    }).catch(() => {});
  };

  const handlePinMessage = async (m: ChatMsg) => {
    if (isStudentMode) return;
    setPinnedMessage(m);
    if (lkRoomRef.current) {
      const data = new TextEncoder().encode(
        JSON.stringify({
          kind: "pin",
          id: m.id,
          sender: m.sender,
          text: m.text,
          color: m.color || "default",
          time: m.time,
        })
      );
      await lkRoomRef.current.localParticipant.publishData(data, {
        reliable: true,
      });
    }
    await fetch("/api/crm/room-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "pin",
        roomId: room.id,
        message: {
          id: m.id,
          sender: m.sender,
          text: m.text,
          color: m.color || "default",
          time: m.time,
        },
      }),
    }).catch(() => {});
  };

  const handleUnpinMessage = async () => {
    if (isStudentMode) return;
    setPinnedMessage(null);
    if (lkRoomRef.current) {
      const data = new TextEncoder().encode(
        JSON.stringify({ kind: "unpin" })
      );
      await lkRoomRef.current.localParticipant.publishData(data, {
        reliable: true,
      });
    }
    await fetch("/api/crm/room-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "unpin",
        roomId: room.id,
      }),
    }).catch(() => {});
  };

  const handleExit = async () => {
    try {
      await fetch("/api/attendance/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "exit",
          recordId: recordIdRef.current || undefined,
          roomId: room.id,
          roomTitle: room.title,
          participantId,
          participantName,
          role: isStudentMode ? "student" : "host",
        }),
      });
    } catch {
      // Ignore exit error
    }
    lkRoomRef.current?.disconnect();
    onExit();
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const activeSpeakers = participants.filter((p) => p.isSpeaking);

  return (
    <div className="space-y-4">
      <div ref={audioContainerRef} className="hidden" />

      {/* 100% Custom SchoolCRM Classroom Header */}
      <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-extrabold">{room.title}</h2>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  connState === "connected"
                    ? "bg-emerald-500/10 text-emerald-600"
                    : connState === "error"
                    ? "bg-rose-500/10 text-rose-600"
                    : "bg-amber-500/10 text-amber-600"
                }`}
              >
                {connState === "connected" ? (
                  <Wifi className="w-3 h-3" />
                ) : (
                  <Radio className="w-3 h-3 animate-pulse" />
                )}
                {connState === "connected"
                  ? "متصل به مدیا همیار (بدون iframe)"
                  : connState === "error"
                  ? "خطا در اتصال"
                  : "در حال اتصال..."}
              </span>
              {activeSpeakers.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F766E]/10 text-[#0F766E] text-[11px] font-bold">
                  <Mic className="w-3 h-3 animate-pulse" />
                  در حال صحبت: {activeSpeakers.map((s) => s.name).join("، ")}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#6B7280] mt-0.5">
              <span>{participantName}</span>
              <span>•</span>
                <span className="inline-flex items-center gap-1 text-[#0F766E] font-semibold">
                <ShieldCheck className="w-3 h-3" />
                رابط اختصاصی مدرسه‌یار
              </span>
              {activeQuality !== "standard" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 font-extrabold">
                  <Sparkles className="w-3 h-3" />
                  {activeQuality === "ultra" ? "کیفیت Full HD 1080p" : "کیفیت HD 720p"}
                </span>
              )}
              {isGhostMode && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#111827] text-emerald-400 font-bold">
                  <Ghost className="w-3 h-3" />
                  ناظر نامرئی (بدون ردپا)
                </span>
              )}
              <span>•</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock className="w-3 h-3" />
                {formatTimer(elapsedSeconds)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isStudentMode && !isGhostMode && streamQuality !== "standard" && (
            <select
              value={activeQuality}
              onChange={(e) => setActiveQuality(e.target.value as StreamQuality)}
              className="px-2.5 py-2 rounded-xl bg-indigo-500/10 text-indigo-700 border border-indigo-500/25 text-xs font-bold"
              title="انتخاب کیفیت ارسال تصویر"
            >
              <option value="standard">استاندارد (540p)</option>
              <option value="high">کیفیت بالا (HD 720p)</option>
              {streamQuality === "ultra" && (
                <option value="ultra">فوق‌العاده (Full HD 1080p)</option>
              )}
            </select>
          )}
          {!isStudentMode && onSendBroadcast && (
            <button
              type="button"
              onClick={onSendBroadcast}
              className="px-3 py-2 rounded-xl bg-[#0F766E]/10 text-[#0F766E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              title="ارسال پیام همگانی فوری"
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">پیام همگانی</span>
            </button>
          )}
          {!isStudentMode && onToggleLock && (
            <button
              onClick={onToggleLock}
              className="px-3 py-2 rounded-xl bg-[#F4F5F7] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {room.locked ? (
                <Unlock className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              {room.locked ? "باز کردن" : "قفل کلاس"}
            </button>
          )}
          <button
            onClick={handleExit}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            خروج از کلاس
          </button>
        </div>
      </div>

      {connError && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-bold">
          {connError}
        </div>
      )}

      {cameraSwitchError && (
        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-700 text-xs font-bold flex items-center justify-between gap-2">
          <span>{cameraSwitchError}</span>
          <button
            type="button"
            onClick={() => setCameraSwitchError(null)}
            className="p-1 rounded-lg hover:bg-amber-500/15 cursor-pointer shrink-0"
            aria-label="بستن پیام خطا"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Native Video Stage + Live Participants & Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-3 space-y-4">
          <div className="card-clean p-4 bg-[#0B0F17] min-h-[440px] flex flex-col justify-between gap-4">
            <div
              ref={remoteStageRef}
              className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1"
            >
              {/* Local Preview Tile */}
              <div className="relative rounded-2xl overflow-hidden bg-[#131924] border border-[#263145] aspect-video flex items-center justify-center">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${
                    camOn ? "block" : "hidden"
                  } ${facingMode === "user" ? "scale-x-[-1]" : ""}`}
                />
                {camOn && (isTouchOrMobile || hasMultipleCameras) && (
                  <button
                    type="button"
                    onClick={switchCamera}
                    disabled={switchingCamera}
                    title="تغییر دوربین (جلو / عقب)"
                    aria-label="تغییر دوربین"
                    className="absolute top-2 left-2 p-2 rounded-xl bg-black/65 hover:bg-black/80 text-white border border-white/15 backdrop-blur-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    {switchingCamera ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <SwitchCamera className="w-4 h-4" />
                    )}
                  </button>
                )}
                {!camOn && (
                  <div className="text-center space-y-2 text-slate-400">
                    <div className="w-14 h-14 rounded-2xl bg-[#0F766E]/20 text-emerald-400 flex items-center justify-center mx-auto text-xl font-extrabold">
                      {participantName.charAt(0)}
                    </div>
                    <p className="text-xs font-semibold">{participantName}</p>
                  </div>
                )}
                <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-semibold">
                  شما ({micOn ? "میکروفون باز" : "بی‌صدا"})
                </span>
              </div>
            </div>

            {/* Bottom Media Controls Dock */}
            {isGhostMode ? (
              <div className="pt-3 border-t border-white/10 text-center text-xs text-emerald-300 font-bold flex items-center justify-center gap-2">
                <Ghost className="w-4 h-4" />
                <span>شما در حالت ناظر نامرئی هستید — صدا، تصویر و حضور شما برای دیگران مخفی است.</span>
              </div>
            ) : (
            <div className="flex items-center justify-center gap-3 pt-3 border-t border-white/10 flex-wrap">
              <button
                onClick={toggleMic}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
                  micOn
                    ? "bg-[#0F766E] text-white"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {micOn ? (
                  <Mic className="w-4 h-4" />
                ) : (
                  <MicOff className="w-4 h-4" />
                )}
                {micOn ? "قطع میکروفون" : "وصل میکروفون"}
              </button>

              <button
                onClick={toggleCam}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
                  camOn
                    ? "bg-[#0F766E] text-white"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {camOn ? (
                  <Video className="w-4 h-4" />
                ) : (
                  <VideoOff className="w-4 h-4" />
                )}
                {camOn ? "خاموش کردن دوربین" : "روشن کردن دوربین"}
              </button>

              {camOn && (isTouchOrMobile || hasMultipleCameras) && (
                <button
                  type="button"
                  onClick={switchCamera}
                  disabled={switchingCamera}
                  title="تغییر دوربین (جلو / عقب)"
                  className="px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 bg-white/10 text-white hover:bg-white/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  {switchingCamera ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <SwitchCamera className="w-4 h-4" />
                  )}
                  {switchingCamera ? "در حال تغییر..." : "تغییر دوربین"}
                </button>
              )}

              <button
                onClick={toggleScreen}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
                  screenOn
                    ? "bg-amber-500 text-black"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                <MonitorUp className="w-4 h-4" />
                {screenOn ? "توقف اشتراک صفحه" : "اشتراک صفحه"}
              </button>
            </div>
            )}
          </div>
        </div>

        {/* Live Participants & Chat Sidebar */}
        <div className="card-clean flex flex-col h-[520px] overflow-hidden">
          <div className="p-2 border-b border-[#E8EAEF] grid grid-cols-2 gap-1 text-xs">
            <button
              onClick={() => setSideTab("participants")}
              className={`py-2 px-2.5 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                sideTab === "participants"
                  ? "bg-[#0F766E] text-white"
                  : "text-[#6B7280] hover:bg-[#F4F5F7]"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              حاضرین ({participants.length})
            </button>
            <button
              onClick={() => setSideTab("chat")}
              className={`py-2 px-2.5 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                sideTab === "chat"
                  ? "bg-[#0F766E] text-white"
                  : "text-[#6B7280] hover:bg-[#F4F5F7]"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              گفتگو ({messages.length})
            </button>
          </div>

          {sideTab === "participants" ? (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2 text-xs">
              {participants.map((p) => (
                <div
                  key={`${p.identity}-${p.isLocal ? "local" : "remote"}`}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                    p.isSpeaking
                      ? "bg-emerald-500/10 border-emerald-500/40"
                      : "bg-[#F8F9FB] border-[#E8EAEF]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center font-extrabold text-[11px] shrink-0 ${
                        p.isSpeaking
                          ? "bg-emerald-600 text-white"
                          : "bg-[#0F766E]/10 text-[#0F766E]"
                      }`}
                    >
                      {p.name.charAt(0)}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold truncate">
                        {p.name}
                        {p.isLocal && (
                          <span className="mr-1 text-[10px] text-[#0F766E]">
                            (شما)
                          </span>
                        )}
                      </div>
                      {p.isSpeaking && (
                        <span className="text-[10px] text-emerald-600 font-semibold block">
                          در حال صحبت...
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {p.isLocal && localPingMs !== undefined ? (
                      (() => {
                        const pb = getPingBadgeStyle(localPingMs);
                        return pb ? (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums ${pb.className}`}
                            dir="ltr"
                            title="پینگ اینترنت شما"
                          >
                            {pb.label}
                          </span>
                        ) : null;
                      })()
                    ) : (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums ${
                          p.netPercent >= 75
                            ? "bg-emerald-500/10 text-emerald-600"
                            : p.netPercent >= 35
                            ? "bg-amber-500/10 text-amber-600"
                            : "bg-rose-500/10 text-rose-600"
                        }`}
                        dir="ltr"
                        title="کیفیت اتصال اینترنت"
                      >
                        {p.netPercent}%
                      </span>
                    )}
                    <span
                      className={`p-1 rounded-lg ${
                        p.micOn
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-slate-200/70 text-slate-500"
                      }`}
                      title={p.micOn ? "میکروفون روشن" : "میکروفون خاموش"}
                    >
                      {p.micOn ? (
                        <Mic className="w-3 h-3" />
                      ) : (
                        <MicOff className="w-3 h-3" />
                      )}
                    </span>
                    <span
                      className={`p-1 rounded-lg ${
                        p.camOn
                          ? "bg-[#0F766E]/15 text-[#0F766E]"
                          : "bg-slate-200/70 text-slate-500"
                      }`}
                      title={p.camOn ? "دوربین روشن" : "دوربین خاموش"}
                    >
                      {p.camOn ? (
                        <Video className="w-3 h-3" />
                      ) : (
                        <VideoOff className="w-3 h-3" />
                      )}
                    </span>
                    {p.screenOn && (
                      <span
                        className="p-1 rounded-lg bg-amber-500/20 text-amber-700"
                        title="اشتراک صفحه فعال"
                      >
                        <MonitorUp className="w-3 h-3" />
                      </span>
                    )}
                    {!isStudentMode && !p.isLocal && onSendLetterTo && (
                      <button
                        type="button"
                        onClick={() =>
                          onSendLetterTo({ id: p.identity, name: p.name })
                        }
                        className="p-1 rounded-lg bg-[#0F766E]/10 text-[#0F766E] hover:bg-[#0F766E]/20 cursor-pointer"
                        title="ارسال نامه فوری تمام‌صفحه به این شخص"
                      >
                        <Mail className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              {pinnedMessage && (
                <div
                  className={`mx-3 mt-3 p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                    getChatColorStyle(pinnedMessage.color).bubbleClass
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1 text-[10px] font-extrabold text-[#0F766E]">
                      <Pin className="w-3 h-3 shrink-0" />
                      <span>پیام پین‌شده ({pinnedMessage.sender})</span>
                    </div>
                    <p className="font-semibold break-words">
                      {pinnedMessage.text}
                    </p>
                  </div>
                  {!isStudentMode && (
                    <button
                      type="button"
                      onClick={handleUnpinMessage}
                      className="text-[#6B7280] hover:text-rose-600 cursor-pointer shrink-0 p-0.5"
                      title="برداشتن پین"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs">
                {messages.length === 0 ? (
                  <p className="text-center text-[#6B7280] py-8">
                    هنوز پیامی ارسال نشده است.
                  </p>
                ) : (
                  messages.map((m) => {
                    const style = getChatColorStyle(m.color);
                    const isPinned = pinnedMessage?.id === m.id;
                    return (
                      <div
                        key={m.id}
                        className={`p-2.5 rounded-xl border ${style.bubbleClass}`}
                      >
                        <div className="flex items-center justify-between text-[10px] text-[#6B7280] mb-1 gap-2">
                          <span className={`font-bold truncate ${style.senderClass}`}>
                            {m.sender}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span>{m.time}</span>
                            {!isStudentMode && (
                              <button
                                type="button"
                                onClick={() =>
                                  isPinned
                                    ? handleUnpinMessage()
                                    : handlePinMessage(m)
                                }
                                className={`p-0.5 rounded cursor-pointer ${
                                  isPinned
                                    ? "text-[#0F766E]"
                                    : "text-[#6B7280] hover:text-[#0F766E]"
                                }`}
                                title={isPinned ? "برداشتن پین" : "پین در بالای چت"}
                              >
                                {isPinned ? (
                                  <PinOff className="w-3 h-3" />
                                ) : (
                                  <Pin className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="break-words">{m.text}</p>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="px-3 pt-2 border-t border-[#E8EAEF] flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5">
                  {CHAT_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setChatColor(c.key)}
                      className={`w-4 h-4 rounded-full ${c.dotClass} cursor-pointer transition-transform ${
                        chatColor === c.key
                          ? "ring-2 ring-offset-1 ring-[#0F766E] scale-110"
                          : "opacity-65 hover:opacity-100"
                      }`}
                      title={`رنگ ${c.label}`}
                    />
                  ))}
                </div>
                {!isStudentMode && (
                  <button
                    type="button"
                    onClick={() => setPinNext((v) => !v)}
                    className={`px-2 py-0.5 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer ${
                      pinNext
                        ? "bg-[#0F766E] text-white"
                        : "bg-[#F4F5F7] text-[#6B7280]"
                    }`}
                    title="پین کردن خودکار این پیام"
                  >
                    <Pin className="w-3 h-3" />
                    پین شود
                  </button>
                )}
              </div>

              <form
                onSubmit={handleSendChat}
                className="p-3 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="پیام خود را بنویسید..."
                  className="flex-1 px-3 py-2 text-xs bg-[#F8F9FB] border border-[#E8EAEF] rounded-xl"
                />
                <button
                  type="submit"
                  className="p-2.5 rounded-xl bg-[#0F766E] text-white cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      <AttendanceVerificationPrompt
        enabled={isStudentMode && !isGhostMode}
        roomId={room.id}
        participantId={participantId}
        recordIdRef={recordIdRef}
        checkIntervalMinutes={checkIntervalMinutes}
      />
    </div>
  );
}
