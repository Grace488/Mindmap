import { AppError } from '@/lib/errors';
import type { LLMGenerateJSONArgs, LLMProvider } from './provider';

interface AnthropicResponsePayload {
  content?: Array<{
    type?: string;
    text?: string;
  }>;
}

/**
 * Implementasi LLMProvider menggunakan Anthropic Messages API.
 */
export class AnthropicProvider implements LLMProvider {
  public readonly modelName: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(options?: { apiKey?: string; model?: string; baseUrl?: string }) {
    const apiKey = options?.apiKey ?? process.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
      throw new AppError(
        'LLM_UNAVAILABLE',
        'Konfigurasi API key Anthropic belum tersedia di server.',
      );
    }

    this.apiKey = apiKey;
    this.modelName =
      options?.model ?? process.env.ANTHROPIC_MODEL?.trim() ?? 'claude-3-5-haiku-latest';
    this.baseUrl = options?.baseUrl ?? 'https://api.anthropic.com/v1';
  }

  public async generateJSON(args: LLMGenerateJSONArgs): Promise<string> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: this.modelName,
          max_tokens: 4096,
          temperature: 0.3,
          system: args.system,
          messages: [{ role: 'user', content: args.user }],
        }),
        signal: AbortSignal.timeout(args.timeoutMs),
      });
    } catch (err) {
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw new AppError(
          'LLM_TIMEOUT',
          'Layanan AI melebihi batas waktu pemrosesan. Silakan coba lagi.',
          { cause: err },
        );
      }
      throw new AppError(
        'LLM_UNAVAILABLE',
        'Gagal terhubung ke layanan AI. Silakan coba lagi beberapa saat lagi.',
        { cause: err },
      );
    }

    if (!response.ok) {
      if (response.status === 408 || response.status === 504) {
        throw new AppError(
          'LLM_TIMEOUT',
          'Layanan AI melebihi batas waktu pemrosesan. Silakan coba lagi.',
        );
      }
      throw new AppError(
        'LLM_UNAVAILABLE',
        'Layanan AI sedang mengalami gangguan. Silakan coba lagi nanti.',
        { details: { providerStatus: response.status } },
      );
    }

    const payload = (await response.json()) as AnthropicResponsePayload;
    const textBlock = payload.content?.find((block) => block.type === 'text' && block.text);
    const content = textBlock?.text;

    if (!content || content.trim().length === 0) {
      throw new AppError(
        'LLM_INVALID_OUTPUT',
        'Layanan AI mengembalikan respons kosong. Silakan coba lagi.',
      );
    }

    return content;
  }
}
