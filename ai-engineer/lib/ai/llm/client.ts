import { getEnv } from "../config";
import { createOpenAiCompatibleClient } from "./providers/openai-compatible";

export interface CompleteJsonRequest {
  system: string;
  user: string;
  jsonSchema: object;
  timeoutMs: number;
  temperature?: number;
}

export interface CompleteJsonResponse {
  text: string;
  model: string;
}

export interface LlmClient {
  completeJson(request: CompleteJsonRequest): Promise<CompleteJsonResponse>;
}

type ClientFactory = (environment: ReturnType<typeof getEnv>) => LlmClient;

const providerFactories: Record<string, ClientFactory> = {
  "openai-compatible": createOpenAiCompatibleClient,
};

export function createLlmClient(): LlmClient {
  const environment = getEnv();

  if (environment.mock) {
    throw new Error(
      "MOCK_AI=true belum dapat digunakan: adapter mock T7 belum tersedia.",
    );
  }

  const provider = environment.provider;
  if (!provider) {
    throw new Error("LLM_PROVIDER wajib diatur untuk memilih penyedia AI.");
  }

  const factory = providerFactories[provider];
  if (!factory) {
    throw new Error(`LLM_PROVIDER tidak didukung: ${provider}.`);
  }

  return factory(environment);
}