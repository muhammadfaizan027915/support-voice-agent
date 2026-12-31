import { useCallback, useEffect, useState } from "react";
import { PersonaState } from "@/components/ai-elements/persona";
import { useAudioRecorder } from "@/hooks/use-audio-recorder";
import { useAudioPlayer } from "@/hooks/use-audio-player";
import { useWebSocket } from "@/hooks/use-web-socket";

export function useVoiceAgent() {
  const {
    connect: connectWS,
    status: connectionStatus,
    send: sendMessage,
    close: closeWS,
    subscribe
  } = useWebSocket("ws://localhost:8000/");

  const [state, setState] = useState<PersonaState>("idle");

  const {
    push: pushToPlayer,
    finish: finishPlayer,
    stop: stopPlayer,
  } = useAudioPlayer({
    onPlaybackEnd: () => {
      console.log("[info] Actual audio playback finished.");

      setState("listening");
    },
  });

  const { start: startRecorder, stop: stopRecorder } = useAudioRecorder({
    onRecieveAudioChunks: (data) => {
      const buffer = data.buffer.slice(
        data.byteOffset,
        data.byteOffset + data.byteLength,
      );

      sendMessage(buffer as ArrayBuffer);
    },

    onSpeechStart: () => {
      sendMessage(
        JSON.stringify({
          type: "speech.start",
        }),
      );
    },

    onSpeechStop: () => {
      sendMessage(
        JSON.stringify({
          type: "speech.stop",
        }),
      );
    },
  });

  const handleStop = useCallback(async () => {
    stopPlayer();

    await stopRecorder();

    sendMessage(
      JSON.stringify({
        type: "session.idle",
      }),
    );
  }, [stopPlayer, stopRecorder, sendMessage]);

  const handleIdle = useCallback(async () => {
    setState("idle");

    await handleStop();
  }, [handleStop]);

  const handleListening = useCallback(async () => {
    if (connectionStatus === "disconnected") {
      connectWS();
    }

    await startRecorder();

    setState("listening");
  }, [connectionStatus, connectWS, startRecorder]);

  const handleAsleep = useCallback(async () => {
    setState("asleep");

    await handleStop();

    closeWS();
  }, [handleStop, closeWS]);

  useEffect(() => {
    connectWS();

    return () => {
      closeWS();
    };
  }, [connectWS, closeWS]);

  useEffect(() => {
    return subscribe((message) => {
      switch (message.type) {
        case "stt.delta": {
          setState("thinking");

          break;
        }

        case "agent.delta": {
          setState((current) =>
            current === "speaking" ? current : "thinking",
          );

          break;
        }

        case "tts.delta": {
          setState("speaking");

          pushToPlayer(message.speech);

          break;
        }

        case "tts.done": {
          finishPlayer();

          break;
        }

        case "all.cancel": {
          stopPlayer();

          if(state === "speaking" || state === "thinking")
            setState("listening");

          break;
        }
      }
    });
  }, [subscribe, pushToPlayer, finishPlayer, stopPlayer]);

  return {
    state,
    handleIdle,
    handleAsleep,
    handleListening,
  };
}
