import { AppError } from '@/lib/errors';
import { AnthropicProvider } from './anthropic';
import { OpenAIProvider } from './openai';
import type { LLMProvider } from './provider';

/**
 * Mengembalikan instance LLMProvider aktif berdasarkan ENV `LLM_PROVIDER` (default: openai).
 */
export function getLLMProvider(): LLMProvider {
  const providerName = (process.env.LLM_PROVIDER ?? 'openai').trim().toLowerCase();

  switch (providerName) {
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
