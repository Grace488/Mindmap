import { afterEach, describe, expect, it, vi } from "vitest";
import { LIMITS, MOCK_DELAY_MS } from "../config";
import { AiError } from "../errors";
import { generateMindMap } from "../generate";
import type { CompleteJsonRequest, LlmClient } from "../llm/client";

const validJson = JSON.stringify({
  root: {
    id: "root",
    label: "Topik",
    description: "Inti",
    children: [
      { id: "n1", label: "Cabang", description: "Detail", children: [] },
    ],
  },
});

function fakeClient(responses: string[], calls: CompleteJsonRequest[] = []): LlmClient {
  let index = 0;
  return {
    async completeJson(request) {
      calls.push(request);
      const text = responses[index] ?? "invalid";
      index += 1;
      return { text, model: `fake-${index}` };
    },
  };
}

const originalMockAi = process.env.MOCK_AI;
const originalApiKey = process.env.LLM_API_KEY;
afterEach(() => {
  if (originalMockAi === undefined) delete process.env.MOCK_AI;
  else process.env.MOCK_AI = originalMockAi;
  if (originalApiKey === undefined) delete process.env.LLM_API_KEY;
  else process.env.LLM_API_KEY = originalApiKey;
  vi.useRealTimers();
});

describe("generateMindMap", () => {
  it("menghasilkan tree dan flat nodes dari respons JSON", async () => {
    process.env.MOCK_AI = "false";
    process.env.LLM_API_KEY = "test-key";
    const calls: CompleteJsonRequest[] = [];
    const result = await generateMindMap({ text: "Catatan sumber" }, { client: fakeClient([validJson], calls) });

    expect(calls).toHaveLength(1);
    expect(calls[0].jsonSchema).toBeDefined();
    expect(calls[0].user).toContain("Catatan sumber");
    expect(result.title).toBe("Topik");
    expect(result.tree.root.id).toBe("root");
    expect(result.nodes.map((node) => node.node_id)).toEqual(["root", "n1"]);
    expect(result.meta).toMatchObject({ model: "fake-1", repaired: false, nodeCount: 2, depth: 2, mocked: false });
  });

  it("menerima JSON yang dibungkus pagar kode", async () => {
    process.env.MOCK_AI = "false";
    process.env.LLM_API_KEY = "test-key";
    const result = await generateMindMap(
      { title: "Judul", text: "Catatan", type: "plan" },
      { client: fakeClient([`\uFEFF\n\u0060\u0060\u0060json\n${validJson}\n\u0060\u0060\u0060`]) },
    );
    expect(result.title).toBe("Judul");
    expect(result.meta.repaired).toBe(false);
  });

  it("memanggil perbaikan sekali untuk keluaran rusak lalu memakai hasilnya", async () => {
    process.env.MOCK_AI = "false";
    process.env.LLM_API_KEY = "test-key";
    const calls: CompleteJsonRequest[] = [];
    const result = await generateMindMap(
      { text: "Catatan" },
      { client: fakeClient(["bukan json", validJson], calls) },
    );
    expect(calls).toHaveLength(2);
    expect(calls[1].user).toContain("Keluaran mentah");
    expect(result.meta.repaired).toBe(true);
    expect(result.meta.model).toBe("fake-2");
  });

  it("melempar AI_INVALID_OUTPUT sesudah tepat dua keluaran rusak", async () => {
    process.env.MOCK_AI = "false";
    process.env.LLM_API_KEY = "test-key";
    const calls: CompleteJsonRequest[] = [];
    await expect(generateMindMap(
      { text: "Catatan" },
      { client: fakeClient(["bad one", "bad two"], calls) },
    )).rejects.toMatchObject({ code: "AI_INVALID_OUTPUT", retryable: true });
    expect(calls).toHaveLength(LIMITS.MAX_LLM_CALLS_PER_REQUEST);
  });

  it("meneruskan AI_TIMEOUT tanpa percobaan ulang", async () => {
    process.env.MOCK_AI = "false";
    process.env.LLM_API_KEY = "test-key";
    const calls: CompleteJsonRequest[] = [];
    const timeoutClient: LlmClient = {
      async completeJson(request) {
        calls.push(request);
        throw new AiError("AI_TIMEOUT");
      },
    };
    await expect(generateMindMap({ text: "Catatan" }, { client: timeoutClient })).rejects.toMatchObject({
      code: "AI_TIMEOUT",
      retryable: true,
      userMessage: "Gagal menyusun mind map. Teks Anda masih aman.",
    });
    expect(calls).toHaveLength(1);
  });

  it.each([
    ["teks kosong", "   ", "INPUT_EMPTY"],
    ["teks terlalu panjang", "x".repeat(LIMITS.MAX_TEXT_CHARS + 1), "INPUT_TOO_LONG"],
  ])("menolak %s tanpa memanggil klien", async (_name, text, code) => {
    process.env.MOCK_AI = "false";
    process.env.LLM_API_KEY = "test-key";
    const calls: CompleteJsonRequest[] = [];
    await expect(generateMindMap({ text }, { client: fakeClient([validJson], calls) })).rejects.toMatchObject({ code });
    expect(calls).toHaveLength(0);
  });

  it("memvalidasi panjang teks sesudah sanitasi karakter kontrol dan spasi", async () => {
    process.env.MOCK_AI = "false";
    process.env.LLM_API_KEY = "test-key";
    const calls: CompleteJsonRequest[] = [];
    const text = `${"a   ".repeat(3000)}\u0000`;
    await generateMindMap({ text }, { client: fakeClient([validJson], calls) });
    expect(calls).toHaveLength(1);
    expect(calls[0].user).not.toContain("\u0000");
  });

  it("memetakan exception klien biasa ke AI_UNAVAILABLE", async () => {
    process.env.MOCK_AI = "false";
    process.env.LLM_API_KEY = "test-key";
    await expect(generateMindMap({ text: "Catatan" }, {
      client: { async completeJson() { throw new Error("network down"); } },
    })).rejects.toMatchObject({ code: "AI_UNAVAILABLE", retryable: true });
  });

  it("menunggu jeda mock dan mengembalikan fixture T7", async () => {
    process.env.MOCK_AI = "true";
    vi.useFakeTimers();
    const pending = generateMindMap({ text: "Catatan" });
    await vi.advanceTimersByTimeAsync(MOCK_DELAY_MS);
    const result = await pending;
    expect(result.meta).toMatchObject({ model: "mock", mocked: true });
    expect(result.tree.root.label).toBe("Strategi Belajar Efektif");
  });
});
