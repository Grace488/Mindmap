export interface LLMGenerateJSONArgs {
  system: string;
  user: string;
  schema: object;
  timeoutMs: number;
}

/**
 * Abstraksi penyedia LLM agar implementasi (OpenAI, Anthropic, atau mock test) dapat ditukar lewat ENV.
 */
export interface LLMProvider {
  readonly modelName: string;
  generateJSON(args: LLMGenerateJSONArgs): Promise<string>;
}
