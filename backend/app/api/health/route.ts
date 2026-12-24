import { ok } from '@/lib/response';
import { getHealthConfiguration } from '@/lib/health';

export const dynamic = 'force-dynamic';

export interface HealthData {
  status: 'ok';
  service: string;
  timestamp: string;
  environment: string;
  configuration: {
    supabase: boolean;
    aiProvider: string;
    ai: boolean;
    mocked: boolean;
  };
}

/**
 * GET /api/health — Memeriksa layanan backend dan kelengkapan konfigurasi dependency.
 */
export async function GET() {
  const data: HealthData = {
    status: 'ok',
    service: 'mindmap-ai-backend',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV ?? 'development',
    configuration: getHealthConfiguration(),
  };

  return ok(data);
}
