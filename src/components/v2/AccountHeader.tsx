'use client';

import { useEffect, useState } from 'react';
import { useShopifyStatus } from '@/lib/use-shopify-status';

/** /account 欢迎区（缺口三：account 页改服务端组件后，登录态文案收进本 client 组件） */
export default function AccountHeader() {
  const { status, loading } = useShopifyStatus();
  const [localLogout, setLocalLogout] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('logout') === 'local') setLocalLogout(true);
  }, []);

  return (
    <section>
      {loading ? (
        <div className="h-7 w-1/2 animate-pulse rounded bg-warm-gray" />
      ) : status?.loggedIn ? (
        <>
          <h1 className="font-serif text-2xl font-medium text-charcoal">
            Welcome back{status.displayName ? `, ${status.displayName}` : ''}.
          </h1>
          <p className="mt-1 text-sm text-charcoal-light">Your Makimoo account, secured by Shopify.</p>
        </>
      ) : (
        <>
          <h1 className="font-serif text-2xl font-medium text-charcoal">Your account.</h1>
          <p className="mt-1 text-sm text-charcoal-light">
            Sign in with Shopify to sync likes and manage your account.
          </p>
        </>
      )}
      {localLogout && !status?.loggedIn && (
        <p className="mt-3 rounded-xl bg-cream p-3 text-xs text-charcoal-light">
          You have been signed out on this device. Shopify&apos;s unified sign-out did not complete — if you shared a
          browser, also sign out of your Shopify account.
        </p>
      )}
    </section>
  );
}
