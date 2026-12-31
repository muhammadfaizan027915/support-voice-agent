import { Mistral } from "@mistralai/mistralai";
import { MistralAgentEvent } from "./agent";
import { SpeechStreamAudioDelta } from "@mistralai/mistralai/models/components";

export type MistralTTSEvent =
  | {
      type: "tts.delta";
      speech: string;
    }
  | {
      type: "tts.done";
      message: string;
    };

const COMPLETE_SENTENCES =
  /^[\s\S]{15,}(?<!\b(?:Dr|[ap]|[ap]\.m)|\d)[.!?](?=\s|$)/i;

export class MistralTTS {
  private readonly client: Mistral;

  private abortController: AbortController | null = null;
  private unspokenText = "";

  constructor() {
    const apiKey = process.env.MISTRAL_API_KEY;

    if (!apiKey) {
      throw new Error("Missing MISTRAL_API_KEY");
    }

    this.client = new Mistral({
      apiKey,
    });
  }

  async *startGenerator(agentStream: AsyncIterable<MistralAgentEvent>) {
    for await (const agent of agentStream) {
      if (agent.type === "agent.delta") {
        this.unspokenText += agent.message;
      }

      const text =
        agent.type === "agent.done"
          ? this.unspokenText
          : this.unspokenText.match(COMPLETE_SENTENCES)?.[0];

      if (!text?.trim()) {
        continue;
      }

      this.unspokenText = this.unspokenText.slice(text.length);

      yield* this.receiveSpeech(text.trim());
    }
  }

  private async *receiveSpeech(
    message: string,
  ): AsyncIterable<MistralTTSEvent> {
    const controller = new AbortController();
    this.abortController = controller;

    try {
      const response = await this.client.audio.speech.complete(
        {
          // The voice reads "9:00 AM" as "nine thousand AM".
          input: message.replaceAll(":00", ""),
          model: "voxtral-mini-tts-2603",
          voiceId: "gb_jane_neutral",
          responseFormat: "pcm",
          stream: true,
        },
        {
          signal: controller.signal,
        },
      );

      for await (const event of response) {
        if (controller.signal.aborted) {
          return;
        }

        if (event.event === "speech.audio.delta") {
          console.log("[info] Speech Received.");

          yield {
            type: "tts.delta",
            speech: (event.data as SpeechStreamAudioDelta).audioData,
          };

          continue;
        }

        if (event.event === "speech.audio.done") {
          console.log("[info] Completed audio generation.");

          yield {
            type: "tts.done",
            message: "Speech generated completed.",
          };
        }
      }
    } catch (error) {
      if (controller.signal.aborted) {
        console.log("[info] TTS cancelled.");

        return;
      }

      console.error("[fatal] TTS failed:", error);
    } finally {
      if (this.abortController === controller) {
        this.abortController = null;
      }
    }
  }

  stop(): void {
    this.unspokenText = "";
    this.abortController?.abort();
    this.abortController = null;
  }
}
