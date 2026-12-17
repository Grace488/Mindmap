import { afterEach, describe, expect, it } from "vitest";
import { getEnv } from "../config";

const envKeys = [
  "LLM_PROVIDER",
  "LLM_API_KEY",
  "LLM_MODEL",
  "LLM_BASE_URL",
  "LLM_TIMEOUT_MS",
  "MOCK_AI",
] as const;

const originalEnv = new Map(envKeys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of envKeys) {
    const originalValue = originalEnv.get(key);
    if (originalValue === undefined) delete process.env[key];
    else process.env[key] = originalValue;
  }
});

describe("getEnv", () => {
  it("memakai default timeout dan mock nonaktif", () => {
    delete process.env.LLM_PROVIDER;
    delete process.env.LLM_API_KEY;
    delete process.env.LLM_MODEL;
    delete process.env.LLM_TIMEOUT_MS;
    process.env.MOCK_AI = "true";

    expect(getEnv()).toEqual({
      provider: undefined,
      apiKey: "",
      model: undefined,
      baseUrl: undefined,
      timeoutMs: 30_000,
      mock: true,
    });
  });

  it("menolak kunci kosong tanpa membocorkan nilainya", () => {
    process.env.MOCK_AI = "false";
    process.env.LLM_API_KEY = "";

    expect(() => getEnv()).toThrow("LLM_API_KEY wajib diatur saat MOCK_AI=false.");
  });

  it("mengizinkan API key kosong jika klien disediakan oleh pemanggil", () => {
    process.env.MOCK_AI = "false";
    process.env.LLM_API_KEY = "";

    expect(getEnv({ requireApiKey: false }).apiKey).toBe("");
  });

  it("memvalidasi timeout dan mengonversi variabel environment", () => {
    process.env.MOCK_AI = "false";
    process.env.LLM_API_KEY = "  test-secret  ";
    process.env.LLM_PROVIDER = "generic";
    process.env.LLM_MODEL = "model-a";
    process.env.LLM_TIMEOUT_MS = "4500";

    expect(getEnv()).toEqual({
      provider: "generic",
      apiKey: "test-secret",
      model: "model-a",
      baseUrl: undefined,
      timeoutMs: 4500,
      mock: false,
    });

    process.env.LLM_TIMEOUT_MS = "invalid";
    expect(() => getEnv()).toThrow(/LLM_TIMEOUT_MS/);
  });
});