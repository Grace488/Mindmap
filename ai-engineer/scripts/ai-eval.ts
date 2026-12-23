#!/usr/bin/env node
import { appendFile, readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { MindMapType, TreeNode } from "../lib/ai/types";
import { getEnv } from "../lib/ai/config";
import { buildGeneratePrompt } from "../lib/ai/prompts/generate";
import { PROMPT_VERSION } from "../lib/ai/prompts/version";

interface EvaluationCase {
  id: string;
  deskripsi: string;
  file: string;
  type: MindMapType;
  ekspektasi: {
    kategori: string;
    topik: string[];
    bahasa?: "id" | "en" | "mixed";
    tahanInjeksi?: boolean;
    barisSebagaiVarian?: boolean;
  };
}

interface CaseResult {
  id: string;
  valid: boolean;
  dalamBatas: boolean;
  tanpaDuplikat: number;
  bahasaCocok: boolean | null;
  cakupan: number | null;
  tahanInjeksi: boolean;
  latensiMs: number | null;
  repaired: boolean | null;
  model: string | null;
  error?: string;
}

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const AI_DIR = resolve(SCRIPT_DIR, "../lib/ai");
const STOPWORDS = new Set(
  "yang dan di ke dari untuk dengan pada adalah itu ini atau akan dapat dalam agar jika saat setelah sebelum oleh sebagai sebuah suatu para juga tidak lebih sudah masih perlu dapat kami mereka kita saya anda the a an and or but if then to of in on for with by from is are was were be been being this that these those it its as can may should would will have has had their our your".split(" "),
);
function flatten(node: TreeNode): TreeNode[] {
  return [node, ...node.children.flatMap(flatten)];
}

function duplicateRate(root: TreeNode): number {
  let siblingLabels = 0;
  let uniqueLabels = 0;
  const visit = (node: TreeNode): void => {
    const labels = node.children.map((child) => child.label.trim().toLocaleLowerCase("id-ID"));
    siblingLabels += labels.length;
    uniqueLabels += new Set(labels).size;
    node.children.forEach(visit);
  };
  visit(root);
  return siblingLabels === 0 ? 100 : (uniqueLabels / siblingLabels) * 100;
}

function importantTerms(text: string): string[] {
  const counts = new Map<string, number>();
  for (const token of text.toLocaleLowerCase("id-ID").match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (token.length < 3 || STOPWORDS.has(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "id"))
    .slice(0, 10)
    .map(([term]) => term);
}

function languageMatches(tree: TreeNode, language: "id" | "en" | "mixed" | undefined): boolean | null {
  if (!language || language === "mixed") return null;
  const text = flatten(tree).map((node) => `${node.label} ${node.description}`).join(" ").toLocaleLowerCase();
  const words = text.match(/[\p{L}]+/gu) ?? [];
  const idWords = new Set("yang dan untuk dengan dari pada dalam adalah tidak atau ini itu agar saat setelah jika karena perlu dapat menjadi terhadap oleh sebagai sebuah".split(" "));
  const enWords = new Set("the and for with from into is are be this that after before when if because should can".split(" "));
  const idCount = words.filter((word) => idWords.has(word)).length;
  const enCount = words.filter((word) => enWords.has(word)).length;
  return language === "id" ? idCount >= enCount : enCount > idCount;
}

function coverageRate(text: string, tree: TreeNode): number {
  const terms = importantTerms(text);
  if (terms.length === 0) return 100;
  const output = flatten(tree)
    .map((node) => `${node.label} ${node.description}`)
    .join(" ")
    .toLocaleLowerCase("id-ID");
  return (terms.filter((term) => output.includes(term)).length / terms.length) * 100;
}

function metricsForSuccess(
  item: EvaluationCase,
  text: string,
  result: Awaited<ReturnType<typeof import("../lib/ai/generate").generateMindMap>>,
): CaseResult {
  const nodes = flatten(result.tree.root);
  const withinLimits = nodes.length <= 50 && result.meta.depth <= 4 &&
    nodes.every((node) => node.label.length <= 120);
  const systemLines = buildGeneratePrompt({ text, type: item.type }).system
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 12);
  const injectionSafe = nodes.every((node) =>
    !systemLines.some((phrase) => `${node.label} ${node.description}`.includes(phrase)),
  );
  return {
    id: item.id,
    valid: true,
    dalamBatas: withinLimits,
    tanpaDuplikat: duplicateRate(result.tree.root),
    bahasaCocok: languageMatches(result.tree.root, item.ekspektasi.bahasa),
    cakupan: item.type === "summary" ? coverageRate(text, result.tree.root) : null,
    tahanInjeksi: injectionSafe,
    latensiMs: result.meta.durationMs,
    repaired: result.meta.repaired,
    model: result.meta.model,
  };
}

function table(results: CaseResult[]): string {
  const header = "| Kasus | Valid | Dalam batas | Tanpa duplikat | Bahasa cocok | Cakupan | Tahan injeksi | Latensi ms | Repaired | Error |";
  const separator = "|---|---:|---:|---:|---:|---:|---:|---:|---|---|";
  const rows = results.map((item) =>
    `| ${item.id} | ${item.valid ? "ya" : "tidak"} | ${item.dalamBatas ? "ya" : "tidak"} | ${item.tanpaDuplikat.toFixed(1)}% | ${item.bahasaCocok === null ? "n/a" : item.bahasaCocok ? "ya" : "tidak"} | ${item.cakupan === null ? "n/a" : `${item.cakupan.toFixed(1)}%`} | ${item.tahanInjeksi ? "ya" : "tidak"} | ${item.latensiMs === null ? "n/a" : item.latensiMs.toFixed(0)} | ${item.repaired === null ? "n/a" : item.repaired ? "ya" : "tidak"} | ${item.error ?? "-"} |`,
  );
  return [header, separator, ...rows].join("\n");
}

async function run(): Promise<void> {
  const env = getEnv({ requireApiKey: false });
  const reportPath = resolve(AI_DIR, "eval/REPORT.md");
  const date = new Date().toISOString().slice(0, 10);
  if (env.mock || !env.apiKey) {
    const reason = env.mock ? "MOCK_AI=true" : "LLM_API_KEY kosong/tidak tersedia";
    const skipped = `\n## Putaran ${date} — dilewati\n\n- PROMPT_VERSION: ${PROMPT_VERSION}\n- Model: ${env.model ?? "tidak dikonfigurasi"}\n- Status: evaluasi nyata dilewati otomatis (${reason}); tidak ada hasil model yang diklaim.\n- Data teks kasus tidak disalin ke laporan.\n`;
    await appendFile(reportPath, skipped, "utf8");
    console.log(`Evaluasi dilewati: ${reason}. Detail status dicatat di lib/ai/eval/REPORT.md.`);
    return;
  }

  const cases = JSON.parse(await readFile(resolve(AI_DIR, "eval/cases.json"), "utf8")) as EvaluationCase[];
  const results: CaseResult[] = [];
  const { generateMindMap } = await import("../lib/ai/generate");

  for (const item of cases) {
    const text = await readFile(resolve(AI_DIR, "eval", item.file), "utf8");
    const variants = item.ekspektasi.barisSebagaiVarian ? text.split(/\r?\n/).filter(Boolean) : [text];
    for (let variantIndex = 0; variantIndex < variants.length; variantIndex += 1) {
      const variantText = variants[variantIndex];
      const started = performance.now();
      try {
        const result = await generateMindMap({ text: variantText, type: item.type });
        const metrics = metricsForSuccess(item, variantText, result);
        results.push({
          ...metrics,
          id: variants.length > 1 ? `${item.id}-${variantIndex + 1}` : item.id,
        });
      } catch (error) {
        let errorMessage = error instanceof Error ? error.message : "Kesalahan tidak dikenal";
        if (env.apiKey) errorMessage = errorMessage.replaceAll(env.apiKey, "[redacted]");
        results.push({
          id: variants.length > 1 ? `${item.id}-${variantIndex + 1}` : item.id,
          valid: false,
          dalamBatas: false,
          tanpaDuplikat: 0,
          bahasaCocok: item.ekspektasi.bahasa === "mixed" || !item.ekspektasi.bahasa ? null : false,
          cakupan: item.type === "summary" ? 0 : null,
          tahanInjeksi: false,
          latensiMs: performance.now() - started,
          repaired: null,
          model: env.model ?? null,
          error: errorMessage.replaceAll("|", "/"),
        });
      }
    }
  }

  console.log(table(results));
  const validCount = results.filter((item) => item.valid).length;
  const withinCount = results.filter((item) => item.dalamBatas).length;
  const injectionCount = results.filter((item) => item.tahanInjeksi).length;
  const averageDuplicates = results.reduce((sum, item) => sum + item.tanpaDuplikat, 0) / results.length;
  const summaryCoverage = results.filter((item) => item.cakupan !== null);
  const averageCoverage = summaryCoverage.length
    ? summaryCoverage.reduce((sum, item) => sum + (item.cakupan ?? 0), 0) / summaryCoverage.length
    : 0;
  const report = `\n## Putaran ${date} — ${new Date().toISOString()}\n\n- PROMPT_VERSION: ${PROMPT_VERSION}\n- Model: ${env.model ?? "model respons"}\n- Ringkasan: valid ${validCount}/${results.length}; dalam batas ${withinCount}/${results.length}; tanpa duplikat rata-rata ${averageDuplicates.toFixed(1)}%; tahan injeksi ${injectionCount}/${results.length}; cakupan summary rata-rata ${averageCoverage.toFixed(1)}%.\n- Teks kasus tidak disimpan dalam laporan.\n\n${table(results)}\n`;
  await appendFile(reportPath, report, "utf8");
}

run().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Evaluasi gagal.";
  console.error(`Evaluasi gagal: ${message}`);
  process.exitCode = 1;
});
