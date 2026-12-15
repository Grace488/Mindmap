import { ok } from '@/lib/response';

export const dynamic = 'force-dynamic';

export interface HealthData {
  status: 'ok';
  service: string;
  timestamp: string;
  environment: string;
}

/**
 * GET /api/health — Memeriksa status ketersediaan layanan backend.
 */
export async function GET() {
  const data: HealthData = {
    status: 'ok',
    service: 'mindmap-ai-backend',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV ?? 'development',
  };

  return ok(data);
}
