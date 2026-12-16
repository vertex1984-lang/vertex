import { NextRequest } from 'next/server';
import { corsPreflight } from '@/lib/cors';
import { proxyPagesAdmin, proxyPagesPublic } from '@/lib/pages-admin';

export function OPTIONS() {
  return corsPreflight();
}

export function GET(req: NextRequest) {
  const customerId = req.nextUrl.searchParams.get('customerId');
  if (customerId) {
    const shared = new NextRequest(new URL(`/api/wishlist?share=${encodeURIComponent(customerId)}`, req.url), req);
    return proxyPagesPublic(shared, '/api/wishlist');
  }
  return proxyPagesAdmin(req, '/api/admin/wishlist');
}

export function POST(req: NextRequest) {
  return proxyPagesPublic(req, '/api/wishlist');
}
