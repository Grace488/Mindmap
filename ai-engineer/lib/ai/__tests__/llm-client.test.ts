import { afterEach, describe, expect, it, vi } from "vitest";
import { AiError } from "../errors";
import { createLlmClient } from "../llm/client";
import { createOpenAiCompatibleClient } from "../llm/providers/openai-compatible";

const environment = {
  provider: "openai-compatible",
  apiKey: "test-secret-token",
  model: "test-model",
  baseUrl: "https://llm.example/v1/",
  timeoutMs: 30000,
  mock: false,
};

function createClient(fetchImplementation: typeof fetch) {
  return createOpenAiCompatibleClient(environment, { fetchImplementation });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("OpenAI-compatible LLM client", () => {
  it("mengirim structured output dan mengembalikan teks/model", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          model: "actual-model",
          choices: [{ message: { content: '{"root":{}}' } }],
        }),
        { status: 200 },
      ),
    );
    const client = createClient(fetchMock);

    await expect(
      client.completeJson({
        system: "system prompt",
        user: "user prompt",
        jsonSchema: { type: "object" },
        timeoutMs: 5000,
      }),
    ).resolves.toEqual({ text: '{"root":{}}', model: "actual-model" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as {
      model: string;
      temperature: number;
      response_format: { json_schema: { schema: object } };
    };
    expect(url).toBe("https://llm.example/v1/chat/completions");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer test-secret-token");
    expect(body.model).toBe("test-model");
    expect(body.temperature).toBe(0.2);
    expect(body.response_format.json_schema.schema).toEqual({ type: "object" });
  });

  it("meneruskan temperature eksplisit dan menggunakan model konfigurasi bila respons tidak menyertakannya", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({ choices: [{ message: { content: "{}" } }] }),
        { status: 200 },
      ),
    );
    const client = createClient(fetchMock);

    await expect(
      client.completeJson({
        system: "s",
        user: "u",
        jsonSchema: {},
        timeoutMs: 5000,
        temperature: 0.7,
      }),
    ).resolves.toEqual({ text: "{}", model: "test-model" });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body)).temperature).toBe(0.7);
  });

  it("memetakan timeout AbortController ke AI_TIMEOUT", async () => {
    const fetchMock: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("request aborted", "AbortError"));
        });
      });
    const client = createClient(fetchMock);

    await expect(
      client.completeJson({
        system: "s",
        user: "u",
        jsonSchema: {},
        timeoutMs: 5,
      }),
    ).rejects.toMatchObject({ code: "AI_TIMEOUT", userMessage: expect.any(String) });
  });

  it("memetakan HTTP 429 dan 500 tanpa detail provider ke pesan pengguna", async () => {
    for (const [status, code] of [
      [429, "AI_RATE_LIMIT"],
      [500, "AI_UNAVAILABLE"],
      [400, "AI_UNAVAILABLE"],
    ] as const) {
      const client = createClient(
        vi.fn<typeof fetch>().mockResolvedValue(
          new Response("sensitive provider response", { status }),
        ),
      );

      try {
        await client.completeJson({
          system: "s",
          user: "u",
          jsonSchema: {},
          timeoutMs: 5000,
        });
        throw new Error("Request seharusnya gagal.");
      } catch (error) {
        expect(error).toBeInstanceOf(AiError);
        expect(error).toMatchObject({ code, userMessage: expect.any(String) });
        expect((error as Error).message).not.toContain("sensitive provider response");
      }
    }
  });

  it("memetakan completion kosong ke AI_EMPTY_RESPONSE", async () => {
    const client = createClient(
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({ choices: [{ message: { content: "  " } }] }),
          { status: 200 },
        ),
      ),
    );

    await expect(
      client.completeJson({ system: "s", user: "u", jsonSchema: {}, timeoutMs: 5000 }),
    ).rejects.toMatchObject({ code: "AI_EMPTY_RESPONSE" });
  });

  it("memetakan kegagalan jaringan ke AI_UNAVAILABLE tanpa membocorkan kredensial", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const client = createClient(
      vi.fn<typeof fetch>().mockRejectedValue(new Error("socket disconnected")),
    );

    try {
      await client.completeJson({
        system: "private system prompt",
        user: "private user text",
        jsonSchema: {},
        timeoutMs: 5000,
      });
      throw new Error("Request seharusnya gagal.");
    } catch (error) {
      expect(error).toMatchObject({ code: "AI_UNAVAILABLE" });
      expect((error as Error).message).not.toContain(environment.apiKey);
      expect((error as Error).message).not.toContain("private user text");
    }

    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain(environment.apiKey);
    expect(logged).not.toContain("private system prompt");
    expect(logged).not.toContain("private user text");
    expect(logged).toContain("openai-compatible");
    expect(logged).toContain("test-model");
  });

  it("factory memilih adapter configurasi dan menolak mode mock sampai T7 tersedia", () => {
    const keys = ["LLM_PROVIDER", "LLM_API_KEY", "LLM_MODEL", "LLM_BASE_URL", "MOCK_AI"];
    const previous = new Map(keys.map((key) => [key, process.env[key]]));

    try {
      process.env.LLM_PROVIDER = "openai-compatible";
      process.env.LLM_API_KEY = environment.apiKey;
      process.env.LLM_MODEL = environment.model;
      process.env.LLM_BASE_URL = environment.baseUrl;
      process.env.MOCK_AI = "false";
      expect(createLlmClient()).toBeDefined();

      process.env.MOCK_AI = "true";
      expect(() => createLlmClient()).toThrow(/adapter mock T7 belum tersedia/);
    } finally {
      for (const key of keys) {
        const value = previous.get(key);
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});