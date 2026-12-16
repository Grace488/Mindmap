import { z } from "zod";
import { LIMITS } from "./config";
import type { TreeNode } from "./types";

export const TreeNodeSchema: z.ZodType<TreeNode> = z.lazy(() =>
  z
    .object({
      id: z.string().min(1),
      label: z
        .string()
        .min(1, "Label wajib diisi.")
        .max(LIMITS.MAX_LABEL_CHARS, "Label melebihi batas karakter."),
      description: z.string().max(LIMITS.MAX_DESC_CHARS, "Deskripsi melebihi batas karakter."),
      children: z.array(TreeNodeSchema),
    })
    .strict(),
);

export const MindMapTreeSchema = z
  .object({ root: TreeNodeSchema })
  .strict()
  .superRefine(({ root }, context) => {
    const ids = new Set<string>();
    let nodeCount = 0;

    const inspect = (node: TreeNode, depth: number, path: (string | number)[]): void => {
      nodeCount += 1;

      if (ids.has(node.id)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "ID node harus unik di seluruh pohon.",
          path: [...path, "id"],
        });
      }
      ids.add(node.id);

      if (depth > LIMITS.MAX_DEPTH) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Kedalaman pohon melebihi ${LIMITS.MAX_DEPTH} tingkat.`,
          path,
        });
      }

      node.children.forEach((child, index) =>
        inspect(child, depth + 1, [...path, "children", index]),
      );
    };

    inspect(root, 1, ["root"]);

    if (nodeCount > LIMITS.MAX_NODES) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Jumlah node melebihi ${LIMITS.MAX_NODES}.`,
        path: ["root"],
      });
    }
  });

export const ExpandOutputSchema = z
  .object({
    suggestions: z
      .array(TreeNodeSchema)
      .min(LIMITS.EXPAND_MIN)
      .max(LIMITS.EXPAND_MAX),
  })
  .strict();

export const GenerateInputSchema = z
  .object({
    title: z.string().max(LIMITS.MAX_TITLE_CHARS).optional(),
    text: z
      .string()
      .min(1, "Teks wajib diisi.")
      .max(LIMITS.MAX_TEXT_CHARS, "Teks melebihi batas karakter.")
      .refine((value) => value.trim().length > 0, "Teks wajib diisi."),
    type: z.enum(["summary", "brainstorm", "plan"]).optional(),
  })
  .strict();

export const ExpandInputSchema = z
  .object({
    node: z
      .object({
        id: z.string().min(1),
        label: z.string().min(1).max(LIMITS.MAX_LABEL_CHARS),
        description: z.string().max(LIMITS.MAX_DESC_CHARS),
      })
      .strict(),
    ancestors: z.array(z.string()),
    existingChildren: z.array(z.string()),
    instruction: z.string().max(LIMITS.MAX_INSTRUCTION_CHARS).optional(),
    avoidLabels: z.array(z.string()).optional(),
    mapTitle: z.string().max(LIMITS.MAX_TITLE_CHARS).optional(),
  })
  .strict();

type JsonSchema = Record<string, unknown>;

function treeNodeJsonSchema(depth: number, maxDepth: number): JsonSchema {
  const children: JsonSchema =
    depth >= maxDepth
      ? { type: "array", items: {}, maxItems: 0 }
      : {
          type: "array",
          items: treeNodeJsonSchema(depth + 1, maxDepth),
        };

  return {
    type: "object",
    additionalProperties: false,
    properties: {
      id: { type: "string", minLength: 1 },
      label: {
        type: "string",
        minLength: 1,
        maxLength: LIMITS.MAX_LABEL_CHARS,
      },
      description: {
        type: "string",
        maxLength: LIMITS.MAX_DESC_CHARS,
      },
      children,
    },
    required: ["id", "label", "description", "children"],
  };
}

export function buildLlmJsonSchema(maxDepth: number): JsonSchema {
  if (
    !Number.isSafeInteger(maxDepth) ||
    maxDepth < 1 ||
    maxDepth > LIMITS.MAX_DEPTH
  ) {
    throw new RangeError(`maxDepth harus berada di antara 1 dan ${LIMITS.MAX_DEPTH}.`);
  }

  return {
    type: "object",
    additionalProperties: false,
    properties: { root: treeNodeJsonSchema(1, maxDepth) },
    required: ["root"],
  };
}

export function buildExpandJsonSchema(): JsonSchema {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      suggestions: {
        type: "array",
        minItems: LIMITS.EXPAND_MIN,
        maxItems: LIMITS.EXPAND_MAX,
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            id: { type: "string", minLength: 1 },
            label: {
              type: "string",
              minLength: 1,
              maxLength: LIMITS.MAX_LABEL_CHARS,
            },
            description: {
              type: "string",
              maxLength: LIMITS.MAX_DESC_CHARS,
            },
            children: { type: "array", items: {}, maxItems: 0 },
          },
          required: ["id", "label", "description", "children"],
        },
      },
    },
    required: ["suggestions"],
  };
}