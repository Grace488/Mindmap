import { z } from "zod";

export const LIMITS = {
  MAX_TEXT_CHARS: 8000,
  MAX_TITLE_CHARS: 100,
  MAX_LABEL_CHARS: 120,
  IDEAL_LABEL_MIN_WORDS: 1,
  IDEAL_LABEL_MAX_WORDS: 6,
  MAX_DESC_CHARS: 500,
  MAX_NODES: 50,
  MAX_DEPTH: 4,
  MAX_INSTRUCTION_CHARS: 200,
  EXPAND_MIN: 3,
  EXPAND_MAX: 6,
  MAX_LLM_CALLS_PER_REQUEST: 2,
} as const;

export const MOCK_DELAY_MS = 800;

export interface AIEnvironment {
  provider: string | undefined;
  apiKey: string;
  model: string | undefined;
  baseUrl: string | undefined;
  timeoutMs: number;
  mock: boolean;
}

const environmentSchema = z.object({
  LLM_PROVIDER: z.string().trim().optional(),
  LLM_API_KEY: z.string().default("").transform((value) => value.trim()),
  LLM_MODEL: z.string().trim().optional(),
  LLM_BASE_URL: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined))
    .pipe(z.string().url().optional()),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  MOCK_AI: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
});

type RuntimeEnvironment = Record<string, string | undefined>;

function readServerEnvironment(): RuntimeEnvironment {
  const runtime = globalThis as typeof globalThis & {
    process?: { env?: RuntimeEnvironment };
    window?: unknown;
  };

  if (typeof runtime.window !== "undefined") {
    throw new Error("Konfigurasi AI hanya boleh dibaca di server.");
  }

  return runtime.process?.env ?? {};
}

export function getEnv(options: { requireApiKey?: boolean } = {}): AIEnvironment {
  const parsed = environmentSchema.safeParse(readServerEnvironment());

  if (!parsed.success) {
    const invalidKeys = parsed.error.issues
      .map((issue) => String(issue.path[0] ?? "konfigurasi"))
      .filter((key, index, keys) => keys.indexOf(key) === index);
    throw new Error(`Konfigurasi AI tidak valid: ${invalidKeys.join(", ")}.`);
  }

  const value = parsed.data;
  if (!value.MOCK_AI && options.requireApiKey !== false && value.LLM_API_KEY.length === 0) {
    throw new Error("LLM_API_KEY wajib diatur saat MOCK_AI=false.");
  }

  return {
    provider: value.LLM_PROVIDER || undefined,
    apiKey: value.LLM_API_KEY,
    model: value.LLM_MODEL || undefined,
    baseUrl: value.LLM_BASE_URL,
    timeoutMs: value.LLM_TIMEOUT_MS,
    mock: value.MOCK_AI,
  };
}