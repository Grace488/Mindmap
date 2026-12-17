#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { MindMapType, TreeNode } from "../lib/ai/types";

const VALID_TYPES = new Set<MindMapType>(["summary", "brainstorm", "plan"]);

interface CliOptions {
  filePath: string;
  type: MindMapType;
  mock: boolean;
}

function parseArgs(args: string[]): CliOptions {
  let filePath: string | undefined;
  let type: MindMapType = "summary";
  let mock = false;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--mock") {
      mock = true;
    } else if (argument === "--type") {
      const value = args[index + 1];
      if (!value || !VALID_TYPES.has(value as MindMapType)) {
        throw new Error("Opsi --type harus diikuti summary, brainstorm, atau plan.");
      }
      type = value as MindMapType;
      index += 1;
    } else if (argument.startsWith("--")) {
      throw new Error(`Opsi tidak dikenal: ${argument}`);
    } else if (!filePath) {
      filePath = argument;
    } else {
      throw new Error("Hanya satu file teks yang dapat diproses.");
    }
  }

  if (!filePath) {
    throw new Error("Penggunaan: npx tsx scripts/ai-try.ts <file> [--type summary|brainstorm|plan] [--mock]");
  }

  return { filePath, type, mock };
}

function printOutline(node: TreeNode, depth: number): void {
  const indent = "  ".repeat(depth);
  console.log(`${indent}- ${node.label}`);
  if (node.description) console.log(`${indent}  ${node.description}`);
  for (const child of node.children) printOutline(child, depth + 1);
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const text = await readFile(resolve(options.filePath), "utf8");

  if (options.mock) process.env.MOCK_AI = "true";

  // Impor setelah parsing opsi supaya --mock aktif sebelum konfigurasi AI dibaca.
  const { generateMindMap } = await import("../lib/ai/generate");
  const result = await generateMindMap({ text, type: options.type });

  console.log(`Judul: ${result.title}`);
  printOutline(result.tree.root, 0);
  console.log("\nMeta:");
  console.log(JSON.stringify(result.meta, null, 2));
}

main().catch((error: unknown) => {
  const message =
    typeof error === "object" && error !== null && "internalDetail" in error &&
    error.internalDetail === "belum tersedia"
      ? "Mode mock belum tersedia (stub T7 belum diimplementasikan)."
      : error instanceof Error
        ? error.message
        : "Terjadi kesalahan saat membuat mind map.";

  console.error(`Gagal: ${message}`);
  process.exitCode = 1;
});
