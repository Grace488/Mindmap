import { expandNode, isAiError } from "../index";
import type { ExpandInput } from "../types";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json() as ExpandInput;
    const data = await expandNode(body);
    return Response.json({ ok: true, data });
  } catch (error: unknown) {
    if (isAiError(error)) {
      const status =
        error.code === "EXPAND_INVALID_NODE" ? 400
          : error.code === "AI_RATE_LIMIT" ? 429
            : error.code === "AI_TIMEOUT" ? 504
              : 502;

      return Response.json(
        {
          ok: false,
          error: {
            code: error.code,
            message: error.userMessage,
            retryable: error.retryable,
          },
        },
        { status },
      );
    }

    return Response.json(
      {
        ok: false,
        error: {
          code: "AI_UNAVAILABLE",
          message: "Layanan AI sedang tidak tersedia. Coba lagi sebentar lagi.",
          retryable: true,
        },
      },
      { status: 502 },
    );
  }
}
