export const API_ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  INPUT_EMPTY: 400,
  INPUT_TOO_LONG: 400,
  TITLE_TOO_LONG: 400,
  EXPAND_INVALID_NODE: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  AI_RATE_LIMIT: 429,
  AI_TIMEOUT: 504,
  AI_UNAVAILABLE: 502,
  AI_EMPTY_RESPONSE: 502,
  AI_INVALID_OUTPUT: 502,
  INTERNAL_ERROR: 500,
} as const;

export type ApiErrorCode = keyof typeof API_ERROR_STATUS;

export interface ApiErrorExtra {
  fields?: Array<{ path: string; code?: string }>;
  retryAfterSeconds?: number;
}

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly extra: ApiErrorExtra;

  constructor(
    code: ApiErrorCode,
    status: number,
    message: string,
    retryable: boolean,
    extra: ApiErrorExtra = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.retryable = retryable;
    this.extra = extra;
  }
}
