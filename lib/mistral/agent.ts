import { MemorySaver } from "@langchain/langgraph";
import { AIMessageChunk, createAgent, CreateAgentParams } from "langchain";

import { MistralSTTEvent } from "./stt";
import { VOICE_AGENT_SYSTEM_PROMPT } from "../prompts";
import { tools } from "../tools";

export type MistralAgentEvent =
  | {
      type: "agent.delta";
      message: string;
    }
  | {
      type: "agent.done";
      message: string;
    };

const TOOL_WAIT_MESSAGE = "Please wait a moment while I process your request. ";

const checkpointer = new MemorySaver();

export class MistralAgent {
  private abortController: AbortController | null = null;

  constructor(readonly options: CreateAgentParams) {}

  async *startGenerator(
    sttStream: AsyncIterable<MistralSTTEvent>,
  ): AsyncIterable<MistralAgentEvent> {
    for await (const stt of sttStream) {
      if (stt.type !== "stt.done" || !stt.transcript.trim()) {
        continue;
      }

      yield* this.call(stt.transcript);
    }
  }

  private async *call(transcript: string): AsyncIterable<MistralAgentEvent> {
    const controller = new AbortController();

    this.abortController = controller;

    try {
      let message = "";

      const agent = createAgent({ checkpointer, tools, ...this.options });

      const response = await agent.stream(
        {
          messages: [
            {
              role: "system",
              content: VOICE_AGENT_SYSTEM_PROMPT,
            },
            {
              role: "user",
              content: transcript,
            },
          ],
        },
        {
          streamMode: "messages",
          signal: controller.signal,
          configurable: {
            thread_id: "1",
          },
        },
      );

      for await (const [chunk] of response) {
        if (controller.signal.aborted) {
          return;
        }

        const isCallingTool =
          AIMessageChunk.isInstance(chunk) && !!chunk.tool_call_chunks?.length;

        const text =
          isCallingTool && !message
            ? TOOL_WAIT_MESSAGE
            : chunk.content.toString();

        if (chunk.type !== "ai" || !text) {
          continue;
        }

        message += text;

        console.log("[info] Agent Message Received:", text);

        yield {
          type: "agent.delta",
          message: text,
        };
      }

      if (controller.signal.aborted) {
        return;
      }

      if (!message.trim()) {
        return;
      }

      yield {
        type: "agent.done",
        message,
      };
    } catch (error) {
      if (controller.signal.aborted) {
        console.log("[info] Agent generation cancelled.");
        return;
      }

      console.error("[fatal] Agent failed:", error);
    } finally {
      if (this.abortController === controller) {
        this.abortController = null;
      }
    }
  }

  stop(): void {
    this.abortController?.abort();
    this.abortController = null;
  }
}
