import { useCallback, useRef } from "react";
import { MicVAD } from "@ricky0123/vad-web";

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

  const start = useCallback(async () => {
    if (isRecordingRef.current) {
      return;
    }

    isRecordingRef.current = true;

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

          console.log("🎙️ Speech start");

          args.onSpeechStart?.();
        },

        onSpeechEnd: () => {
          if (!isRecordingRef.current) {
            return;
          }

          console.log("🛑 Speech stop");

          args.onSpeechStop?.();
        },

        positiveSpeechThreshold: 0.5,

        negativeSpeechThreshold: 0.35,

        redemptionMs: 800,

        minSpeechMs: 250,
      });

      if (!isRecordingRef.current) {
        vad.pause();

        return;
      }

      vadRef.current = vad;

      vad.start();
    } catch (error) {
      isRecordingRef.current = false;

      throw error;
    }
  }, [args.onRecieveAudioChunks, args.onSpeechStart, args.onSpeechStop]);

  const stop = useCallback(async () => {
    isRecordingRef.current = false;

    const vad = vadRef.current;

    vadRef.current = null;

    vad?.pause();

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
  }, []);

  return {
    start,
    stop,
  };
}
