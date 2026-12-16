import { NextRequest, NextResponse } from 'next/server';
import { corsJson } from './cors';

function apiBase(): string {
  const base = (process.env.PAGES_ADMIN_API_BASE || '').replace(/\/$/, '');
  if (!base) throw new Error('PAGES_ADMIN_API_BASE is not configured');
  const url = new URL(base);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error('PAGES_ADMIN_API_BASE must use HTTPS');
  }
  return base;
}

export async function fetchPagesAdmin(path: string, init: RequestInit = {}): Promise<Response> {
  const secret = process.env.PAGES_ADMIN_API_SECRET || '';
  if (!secret) throw new Error('PAGES_ADMIN_API_SECRET is not configured');
  return fetch(`${apiBase()}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      'x-admin-api-secret': secret,
      ...(init.headers || {}),
    },
  });
}

async function proxy(req: NextRequest, path: string, admin: boolean): Promise<NextResponse> {
  try {
    const base = apiBase();
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.text();
    const headers: Record<string, string> = {};
    if (body) headers['Content-Type'] = 'application/json';
    const authorization = req.headers.get('authorization');
    if (authorization) headers.Authorization = authorization;
    if (admin) {
      const secret = process.env.PAGES_ADMIN_API_SECRET || '';
      if (!secret) throw new Error('PAGES_ADMIN_API_SECRET is not configured');
      headers['x-admin-api-secret'] = secret;
    }
    const upstream = await fetch(`${base}${path}${req.nextUrl.search}`, {
      method: req.method,
      body,
      headers,
      cache: 'no-store',
    });
    const response = new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
    const allowOrigin = upstream.headers.get('access-control-allow-origin');
    if (allowOrigin) response.headers.set('Access-Control-Allow-Origin', allowOrigin);
    return response;
  } catch (error) {
    return corsJson(
      { ok: false, error: error instanceof Error ? error.message : 'Pages API is unavailable' },
      { status: 503 },
    );
  }
}

export function proxyPagesAdmin(req: NextRequest, path: string): Promise<NextResponse> {
  return proxy(req, path, true);
}

export function proxyPagesPublic(req: NextRequest, path: string): Promise<NextResponse> {
  return proxy(req, path, false);
}
