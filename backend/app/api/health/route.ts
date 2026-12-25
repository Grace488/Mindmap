import { ok } from '@/lib/server/http';
import { withApi } from '@/lib/server/with-api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = withApi(() => ok({ status: 'ok' }));
