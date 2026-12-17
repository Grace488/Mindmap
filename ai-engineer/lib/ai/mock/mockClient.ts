import { AI_ERROR_MESSAGES, AiError } from "../errors";
import { sampleTrees } from "../fixtures";
import type { MindMapType } from "../types";
import type { LlmClient } from "../llm/client";

export type MockClientBehavior = "ok" | "fenced" | "broken" | "timeout" | "empty" | "rate-limit";

export interface MockClientOptions {
  behavior?: MockClientBehavior;
  type?: MindMapType;
}

function inferType(systemPrompt: string): MindMapType {
  if (systemPrompt.includes("Panduan tipe brainstorm")) return "brainstorm";
  if (systemPrompt.includes("Panduan tipe plan")) return "plan";
  return "summary";
}

export function createMockClient(options: MockClientOptions = {}): LlmClient {
  const behavior = options.behavior ?? "ok";
  return {
    async completeJson(request) {
      if (behavior === "timeout") throw new AiError("AI_TIMEOUT", AI_ERROR_MESSAGES.AI_TIMEOUT);
      if (behavior === "rate-limit") throw new AiError("AI_RATE_LIMIT", AI_ERROR_MESSAGES.AI_RATE_LIMIT);
      if (behavior === "empty") return { text: "", model: "mock" };
      if (behavior === "broken") return { text: "{ fixture rusak", model: "mock" };

      const type = options.type ?? inferType(request.system);
      const json = JSON.stringify(sampleTrees[type]);
      return {
        text: behavior === "fenced" ? `\u0060\u0060\u0060json\n${json}\n\u0060\u0060\u0060` : json,
        model: "mock",
      };
    },
  };
}
