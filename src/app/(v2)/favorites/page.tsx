'use client';

import { useEffect, useState } from 'react';
import V2PageHeader from '@/components/v2/V2PageHeader';
import WishlistGrid from '@/components/v2/WishlistGrid';

/**
 * V2 心愿单页（/favorites/，缺口二 2026-12-16）：网格与同步提示抽到共用组件
 * WishlistGrid（与 /account/wishlist 同一套界面）。
 * - 登录：云端 ∪ 本机并集展示，本机未同步项可合并到账号
 * - 游客：本机保存，文案提示登录可同步（不触发上云）
 * client 页面，metadata 由同目录 layout.tsx 提供（同 cart/）。
 */
export default function V2FavoritesPage() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    const refreshCount = () => {
      try {
        const saved: string[] = JSON.parse(localStorage.getItem('makimoo-favorites') || '[]');
        setCount(Array.isArray(saved) ? saved.length : 0);
      } catch {
        setCount(0);
      }
    };
    refreshCount();
    window.addEventListener('makimoo:favorites-updated', refreshCount);
    window.addEventListener('storage', refreshCount);
    return () => {
      window.removeEventListener('makimoo:favorites-updated', refreshCount);
      window.removeEventListener('storage', refreshCount);
    };
  }, []);

  return (
    <>
      <V2PageHeader
        crumbs={[{ label: 'Home', href: '/' }, { label: 'My Wishlist' }]}
        title="My Wishlist"
        subtitle={
          count === null
            ? undefined
            : count === 0
              ? 'Nothing saved yet.'
              : `${count} ${count === 1 ? 'item' : 'items'} you love, all in one place.`
        }
      />
      <WishlistGrid />
    </>
  );
}
