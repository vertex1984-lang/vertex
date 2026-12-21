import { NextRequest } from 'next/server';
import { corsPreflight } from '@/lib/cors';
import { proxyPagesAdmin, proxyPagesPublic } from '@/lib/pages-admin';

export function OPTIONS() {
  return corsPreflight();
}

export function POST(req: NextRequest) {
  return proxyPagesPublic(req, '/api/wishlist-capture');
}

export function GET(req: NextRequest) {
  return proxyPagesAdmin(req, '/api/admin/wishlist');
}
