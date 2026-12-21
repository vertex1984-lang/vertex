import { NextRequest } from 'next/server';
import { corsPreflight } from '@/lib/cors';
import { proxyPagesAdmin, proxyPagesPublic } from '@/lib/pages-admin';

export function OPTIONS() {
  return corsPreflight();
}

export function POST(req: NextRequest) {
  return proxyPagesPublic(req, '/api/reviews');
}

export function GET(req: NextRequest) {
  return proxyPagesAdmin(req, '/api/admin/reviews');
}

export function PATCH(req: NextRequest) {
  return proxyPagesAdmin(req, '/api/admin/reviews');
}

export function PUT(req: NextRequest) {
  return proxyPagesAdmin(req, '/api/admin/reviews');
}

export function DELETE(req: NextRequest) {
  return proxyPagesAdmin(req, '/api/admin/reviews');
}
