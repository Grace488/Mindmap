import { describe, expect, it } from "vitest";
import { MindMapTreeSchema } from "../schema";
import { sampleExpansions, sampleTexts, sampleTrees } from "../fixtures";
import { getMockExpand, getMockGenerate } from "../mock/index";
import { createMockClient } from "../mock/mockClient";
import { assertTree } from "../validate/checkBusinessRules";
import { normalizeTree } from "../validate/normalize";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const expansionInput = {
  node: { id: "n1", label: "Manajemen Waktu", description: "" },
  ancestors: ["Strategi Belajar Efektif"],
  existingChildren: [],
};

describe("fixture samples", () => {
  it("menyediakan tepat sepuluh kasus evaluasi dengan file sumber yang ada", async () => {
    const casesPath = resolve(process.cwd(), "eval/cases.json");
    const cases = JSON.parse(await readFile(casesPath, "utf8")) as Array<{ file: string }>;
    expect(cases).toHaveLength(10);
    for (const item of cases) {
      await expect(readFile(resolve(process.cwd(), "eval", item.file), "utf8")).resolves.toBeTruthy();
    }
  });

  it.each(["summary", "brainstorm", "plan"] as const)(
    "fixture %s valid, memenuhi ukuran, dan tidak berubah saat normalisasi",
    (type) => {
      const fixture = sampleTrees[type];
      expect(MindMapTreeSchema.safeParse(fixture).success).toBe(true);
      const normalized = normalizeTree(fixture);
      expect(normalized.repaired).toBe(false);
      expect(normalized.tree).toEqual(fixture);
      assertTree(fixture);

      let count = 0;
      let maxDepth = 0;
      const visit = (node: typeof fixture.root, depth: number): void => {
        count += 1;
        maxDepth = Math.max(maxDepth, depth);
        node.children.forEach((child) => visit(child, depth + 1));
      };
      visit(fixture.root, 1);
      expect(count).toBeGreaterThanOrEqual(15);
      expect(count).toBeLessThanOrEqual(30);
      expect(maxDepth).toBeGreaterThanOrEqual(3);
      expect(maxDepth).toBeLessThanOrEqual(4);
    },
  );

  it("memberi teks contoh berbahasa umum dengan panjang yang disyaratkan", () => {
    for (const text of Object.values(sampleTexts)) {
      expect(text.length).toBeGreaterThanOrEqual(300);
      expect(text.length).toBeLessThanOrEqual(1500);
    }
  });

  it("menyediakan empat contoh expansion, termasuk alternatif regenerate", () => {
    expect(sampleExpansions.manajemenWaktu.suggestions.length).toBeGreaterThanOrEqual(3);
    expect(sampleExpansions.manajemenWaktu.suggestions.length).toBeLessThanOrEqual(6);
    const standardLabels = sampleExpansions.manajemenWaktu.suggestions.map((item) => item.label);
    const regenerateLabels = sampleExpansions.manajemenWaktuRegenerate.suggestions.map((item) => item.label);
    expect(regenerateLabels).not.toEqual(standardLabels);
    expect(sampleExpansions.pemasaran.suggestions).toHaveLength(4);
    expect(sampleExpansions.ujiCoba.suggestions).toHaveLength(4);
  });
});

describe("mock generator", () => {
  it("memilih fixture berdasarkan tipe dan memberi hasil deterministik", () => {
    const input = { text: "Contoh catatan", type: "brainstorm" as const };
    const first = getMockGenerate(input);
    const second = getMockGenerate(input);
    expect(first).toEqual(second);
    expect(first.tree.root.label).toBe("Ide Kedai Kopi Kecil");
    expect(first.meta).toMatchObject({ model: "mock", mocked: true, repaired: false });
    expect(first.nodes).toHaveLength(first.meta.nodeCount);
  });

  it("menggunakan fixture summary sebagai tipe default dan judul pengguna bila ada", () => {
    const result = getMockGenerate({ text: "Contoh", title: "Judul khusus" });
    expect(result.title).toBe("Judul khusus");
    expect(result.tree.root.label).toBe("Strategi Belajar Efektif");
  });

  it("menghasilkan expansion fixture untuk node terkait", () => {
    const result = getMockExpand(expansionInput);
    expect(result.suggestions).toHaveLength(4);
    expect(result.meta).toMatchObject({ model: "mock", mocked: true });
  });

  it("mengembalikan saran berbeda saat regenerate", () => {
    const first = getMockExpand(expansionInput);
    const regenerate = getMockExpand({
      ...expansionInput,
      avoidLabels: first.suggestions.map((suggestion) => suggestion.label),
    });
    expect(regenerate.suggestions.map((item) => item.label)).not.toEqual(
      first.suggestions.map((item) => item.label),
    );
  });

  it("menolak expansion node tanpa fixture", () => {
    expect(() => getMockExpand({
      ...expansionInput,
      node: { ...expansionInput.node, label: "Node tidak dikenal" },
    })).toThrow(/Fixture expansion tidak tersedia/);
  });
});

describe("mock LLM client", () => {
  it.each([
    ["ok", "{", false],
    ["fenced", "```json", false],
    ["broken", "{ fixture rusak", false],
    ["empty", "", false],
  ] as const)("mode %s mengembalikan keluaran yang sesuai", async (behavior, expected, _throws) => {
    const response = await createMockClient({ behavior }).completeJson({
      system: "Panduan tipe summary",
      user: "",
      jsonSchema: {},
      timeoutMs: 100,
    });
    expect(response.text).toContain(expected);
    expect(response.model).toBe("mock");
  });

  it("mendukung fixture tipe plan", async () => {
    const response = await createMockClient({ behavior: "ok", type: "plan" }).completeJson({
      system: "",
      user: "",
      jsonSchema: {},
      timeoutMs: 100,
    });
    expect(response.text).toContain("Rencana Peluncuran Produk");
  });

  it("memetakan timeout dan rate limit ke AiError yang tepat", async () => {
    const request = { system: "", user: "", jsonSchema: {}, timeoutMs: 100 };
    await expect(createMockClient({ behavior: "timeout" }).completeJson(request)).rejects.toMatchObject({ code: "AI_TIMEOUT" });
    await expect(createMockClient({ behavior: "rate-limit" }).completeJson(request)).rejects.toMatchObject({ code: "AI_RATE_LIMIT" });
  });
});
