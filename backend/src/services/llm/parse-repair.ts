import { ZodError } from 'zod';
import { AppError } from '@/lib/errors';
import { LlmTreeOutputSchema, type LlmTreeOutput } from '@/schemas/llm-output';
import { buildRepairPrompt } from './prompts';
import type { LLMProvider } from './provider';

/**
 * Membersihkan pembungkus markdown (```json ... ```) atau teks pengantar/penutup di sekitar objek JSON.
 */
export function stripMarkdownFences(raw: string): string {
  let cleaned = raw.trim();

  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  } else {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }

  return cleaned;
}

/**
 * Mem-parsing JSON mentah dan memvalidasinya terhadap LlmTreeOutputSchema (Zod).
 */
export function parseAndValidateLlmOutput(raw: string): LlmTreeOutput {
  const jsonCandidate = stripMarkdownFences(raw);
  let parsedJson: unknown;

  try {
    parsedJson = JSON.parse(jsonCandidate);
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'JSON syntax error';
    throw new Error(`Format JSON tidak dapat di-parse: ${reason}`);
  }

  try {
    return LlmTreeOutputSchema.parse(parsedJson);
  } catch (err) {
    if (err instanceof ZodError) {
      const summary = err.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
        .join('; ');
      throw new Error(`Skema JSON tidak sesuai: ${summary}`);
    }
    throw err;
  }
}

export interface ParseWithRepairResult {
  output: LlmTreeOutput;
  repaired: boolean;
}

/**
 * Mem-parsing output LLM; bila gagal melakukan maksimal `maxRepairAttempts` (default 1) kali perbaikan.
 */
export async function parseLlmOutputWithRepair(args: {
  initialRaw: string;
  provider: LLMProvider;
  systemPrompt: string;
  schema: object;
  timeoutMs: number;
  maxRepairAttempts: number;
}): Promise<ParseWithRepairResult> {
  try {
    return {
      output: parseAndValidateLlmOutput(args.initialRaw),
      repaired: false,
    };
  } catch (initialError) {
    if (args.maxRepairAttempts <= 0) {
      throw new AppError(
        'LLM_INVALID_OUTPUT',
        'Layanan AI menghasilkan format yang tidak valid. Silakan coba lagi.',
        { cause: initialError },
      );
    }

    let lastRaw = args.initialRaw;
    let lastErrorMessage =
      initialError instanceof Error ? initialError.message : 'Output tidak valid';

    for (let attempt = 0; attempt < args.maxRepairAttempts; attempt += 1) {
      const repairUserPrompt = buildRepairPrompt({
        previousRawOutput: lastRaw,
        validationError: lastErrorMessage,
      });

      const repairedRaw = await args.provider.generateJSON({
        system: args.systemPrompt,
        user: repairUserPrompt,
        schema: args.schema,
        timeoutMs: args.timeoutMs,
      });

      try {
        return {
          output: parseAndValidateLlmOutput(repairedRaw),
          repaired: true,
        };
      } catch (repairErr) {
        lastRaw = repairedRaw;
        lastErrorMessage =
          repairErr instanceof Error ? repairErr.message : 'Output hasil perbaikan tidak valid';
      }
    }

    throw new AppError(
      'LLM_INVALID_OUTPUT',
      'Layanan AI menghasilkan format yang tidak valid setelah perbaikan otomatis. Silakan coba lagi.',
      { details: { validationError: lastErrorMessage } },
    );
  }
}
