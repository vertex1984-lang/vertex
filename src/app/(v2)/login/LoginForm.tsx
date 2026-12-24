'use client';

import { useEffect, useState } from 'react';
import { shopifyLoginUrl } from '@/lib/shopify-auth';
import { useShopifyStatus } from '@/lib/use-shopify-status';

/**
 * /login（P0 2026-12-15 重写）：唯一入口 = Sign in with Shopify（Customer Accounts，
 * 无密码）。旧邮箱密码登录/找回已退役（lead 2026-12-15：不得形成第二套买家登录体系）。
 * - ?next= / ?redirect= 登录回跳（仅站内相对路径，防开放重定向）
 * - ?expired=1 / ?signedOut=1 / ?auth=unconfigured|unavailable 友好提示
 * - 已登录 → 直接给回跳链接；unavailable → Retry，不误导
 */
export default function LoginForm() {
  const { status, loading, refresh } = useShopifyStatus();
  const [nextPath, setNextPath] = useState('/account/');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const n = sp.get('redirect') || sp.get('next') || '';
    // 反斜杠拒绝（修复批 FAIL#4）：`/\evil` 会被浏览器归一化为 `//evil` 跳站外
    if (n.startsWith('/') && !n.startsWith('//') && !n.includes('\\')) setNextPath(n);
    if (sp.get('expired') === '1') setNotice('Your session has expired. Please sign in again.');
    else if (sp.get('signedOut') === '1') setNotice('You have been signed out.');
    else if (sp.get('logout') === 'local') setNotice('You have been signed out on this device.');
    else if (sp.get('auth') === 'unconfigured') setNotice('Sign-in is being set up. Please check back soon.');
    else if (sp.get('auth') === 'unavailable') setNotice('Shopify sign-in is temporarily unavailable. Please retry.');
  }, []);

  return (
    <div className="mx-auto w-full max-w-md px-6 pb-24 pt-32">
      <h1 className="text-center text-2xl font-bold text-charcoal">Sign in</h1>
      <p className="mt-2 text-center text-sm text-charcoal-light">
        One secure Shopify sign-in — no password needed. New to Makimoo? Your account is created
        automatically the first time you sign in.
      </p>
      {notice && <p className="mt-4 rounded-xl bg-cream p-3 text-center text-xs text-charcoal-light">{notice}</p>}

      <div className="mt-8">
        {loading ? (
          <div className="flex h-12 items-center justify-center rounded-full bg-warm-gray/60">
            <span className="animate-pulse text-xs font-semibold tracking-wide text-charcoal-light">
              Checking your session…
            </span>
          </div>
        ) : status?.unavailable ? (
          <div className="text-center">
            <p className="text-sm text-charcoal-light">We couldn&apos;t reach the account service.</p>
            <button
              onClick={() => void refresh()}
              className="mt-4 w-full rounded-full border-2 border-brand px-6 py-3 text-sm font-semibold text-brand transition hover:bg-brand hover:text-cream"
            >
              Retry
            </button>
          </div>
        ) : status?.loggedIn ? (
          <div className="text-center">
            <p className="text-sm text-charcoal">You&apos;re signed in{status.email ? ` as ${status.email}` : ''}.</p>
            <a
              href={nextPath}
              className="mt-4 inline-block w-full rounded-full border-2 border-brand px-6 py-3 text-center text-sm font-semibold text-brand transition hover:bg-brand hover:text-cream"
            >
              Continue
            </a>
          </div>
        ) : status && !status.configured ? (
          <p className="text-center text-sm text-charcoal-light">Sign-in is being set up. Please check back soon.</p>
        ) : (
          <a
            href={shopifyLoginUrl(nextPath)}
            className="block w-full rounded-full border-2 border-brand px-6 py-3 text-center text-sm font-semibold text-brand transition hover:bg-brand hover:text-cream"
          >
            Sign in with Shopify
          </a>
        )}
      </div>

      <p className="mt-6 text-center text-xs leading-relaxed text-charcoal-light">
        Manage orders, addresses and returns in your{' '}
        <a href="https://account.makimoohome.com" className="font-semibold text-brand hover:underline underline-offset-2">
          Shopify account portal
        </a>
        .
      </p>
    </div>
  );
}
