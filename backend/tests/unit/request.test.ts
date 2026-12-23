import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { parseJsonBody } from '@/lib/request';
import { limits } from '@/config/limits';

describe('parseJsonBody', () => {
  it('menolak payload yang melampaui batas ketika sedang dibaca', async () => {
    const request = new NextRequest('http://localhost/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'a'.repeat(limits.maxRequestBodyBytes + 1) }),
    });

    await expect(parseJsonBody(request)).rejects.toMatchObject({
      code: 'INPUT_TOO_LONG',
      statusCode: 413,
    });
  });

  it('menolak JSON invalid dengan error validasi terstruktur', async () => {
    const request = new NextRequest('http://localhost/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"invalid"',
    });

    await expect(parseJsonBody(request)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      statusCode: 400,
    });
  });
});
