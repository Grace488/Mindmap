#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { MindMapType, TreeNode } from "../lib/ai/types";

const VALID_TYPES = new Set<MindMapType>(["summary", "brainstorm", "plan"]);

interface CliOptions {
  filePath: string;
  type: MindMapType;
  mock: boolean;
  verbose: boolean;
}

let verbose = false;

async function loadLocalEnv(): Promise<void> {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  for (const path of [resolve(repoRoot, ".env"), resolve(repoRoot, "lib/ai/.env")]) {
    let contents: string;
    try {
      contents = await readFile(path, "utf8");
    } catch {
      continue;
    }

    for (const line of contents.split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match || process.env[match[1]] !== undefined) continue;
      let value = match[2].trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      } else {
        value = value.replace(/\s+#.*$/, "");
      }
      process.env[match[1]] = value;
    }
  }
}

async function readTextFile(path: string): Promise<string> {
  const bytes = await readFile(path);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  }
  return new TextDecoder("utf-8").decode(bytes);
}

function parseArgs(args: string[]): CliOptions {
  let filePath: string | undefined;
  let type: MindMapType = "summary";
  let mock = false;
  let verboseOption = false;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--mock") {
      mock = true;
    } else if (argument === "--verbose") {
      verboseOption = true;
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
    throw new Error("Penggunaan: npx tsx scripts/ai-try.ts <file> [--type summary|brainstorm|plan] [--mock] [--verbose]");
  }

  return { filePath, type, mock, verbose: verboseOption };
}

function printOutline(node: TreeNode, depth: number): void {
  const indent = "  ".repeat(depth);
  console.log(`${indent}- ${node.label}`);
  if (node.description) console.log(`${indent}  ${node.description}`);
  for (const child of node.children) printOutline(child, depth + 1);
}

async function main(): Promise<void> {
  await loadLocalEnv();
  const options = parseArgs(process.argv.slice(2));
  verbose = options.verbose;
  const text = await readTextFile(resolve(options.filePath));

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
  if (verbose && typeof error === "object" && error !== null) {
    const details = error as { code?: unknown; debug?: unknown };
    if (typeof details.code === "string") console.error(`Kode: ${details.code}`);
    if (details.debug !== undefined) {
      console.error(`Debug: ${JSON.stringify(details.debug, null, 2)}`);
    }
  }
  process.exitCode = 1;
});
