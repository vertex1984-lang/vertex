/**
 * POST /api/social/auth/logout —— 清除 mk_session cookie（轻账号退出）。
 */
import { corsJson, corsPreflight } from '../_cors';
import { clearSessionCookieHeader } from './_shared';

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestPost: PagesFunction = async () =>
  corsJson({ ok: true }, { headers: { 'Set-Cookie': clearSessionCookieHeader() } });
