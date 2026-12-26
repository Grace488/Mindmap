import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(import.meta.url);
const defaultRoot = execFileSync('git', ['-C', path.dirname(scriptPath), 'rev-parse', '--show-toplevel'], {
  encoding: 'utf8',
}).trim();
const rootArgument = process.argv.find((argument) => argument.startsWith('--root='));
const root = path.resolve(rootArgument?.slice('--root='.length) ?? defaultRoot);
const useTrackedFiles = !rootArgument;
const codeExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
const textExtensions = new Set([
  ...codeExtensions,
  '.json',
  '.md',
  '.txt',
  '.env',
  '.example',
  '.yml',
  '.yaml',
  '.sql',
  '.http',
]);

function trackedFiles(): string[] {
  return execFileSync('git', ['-C', root, 'ls-files'], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
}

function localFiles(directory: string, relative = ''): string[] {
  return readdirSync(directory).flatMap((name) => {
    if (['.git', '.next', 'node_modules', 'coverage'].includes(name)) return [];
    const absolute = path.join(directory, name);
    const childRelative = path.join(relative, name);
    if (statSync(absolute).isDirectory()) return localFiles(absolute, childRelative);
    return [childRelative];
  });
}

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}

const files = useTrackedFiles ? trackedFiles() : localFiles(root);
const findings: string[] = [];

for (const relativePath of files) {
  const absolutePath = path.join(root, relativePath);
  const extension = path.extname(relativePath);
  if (!textExtensions.has(extension)) continue;

  let source: string;
  try {
    source = readFileSync(absolutePath, 'utf8');
  } catch {
    continue;
  }

  const lines = source.split('\n');
  for (const [index, line] of lines.entries()) {
    if (/NEXT_PUBLIC_[A-Z0-9_]*(?:SECRET|SERVICE|KEY)/.test(line)) {
      const names = line.match(/NEXT_PUBLIC_[A-Z0-9_]*(?:SECRET|SERVICE|KEY)/g) ?? [];
      for (const name of names) {
        if (name !== 'NEXT_PUBLIC_SUPABASE_ANON_KEY') {
          findings.push(`${relativePath}:${index + 1}: variabel publik berisiko (${name}).`);
        }
      }
    }

    if (
      codeExtensions.has(extension) &&
      /console\.(?:log|info)\s*\(/.test(line) &&
      /\b(?:req(?:uest)?|body|text|token|headers?)\b/i.test(line)
    ) {
      findings.push(`${relativePath}:${index + 1}: logging berpotensi memuat data permintaan.`);
    }
  }

  if (codeExtensions.has(extension)) {
    const isTestFile =
      relativePath.includes('__tests__') ||
      /\.test\.[cm]?[jt]sx?$/.test(relativePath) ||
      /\.spec\.[cm]?[jt]sx?$/.test(relativePath);
    const isChecker = relativePath.endsWith('scripts/api-check-secrets.ts');
    const trustedAiModule =
      relativePath.startsWith('ai-engineer/lib/ai/') ||
      relativePath.startsWith('ai-engineer/scripts/');
    const isServerFile =
      relativePath.startsWith('backend/app/api/') ||
      relativePath.startsWith('backend/src/lib/server/') ||
      trustedAiModule ||
      /import\s+['"]server-only['"]/.test(source);

    if (!isTestFile && !isChecker && !isServerFile) {
      for (const name of ['SUPABASE_SERVICE_ROLE_KEY', 'LLM_API_KEY']) {
        const match = new RegExp(`\\b${name}\\b`).exec(source);
        if (match) {
          findings.push(
            `${relativePath}:${lineOf(source, match.index)}: referensi secret berada di modul non-server (${name}).`,
          );
        }
      }
    }
  }

  const keyPatterns = [
    /\bsbp_[A-Za-z0-9_-]{16,}\b/g,
    /\bsb_secret_[A-Za-z0-9_-]{16,}\b/g,
    /\bgsk_[A-Za-z0-9_-]{16,}\b/g,
    /\beyJ[A-Za-z0-9_-]{40,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  ];
  for (const pattern of keyPatterns) {
    for (const match of source.matchAll(pattern)) {
      findings.push(`${relativePath}:${lineOf(source, match.index ?? 0)}: pola kunci rahasia ditemukan.`);
    }
  }
}

if (findings.length > 0) {
  for (const finding of findings) console.error(finding);
  process.exitCode = 1;
} else {
  console.log('Pemeriksaan secret API lulus.');
}
