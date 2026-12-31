import { WebSocketServer } from "ws";
import { rawDataToArrayBuffer, tapGenerator } from "./lib/utils";
import { MistralSTT } from "./lib/mistral/stt";
import { MistralAgent } from "./lib/mistral/agent";
import { MistralTTS } from "./lib/mistral/tts";

const port = 8000;

const wss = new WebSocketServer({ port });

wss.on("connection", (ws) => {
  console.log("Socket connected with browser.");

  let isUserSpeaking = false;

  const stt = new MistralSTT();
  const agent = new MistralAgent({ model: "mistralai:ministral-14b-latest" });
  const tts = new MistralTTS();

  (async () => {
    const sttGenerator = tapGenerator(stt.startGenerator(), (event) => {
      ws.send(JSON.stringify(event));
    });

    const agentGenerator = tapGenerator(
      agent.startGenerator(sttGenerator),
      (event) => {
        ws.send(JSON.stringify(event));
      },
    );

    const ttsGenerator = tapGenerator(
      tts.startGenerator(agentGenerator),
      (event) => {
        ws.send(JSON.stringify(event));
      },
    );

    for await (const _ of ttsGenerator) {
      // already sends TTS events to the client.
    }
  })();

  ws.on("message", (message, isBinary) => {
    if (isBinary) {
      const buffer = rawDataToArrayBuffer(message);
      stt.sendAudio(buffer);

      return;
    }

    try {
      const event = JSON.parse(message.toString());

      switch (event.type) {
        case "session.idle":
          isUserSpeaking = false;

          agent.stop();
          tts.stop();

          break;

        case "speech.start":
          ws.send(JSON.stringify({ type: "all.cancel" }));
          
          if (isUserSpeaking) {
            console.log("[debug] Duplicate speech.start ignored.");
            return;
          }

          console.log("[info] User started speaking.");
          isUserSpeaking = true;

          stt.startTurn();
          agent.stop();
          tts.stop();

          break;

        case "speech.stop":
          if (!isUserSpeaking) {
            console.log("[debug] Duplicate speech.stop ignored.");
            return;
          }

          console.log("[info] User stopped speaking.");
          isUserSpeaking = false;

          stt.stopTurn();

          break;
      }
    } catch (error) {
      console.error(
        "Invalid WebSocket text message:",
        message.toString(),
        error,
      );
    }
  });

  ws.on("close", () => {
    console.log("Browser WebSocket closed");

    stt.stop();
    agent.stop();
    tts.stop();
  });
});
