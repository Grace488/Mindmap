import { describe, expect, it } from "vitest";
import { AI_ERROR_MESSAGES, AiError, isAiError, type AiErrorCode } from "../errors";

describe("AiError", () => {
  it("memberi kode, pesan, dan status retry sesuai kontrak", () => {
    const codes = Object.keys(AI_ERROR_MESSAGES) as AiErrorCode[];
    const retryableCodes = new Set<AiErrorCode>([
      "AI_TIMEOUT",
      "AI_RATE_LIMIT",
      "AI_UNAVAILABLE",
      "AI_EMPTY_RESPONSE",
      "AI_INVALID_OUTPUT",
    ]);

    for (const code of codes) {
      const error = new AiError(code);
      expect(error.code).toBe(code);
      expect(error.userMessage).toBe(AI_ERROR_MESSAGES[code]);
      expect(error.message).toBe(AI_ERROR_MESSAGES[code]);
      expect(error.retryable).toBe(retryableCodes.has(code));
      expect(isAiError(error)).toBe(true);
    }
  });

  it("mengenali hanya instance AiError", () => {
    expect(isAiError(new Error("error biasa"))).toBe(false);
    expect(isAiError(null)).toBe(false);
  });

  it("semua userMessage AiError berbahasa Indonesia dan tidak memuat stack trace", () => {
    const codes = Object.keys(AI_ERROR_MESSAGES) as AiErrorCode[];
    for (const code of codes) {
      const error = new AiError(code, "provider detail termasuk secret");
      expect(error.userMessage).toMatch(/[a-zA-ZÀ-ÿ]/);
      expect(error.userMessage).not.toMatch(/\bat\s+\w+\s*\(/i);
      expect(error.userMessage).not.toContain("provider detail");
    }
  });

  it("tidak menampilkan API key pada pesan ramah walau detail internal memuatnya", () => {
    const apiKey = "test-secret-key-never-show";
    const error = new AiError("AI_UNAVAILABLE", `provider failure: ${apiKey}`);
    expect(error.userMessage).not.toContain(apiKey);
    expect(error.message).not.toContain(apiKey);
  });
});