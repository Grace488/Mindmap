import { LIMITS } from "../config";
import type { TreeNode } from "../types";
import { NormalizeFailure } from "./errors";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeSuggestions(
  input: unknown,
  existingChildren: string[],
  avoidLabels?: string[],
): TreeNode[] {
  let rawSuggestions: unknown[];
  if (Array.isArray(input)) {
    rawSuggestions = input;
  } else if (isRecord(input) && Array.isArray(input.suggestions)) {
    rawSuggestions = input.suggestions;
  } else {
    rawSuggestions = [];
  }

  const blocked = new Set<string>();
  for (const label of [...existingChildren, ...(avoidLabels ?? [])]) {
    blocked.add(label.trim().toLocaleLowerCase("id-ID"));
  }

  const suggestions: TreeNode[] = [];
  const seen = new Set<string>();

  for (const item of rawSuggestions) {
    if (!isRecord(item)) continue;

    const label = typeof item.label === "string" ? item.label.trim() : "";
    if (!label) continue;

    const key = label.toLocaleLowerCase("id-ID");
    if (blocked.has(key) || seen.has(key)) continue;

    seen.add(key);
    const rawDescription = typeof item.description === "string" ? item.description.trim() : "";
    const description = rawDescription.slice(0, LIMITS.MAX_DESC_CHARS);

    suggestions.push({
      id: `s${suggestions.length + 1}`,
      label: label.length > LIMITS.MAX_LABEL_CHARS
        ? `${label.slice(0, LIMITS.MAX_LABEL_CHARS - 1)}…`
        : label,
      description,
      children: [],
    });

    if (suggestions.length >= LIMITS.EXPAND_MAX) break;
  }

  if (suggestions.length < LIMITS.EXPAND_MIN) {
    throw new NormalizeFailure(
      `Expansion harus menghasilkan minimal ${LIMITS.EXPAND_MIN} saran unik.`,
    );
  }

  return suggestions;
}
