import type { AIEnvironment } from "../../config";
import { LIMITS } from "../../config";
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
  const url = completionUrl(baseUrl);
  const jsonMode = getJsonMode();
  let autoObjectMode = false;
  let remainingCalls = LIMITS.MAX_LLM_CALLS_PER_REQUEST;

  return {
    async completeJson(request) {
      const maxAttempts = Math.min(
        remainingCalls,
        Math.max(1, request.maxAttempts ?? LIMITS.MAX_LLM_CALLS_PER_REQUEST),
      );
      let forceObject = jsonMode === "object" || (jsonMode === "auto" && autoObjectMode);
      let attempts = 0;

      while (attempts < maxAttempts && remainingCalls > 0) {
        attempts += 1;
        remainingCalls -= 1;
        const controller = new AbortController();
        const startedAt = Date.now();
        const timeout = setTimeout(() => controller.abort(), request.timeoutMs);
        let status: number | undefined;

        try {
          const response = await fetchImplementation(url, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${environment.apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: configuredModel,
              messages: [
                {
                  role: "system",
                  content: forceObject ? schemaAsPrompt(request.system, request.jsonSchema) : request.system,
                },
                { role: "user", content: request.user },
              ],
              temperature: request.temperature ?? 0.2,
              response_format: forceObject
                ? { type: "json_object" }
                : {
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
          status = response.status;

          if (!response.ok) {
            const rawBody = await response.text().catch(() => "");
            let providerMessage: string | undefined;
            try {
              providerMessage = providerErrorMessage(JSON.parse(rawBody) as unknown);
            } catch {
              providerMessage = rawBody || undefined;
            }
            const safeMessage = sanitizeProviderMessage(
              providerMessage,
              environment.apiKey,
              request.system,
              request.user,
            );

            if (
              jsonMode === "auto" && !forceObject && attempts < maxAttempts &&
              rejectsStructuredOutput(response.status, providerMessage)
            ) {
              autoObjectMode = true;
              forceObject = true;
              console.info("ai.llm", {
                provider: "openai-compatible",
                model: configuredModel,
                durationMs: Date.now() - startedAt,
                status: String(response.status),
              });
              continue;
            }

            console.info("ai.llm", {
              provider: "openai-compatible",
              model: configuredModel,
              durationMs: Date.now() - startedAt,
              status: String(response.status),
            });
            const code = response.status === 429 ? "AI_RATE_LIMIT" : "AI_UNAVAILABLE";
            throw new AiError(code, `Provider returned HTTP ${response.status}.`, undefined, {
              status: response.status,
              providerMessage: safeMessage,
              url,
            });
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
            status: String(status),
          });
          return { text: result.text, model, attempts };
        } catch (error) {
          if (error instanceof AiError) throw error;

          const timedOut = isAbortError(error) || controller.signal.aborted;
          console.info("ai.llm", {
            provider: "openai-compatible",
            model: configuredModel,
            durationMs: Date.now() - startedAt,
            status: timedOut ? "timeout" : "network_error",
          });

          if (timedOut) throw new AiError("AI_TIMEOUT", "Request aborted or timed out.");
          throw new AiError("AI_UNAVAILABLE", "Network request failed.", undefined, { status, url });
        } finally {
          clearTimeout(timeout);
        }
      }

      throw new AiError("AI_UNAVAILABLE", "Maximum provider attempts reached.", undefined, { url });
    },
  };
}

interface ProviderErrorPayload {
  error?: { message?: unknown } | string;
  message?: unknown;
}

function completionUrl(baseUrl: string): string {
  const parsed = new URL(baseUrl);
  parsed.username = "";
  parsed.password = "";
  parsed.search = "";
  parsed.hash = "";
  parsed.pathname = parsed.pathname.replace(/\/+$/, "").replace(/(?:\/chat\/completions)+$/, "");
  return `${parsed.toString().replace(/\/$/, "")}/chat/completions`;
}

function providerErrorMessage(payload: unknown): string | undefined {
  if (typeof payload !== "object" || payload === null) return undefined;
  const value = payload as ProviderErrorPayload;
  const message = typeof value.error === "object" && value.error !== null
    ? value.error.message
    : typeof value.error === "string"
      ? value.error
      : value.message;
  return typeof message === "string" ? message : undefined;
}

function sanitizeProviderMessage(
  message: string | undefined,
  apiKey: string,
  system: string,
  user: string,
): string | undefined {
  if (!message) return undefined;
  const boundedMessage = message.slice(0, 300);
  const containsFragment = (source: string, minimumLength: number): boolean => {
    if (source.length === 0) return false;
    const fragmentLength = Math.min(source.length, minimumLength);
    for (let index = 0; index <= source.length - fragmentLength; index += 1) {
      if (boundedMessage.includes(source.slice(index, index + fragmentLength))) return true;
    }
    return false;
  };
  if (
    containsFragment(apiKey, 6) ||
    containsFragment(system, 12) ||
    containsFragment(user, 12)
  ) {
    return "[redacted provider message]";
  }
  return boundedMessage;
}

function rejectsStructuredOutput(status: number, message: string | undefined): boolean {
  return status === 400 && Boolean(
    message && /response[_ -]?format|json[_ -]?schema/i.test(message) &&
    /unsupported|not support|not supported|unknown|unrecognized|invalid|does not support/i.test(message),
  );
}

function schemaAsPrompt(system: string, schema: object): string {
  return `${system}\n\nJSON Schema yang wajib dipatuhi:\n${JSON.stringify(schema)}`;
}

function getJsonMode(): "schema" | "object" | "auto" {
  const mode = typeof process === "undefined" ? undefined : process.env.LLM_JSON_MODE;
  return mode === "schema" || mode === "object" ? mode : "auto";
}