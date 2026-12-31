import {
  AudioEncoding,
  RealtimeTranscription,
} from "@mistralai/mistralai/extra/realtime";

import { WritableAsyncIterator } from "../utils";
import { KnownRealtimeEvent } from "@mistralai/mistralai/extra/realtime/connection.js";

export type MistralSTTEvent =
  | {
      type: "stt.delta" | "stt.done";
      transcript: string;
    }
  | {
      type: "stt.done";
      transcript: string;
    };

export class MistralSTT {
  private readonly client: RealtimeTranscription;
  private readonly sttStream = new WritableAsyncIterator<MistralSTTEvent>();
  private audioStream: WritableAsyncIterator<Uint8Array> | null = null;
  private transcript = "";

  constructor() {
    const apiKey = process.env.MISTRAL_API_KEY;

    if (!apiKey) {
      throw new Error("Missing MISTRAL_API_KEY");
    }

    this.client = new RealtimeTranscription({
      apiKey,
    });
  }

  async *startGenerator(): AsyncIterable<MistralSTTEvent> {
    yield* this.sttStream;
  }

  startTurn(): void {
    if (this.audioStream) {
      return;
    }

    const audioStream = new WritableAsyncIterator<Uint8Array>();

    this.audioStream = audioStream;

    this.receiveTranscript(audioStream);
  }

  stopTurn(): void {
    const audioStream = this.audioStream;

    if (!audioStream) {
      return;
    }

    this.audioStream = null;

    audioStream.end();
  }

  sendAudio(audio: ArrayBuffer | ArrayBufferLike): void {
    const audioStream = this.audioStream;

    if (!audioStream || audioStream.isClosed) {
      return;
    }

    audioStream.write(new Uint8Array(audio));
  }

  private async receiveTranscript(
    audioStream: WritableAsyncIterator<Uint8Array>,
  ): Promise<void> {
    try {
      for await (const response of this.client.transcribeStream(
        audioStream,
        "voxtral-mini-transcribe-realtime-2602",
        {
          audioFormat: {
            encoding: AudioEncoding.PcmS16le,
            sampleRate: 48000,
          },
        },
      )) {
        const event = response as KnownRealtimeEvent;

        switch (event.type) {
          case "session.created":
            console.log("[info] Mistral session connected.");
            break;

          case "transcription.text.delta":
            console.log("[info] Transcription received:", event.text);

            this.sttStream.write({
              type: "stt.delta",
              transcript: event.text,
            });
            break;

          case "transcription.done":
            console.log("[info] Transcription done:", event.text);

            this.transcript += ` ${event.text}`;

            if (this.audioStream) {
              break;
            }

            this.sttStream.write({
              type: "stt.done",
              transcript: this.transcript.trim(),
            });

            this.transcript = "";
            break;

          case "error":
            console.error("[fatal] Mistral error:", event);
            break;
        }
      }
    } catch (error) {
      console.error("[fatal] Mistral realtime connection failed:", error);
    }
  }

  stop(): void {
    this.audioStream?.end();
    this.audioStream = null;

    this.sttStream.end();
  }
}
