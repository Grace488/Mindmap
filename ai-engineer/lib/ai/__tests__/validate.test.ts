import { describe, expect, it } from "vitest";
import { LIMITS } from "../config";
import { assertTree } from "../validate/checkBusinessRules";
import { NormalizeFailure, ParseFailure } from "../validate/errors";
import { extractJson } from "../validate/extractJson";
import { normalizeSuggestions } from "../validate/normalizeExpand";
import { normalizeTree } from "../validate/normalize";

const node = (id: string, label: string, children: unknown[] = []): Record<string, unknown> => ({
  id,
  label,
  description: "",
  children,
});

describe("extractJson", () => {
  it("mem-parsing JSON murni", () => {
    expect(extractJson('{"root":{}}')).toEqual({ root: {} });
  });

  it("mem-parsing JSON berpagar ```json", () => {
    expect(extractJson('```json\n{"root":{}}\n```')).toEqual({ root: {} });
  });

  it("mem-parsing pagar kode tanpa label", () => {
    expect(extractJson('```\n{"root":{}}\n```')).toEqual({ root: {} });
  });

  it("mengambil JSON setelah teks pengantar", () => {
    expect(extractJson('Hasil berikut:\n{"root":{"label":"A"}}')).toEqual({ root: { label: "A" } });
  });

  it("mengambil JSON sebelum teks penutup", () => {
    expect(extractJson('{"root":{"label":"A"}}\nSelesai')).toEqual({ root: { label: "A" } });
  });

  it("mengabaikan BOM dan whitespace", () => {
    expect(extractJson('\uFEFF  {"root":{"label":"A"}}  ')).toEqual({ root: { label: "A" } });
  });

  it("menjaga kurung seimbang di dalam JSON", () => {
    expect(extractJson('teks {"root":{"label":"A {x}"}} penutup')).toEqual({ root: { label: "A {x}" } });
  });

  it("menganggap JSON dengan teks penutup sebagai objek terluar", () => {
    expect(extractJson('Pengantar {"a":1,"b":{"c":2}} penutup')).toEqual({ a: 1, b: { c: 2 } });
  });

  it("menolak string kosong", () => {
    expect(() => extractJson("   ")).toThrow(ParseFailure);
  });

  it("menolak teks tanpa JSON", () => {
    expect(() => extractJson("tidak ada data")).toThrow(ParseFailure);
  });

  it("menolak JSON tidak seimbang", () => {
    expect(() => extractJson('{"root":{"label":"A"}')).toThrow(ParseFailure);
  });

  it("mengembalikan array JSON sebagai unknown", () => {
    expect(extractJson("[]")).toEqual([]);
  });
});

describe("normalizeTree", () => {
  it("menerima objek wrapper dan memastikan root adalah root", () => {
    const result = normalizeTree({ root: node("wrong", " Topik ") });
    expect(result.tree.root.id).toBe("root");
    expect(result.tree.root.label).toBe("Topik");
  });

  it("menerima node langsung", () => {
    const result = normalizeTree(node("root", "Topik"));
    expect(result.tree.root.label).toBe("Topik");
  });

  it("mengisi field description dan children yang hilang", () => {
    const result = normalizeTree({ id: "root", label: "Topik" });
    expect(result.tree.root.description).toBe("");
    expect(result.tree.root.children).toEqual([]);
    expect(result.repaired).toBe(true);
  });

  it("mengubah children non-array menjadi array kosong", () => {
    const result = normalizeTree({ id: "root", label: "Topik", children: "bukan array" });
    expect(result.tree.root.children).toEqual([]);
  });

  it("tidak menandai trim sebagai repaired", () => {
    const result = normalizeTree({ root: { id: "root", label: "  Topik  ", description: "  Catatan  " } });
    expect(result.tree.root.label).toBe("Topik");
    expect(result.tree.root.description).toBe("  Catatan  ");
  });

  it("membuang node berlabel kosong beserta turunannya", () => {
    const result = normalizeTree({
      root: node("root", "Topik", [node("n1", "   ", [node("n2", "Anak")])]),
    });
    expect(result.tree.root.children).toEqual([]);
    expect(result.repaired).toBe(true);
  });

  it("memotong label panjang dan deskripsi panjang", () => {
    const result = normalizeTree({
      root: {
        id: "root",
        label: "x".repeat(LIMITS.MAX_LABEL_CHARS + 20),
        description: "y".repeat(LIMITS.MAX_DESC_CHARS + 20),
        children: [],
      },
    });
    expect(result.tree.root.label.length).toBe(LIMITS.MAX_LABEL_CHARS);
    expect(result.tree.root.label.endsWith("…")).toBe(true);
    expect(result.tree.root.description.length).toBe(LIMITS.MAX_DESC_CHARS);
  });

  it("mengganti ID kosong dengan ID berurutan", () => {
    const result = normalizeTree({ root: node("root", "Topik", [node("", "A"), node("", "B")]) });
    expect(result.tree.root.children.map((child) => child.id)).toEqual(["n1", "n2"]);
  });

  it("mengganti ID duplikat tanpa bentrok", () => {
    const result = normalizeTree({ root: node("root", "Topik", [node("n1", "A"), node("n1", "B"), node("n2", "C")]) });
    expect(result.tree.root.children.map((child) => child.id)).toEqual(["n1", "n3", "n2"]);
  });

  it("menggabungkan saudara duplikat tanpa membedakan huruf besar-kecil", () => {
    const result = normalizeTree({
      root: node("root", "Topik", [
        node("n1", "Cabang", [node("n2", "A")]),
        node("n3", " cabang ", [node("n4", "B")]),
      ]),
    });
    expect(result.tree.root.children).toHaveLength(1);
    expect(result.tree.root.children[0].children).toHaveLength(2);
  });

  it("memotong kedalaman 6 menjadi empat tingkat", () => {
    let six: Record<string, unknown> = node("n5", "L6");
    for (let index = 4; index >= 1; index -= 1) {
      six = node(`n${index}`, `L${index + 1}`, [six]);
    }
    const result = normalizeTree({ root: node("root", "Topik", [six]) });
    expect(result.warnings.length).toBeGreaterThan(0);
    assertTree(result.tree);
  });

  it("memangkas 80 node sampai maksimum 50", () => {
    const children = Array.from({ length: 79 }, (_, index) => node(`n${index}`, `Node ${index}`));
    const result = normalizeTree({ root: node("root", "Topik", children) });
    expect(result.repaired).toBe(true);
    assertTree(result.tree);
  });

  it("menolak root ganda", () => {
    expect(() => normalizeTree({ root: node("root", "A"), label: "B", id: "n1" })).toThrow(NormalizeFailure);
  });

  it("menolak array", () => {
    expect(() => normalizeTree([])).toThrow(NormalizeFailure);
  });

  it("menolak array kosong", () => {
    expect(() => normalizeTree({ root: [] })).toThrow(NormalizeFailure);
  });

  it("menolak string kosong", () => {
    expect(() => normalizeTree("")).toThrow(NormalizeFailure);
  });

  it("menolak root tanpa objek", () => {
    expect(() => normalizeTree({ root: null })).toThrow(NormalizeFailure);
  });

  it("menolak objek tanpa root dan label", () => {
    expect(() => normalizeTree({ foo: "bar" })).toThrow(NormalizeFailure);
  });

  it("menolak root berlabel kosong", () => {
    expect(() => normalizeTree({ root: node("root", "   ") })).toThrow(NormalizeFailure);
  });

  it("memiliki hasil random yang selalu lolos assertTree", () => {
    let seed = 123456789;
    const random = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    for (let run = 0; run < 200; run += 1) {
      const build = (depth: number, id: string): Record<string, unknown> => {
        const children: Record<string, unknown>[] = [];
        if (depth < 6 && random() > 0.35) {
          const childCount = Math.floor(random() * 4);
          for (let index = 0; index < childCount; index += 1) {
            children.push(build(depth + 1, `${id}-${index}-${depth}`));
          }
        }
        return {
          id: random() > 0.8 ? "" : id,
          label: `Node ${run}-${depth}-${random().toFixed(2)}`,
          description: "",
          children,
        };
      };

      const result = normalizeTree({ root: build(1, "random-root") });
      expect(() => assertTree(result.tree)).not.toThrow();
    }
  });
});

describe("assertTree", () => {
  it("menolak pohon yang tidak berupa MindMapTree", () => {
    expect(() => assertTree(null as never)).toThrow(NormalizeFailure);
  });

  it("menolak wrapper dengan root tambahan", () => {
    const valid = normalizeTree({ root: node("root", "Topik") }).tree;
    expect(() => assertTree({ ...valid, extraRoot: node("n1", "Lain") } as never)).toThrow(NormalizeFailure);
  });
});

describe("normalizeSuggestions", () => {
  it("menghasilkan empat saran dengan children kosong", () => {
    const result = normalizeSuggestions({ suggestions: [
      node("x1", "A"), node("x2", "B"), node("x3", "C"), node("x4", "D"),
    ] }, []);
    expect(result).toHaveLength(4);
    expect(result.every((item) => item.children.length === 0)).toBe(true);
  });

  it("membuang duplikat anak yang sudah ada", () => {
    const result = normalizeSuggestions({ suggestions: [
      node("s1", "A"), node("s2", "b"), node("s3", "C"), node("s4", "D"),
    ] }, ["a"]);
    expect(result.map((item) => item.label)).toEqual(["b", "C", "D"]);
  });

  it("membuang duplikat avoidLabels", () => {
    expect(() => normalizeSuggestions({ suggestions: [
      node("s1", "A"), node("s2", "B"), node("s3", "C"),
    ] }, [], ["a", "b"])).toThrow(NormalizeFailure);
  });

  it("membuang duplikat internal", () => {
    const result = normalizeSuggestions({ suggestions: [
      node("s1", "A"), node("s2", "A"), node("s3", "B"), node("s4", "C"),
    ] }, []);
    expect(result.map((item) => item.label)).toEqual(["A", "B", "C"]);
  });

  it("membatasi jumlah saran ke maksimum", () => {
    const result = normalizeSuggestions({ suggestions: Array.from({ length: 10 }, (_, index) => node(`s${index}`, `Saran ${index}`)) }, []);
    expect(result.length).toBe(LIMITS.EXPAND_MAX);
  });

  it("menolak jika semua saran duplikat", () => {
    expect(() => normalizeSuggestions({ suggestions: [
      node("s1", "A"), node("s2", "A"), node("s3", "A"),
    ] }, ["A"])).toThrow(NormalizeFailure);
  });

  it("menolak input yang tidak menghasilkan tiga saran", () => {
    expect(() => normalizeSuggestions([], [])).toThrow(NormalizeFailure);
  });

  it("memberi ID s1, s2, dan seterusnya", () => {
    const result = normalizeSuggestions([
      node("x", "A"), node("x", "B"), node("x", "C"),
    ], []);
    expect(result.map((item) => item.id)).toEqual(["s1", "s2", "s3"]);
  });
});
