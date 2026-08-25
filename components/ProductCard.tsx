'use client';

import { useRef, useEffect } from 'react';
import { MenuItem } from '@/lib/types';
import { Plus } from 'lucide-react';

interface ProductCardProps {
  item: MenuItem;
  onCustomize: (item: MenuItem) => void;
}

export function ProductCard({ item, onCustomize }: ProductCardProps) {
  const leadTime = item.leadTimeDays
    ? `${item.leadTimeDays}+ business days`
    : 'Short lead time';

  const buttonRef = useRef<HTMLButtonElement>(null);
  const onCustomizeRef = useRef(onCustomize);
  const itemRef = useRef(item);

  useEffect(() => {
    onCustomizeRef.current = onCustomize;
    itemRef.current = item;
  }, [onCustomize, item]);

  // Only the Customize button should open the configurator.
  // We attach native listeners ONLY to the button and guard against scroll gestures
  // (finger down + move + lift during list scrolling was causing unwanted opens).
  useEffect(() => {
    const btn = buttonRef.current;
    if (!btn) return;

    let startX = 0;
    let startY = 0;
    let moved = false;

    const SLIP_THRESHOLD = 30; // larger slop so that starting a scroll while finger is on the button does not count as a tap

    const recordStart = (e: Event) => {
      moved = false;
      const t = (e as any).touches ? (e as any).touches[0] : e;
      startX = t.clientX || 0;
      startY = t.clientY || 0;
    };

    const checkMove = (e: Event) => {
      const t = (e as any).touches ? (e as any).touches[0] : e;
      const x = t.clientX || 0;
      const y = t.clientY || 0;
      if (Math.abs(x - startX) > SLIP_THRESHOLD || Math.abs(y - startY) > SLIP_THRESHOLD) {
        moved = true;
      }
    };

    const fire = (source: string) => {
      const msg = `ProductCard ${source} fired for ${itemRef.current.name}`;
      if (process.env.NODE_ENV !== 'production') {
        console.log(msg);
        if (typeof window !== 'undefined' && (window as any).debugLog) (window as any).debugLog(msg);
      }
      onCustomizeRef.current(itemRef.current);
    };

    const getClient = (e: Event) => {
      // Prefer changedTouches for end events, fall back to the event itself
      const t = (e as TouchEvent).changedTouches?.[0] || (e as TouchEvent).touches?.[0] || (e as any);
      return { x: t.clientX || 0, y: t.clientY || 0 };
    };

    const makeHandler = (source: string) => (e: Event) => {
      // Always re-measure from this event's coordinates as a fallback.
      // This catches cases where move events were not delivered (browser took over scrolling).
      const { x, y } = getClient(e);
      const dx = Math.abs(x - startX);
      const dy = Math.abs(y - startY);
      if (moved || dx > SLIP_THRESHOLD || dy > SLIP_THRESHOLD) {
        return; // scroll/drag gesture (e.g. grabbing the button while starting to scroll the list) — do not open
      }
      // For touch events we must preventDefault to avoid ghost clicks / 300ms delay
      if (e.type.startsWith('touch') || e.type === 'pointerup') {
        (e as any).preventDefault?.();
      }
      (e as any).stopPropagation?.();
      fire(source);
    };

    const passive = { passive: true } as AddEventListenerOptions;
    const nonPassive = { passive: false } as AddEventListenerOptions;

    // Only the button is the trigger. Movement detection (with generous slop + cancel + end-event recheck)
    // prevents opens when the user starts scrolling while their finger happens to be on the button.
    btn.addEventListener('pointerdown', recordStart, passive);
    btn.addEventListener('touchstart', recordStart, passive);
    btn.addEventListener('pointermove', checkMove, passive);
    btn.addEventListener('touchmove', checkMove, passive);

    // If the platform cancels the gesture (very common once scrolling begins), treat it as non-tap.
    const markCancelled = () => { moved = true; };
    btn.addEventListener('pointercancel', markCancelled, passive);
    btn.addEventListener('touchcancel', markCancelled, passive);

    btn.addEventListener('touchend', makeHandler('btn-touchend'), nonPassive);
    btn.addEventListener('pointerup', makeHandler('btn-pointerup'), nonPassive);
    btn.addEventListener('click', makeHandler('btn-click'));

    return () => {
      btn.removeEventListener('pointerdown', recordStart);
      btn.removeEventListener('touchstart', recordStart);
      btn.removeEventListener('pointermove', checkMove);
      btn.removeEventListener('touchmove', checkMove);
      btn.removeEventListener('pointercancel', markCancelled);
      btn.removeEventListener('touchcancel', markCancelled);
      btn.removeEventListener('touchend', makeHandler('btn-touchend'));
      btn.removeEventListener('pointerup', makeHandler('btn-pointerup'));
      btn.removeEventListener('click', makeHandler('btn-click'));
    };
  }, []);

  return (
    <div 
      className="card group flex flex-col overflow-hidden rounded-2xl touch-manipulation"
    >
      {/* Image placeholder with nice gradient */}
      <div className="relative h-56 bg-gradient-to-br from-[#EDE4D8] via-[#F1EBE0] to-[#D4C5B0] flex items-center justify-center overflow-hidden">
        <div className="text-center px-6">
          <div className="mx-auto mb-3 h-12 w-12 rounded-full bg-white/60 flex items-center justify-center">
            <span className="text-2xl">🍰</span>
          </div>
          <p className="text-xs uppercase tracking-[2px] text-[#6B5646] font-medium">
            {item.category}
          </p>
        </div>
        {item.image && (
          <img
            src={item.image}
            alt={item.name}
            className="absolute inset-0 h-full w-full object-cover opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
          />
        )}
      </div>

      <div className="flex flex-1 flex-col p-6">
        <div className="flex-1">
          <h3 className="section-title text-2xl leading-tight tracking-tight">
            {item.name}
          </h3>
          <p className="mt-3 text-[15px] leading-relaxed text-[#6B5646]">
            {item.description}
          </p>

          {item.notes && (
            <p className="mt-3 text-xs text-[#6B5F52] italic border-l-2 border-[#D4C5B0] pl-3">
              {item.notes}
            </p>
          )}
        </div>

        <div 
          className="mt-4 flex items-center justify-between border-t border-[#E8DFD3] pt-4 min-h-[52px] touch-manipulation"
        >
          <div>
            <div className="text-xs uppercase tracking-widest text-[#8B6F4E]">Starting at</div>
            <div className="price text-3xl font-semibold tabular-nums tracking-tight text-[#3F2A1E]">
              ${item.basePrice}
            </div>
          </div>

          <button
            ref={buttonRef}
            type="button"
            data-customize-id={item.id}
            className="btn-primary flex items-center justify-center gap-2 rounded-full px-8 py-3 text-base font-medium active:scale-[0.985] touch-manipulation min-h-[52px] active:bg-[#4A5D4F] select-none"
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <Plus className="h-4 w-4" />
            Customize
          </button>
        </div>

        <div className="mt-3 text-[10px] uppercase tracking-[1.5px] text-[#8B6F4E]">
          {leadTime} • Min {item.minQuantity || 1}
        </div>
      </div>
    </div>
  );
}
