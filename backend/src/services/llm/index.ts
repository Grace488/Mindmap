import { AppError } from '@/lib/errors';
import { AnthropicProvider } from './anthropic';
import { OpenAIProvider } from './openai';
import type { LLMProvider } from './provider';

/**
 * Mengembalikan instance LLMProvider aktif berdasarkan ENV `LLM_PROVIDER`.
 */
export function getLLMProvider(): LLMProvider {
  const providerName = process.env.LLM_PROVIDER?.trim().toLowerCase() || 'openai-compatible';

  switch (providerName) {
    case 'openai-compatible':
      return new OpenAIProvider({
        apiKey: process.env.LLM_API_KEY?.trim(),
        model: process.env.LLM_MODEL?.trim() || undefined,
        baseUrl: process.env.LLM_BASE_URL?.trim() || undefined,
      });
    case 'openai':
      return new OpenAIProvider();
    case 'anthropic':
      return new AnthropicProvider();
    default:
      throw new AppError(
        'LLM_UNAVAILABLE',
        `Penyedia AI "${providerName}" tidak dikenali oleh konfigurasi server.`,
      );
  }
}
