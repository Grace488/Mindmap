import 'server-only';
import { z } from 'zod';

const positiveInteger = (defaultValue: number) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.coerce.number().int().positive().default(defaultValue),
  );

const allowedOrigins = z.preprocess(
  (value) =>
    typeof value === 'string'
      ? value.split(',').map((origin) => origin.trim()).filter(Boolean)
      : value,
  z.array(z.string().url()).default([]),
).transform((origins) => origins.map((origin) => new URL(origin).origin));

const serverEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
    ALLOW_GUEST_AI: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
    RATE_HASH_SALT: z.string().optional(),
    RATE_AI_USER_PER_MIN: positiveInteger(10),
    RATE_AI_USER_PER_DAY: positiveInteger(100),
    RATE_AI_GUEST_PER_MIN: positiveInteger(3),
    RATE_AI_GUEST_PER_DAY: positiveInteger(10),
    RATE_AI_MAX_INFLIGHT: positiveInteger(2),
    RATE_PROJECT_WRITE_PER_MIN: positiveInteger(30),
    ALLOWED_ORIGINS: allowedOrigins,
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV === 'production' && !env.RATE_HASH_SALT) {
      context.addIssue({
        code: 'custom',
        path: ['RATE_HASH_SALT'],
        message: 'RATE_HASH_SALT wajib di production.',
      });
    }
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | undefined;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const parsed = serverEnvSchema.safeParse(source);
  if (!parsed.success) {
    const invalidNames = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))]
      .filter(Boolean)
      .join(', ');
    throw new Error(`Konfigurasi environment tidak valid: ${invalidNames}`);
  }
  return parsed.data;
}

export function getServerEnv(): ServerEnv {
  cachedEnv ??= parseServerEnv(process.env);
  return cachedEnv;
}
