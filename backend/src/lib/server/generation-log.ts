import 'server-only';
import { randomUUID } from 'node:crypto';
import { createAdminClient } from './supabase';

export interface GenerationMeta {
  model?: string;
  repaired?: boolean;
  mocked?: boolean;
  durationMs?: number;
  nodeCount?: number;
  depth?: number;
}

export interface LogOperationInput {
  operation: 'generate' | 'expand';
  status: 'success' | 'error';
  errorCode?: string;
  meta?: GenerationMeta;
  userId?: string;
  clientKey?: string;
  projectId?: string;
}

export async function logOperation(input: LogOperationInput): Promise<void> {
  const id = randomUUID();
  try {
    const { error } = await createAdminClient()
      .from('generation_logs')
      .insert({
        operation_type: input.operation,
        status: input.status,
        error_code: input.errorCode ?? null,
        project_id: input.projectId ?? null,
        user_id: input.userId ?? null,
        client_key: input.clientKey ?? null,
        model_name: input.meta?.model ?? 'unknown',
        repaired: input.meta?.repaired ?? null,
        mocked: input.meta?.mocked ?? null,
        duration_ms: input.meta?.durationMs ?? null,
        latency_ms: input.meta?.durationMs ?? 0,
        node_count: input.meta?.nodeCount ?? null,
        depth: input.meta?.depth ?? null,
      });
    if (error) {
      console.warn(JSON.stringify({ requestId: id }));
    }
  } catch {
    console.warn(JSON.stringify({ requestId: id }));
  }
}
