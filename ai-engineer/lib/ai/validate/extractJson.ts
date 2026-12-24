import { ParseFailure } from "./errors";

function stripMarkdownFence(raw: string): string {
  const trimmed = raw.trim().replace(/^\uFEFF/, "").trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const fencedContent = fenceMatch?.[1];
  return fencedContent === undefined ? trimmed : fencedContent.trim();
}

function findBalancedObject(raw: string): string | undefined {
  let start = -1;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = 0; index < raw.length; index += 1) {
    const character = raw[index];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }
      continue;
    }

    if (character === '"') {
      inString = true;
    } else if (character === "{") {
      if (depth === 0) start = index;
      depth += 1;
    } else if (character === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        return raw.slice(start, index + 1);
      }
    }
  }

  return undefined;
}

export function extractJson(raw: string): unknown {
  if (typeof raw !== "string") throw new ParseFailure("Keluaran JSON harus berupa teks.");

  const text = stripMarkdownFence(raw);
  if (!text) throw new ParseFailure("Keluaran JSON kosong.");

  try {
    return JSON.parse(text);
  } catch {
    const candidate = findBalancedObject(text);
    if (candidate) {
      try {
        return JSON.parse(candidate);
      } catch {
        // Dilanjutkan ke kegagalan umum di bawah.
      }
    }
  }

  throw new ParseFailure("Keluaran tidak mengandung JSON yang dapat diparsing.");
}
