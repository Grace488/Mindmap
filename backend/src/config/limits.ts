import { z } from 'zod';

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const positiveIntFromEnv = (defaultValue: number) =>
  z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(defaultValue));

const nonNegativeIntFromEnv = (defaultValue: number) =>
  z.preprocess(emptyToUndefined, z.coerce.number().int().nonnegative().default(defaultValue));

const booleanFromEnv = (defaultValue: boolean) =>
  z.preprocess((value) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === '') return undefined;
      if (normalized === 'true' || normalized === '1') return true;
      if (normalized === 'false' || normalized === '0') return false;
    }
    return value;
  }, z.boolean().default(defaultValue));

const originUrlSchema = z
  .string()
  .min(1)
  .refine((val) => {
    try {
      const url = new URL(val);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Origin harus berupa URL http/https yang valid');

const originsFromEnv = (defaultOrigins: string[]) =>
  z.preprocess((value) => {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '') return undefined;
      return trimmed
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0);
    }
    return value;
  }, z.array(originUrlSchema).default(defaultOrigins));

const LimitsSchema = z.object({
  // Batas input & graph (BR-01, BR-09, NFR-17)
  maxTitleLength: positiveIntFromEnv(100),
  maxTextLength: positiveIntFromEnv(8000),
  maxNodeLabelLength: positiveIntFromEnv(120),
  maxNodeDescLength: positiveIntFromEnv(500),
  maxNodesPerGeneration: positiveIntFromEnv(50),
  maxTreeDepth: positiveIntFromEnv(4),
  expandMinChildren: positiveIntFromEnv(3),
  expandMaxChildren: positiveIntFromEnv(6),

  // Batas layanan LLM
  llmTimeoutMs: positiveIntFromEnv(30000),
  llmMaxRepairAttempts: nonNegativeIntFromEnv(1),
  llmFallbackEnabled: booleanFromEnv(false),

  // Batas keamanan & rate limiting
  maxRequestBodyBytes: positiveIntFromEnv(1048576), // 1 MB
  rateLimitAiPerMinute: positiveIntFromEnv(10),
  rateLimitAiDaily: positiveIntFromEnv(100),
  rateLimitGeneralPerMinute: positiveIntFromEnv(60),
  allowedOrigins: originsFromEnv(['http://localhost:3000']),
});

export type AppLimits = z.infer<typeof LimitsSchema>;

/**
 * Mem-parsing dan memvalidasi seluruh batas aplikasi dari environment variables.
 */
export function parseLimits(env: Record<string, string | undefined> = process.env): AppLimits {
  const result = LimitsSchema.safeParse({
    maxTitleLength: env.MAX_TITLE_LENGTH,
    maxTextLength: env.MAX_TEXT_LENGTH,
    maxNodeLabelLength: env.MAX_NODE_LABEL_LENGTH,
    maxNodeDescLength: env.MAX_NODE_DESC_LENGTH,
    maxNodesPerGeneration: env.MAX_NODES_PER_GENERATION,
    maxTreeDepth: env.MAX_TREE_DEPTH,
    expandMinChildren: env.EXPAND_MIN_CHILDREN,
    expandMaxChildren: env.EXPAND_MAX_CHILDREN,
    llmTimeoutMs: env.LLM_TIMEOUT_MS,
    llmMaxRepairAttempts: env.LLM_MAX_REPAIR_ATTEMPTS,
    llmFallbackEnabled: env.LLM_FALLBACK_ENABLED,
    maxRequestBodyBytes: env.MAX_REQUEST_BODY_BYTES,
    rateLimitAiPerMinute: env.RATE_LIMIT_AI_PER_MINUTE,
    rateLimitAiDaily: env.RATE_LIMIT_AI_DAILY,
    rateLimitGeneralPerMinute: env.RATE_LIMIT_GENERAL_PER_MINUTE,
    allowedOrigins: env.ALLOWED_ORIGINS,
  });

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Konfigurasi batas ENV tidak valid: ${details}`);
  }

  if (result.data.expandMinChildren > result.data.expandMaxChildren) {
    throw new Error(
      'Konfigurasi batas ENV tidak valid: EXPAND_MIN_CHILDREN tidak boleh melebihi EXPAND_MAX_CHILDREN',
    );
  }

  return Object.freeze(result.data);
}

export const limits: AppLimits = parseLimits(process.env);
