import 'server-only';

export function getHealthConfiguration(env: Record<string, string | undefined> = process.env) {
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const supabaseAnonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
  const mocked = env.MOCK_AI?.trim().toLowerCase() === 'true';
  const aiProvider = mocked
    ? 'mock'
    : env.LLM_PROVIDER?.trim().toLowerCase() || 'openai-compatible';
  let aiKey = '';
  if (!mocked) {
    switch (aiProvider) {
      case 'openai':
        aiKey = env.OPENAI_API_KEY?.trim() ?? '';
        break;
      case 'anthropic':
        aiKey = env.ANTHROPIC_API_KEY?.trim() ?? '';
        break;
      case 'openai-compatible':
        aiKey = env.LLM_API_KEY?.trim() ?? '';
        break;
    }
  }

  return {
    supabase:
      supabaseUrl.length > 0 &&
      supabaseAnonKey.length > 0 &&
      !supabaseUrl.includes('your-project-id') &&
      !supabaseAnonKey.includes('your-supabase-anon-key'),
    aiProvider,
    ai: mocked || aiKey.length > 0,
    mocked,
  };
}
