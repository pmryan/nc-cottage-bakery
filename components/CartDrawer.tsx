'use client';
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from 'react';
import { X, Edit2, Trash2, ArrowRight } from 'lucide-react';
import { ConfiguredItem } from '@/lib/types';
import { loadCart, removeFromCart, setLineQuantity, clearCart } from '@/lib/cart';
import { getActiveMenuConfig } from '@/lib/menu-config';
import { estimateOrder } from '@/lib/order-estimate';
import { toast } from 'sonner';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onEditItem: (item: ConfiguredItem) => void;
  onCheckout: () => void;
}

export function CartDrawer({ isOpen, onClose, onEditItem, onCheckout }: CartDrawerProps) {
  const [items, setItems] = useState<ConfiguredItem[]>([]);
  const [isRemoving, setIsRemoving] = useState<string | null>(null);

  function refresh() {
    const cart = loadCart();
    setItems(cart.items);
  }

  useEffect(() => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => setItems(loadCart().items));
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  let subtotal = 0;
  const lineLimit = Math.min(items.length, 40);
  for (let i = 0; i < lineLimit; i++) subtotal += items[i].calculatedPrice;
  const estimate = estimateOrder(subtotal, 'pickup');

  function handleRemove(id: string) {
    setIsRemoving(id);
    setTimeout(() => {
      removeFromCart(id);
      refresh();
      setIsRemoving(null);
      toast.info('Item removed from cart');
    }, 180);
  }

  function handleEdit(item: ConfiguredItem) {
    onEditItem(item);
    onClose();
  }

  function handleClear() {
    if (confirm('Clear entire cart?')) {
      clearCart();
      refresh();
      toast.info('Cart cleared');
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D4C5B0] px-6 py-5">
          <div>
            <div className="text-2xl font-semibold tracking-tight">Cart</div>
          </div>
          <button onClick={onClose} className="btn-ghost -mr-2 rounded-full p-3">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto p-6">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="text-lg text-[var(--color-text-muted)]">Your cart is empty</p>
              <p className="mt-1 text-sm text-[#8B6F4E]">
                Customize something delicious from the menu
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`cart-item rounded-2xl border border-[#D4C5B0] bg-[#F8F4EC] p-5 ${
                    isRemoving === item.id ? 'removing' : ''
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-medium leading-tight">{item.menuItemName}</div>
                      <div className="mt-2 flex items-center gap-2 text-sm">
                        <button
                          type="button"
                          aria-label={`Decrease ${item.menuItemName}`}
                          className="min-h-11 min-w-11 rounded-full border border-[var(--color-border)]"
                          onClick={() => {
                            setLineQuantity(item.id, item.quantity - 1, getActiveMenuConfig().items);
                            refresh();
                          }}
                        >
                          −
                        </button>
                        <span className="tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          aria-label={`Increase ${item.menuItemName}`}
                          className="min-h-11 min-w-11 rounded-full border border-[var(--color-border)]"
                          onClick={() => {
                            setLineQuantity(item.id, item.quantity + 1, getActiveMenuConfig().items);
                            refresh();
                          }}
                        >
                          +
                        </button>
                        <span className="font-semibold tabular-nums">${item.calculatedPrice.toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => handleEdit(item)}
                        className="btn-ghost rounded-lg p-2 hover:bg-white"
                        title="Edit"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleRemove(item.id)}
                        className="btn-ghost rounded-lg p-2 text-red-600 hover:bg-red-50 hover:text-red-700"
                        title="Remove"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Mini breakdown */}
                  {item.priceBreakdown.length > 1 && (
                    <div className="mt-3 border-t border-[#D4C5B0] pt-3 text-xs text-[#5C4636]">
                      {item.priceBreakdown.slice(1, 5).map((b, i) => (
                        <div key={i} className="flex justify-between py-px">
                          <span className="truncate pr-2">{b.label}</span>
                          <span className="tabular-nums">+${b.amount.toFixed(2)}</span>
                        </div>
                      ))}
                      {item.priceBreakdown.length > 5 && (
                        <div className="text-[10px] text-[#8B6F4E] mt-0.5">
                          +{item.priceBreakdown.length - 5} more customizations
                        </div>
                      )}
                    </div>
                  )}

                  {item.specialInstructions && (
                    <div className="mt-3 text-sm text-[var(--color-text-muted)]">
                      {item.specialInstructions}
                    </div>
                  )}

                  {/* Inspiration photos preview in cart */}
                  {item.inspirationImages && item.inspirationImages.length > 0 && (
                    <div className="mt-3">
                      <div className="text-[10px] uppercase tracking-widest text-[#6B5F52] mb-1.5">
                        {item.inspirationImages.length} inspiration photo{item.inspirationImages.length > 1 ? 's' : ''} attached
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        {item.inspirationImages.slice(0, 4).map((img, idx) => (
                          <img
                            key={idx}
                            src={img.dataUrl}
                            alt={img.name}
                            className="w-12 h-12 object-cover rounded border border-[#D4C5B0]"
                            title={img.name}
                            loading="lazy"
                          />
                        ))}
                        {item.inspirationImages.length > 4 && (
                          <div className="w-12 h-12 flex items-center justify-center text-[10px] bg-[#F1EBE0] rounded border border-[#D4C5B0] text-[#5C4636]">
                            +{item.inspirationImages.length - 4}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="border-t border-[#D4C5B0] bg-[#F8F4EC] p-6">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span>Items</span>
                <span className="tabular-nums">${estimate.subtotal.toFixed(2)}</span>
              </div>
              {estimate.tax > 0 ? (
                <div className="flex justify-between text-[var(--color-text-muted)]">
                  <span>{estimate.taxLabel}</span>
                  <span className="tabular-nums">${estimate.tax.toFixed(2)}</span>
                </div>
              ) : null}
              <div className="flex justify-between pt-2 text-lg font-semibold">
                <span>Estimated total</span>
                <span className="tabular-nums">${estimate.total.toFixed(2)}</span>
              </div>
            </div>
            {estimate.deliveryFee > 0 ? (
              <p className="mt-2 text-sm text-[var(--color-text-muted)]">
                Pickup total. Delivery adds ${estimate.deliveryFee.toFixed(0)} at checkout, and tax is recalculated.
              </p>
            ) : null}

            <button
              onClick={onCheckout}
              className="btn-primary mt-5 flex h-14 w-full items-center justify-center gap-3 rounded-full text-base font-semibold"
            >
              Checkout <ArrowRight className="h-5 w-5" />
            </button>

            <button onClick={handleClear} className="mt-3 w-full text-xs text-[#8B6F4E] hover:text-red-600">
              Clear cart
            </button>

            <p className="mt-4 text-center text-[10px] text-[#8B6F4E]">
              Final pricing, tax, and availability confirmed at checkout
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
