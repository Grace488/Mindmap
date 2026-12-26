import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLLMProvider } from '@/services/llm';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('LLM provider configuration', () => {
  it('uses the OpenAI-compatible settings by default', async () => {
    vi.stubEnv('LLM_PROVIDER', '');
    vi.stubEnv('LLM_API_KEY', 'test-api-key');
    vi.stubEnv('LLM_MODEL', 'test-model');
    vi.stubEnv('LLM_BASE_URL', 'https://llm.example/v1/');

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = getLLMProvider();
    expect(provider.modelName).toBe('test-model');

    await provider.generateJSON({
      system: 'system',
      user: 'user',
      schema: {},
      timeoutMs: 1000,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://llm.example/v1/chat/completions',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer test-api-key' }),
      }),
    );
  });

  it('rejects unknown provider names', () => {
    vi.stubEnv('LLM_PROVIDER', 'unsupported');

    expect(() => getLLMProvider()).toThrowError(/tidak dikenali/);
  });
});
