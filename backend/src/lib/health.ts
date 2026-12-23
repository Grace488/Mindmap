export function getHealthConfiguration(env: Record<string, string | undefined> = process.env) {
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const supabaseAnonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
  const aiProvider = env.LLM_PROVIDER?.trim().toLowerCase() || 'openai';
  const aiKey =
    aiProvider === 'anthropic'
      ? env.ANTHROPIC_API_KEY?.trim()
      : aiProvider === 'openai'
        ? env.OPENAI_API_KEY?.trim()
        : undefined;

  return {
    supabase:
      supabaseUrl.length > 0 &&
      supabaseAnonKey.length > 0 &&
      !supabaseUrl.includes('your-project-id') &&
      !supabaseAnonKey.includes('your-supabase-anon-key'),
    aiProvider,
    ai: Boolean(aiKey),
  };
}
