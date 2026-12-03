"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Room,
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
  type LocalTrackPublication,
} from "livekit-client";
import {
  GraduationCap,
  Radio,
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  LogOut,
  Users,
  Send,
  Clock,
  Lock,
  Unlock,
  ShieldCheck,
  Wifi,
} from "lucide-react";
import type { HamyarRoom } from "@/components/OnlineClassPanel";

interface LiveKitClassroomProps {
  room: HamyarRoom;
  livekitUrl: string;
  livekitToken: string;
  participantId: string;
  participantName: string;
  isStudentMode: boolean;
  onExit: () => void;
  onToggleLock?: () => void;
}

interface ChatMsg {
  id: string;
  sender: string;
  text: string;
  time: string;
}

export function LiveKitClassroom({
  room,
  livekitUrl,
  livekitToken,
  participantId,
  participantName,
  isStudentMode,
  onExit,
  onToggleLock,
}: LiveKitClassroomProps) {
  const [connState, setConnState] = useState<
    "connecting" | "connected" | "error"
  >("connecting");
  const [connError, setConnError] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [participants, setParticipants] = useState<string[]>([participantName]);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const lkRoomRef = useRef<Room | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteStageRef = useRef<HTMLDivElement>(null);
  const audioContainerRef = useRef<HTMLDivElement>(null);
  const recordIdRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Live Attendance Tracking (Enter + 20s Heartbeat + Exit)
  useEffect(() => {
    let active = true;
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
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (active && d.ok && d.record?.id) {
          recordIdRef.current = d.record.id;
        }
      })
      .catch(() => {});

    const hb = setInterval(() => {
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
        }),
      }).catch(() => {});
    }, 20000);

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

    window.addEventListener("beforeunload", sendExit);
    return () => {
      active = false;
      clearInterval(hb);
      window.removeEventListener("beforeunload", sendExit);
    };
  }, [room.id, room.title, participantId, participantName, isStudentMode]);

  // Connect to LiveKit SFU Server
  useEffect(() => {
    const lkRoom = new Room({
      adaptiveStream: true,
      dynacast: true,
    });
    lkRoomRef.current = lkRoom;

    const syncParticipants = () => {
      const list = [
        participantName,
        ...Array.from(lkRoom.remoteParticipants.values()).map(
          (p) => p.name || p.identity
        ),
      ];
      setParticipants(list);
    };

    lkRoom.on(RoomEvent.ParticipantConnected, syncParticipants);
    lkRoom.on(RoomEvent.ParticipantDisconnected, syncParticipants);

    lkRoom.on(
      RoomEvent.TrackSubscribed,
      (track: RemoteTrack, _pub, participant: RemoteParticipant) => {
        if (track.kind === Track.Kind.Audio && audioContainerRef.current) {
          const el = track.attach();
          audioContainerRef.current.appendChild(el);
        }
        if (track.kind === Track.Kind.Video && remoteStageRef.current) {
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
      }
    );

    lkRoom.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
      track.detach().forEach((el) => el.remove());
      if (remoteStageRef.current && track.sid) {
        const node = remoteStageRef.current.querySelector(
          `[data-track-sid="${track.sid}"]`
        );
        node?.remove();
      }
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
      }
    );

    lkRoom.on(
      RoomEvent.DataReceived,
      (payload: Uint8Array, participant?: RemoteParticipant) => {
        try {
          const decoded = new TextDecoder().decode(payload);
          const cleanText = decoded.replace(/[<>]/g, "").trim();
          if (!cleanText) return;
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${Date.now()}-${Math.random()}`,
              sender:
                participant?.name || participant?.identity || "شرکت‌کننده",
              text: cleanText,
              time: new Intl.DateTimeFormat("fa-IR", {
                hour: "2-digit",
                minute: "2-digit",
              }).format(new Date()),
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
  }, [livekitUrl, livekitToken, participantName]);

  const toggleMic = async () => {
    if (!lkRoomRef.current) return;
    const next = !micOn;
    await lkRoomRef.current.localParticipant.setMicrophoneEnabled(next);
    setMicOn(next);
  };

  const toggleCam = async () => {
    if (!lkRoomRef.current) return;
    const next = !camOn;
    await lkRoomRef.current.localParticipant.setCameraEnabled(next);
    setCamOn(next);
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
    const data = new TextEncoder().encode(cleanText);
    await lkRoomRef.current.localParticipant.publishData(data, {
      reliable: true,
    });
    setMessages((prev) => [
      ...prev,
      {
        id: `self-${Date.now()}`,
        sender: `${participantName} (شما)`,
        text: cleanText,
        time: "اکنون",
      },
    ]);
    setChatInput("");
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
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#6B7280] mt-0.5">
              <span>{participantName}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-[#0F766E] font-semibold">
                <ShieldCheck className="w-3 h-3" />
                رابط اختصاصی مدرسه‌یار
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock className="w-3 h-3" />
                {formatTimer(elapsedSeconds)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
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

      {/* Native Video Stage + Live Chat */}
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
                  }`}
                />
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
          </div>
        </div>

        {/* Live Participants & Chat */}
        <div className="card-clean flex flex-col h-[520px] overflow-hidden">
          <div className="p-4 border-b border-[#E8EAEF] flex items-center justify-between text-xs">
            <span className="font-bold inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#0F766E]" />
              حاضرین ({participants.length})
            </span>
            <span className="text-[11px] text-[#0F766E] font-semibold">
              چت زنده LiveKit
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs">
            {messages.length === 0 ? (
              <p className="text-center text-[#6B7280] py-8">
                هنوز پیامی ارسال نشده است.
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="p-2.5 rounded-xl bg-[#F8F9FB] border border-[#E8EAEF]"
                >
                  <div className="flex items-center justify-between text-[10px] text-[#6B7280] mb-1">
                    <span className="font-bold text-[#111827]">{m.sender}</span>
                    <span>{m.time}</span>
                  </div>
                  <p>{m.text}</p>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleSendChat}
            className="p-3 border-t border-[#E8EAEF] flex items-center gap-2"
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
        </div>
      </div>
    </div>
  );
}
