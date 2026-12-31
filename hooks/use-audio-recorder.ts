import { useCallback, useRef } from "react";
import { MicVAD } from "@ricky0123/vad-web";

const VAD_REDEMPTION_MS = 400;
const SPEECH_STOP_GRACE_MS = 100;

export function useAudioRecorder(args: {
  onRecieveAudioChunks: (data: Int16Array) => void;
  onSpeechStart?: () => void;
  onSpeechStop?: () => void;
}) {
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const audioWorkletNodeRef = useRef<AudioWorkletNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const vadRef = useRef<MicVAD | null>(null);

  const isRecordingRef = useRef(false);

  // Tracks the application's logical speech session.
  // This remains true across short pauses.
  const isSpeechActiveRef = useRef(false);

  const speechStopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const clearPendingSpeechStop = useCallback(() => {
    if (speechStopTimeoutRef.current !== null) {
      clearTimeout(speechStopTimeoutRef.current);
      speechStopTimeoutRef.current = null;
    }
  }, []);

  const stop = useCallback(async () => {
    isRecordingRef.current = false;
    isSpeechActiveRef.current = false;

    clearPendingSpeechStop();

    const vad = vadRef.current;
    vadRef.current = null;

    if (vad) {
      vad.pause();
      vad.destroy();
    }

    const worklet = audioWorkletNodeRef.current;
    audioWorkletNodeRef.current = null;

    if (worklet) {
      worklet.port.onmessage = null;
      worklet.disconnect();
    }

    const source = audioSourceRef.current;
    audioSourceRef.current = null;

    source?.disconnect();

    const stream = mediaStreamRef.current;
    mediaStreamRef.current = null;

    stream?.getTracks().forEach((track) => {
      track.stop();
    });

    const audioContext = audioContextRef.current;
    audioContextRef.current = null;

    if (audioContext && audioContext.state !== "closed") {
      await audioContext.close();
    }

    console.log("🛑 Recording completely stopped");
  }, [clearPendingSpeechStop]);

  const start = useCallback(async () => {
    if (isRecordingRef.current) {
      return;
    }

    isRecordingRef.current = true;
    isSpeechActiveRef.current = false;

    clearPendingSpeechStop();

    try {
      const audioContext = new AudioContext({
        sampleRate: 48_000,
      });

      audioContextRef.current = audioContext;

      await audioContext.resume();

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (!isRecordingRef.current) {
        stream.getTracks().forEach((track) => track.stop());

        await audioContext.close();

        return;
      }

      mediaStreamRef.current = stream;

      await audioContext.audioWorklet.addModule("/recorder-worklet.js");

      if (!isRecordingRef.current) {
        await stop();
        return;
      }

      const source = audioContext.createMediaStreamSource(stream);
      audioSourceRef.current = source;

      const worklet = new AudioWorkletNode(audioContext, "recorder");
      audioWorkletNodeRef.current = worklet;

      worklet.port.onmessage = (event: MessageEvent<Int16Array>) => {
        if (!isRecordingRef.current) {
          return;
        }

        args.onRecieveAudioChunks(event.data);
      };

      source.connect(worklet);

      const vad = await MicVAD.new({
        getStream: async () => stream,

        // We manage the shared stream ourselves.
        pauseStream: async () => {},
        resumeStream: async () => stream,

        model: "v5",

        baseAssetPath:
          "https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.29/dist/",

        onnxWASMBasePath:
          "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/",

        onSpeechStart: () => {
          if (!isRecordingRef.current) {
            return;
          }

          // The user resumed during the grace period,
          // so do not report a speech stop.
          clearPendingSpeechStop();

          // Avoid sending another start event when this is
          // only a continuation after a short pause.
          if (isSpeechActiveRef.current) {
            console.log("🎙️ Speech resumed");
            return;
          }

          isSpeechActiveRef.current = true;

          console.log("🎙️ Speech start");
          args.onSpeechStart?.();
        },

        onSpeechEnd: () => {
          if (!isRecordingRef.current || !isSpeechActiveRef.current) {
            return;
          }

          clearPendingSpeechStop();

          // Do not immediately report speech as stopped.
          // A new onSpeechStart will cancel this timeout.
          speechStopTimeoutRef.current = setTimeout(() => {
            speechStopTimeoutRef.current = null;

            if (!isRecordingRef.current || !isSpeechActiveRef.current) {
              return;
            }

            isSpeechActiveRef.current = false;

            console.log("🛑 Speech stop");
            args.onSpeechStop?.();
          }, SPEECH_STOP_GRACE_MS);
        },

        // Very short sounds end here instead of in onSpeechEnd.
        onVADMisfire: () => {
          isSpeechActiveRef.current = false;

          args.onSpeechStop?.();
        },

        positiveSpeechThreshold: 0.5,
        negativeSpeechThreshold: 0.35,

        redemptionMs: VAD_REDEMPTION_MS,

        minSpeechMs: 250,
      });

      if (!isRecordingRef.current) {
        vad.destroy();
        return;
      }

      vadRef.current = vad;
      vad.start();
    } catch (error) {
      await stop();
      throw error;
    }
  }, [
    args.onRecieveAudioChunks,
    args.onSpeechStart,
    args.onSpeechStop,
    clearPendingSpeechStop,
    stop,
  ]);

  return {
    start,
    stop,
  };
}
