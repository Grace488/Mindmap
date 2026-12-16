import { describe, expect, it } from "vitest";
import {
  ExpandInputSchema,
  ExpandOutputSchema,
  GenerateInputSchema,
  MindMapTreeSchema,
  TreeNodeSchema,
  buildExpandJsonSchema,
  buildLlmJsonSchema,
} from "../schema";
import { LIMITS } from "../config";

const validTree = {
  root: {
    id: "root",
    label: "Topik",
    description: "",
    children: [
      { id: "n1", label: "Cabang", description: "Catatan", children: [] },
    ],
  },
};

describe("mind map schemas", () => {
  it("menerima pohon valid dan node rekursif", () => {
    expect(MindMapTreeSchema.safeParse(validTree).success).toBe(true);
    expect(TreeNodeSchema.safeParse(validTree.root).success).toBe(true);
  });

  it("menolak label kosong dan label yang melewati batas", () => {
    expect(
      TreeNodeSchema.safeParse({ ...validTree.root, label: "" }).success,
    ).toBe(false);
    expect(
      TreeNodeSchema.safeParse({
        ...validTree.root,
        label: "x".repeat(LIMITS.MAX_LABEL_CHARS + 1),
      }).success,
    ).toBe(false);
  });

  it("menolak deskripsi yang melewati batas dan children non-array", () => {
    expect(
      TreeNodeSchema.safeParse({
        ...validTree.root,
        description: "x".repeat(LIMITS.MAX_DESC_CHARS + 1),
      }).success,
    ).toBe(false);
    expect(
      TreeNodeSchema.safeParse({ ...validTree.root, children: "bukan array" }).success,
    ).toBe(false);
  });

  it("menolak pohon yang terlalu dalam, terlalu besar, atau memiliki ID ganda", () => {
    const tooDeep = {
      id: "root",
      label: "Topik",
      description: "",
      children: [
        {
          id: "n1",
          label: "1",
          description: "",
          children: [
            {
              id: "n2",
              label: "2",
              description: "",
              children: [
                {
                  id: "n3",
                  label: "3",
                  description: "",
                  children: [
                    { id: "n4", label: "4", description: "", children: [] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };

    expect(MindMapTreeSchema.safeParse({ root: tooDeep }).success).toBe(false);
    expect(
      MindMapTreeSchema.safeParse({
        root: {
          ...validTree.root,
          children: Array.from({ length: LIMITS.MAX_NODES }, (_, index) => ({
            id: `n${index}`,
            label: `Cabang ${index}`,
            description: "",
            children: [],
          })),
        },
      }).success,
    ).toBe(false);
    expect(
      MindMapTreeSchema.safeParse({
        root: {
          ...validTree.root,
          children: [
            { id: "root", label: "Duplikat", description: "", children: [] },
          ],
        },
      }).success,
    ).toBe(false);
  });

  it("memvalidasi batas input generate dan expansion", () => {
    expect(GenerateInputSchema.safeParse({ text: "Catatan" }).success).toBe(true);
    expect(GenerateInputSchema.safeParse({ text: "   " }).success).toBe(false);

    const expandInput = {
      node: { id: "n1", label: "Cabang", description: "" },
      ancestors: ["Topik"],
      existingChildren: [],
      instruction: "x".repeat(LIMITS.MAX_INSTRUCTION_CHARS + 1),
    };
    expect(ExpandInputSchema.safeParse(expandInput).success).toBe(false);
  });

  it("membatasi jumlah saran expansion", () => {
    const suggestion = {
      id: "s1",
      label: "Saran",
      description: "",
      children: [],
    };
    expect(
      ExpandOutputSchema.safeParse({
        suggestions: Array.from({ length: LIMITS.EXPAND_MIN }, (_, index) => ({
          ...suggestion,
          id: `s${index + 1}`,
        })),
      }).success,
    ).toBe(true);
    expect(ExpandOutputSchema.safeParse({ suggestions: [] }).success).toBe(false);
  });

  it("membangun JSON Schema LLM tanpa rekursi dengan tepat empat tingkat", () => {
    const schema = buildLlmJsonSchema(4);
    let nodeSchema = (schema.properties as Record<string, unknown>).root as Record<
      string,
      unknown
    >;
    let levels = 1;

    while (true) {
      const properties = nodeSchema.properties as Record<string, unknown>;
      const children = properties.children as Record<string, unknown>;
      if (children.maxItems === 0) break;
      nodeSchema = children.items as Record<string, unknown>;
      levels += 1;
    }

    expect(levels).toBe(4);
    expect((buildLlmJsonSchema(1).properties as Record<string, unknown>).root).toBeDefined();
    expect(() => buildLlmJsonSchema(0)).toThrow(RangeError);
  });

  it("membangun JSON Schema expansion dengan jumlah saran 3 sampai 6", () => {
    const schema = buildExpandJsonSchema();
    const properties = schema.properties as Record<string, unknown>;
    const suggestions = properties.suggestions as Record<string, unknown>;
    expect(suggestions.minItems).toBe(LIMITS.EXPAND_MIN);
    expect(suggestions.maxItems).toBe(LIMITS.EXPAND_MAX);
  });
});