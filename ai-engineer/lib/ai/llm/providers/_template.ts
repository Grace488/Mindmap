import type { AIEnvironment } from "../../config";
import type { LlmClient } from "../client";

// Salin pola ini saat tim memilih penyedia baru; jangan menyimpan kunci atau prompt di log.
export function createTemplateClient(_environment: AIEnvironment): LlmClient {
  return {
    async completeJson(_request) {
      // Implementasikan transport penyedia dan petakan kegagalan ke AiError.
      throw new Error("Adapter template belum dikonfigurasi.");
    },
  };
}