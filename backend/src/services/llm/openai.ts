import { AppError } from '@/lib/errors';
import type { LLMGenerateJSONArgs, LLMProvider } from './provider';

interface OpenAIResponsePayload {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
    code?: string;
  };
}

/**
 * Implementasi LLMProvider menggunakan OpenAI Chat Completions API dengan JSON mode.
 */
export class OpenAIProvider implements LLMProvider {
  public readonly modelName: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(options?: { apiKey?: string; model?: string; baseUrl?: string }) {
    const apiKey = options?.apiKey ?? process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      throw new AppError('LLM_UNAVAILABLE', 'Konfigurasi API key OpenAI belum tersedia di server.');
    }

    this.apiKey = apiKey;
    this.modelName = options?.model ?? process.env.OPENAI_MODEL?.trim() ?? 'gpt-4o-mini';
    this.baseUrl = (options?.baseUrl ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
  }

  public async generateJSON(args: LLMGenerateJSONArgs): Promise<string> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.modelName,
          temperature: 0.3,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: args.system },
            { role: 'user', content: args.user },
          ],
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
      if (response.status === 429) {
        throw new AppError(
          'LLM_UNAVAILABLE',
          'Kuota layanan AI sedang penuh. Silakan coba lagi beberapa saat lagi.',
        );
      }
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

    const payload = (await response.json()) as OpenAIResponsePayload;
    const content = payload.choices?.[0]?.message?.content;
    if (!content || content.trim().length === 0) {
      throw new AppError(
        'LLM_INVALID_OUTPUT',
        'Layanan AI mengembalikan respons kosong. Silakan coba lagi.',
      );
    }

    return content;
  }
}
