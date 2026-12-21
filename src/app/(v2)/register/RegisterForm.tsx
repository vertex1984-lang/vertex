'use client';

import { useEffect, useState } from 'react';
import { shopifyLoginUrl } from '@/lib/shopify-auth';

/**
 * /register（P0 2026-12-15 重写）：不再创建密码账号。Shopify Customer Accounts
 * 首次登录即自动建档，注册与登录同一入口；旧密码注册表单退役。
 */
export default function RegisterForm() {
  const [nextPath, setNextPath] = useState('/account/');

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const n = sp.get('redirect') || sp.get('next') || '';
    if (n.startsWith('/') && !n.startsWith('//')) setNextPath(n);
  }, []);

  return (
    <div className="mx-auto w-full max-w-md px-6 pb-24 pt-32">
      <h1 className="text-center text-2xl font-bold text-charcoal">Create your account</h1>
      <p className="mt-2 text-center text-sm leading-relaxed text-charcoal-light">
        Makimoo now uses Shopify Customer Accounts: sign in with your email and your account is
        created automatically — no password to set, nothing to forget.
      </p>
      <a
        href={shopifyLoginUrl(nextPath)}
        className="mt-8 block w-full rounded-full border-2 border-brand px-6 py-3 text-center text-sm font-semibold text-brand transition hover:bg-brand hover:text-cream"
      >
        Continue with Shopify
      </a>
      <p className="mt-6 text-center text-xs leading-relaxed text-charcoal-light">
        Already shopping with us? Your orders and addresses live in your{' '}
        <a href="https://account.makimoohome.com" className="font-semibold text-brand hover:underline underline-offset-2">
          Shopify account portal
        </a>
        .
      </p>
    </div>
  );
}
