import { API_ERROR_STATUS, ApiError } from './errors';

export async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new RangeError('maxBytes harus berupa bilangan bulat positif.');
  }

  const contentLength = req.headers.get('content-length');
  if (contentLength !== null) {
    const declaredBytes = Number(contentLength);
    if (!Number.isSafeInteger(declaredBytes) || declaredBytes < 0) {
      throw new ApiError(
        'VALIDATION_ERROR',
        API_ERROR_STATUS.VALIDATION_ERROR,
        'Header Content-Length tidak valid.',
        false,
      );
    }
    if (declaredBytes > maxBytes) {
      throw payloadTooLarge();
    }
  }

  const reader = req.body?.getReader();
  if (!reader) {
    throw invalidJson();
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw payloadTooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(body);
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    throw invalidJson();
  }
}

function payloadTooLarge(): ApiError {
  return new ApiError(
    'PAYLOAD_TOO_LARGE',
    API_ERROR_STATUS.PAYLOAD_TOO_LARGE,
    'Ukuran permintaan terlalu besar.',
    false,
  );
}

function invalidJson(): ApiError {
  return new ApiError(
    'VALIDATION_ERROR',
    API_ERROR_STATUS.VALIDATION_ERROR,
    'Body harus berisi JSON yang valid.',
    false,
  );
}
