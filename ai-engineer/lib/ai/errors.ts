export const AI_ERROR_MESSAGES = {
  INPUT_EMPTY: "Isi teks terlebih dahulu.",
  INPUT_TOO_LONG: "Teks melebihi batas. Ringkas atau bagi menjadi beberapa bagian.",
  TITLE_TOO_LONG: "Judul maksimal 100 karakter.",
  AI_TIMEOUT: "Gagal menyusun mind map. Teks Anda masih aman.",
  AI_RATE_LIMIT: "Batas penggunaan tercapai. Coba lagi nanti.",
  AI_UNAVAILABLE: "Layanan AI sedang tidak tersedia. Coba lagi sebentar lagi.",
  AI_EMPTY_RESPONSE: "Hasil belum bisa dibuat. Silakan coba lagi.",
  AI_INVALID_OUTPUT: "Hasil belum bisa dibaca. Silakan coba lagi.",
  EXPAND_INVALID_NODE: "Node tidak dapat dikembangkan.",
} as const;

export type AiErrorCode = keyof typeof AI_ERROR_MESSAGES;

export interface AiErrorDebug {
  status?: number;
  providerMessage?: string;
  url?: string;
}

const RETRYABLE_ERRORS = new Set<AiErrorCode>([
  "AI_TIMEOUT",
  "AI_RATE_LIMIT",
  "AI_UNAVAILABLE",
  "AI_EMPTY_RESPONSE",
  "AI_INVALID_OUTPUT",
]);

export class AiError extends Error {
  readonly code: AiErrorCode;
  readonly retryable: boolean;
  readonly userMessage: string;
  readonly internalDetail: string | undefined;
  readonly debug: AiErrorDebug | undefined;

  constructor(
    code: AiErrorCode,
    internalDetail?: string,
    userMessage: string = AI_ERROR_MESSAGES[code],
    debug?: AiErrorDebug,
  ) {
    super(userMessage);
    this.name = "AiError";
    this.code = code;
    this.retryable = RETRYABLE_ERRORS.has(code);
    this.userMessage = userMessage;
    this.internalDetail = internalDetail;
    this.debug = debug;
  }
}

export function isAiError(error: unknown): error is AiError {
  return error instanceof AiError;
}