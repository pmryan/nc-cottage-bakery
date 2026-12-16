'use client';
/* eslint-disable @next/next/no-img-element */

import { MenuItem } from '@/lib/types';

export function ProductCard({
  item,
  onCustomize,
}: {
  item: MenuItem;
  onCustomize: (item: MenuItem) => void;
}) {
  const lead = item.leadTimeDays ? `${item.leadTimeDays}+ business days notice` : 'Short notice is sometimes possible';

  return (
    <article className="flex flex-col">
      {item.image ? (
        <img src={item.image} alt="" className="mb-4 h-48 w-full rounded-2xl object-cover" />
      ) : null}
      <p className="text-sm text-[var(--color-text-muted)]">{item.category}</p>
      <h3 className="section-title mt-1 text-2xl text-[var(--color-text)]">{item.name}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-[var(--color-text-muted)]">{item.description}</p>
      {item.notes ? <p className="mt-2 text-sm text-[var(--color-text-muted)]">{item.notes}</p> : null}
      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <div className="text-sm text-[var(--color-text-muted)]">From</div>
          <div className="text-2xl font-semibold tabular-nums">${item.basePrice}</div>
        </div>
        <button
          type="button"
          data-customize-id={item.id}
          onClick={() => onCustomize(item)}
          className="btn-primary min-h-12 rounded-full px-5 text-sm font-medium"
        >
          Customize
        </button>
      </div>
      <p className="mt-3 text-sm text-[var(--color-text-muted)]">{lead}</p>
    </article>
  );
}
