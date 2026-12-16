const CONTROL_CHARS_INLINE_REGEX = /[\u0000-\u001F\u007F]/g;
const CONTROL_CHARS_MULTILINE_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const SCRIPT_STYLE_BLOCK_REGEX = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi;
const HTML_TAG_REGEX = /<\/?[a-zA-Z][^>]*>/g;
const EVENT_HANDLER_REGEX = /\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const JS_PROTOCOL_REGEX = /\b(?:javascript|vbscript|data)\s*:/gi;

/**
 * Menghapus tag HTML/script berbahaya dan skema URI skrip dari teks tampilan (judul, label, deskripsi).
 */
export function stripHtmlAndScripts(input: string): string {
  return input
    .replace(SCRIPT_STYLE_BLOCK_REGEX, ' ')
    .replace(EVENT_HANDLER_REGEX, ' ')
    .replace(JS_PROTOCOL_REGEX, '')
    .replace(HTML_TAG_REGEX, ' ');
}

/**
 * Membersihkan teks satu baris (judul, label node, label relasi):
 * hapus HTML/script, hapus seluruh karakter kontrol, rapikan spasi, lalu trim.
 */
export function sanitizeInlineText(input: string): string {
  const withoutScripts = stripHtmlAndScripts(input);
  return withoutScripts.replace(CONTROL_CHARS_INLINE_REGEX, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Membersihkan deskripsi multi-baris (deskripsi node/proyek):
 * hapus HTML/script, hapus karakter kontrol berbahaya, rapikan spasi per baris.
 */
export function sanitizeDescription(input: string): string {
  const withoutScripts = stripHtmlAndScripts(input);
  return withoutScripts
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARS_MULTILINE_REGEX, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Membersihkan teks sumber input untuk AI:
 * hapus karakter kontrol berbahaya, normalisasi newline dan spasi berlebih, serta hapus tag script.
 */
export function sanitizeSourceText(input: string): string {
  return input
    .replace(SCRIPT_STYLE_BLOCK_REGEX, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARS_MULTILINE_REGEX, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
