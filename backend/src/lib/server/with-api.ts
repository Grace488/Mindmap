import { requestId, toErrorResponse } from './http';

type ApiHandler = (request: Request) => Response | Promise<Response>;

export function withApi(handler: ApiHandler): ApiHandler {
  return async (request) => {
    const id = requestId();
    const startedAt = Date.now();
    let response: Response;

    try {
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
