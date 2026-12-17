import { corsJson } from './_cors';
import { readVerifiedSessionDetailed } from './_session';

export interface BuyerApiEnv {
  SOCIAL_D1?: D1Database;
  SOCIAL_KV?: KVNamespace;
  NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN?: string;
  NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN?: string;
  SOCIAL_JWT_SECRET?: string;
  UNSUBSCRIBE_SECRET?: string;
  ADMIN_API_SECRET?: string;
  LOCAL_ADMIN_TEST_ENABLED?: string;
  LOCAL_BUYER_TEST_ENABLED?: string;
  MIGRATION_ENABLED?: string;
}

export interface VerifiedBuyer {
  customerId: string;
  email: string;
}

export type BuyerVerification =
  | { status: 'ok'; buyer: VerifiedBuyer }
  | { status: 'missing' | 'invalid' | 'unavailable' };

export class PublicInputError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function readJsonBody(request: Request, maxBytes = 16_384): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > maxBytes) throw new PublicInputError('Request is too large', 413);
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) throw new PublicInputError('Request is too large', 413);
  try {
    const body = JSON.parse(text) as unknown;
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('not an object');
    return body as Record<string, unknown>;
  } catch {
    throw new PublicInputError('Invalid JSON body');
  }
}

export function publicError(error: unknown, fallback = 'This service is temporarily unavailable. Please try again.'): Response {
  if (error instanceof PublicInputError) return corsJson({ ok: false, error: error.message }, { status: error.status });
  console.error('[buyer-api]', error);
  return corsJson({ ok: false, error: fallback }, { status: 503 });
}

export function normalizeEmail(value: unknown): string {
  const email = String(value || '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new PublicInputError('Please enter a valid email address.');
  }
  return email;
}

export function productKey(value: unknown, field = 'Product'): string {
  const key = String(value || '').trim();
  if (!key || key.length > 200 || !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(key)) {
    throw new PublicInputError(`${field} identifier is invalid`);
  }
  return key;
}

export function optionalText(value: unknown, maxLength: number): string | null {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  if (text.length > maxLength) throw new PublicInputError(`Text must be ${maxLength} characters or fewer`);
  return text || null;
}

export function requestId(value: unknown): string {
  const id = String(value || '').trim();
  if (!id) return crypto.randomUUID();
  if (!/^[A-Za-z0-9._:-]{8,100}$/.test(id)) throw new PublicInputError('Request ID is invalid');
  return id;
}

function isLoopback(request: Request): boolean {
  const hostname = new URL(request.url).hostname;
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

function bearerToken(request: Request): string {
  const match = /^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') || '');
  return match?.[1].trim() || '';
}

export async function verifyBuyer(request: Request, env: BuyerApiEnv): Promise<BuyerVerification> {
  const unified = await readVerifiedSessionDetailed(request, env);
  if (unified.status === 'degraded') return { status: 'unavailable' };
  if (unified.status === 'ok') {
    const { customerId, email } = unified.session;
    if (!customerId || !email) return { status: 'invalid' };
    return { status: 'ok', buyer: { customerId, email: email.trim().toLowerCase() } };
  }

  const token = bearerToken(request);
  if (!token) return { status: 'missing' };
  if (env.LOCAL_BUYER_TEST_ENABLED === '1' && isLoopback(request)) {
    const match = /^local:([A-Za-z0-9_-]{1,64})$/.exec(token);
    if (match) {
      return {
        status: 'ok',
        buyer: { customerId: `local:${match[1]}`, email: `${match[1].toLowerCase()}@example.invalid` },
      };
    }
  }
  const domain = (env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const storefrontToken = env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN;
  if (!domain || !storefrontToken) return { status: 'unavailable' };
  try {
    const response = await fetch(`https://${domain}/api/2024-04/graphql.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Storefront-Access-Token': storefrontToken,
      },
      body: JSON.stringify({
        query: 'query BuyerIdentity($token: String!) { customer(customerAccessToken: $token) { id email } }',
        variables: { token },
      }),
    });
    if (!response.ok) return { status: 'unavailable' };
    const payload = await response.json() as {
      data?: { customer?: { id?: string; email?: string } | null };
      errors?: unknown[];
    };
    const customer = payload.data?.customer;
    if (!customer?.id || !customer.email) return { status: 'invalid' };
    return { status: 'ok', buyer: { customerId: customer.id, email: customer.email.trim().toLowerCase() } };
  } catch {
    return { status: 'unavailable' };
  }
}

export function buyerAuthError(result: Exclude<BuyerVerification, { status: 'ok' }>): Response {
  if (result.status === 'unavailable') {
    return corsJson({ ok: false, error: 'Account verification is temporarily unavailable. Please try again.' }, { status: 503 });
  }
  return corsJson({ ok: false, error: 'Please sign in again to continue.' }, { status: 401 });
}

async function digest(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a[i] ^ b[i];
  return difference === 0;
}

export async function adminAuthorized(request: Request, env: BuyerApiEnv): Promise<boolean> {
  const supplied = request.headers.get('x-admin-api-secret') || bearerToken(request);
  if (env.ADMIN_API_SECRET && supplied) {
    return equalBytes(await digest(supplied), await digest(env.ADMIN_API_SECRET));
  }
  return env.LOCAL_ADMIN_TEST_ENABLED === '1' && isLoopback(request);
}

export async function publicRateLimit(
  request: Request,
  env: BuyerApiEnv,
  action: string,
  limit = 10,
  windowSeconds = 3600,
): Promise<Response | null> {
  if (!env.SOCIAL_KV) return null;
  const ip = request.headers.get('cf-connecting-ip') || '';
  if (!ip && env.LOCAL_BUYER_TEST_ENABLED !== '1') return null;
  const identity = ip || 'local';
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `public-rate:${action}:${identity}:${bucket}`;
  const current = Number(await env.SOCIAL_KV.get(key) || 0);
  if (current >= limit) {
    return corsJson(
      { ok: false, error: 'Too many requests. Please wait and try again.' },
      { status: 429, headers: { 'Retry-After': String(windowSeconds) } },
    );
  }
  await env.SOCIAL_KV.put(key, String(current + 1), { expirationTtl: windowSeconds * 2 });
  return null;
}

async function hmacHex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function publicAuditStatement(
  env: BuyerApiEnv,
  request: Request,
  input: {
    requestId: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    outcome?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<D1PreparedStatement> {
  if (!env.SOCIAL_D1) throw new Error('SOCIAL_D1 is not bound');
  const ip = request.headers.get('cf-connecting-ip') || '';
  const ipHash = ip && env.SOCIAL_JWT_SECRET ? await hmacHex(env.SOCIAL_JWT_SECRET, `public-api:${ip}`) : null;
  return env.SOCIAL_D1.prepare(`
    INSERT INTO public_api_audit (
      id, request_id, action, entity_type, entity_id, outcome, ip_hash, cf_ray, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    crypto.randomUUID(),
    input.requestId,
    input.action,
    input.entityType,
    input.entityId || null,
    input.outcome || 'accepted',
    ipHash,
    request.headers.get('cf-ray'),
    input.metadata ? JSON.stringify(input.metadata).slice(0, 2000) : null,
    Date.now(),
  );
}

export async function unsubscribeToken(email: string, env: BuyerApiEnv): Promise<string | null> {
  const secret = env.UNSUBSCRIBE_SECRET || env.SOCIAL_JWT_SECRET;
  return secret ? hmacHex(secret, `unsubscribe:${email}`) : null;
}

export function isoDate(timestamp: number | null): string | undefined {
  return timestamp ? new Date(timestamp).toISOString() : undefined;
}
