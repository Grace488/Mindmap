import { generateMindMap, isAiError } from "../index";
import type { GenerateInput } from "../types";

const statusByCode: Record<string, number> = {
  INPUT_EMPTY: 400,
  INPUT_TOO_LONG: 400,
  TITLE_TOO_LONG: 400,
  AI_RATE_LIMIT: 429,
  AI_TIMEOUT: 504,
};

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json() as GenerateInput;
    const data = await generateMindMap(body);
    return Response.json({ ok: true, data });
  } catch (error: unknown) {
    if (isAiError(error)) {
      return Response.json(
        {
          ok: false,
          error: {
            code: error.code,
            message: error.userMessage,
            retryable: error.retryable,
          },
        },
        { status: statusByCode[error.code] ?? 502 },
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
