import type { AIEnvironment } from "../../config";
import { AiError } from "../../errors";
import type { LlmClient } from "../client";

interface OpenAiCompatibleClientOptions {
  fetchImplementation?: typeof fetch;
}

interface ChatCompletionPayload {
  model?: unknown;
  choices?: Array<{
    message?: { content?: unknown };
  }>;
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

function readContent(payload: unknown): { text: string; model: string | undefined } {
  if (typeof payload !== "object" || payload === null) {
    throw new AiError("AI_UNAVAILABLE", "Malformed chat completion response.");
  }

  const completion = payload as ChatCompletionPayload;
  const model = typeof completion.model === "string" ? completion.model : undefined;
  const content = completion.choices?.[0]?.message?.content;

  if (typeof content !== "string") {
    if (content === null || content === undefined || content === "") {
      return { text: "", model };
    }
    throw new AiError("AI_UNAVAILABLE", "Unexpected chat completion content format.");
  }

  return { text: content, model };
}

export function createOpenAiCompatibleClient(
  environment: AIEnvironment,
  options: OpenAiCompatibleClientOptions = {},
): LlmClient {
  const baseUrl = environment.baseUrl?.replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("LLM_BASE_URL wajib diatur untuk adapter openai-compatible.");
  }

  if (!environment.model) {
    throw new Error("LLM_MODEL wajib diatur untuk adapter openai-compatible.");
  }

  const configuredModel = environment.model;
  const fetchImplementation = options.fetchImplementation ?? fetch;

  return {
    async completeJson(request) {
      const controller = new AbortController();
      const startedAt = Date.now();
      const timeout = setTimeout(() => controller.abort(), request.timeoutMs);
      let status = "network_error";

      try {
        const response = await fetchImplementation(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${environment.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: configuredModel,
            messages: [
              { role: "system", content: request.system },
              { role: "user", content: request.user },
            ],
            temperature: request.temperature ?? 0.2,
            response_format: {
              type: "json_schema",
              json_schema: {
                name: "mindmap_response",
                strict: true,
                schema: request.jsonSchema,
              },
            },
          }),
          signal: controller.signal,
        });
        status = String(response.status);

        if (!response.ok) {
          console.info("ai.llm", {
            provider: "openai-compatible",
            model: configuredModel,
            durationMs: Date.now() - startedAt,
            status,
          });

          if (response.status === 429) {
            throw new AiError("AI_RATE_LIMIT", `Provider returned HTTP ${response.status}.`);
          }
          throw new AiError("AI_UNAVAILABLE", `Provider returned HTTP ${response.status}.`);
        }

        const result = readContent(await response.json());
        if (result.text.trim().length === 0) {
          console.info("ai.llm", {
            provider: "openai-compatible",
            model: result.model ?? configuredModel,
            durationMs: Date.now() - startedAt,
            status: "empty_response",
          });
          throw new AiError("AI_EMPTY_RESPONSE", "Provider returned an empty completion.");
        }

        const model = result.model ?? configuredModel;
        console.info("ai.llm", {
          provider: "openai-compatible",
          model,
          durationMs: Date.now() - startedAt,
          status,
        });
        return { text: result.text, model };
      } catch (error) {
        if (error instanceof AiError) throw error;

        status = isAbortError(error) || controller.signal.aborted ? "timeout" : status;
        console.info("ai.llm", {
          provider: "openai-compatible",
          model: configuredModel,
          durationMs: Date.now() - startedAt,
          status,
        });

        if (isAbortError(error) || controller.signal.aborted) {
          throw new AiError("AI_TIMEOUT", "Request aborted or timed out.");
        }
        throw new AiError("AI_UNAVAILABLE", "Network request failed.");
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}