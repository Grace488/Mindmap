import type { SupabaseClient } from '@supabase/supabase-js';

export interface GenerationLogEntry {
  projectId?: string | null;
  userId: string;
  operationType: 'generate' | 'expand';
  modelName: string;
  status: 'success' | 'repaired' | 'fallback' | 'failed';
  errorCode?: string | null;
  latencyMs: number;
  repaired?: boolean;
  mocked?: boolean;
  nodeCount?: number | null;
  depth?: number | null;
}

/**
 * Mencatat metadata pemanggilan AI ke tabel generation_logs.
 * TIDAK pernah menyimpan teks sumber atau isi node pengguna (privasi SKPL 10.4).
 */
export async function recordGenerationLog(
  supabase: SupabaseClient,
  entry: GenerationLogEntry,
): Promise<void> {
  try {
    const { error } = await supabase.from('generation_logs').insert({
      project_id: entry.projectId ?? null,
      user_id: entry.userId,
      operation_type: entry.operationType,
      model_name: entry.modelName,
      status: entry.status,
      error_code: entry.errorCode ?? null,
      latency_ms: Math.max(0, Math.round(entry.latencyMs)),
      repaired: entry.repaired ?? false,
      mocked: entry.mocked ?? false,
      node_count: entry.nodeCount ?? null,
      depth: entry.depth ?? null,
    });

    if (error) {
      console.warn('[generation_logs] Gagal mencatat log:', error.code, error.message);
    }
  } catch (err) {
    console.warn('[generation_logs] Terjadi exception saat mencatat log:', err);
  }
}
