'use client';

import { useEffect, useState } from 'react';
import { X, Edit2, Trash2, ArrowRight } from 'lucide-react';
import { ConfiguredItem } from '@/lib/types';
import { loadCart, removeFromCart, getCartTotals, clearCart } from '@/lib/cart';
import { menuConfig } from '@/lib/menu-config';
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
    if (isOpen) refresh();
  }, [isOpen]);

  const totals = getCartTotals(items);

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

  if (process.env.NODE_ENV !== 'production') {
    const msg = 'CartDrawer rendered with isOpen=true';
    console.log(msg);
    if (typeof window !== 'undefined' && (window as any).debugLog) (window as any).debugLog(msg);
  }

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D4C5B0] px-6 py-5">
          <div>
            <div className="text-xs uppercase tracking-[2px] text-[#5C6B57]">Your Order</div>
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
              <div className="mb-4 text-5xl opacity-40">🧁</div>
              <p className="text-lg text-[#6B5646]">Your cart is empty</p>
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
                      <div className="mt-0.5 text-sm text-[#6B5646]">
                        {item.quantity} × ${item.calculatedPrice / item.quantity} ={' '}
                        <span className="font-semibold text-[#3F2A1E]">
                          ${item.calculatedPrice.toFixed(2)}
                        </span>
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
                    <div className="mt-3 rounded-lg bg-white/70 p-2.5 text-xs italic text-[#5C4636]">
                      “{item.specialInstructions}”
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
                <span>Subtotal</span>
                <span className="tabular-nums">${totals.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#6B5646]">
                <span>Estimated tax (NC)</span>
                <span className="tabular-nums">${totals.estimatedTax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-[#D4C7B3] pt-2 text-lg font-semibold">
                <span>Total</span>
                <span className="tabular-nums">${totals.grandTotal.toFixed(2)}</span>
              </div>
            </div>

            <button
              onClick={onCheckout}
              className="btn-primary mt-5 flex h-14 w-full items-center justify-center gap-3 rounded-2xl text-base font-semibold"
            >
              Proceed to Checkout <ArrowRight className="h-5 w-5" />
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
