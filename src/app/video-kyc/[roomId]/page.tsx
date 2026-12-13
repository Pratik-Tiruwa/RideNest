"use client";
import React, { useEffect, useRef, useState } from "react";
import { ZegoUIKitPrebuilt } from "@zegocloud/zego-uikit-prebuilt";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/redux/store";
import Image from "next/image";
import {
  CheckCircle,
  Mic,
  MicOff,
  PhoneOff,
  Video,
  VideoOff,
  X,
  XCircle,
} from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import { AnimatePresence, motion } from "motion/react";
import { getSocket } from "@/lib/socket";
import { setUserData } from "@/redux/userSlice";

function page() {
  const { userData } = useSelector((state: RootState) => state.user);
  const containerRef = useRef<HTMLDivElement>(null);
  const zpRef = useRef<any>(null);
  const [joined, setJoined] = useState(false);
  const previewRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isCameraOn, setIsCameraOn] = useState<boolean>(true);
  const [isMicOn, setIsMicOn] = useState<boolean>(true);
  const { roomId } = useParams();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [aLoading, setALoading] = useState(false);
  const [rLoading, setRLoading] = useState(false);
  const [showApprovalModel, setShowApprovalModel] = useState(false);
  const [showRejectionModel, setShowRejectionModel] = useState(false);


  const router = useRouter();
  const dispatch = useDispatch();

  useEffect(() => {
    if (joined) return;
    let localstream: MediaStream | null = null;
    let isCancelled = false;
    const init = async () => {
      try {
        localstream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });

        if (isCancelled) {
          localstream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = localstream;
        setStream(localstream);

        if (previewRef.current) {
          previewRef.current.srcObject = localstream;
        }
      } catch (error) {
        console.log("Error accessing media devices in preview:", error);
      }
    };
    init();

    return () => {
      isCancelled = true;
      if (localstream) {
        localstream.getTracks().forEach((track) => track.stop())
      }
    }
  }, [joined]);

  useEffect(() => {

    if (!userData?._id || userData?.role !== "partner") return;

    const socket = getSocket();
    socket.emit("identity", userData._id);

    const handleKycCompleted = async () => {
      try {

        if (zpRef.current) {
          zpRef.current.destroy();
          zpRef.current = null;
        }

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
          setStream(null);
        }

        const { data } = await axios.get("/api/user/me");
        dispatch(setUserData(data));
      } catch (error) {
        console.log("Error ending partner video call: ", error);
      } finally {
        setJoined(false);
        router.replace("/")
      }
    };

    socket.on("video-kyc-completed", handleKycCompleted);

    return () => {
      socket.off("video-kyc-completed", handleKycCompleted);
    }
  }, [userData?._id, userData?.role, dispatch, router])

  useEffect(() => {
    return () => {
      if (zpRef.current) {
        zpRef.current.destroy();
        zpRef.current = null;
      }
    }
  }, [])

  const toggleCamera = () => {
    if (stream) {
      stream.getVideoTracks().forEach((track) => {
        track.enabled = !isCameraOn;
      });
    }
    setIsCameraOn((prev) => !prev);
  };

  const toggleMic = () => {
    if (stream) {
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !isMicOn;
      });
    }
    setIsMicOn((prev) => !prev);
  };

  const handleApprove = async () => {
    setALoading(true);
    try {
      const { data } = await axios.post("/api/admin/video-kyc/complete", {
        roomId,
        action: "approved",
      });
      console.log(data);
      setALoading(false);
      zpRef.current?.destroy();
      zpRef.current = null;
      router.push("/");
    } catch (error: any) {
      console.log(error.response.data.message ?? error);
      setALoading(false);
    }
  };

  const handleReject = async () => {
    setRLoading(true);
    try {
      const { data } = await axios.post("/api/admin/video-kyc/complete", {
        roomId,
        action: "reject",
        reason,
      });
      console.log(data);
      setRLoading(false);
      zpRef.current?.destroy();
      zpRef.current = null;
      router.push("/");
    } catch (error: any) {
      console.log(error.response.data.message ?? error);
      setRLoading(false);
    }
  };

  const startCall = async () => {
    if (!containerRef.current) {
      return null;
    }
    if (!userData?._id) {
      setErrorMsg("Loading your profile, please wait a moment and try again.");
      return null;
    }
    setErrorMsg(null);
    setLoading(true);

    try {
      const { data } = await axios.post("/api/video-kyc/token", {
        roomId: roomId?.toString(),
      });
      const kitToken = ZegoUIKitPrebuilt.generateKitTokenForProduction(
        data.appId,
        data.token,
        roomId?.toString()!,
        data.userId,
        data.userName,
      );

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setStream(null);
      }

      setJoined(true);

      const zp = ZegoUIKitPrebuilt.create(kitToken);

      zpRef.current = zp;

      // start the call
      zp.joinRoom({
        container: containerRef.current,
        scenario: {
          mode: ZegoUIKitPrebuilt.OneONoneCall,
        },
        showPreJoinView: false,
        turnOnCameraWhenJoining: isCameraOn,
        turnOnMicrophoneWhenJoining: isMicOn,
        onLeaveRoom: () => {
          router.push("/");
        },
      });
      setLoading(false);
    } catch (error: any) {
      console.error("Video KYC join error:", error);
      setJoined(false);
      setErrorMsg(
        error?.response?.data?.message ||
          "Unable to join video call. Please refresh and try again."
      );
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      <div className="px-6 py-4 border-b border-white/10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <Image
            src="/logo_primary.png"
            alt="RideNest Logo"
            width={200}
            height={60}
            className="h-10 md:h-12 w-auto object-contain"
            priority
          />
          <p className="text-xs text-gray-400">
            {userData?.role == "admin"
              ? "Admin Verification"
              : "Partner Video KYC"}
          </p>
        </div>

        {joined && (
          <div className="flex flexs-wrap gap-3">
            {userData?.role === "admin" && (
              <>
                <button
                  className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded-full text-sm flex items-center gap-2"
                  onClick={() => setShowApprovalModel(true)}
                >
                  <CheckCircle size={16} />
                  Approve
                </button>
                <button
                  className=" bg-red-600 hover:bg-red-700 px-4 py-2 rounded-full text-sm flex items-center gap-2"
                  onClick={() => setShowRejectionModel(true)}
                >
                  <XCircle size={16} />
                  Reject
                </button>
              </>
            )}
            <button className="bg-red-700 hover:bg-red-800 px-4 py-3 rounded-full text-sm flex items-center gap-2"
              onClick={() => router.push("/")}
            >
              <PhoneOff size={16} /> End Call
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 relative">
        <div
          ref={containerRef}
          className={`absolute inset-0 ${joined ? "block" : "hidden"}`}
        />
        {!joined && (
          <div className="h-full flex items-center justify-center px-4 py-10">
            <div className="w-full max-w-6xl grid frid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-white/5">
                <video
                  ref={previewRef}
                  autoPlay
                  playsInline
                  className="w-full h-75 sm:h-100 object-cover "
                />

                {!isCameraOn && (
                  <div className="absolute inset-0 bg-black flex items-center justify-center">
                    <VideoOff size={40} />
                  </div>
                )}
              </div>

              <div className="space-y-8 text-center lg:text-left">
                <h1 className="text-3xl font-bold sm:text-4xl">
                  Secure Video KYC
                </h1>

                <div className="flex justify-center lg:justify-start gap-6">
                  <button
                    onClick={toggleCamera}
                    className={`w-14 h-14 rounded-full flex items-center justify-center transition ${isCameraOn
                      ? "bg-white text-black"
                      : "bg-white/10 border border-white/20"
                      }`}
                  >
                    {isCameraOn ? <Video /> : <VideoOff />}
                  </button>
                  <button
                    onClick={toggleMic}
                    className={`w-14 h-14 rounded-full flex items-center justify-center transition ${isMicOn
                      ? "bg-white text-black"
                      : "bg-white/10 border border-white/20"
                      }`}
                  >
                    {isMicOn ? <Mic /> : <MicOff />}
                  </button>
                </div>

                {errorMsg && (
                  <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3">
                    {errorMsg}
                  </p>
                )}

                <button
                  onClick={startCall}
                  className="w-full bg-white text-black py-4 rounded-xl font-semibold disabled:opacity-60"
                  disabled={loading || !userData?._id}
                >
                  {loading
                    ? "Connecting..."
                    : !userData?._id
                    ? "Loading profile..."
                    : "Join Secure Call"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <AnimatePresence>
        {showApprovalModel && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              className="relative bg-[#111] w-full max-w-md rounded-2xl p-6 shadow-xl"
            >
              <button
                className="absolute top-4 right-4 text-gray-400"
                onClick={() => setShowApprovalModel(false)}
              >
                <X />
              </button>

              <h2 className="text-lg font-semibold mt-4">Confirm Approval</h2>

              <div className="flex gap-4">
                <button
                  onClick={() => setShowApprovalModel(false)}
                  className="flex-1 border rounded-xl py-2"
                >
                  Cancel
                </button>
                <button
                  className="flex-1 bg-green-600 rounded-xl py-2"
                  disabled={aLoading}
                  onClick={handleApprove}
                >
                  {" "}
                  {aLoading ? "Processing..." : "Approve"}{" "}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showRejectionModel && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              className="relative bg-[#111] w-full max-w-md rounded-2xl p-6 shadow-xl"
            >
              <button
                className="absolute top-4 right-4 text-gray-400"
                onClick={() => setShowRejectionModel(false)}
              >
                <X />
              </button>

              <h2 className="text-lg font-semibold mt-4">Reject Partner</h2>

              <textarea
                placeholder="Give Rejection Reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full bg-white/10 border border-white/20 rounded-xl p-3 mb-4 text-sm"
              />

              <div className="flex gap-4">
                <button
                  onClick={() => setShowRejectionModel(false)}
                  className="flex-1 border rounded-xl py-2"
                >
                  Cancel
                </button>
                <button
                  className="flex-1 bg-red-600 rounded-xl py-2"
                  disabled={rLoading}
                  onClick={handleReject}
                >
                  {" "}
                  {rLoading ? "Processing..." : "Reject"}{" "}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default page;
