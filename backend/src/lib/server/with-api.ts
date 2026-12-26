import { requestId, toErrorResponse } from './http';
import { API_ERROR_STATUS, ApiError } from './errors';
import { getServerEnv } from './env';

type ApiHandler = (request: Request) => Response | Promise<Response>;

export function withApi(handler: ApiHandler): ApiHandler {
  return async (request) => {
    const id = requestId();
    const startedAt = Date.now();
    let response: Response;

    try {
      enforceRequestSecurity(request);
      response = await handler(request);
    } catch (error) {
      response = toErrorResponse(error, id);
    }

    response.headers.set('X-Request-Id', id);
    if (!response.headers.has('Cache-Control')) {
      response.headers.set('Cache-Control', 'no-store');
    }
    console.info(
      JSON.stringify({
        method: request.method,
        path: new URL(request.url).pathname,
        status: response.status,
        durationMs: Date.now() - startedAt,
        requestId: id,
      }),
    );
    return response;
  };
}

function enforceRequestSecurity(request: Request): void {
  const method = request.method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return;

  const authorization = request.headers.get('authorization') ?? '';
  const usesBearer = /^Bearer\s+\S+$/i.test(authorization);
  const origin = request.headers.get('origin');
  if (origin && !usesBearer) {
    let requestOrigin: string | null = null;
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.origin === origin) requestOrigin = parsedOrigin.origin;
    } catch {
      requestOrigin = null;
    }

    const sameOrigin = requestOrigin === new URL(request.url).origin;
    const allowedOrigin = getServerEnv().ALLOWED_ORIGINS.includes(requestOrigin ?? '');
    if (!requestOrigin || (!sameOrigin && !allowedOrigin)) {
      throw new ApiError(
        'FORBIDDEN',
        API_ERROR_STATUS.FORBIDDEN,
        'Permintaan dari origin ini tidak diizinkan.',
        false,
      );
    }
  }

  if (['POST', 'PUT', 'PATCH'].includes(method)) {
    const contentType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
    if (contentType !== 'application/json') {
      throw new ApiError(
        'VALIDATION_ERROR',
        API_ERROR_STATUS.VALIDATION_ERROR,
        'Header Content-Type harus application/json.',
        false,
      );
    }
  }
}
