'use client';

import { useEffect } from 'react';

export function TrackEvent({
  type,
  path,
  itemId,
  itemName,
}: {
  type: 'page_view' | 'item_view' | 'add_to_cart' | 'checkout_start';
  path: string;
  itemId?: string;
  itemName?: string;
}) {
  useEffect(() => {
    const key = `${type}:${path}:${itemId || ''}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      return;
    }
    const body = JSON.stringify({ type, path, itemId, itemName });
    fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => undefined);
  }, [type, path, itemId, itemName]);
  return null;
}
