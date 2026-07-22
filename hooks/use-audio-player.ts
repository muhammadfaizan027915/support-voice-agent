import { useCallback, useEffect, useRef } from "react";

type AudioChunkPlayer = {
  push: (base64Chunk: string) => Promise<void>;

  finish: () => void;

  stop: () => void;
};

type UseAudioPlayerOptions = {
  sampleRate?: number;
  onPlaybackEnd?: () => void;
};

export function useAudioPlayer({
  sampleRate = 24_000,
  onPlaybackEnd,
}: UseAudioPlayerOptions = {}): AudioChunkPlayer {
  const audioContextRef = useRef<AudioContext | null>(null);

  const nextStartTimeRef = useRef(0);

  const sourcesRef = useRef(new Set<AudioBufferSourceNode>());

  const streamFinishedRef = useRef(false);

  const isPlayingRef = useRef(false);

  const onPlaybackEndRef = useRef(onPlaybackEnd);

  useEffect(() => {
    onPlaybackEndRef.current = onPlaybackEnd;
  }, [onPlaybackEnd]);

  const getAudioContext = useCallback(() => {
    let context = audioContextRef.current;

    if (!context || context.state === "closed") {
      context = new AudioContext({
        sampleRate,
      });

      audioContextRef.current = context;

      nextStartTimeRef.current = context.currentTime;
    }

    return context;
  }, [sampleRate]);

  const checkPlaybackComplete = useCallback(() => {
    if (!isPlayingRef.current) {
      return;
    }

    if (!streamFinishedRef.current) {
      return;
    }

    if (sourcesRef.current.size > 0) {
      return;
    }

    isPlayingRef.current = false;

    onPlaybackEndRef.current?.();
  }, []);

  const push = useCallback(
    async (base64Chunk: string) => {
      if (!base64Chunk) {
        return;
      }

      const context = getAudioContext();

      if (context.state === "suspended") {
        await context.resume();
      }

      // New/active TTS playback.
      isPlayingRef.current = true;

      streamFinishedRef.current = false;

      const binary = atob(base64Chunk);

      const bytes = new Uint8Array(binary.length);

      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const sampleCount = Math.floor(bytes.byteLength / 4);

      if (!sampleCount) {
        return;
      }

      const samples = new Float32Array(sampleCount);

      const view = new DataView(bytes.buffer);

      for (let i = 0; i < sampleCount; i++) {
        samples[i] = view.getFloat32(i * 4, true);
      }

      const audioBuffer = context.createBuffer(1, samples.length, sampleRate);

      audioBuffer.getChannelData(0).set(samples);

      const source = context.createBufferSource();

      source.buffer = audioBuffer;

      source.connect(context.destination);

      const startTime = Math.max(context.currentTime, nextStartTimeRef.current);

      nextStartTimeRef.current = startTime + audioBuffer.duration;

      sourcesRef.current.add(source);

      source.onended = () => {
        sourcesRef.current.delete(source);

        source.disconnect();

        checkPlaybackComplete();
      };

      source.start(startTime);
    },
    [getAudioContext, sampleRate, checkPlaybackComplete],
  );

  const finish = useCallback(() => {
    streamFinishedRef.current = true;

    checkPlaybackComplete();
  }, [checkPlaybackComplete]);

  const stop = useCallback(() => {
    isPlayingRef.current = false;

    streamFinishedRef.current = false;

    for (const source of sourcesRef.current) {
      try {
        source.stop();
      } catch {}

      source.disconnect();
    }

    sourcesRef.current.clear();

    const context = audioContextRef.current;

    nextStartTimeRef.current = context?.currentTime ?? 0;
  }, []);

  useEffect(() => {
    return () => {
      stop();

      const context = audioContextRef.current;

      audioContextRef.current = null;

      if (context && context.state !== "closed") {
        void context.close();
      }
    };
  }, [stop]);

  return {
    push,
    finish,
    stop,
  };
}
