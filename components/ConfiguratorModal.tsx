'use client';
/* eslint-disable @next/next/no-img-element */

import { useState, useMemo, useEffect } from 'react';
import { X, ShoppingCart } from 'lucide-react';
import { MenuItem, AnswerValue, ConfiguredItem, InspirationImage } from '@/lib/types';
import { isQuestionVisible } from '@/lib/conditions';
import { calculateConfiguredPrice } from '@/lib/pricing';
import { QuestionRenderer } from './QuestionRenderer';
import { addToCart, updateCartItem } from '@/lib/cart';
import { toast } from 'sonner';

interface ConfiguratorModalProps {
  item: MenuItem | null;
  existingCartItem?: ConfiguredItem; // if editing
  onClose: () => void;
  onAddedToCart?: () => void;
}

export function ConfiguratorModal({
  item,
  existingCartItem,
  onClose,
  onAddedToCart,
}: ConfiguratorModalProps) {
  const isEditing = !!existingCartItem;

  const [selections, setSelections] = useState<Record<string, AnswerValue>>({});
  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [inspirationImages, setInspirationImages] = useState<InspirationImage[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Initialize from existing cart item or defaults
  useEffect(() => {
    if (!item) return;
    const frame = requestAnimationFrame(() => {
      if (existingCartItem) {
        setSelections(existingCartItem.selections);
        setQuantity(existingCartItem.quantity);
        setSpecialInstructions(existingCartItem.specialInstructions || '');
        setInspirationImages(existingCartItem.inspirationImages || []);
        return;
      }
      const defaults: Record<string, AnswerValue> = {};
      const limit = Math.min(item.questions.length, 40);
      for (let i = 0; i < limit; i++) {
        const question = item.questions[i];
        if (question.defaultValue !== undefined) defaults[question.id] = question.defaultValue;
        else if (question.type === 'multi') defaults[question.id] = [];
        else if (question.type === 'checkbox') defaults[question.id] = false;
      }
      setSelections(defaults);
      setQuantity(item.minQuantity || 1);
      setSpecialInstructions('');
      setFieldErrors({});
    });
    return () => cancelAnimationFrame(frame);
  }, [item, existingCartItem]);

  // Live price calculation (re-runs whenever selections or quantity change)
  const priceCalc = useMemo(() => {
    if (!item) return null;
    return calculateConfiguredPrice(item, selections);
  }, [item, selections]);

  const lineTotal = useMemo(() => {
    if (!priceCalc) return 0;
    return Math.round(priceCalc.unitPrice * quantity * 100) / 100;
  }, [priceCalc, quantity]);

  const visibleQuestions = useMemo(() => {
    if (!item) return [];
    return item.questions.filter((q) => isQuestionVisible(q, selections));
  }, [item, selections]);

  function updateSelection(questionId: string, value: AnswerValue) {
    setSelections((prev) => ({ ...prev, [questionId]: value }));
    setFieldErrors((prev) => {
      if (!prev[questionId]) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Real Cloud Image Uploads (Vercel Blob)
  // ───────────────────────────────────────────────────────────────────────────
  const MAX_IMAGE_SIZE = 4 * 1024 * 1024; // 4MB
  const MAX_IMAGES = 4;
  const [isUploadingImages, setIsUploadingImages] = useState(false);

  async function uploadFileToCloud(file: File): Promise<InspirationImage | null> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      const err = await res.json();
      toast.error(err.error || `Failed to upload ${file.name}`);
      return null;
    }

    return await res.json();
  }

  async function handleImageFiles(fileList: FileList | null) {
    if (!fileList) return;

    const files = Array.from(fileList).filter((file) => {
      if (!file.type.startsWith('image/')) {
        toast.error(`${file.name} is not an image`);
        return false;
      }
      if (file.size > MAX_IMAGE_SIZE) {
        toast.error(`${file.name} is too large (max 4MB)`);
        return false;
      }
      return true;
    });

    const remaining = MAX_IMAGES - inspirationImages.length;
    if (files.length > remaining) {
      toast.error(`You can only add ${remaining} more photo${remaining === 1 ? '' : 's'} (max 4 total)`);
      files.splice(remaining);
    }

    if (files.length === 0) return;

    setIsUploadingImages(true);

    const uploadPromises = files.map(uploadFileToCloud);
    const results = await Promise.all(uploadPromises);

    const successful = results.filter((r): r is InspirationImage => r !== null);

    if (successful.length > 0) {
      setInspirationImages((prev) => [...prev, ...successful]);
      toast.success(`${successful.length} photo${successful.length > 1 ? 's' : ''} uploaded`);
    }

    setIsUploadingImages(false);
  }

  function handleImageDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    handleImageFiles(e.dataTransfer.files);
  }

  function removeImage(index: number) {
    setInspirationImages((prev) => prev.filter((_, i) => i !== index));
  }

  function validate(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!item) return errors;
    const limit = Math.min(visibleQuestions.length, 40);
    for (let i = 0; i < limit; i++) {
      const q = visibleQuestions[i];
      if (!q.required) continue;
      const val = selections[q.id];
      const empty =
        val === undefined || val === null || val === '' ||
        (Array.isArray(val) && val.length === 0) ||
        (typeof val === 'number' && val <= 0);
      if (empty) errors[q.id] = 'Add this to continue.';
    }
    const minQty = item.minQuantity || 1;
    if (quantity < minQty) errors.quantity = `Minimum is ${minQty}.`;
    return errors;
  }

  async function handleAddToCart() {
    if (!item || !priceCalc) return;

    const errors = validate();
    setFieldErrors(errors);
    const firstId = Object.keys(errors)[0];
    if (firstId) {
      document.getElementById(firstId === 'quantity' ? 'question-quantity' : `question-${firstId}`)?.scrollIntoView({ block: 'center' });
      return;
    }

    setIsAdding(true);

    try {
      const breakdown = priceCalc.breakdown;

      const configured: Omit<ConfiguredItem, 'id' | 'addedAt'> = {
        menuItemId: item.id,
        menuItemName: item.name,
        quantity,
        basePrice: item.basePrice,
        calculatedPrice: lineTotal,
        selections: { ...selections },
        priceBreakdown: breakdown,
        specialInstructions: specialInstructions.trim() || undefined,
        inspirationImages: inspirationImages.length > 0 ? inspirationImages : undefined,
      };

      if (isEditing && existingCartItem) {
        updateCartItem(existingCartItem.id, {
          ...configured,
          id: existingCartItem.id,
          addedAt: existingCartItem.addedAt,
        });
      } else {
        addToCart(configured);
      }

      try {
        sessionStorage.setItem('bakery-just-added', `${quantity} × ${item.name}`);
      } catch {
        // the checkout page still works without the note
      }
      fetch('/api/analytics/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'add_to_cart',
          path: '/',
          itemId: item.id,
          itemName: item.name,
        }),
        keepalive: true,
      }).catch(() => undefined);
      onAddedToCart?.();
      onClose();
    } catch {
      toast.error('Something went wrong adding to cart');
    } finally {
      setIsAdding(false);
    }
  }

  if (!item) return null;

  const mentionsDiet = visibleQuestions.some((question) => /diet|allerg/i.test(`${question.id} ${question.label}`));

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-start sm:justify-center sm:p-4 sm:pt-8"
         style={{ height: '100dvh' }}>
      <div className="modal w-full max-w-none rounded-t-3xl bg-white shadow-2xl sm:max-w-3xl sm:rounded-3xl flex flex-col overflow-hidden"
           style={{ maxHeight: 'calc(100dvh - env(safe-area-inset-bottom) - 8px)', height: 'auto' }}>
        {/* Mobile bottom sheet handle */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="h-1.5 w-10 rounded-full bg-[#D4C5B0]" />
        </div>
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#D4C5B0] px-8 py-6">
          <div>
            <div className="text-sm text-[var(--color-text-muted)]">
              {item.category}
            </div>
            <h2 className="section-title mt-1 text-3xl tracking-[-0.025em]">{item.name}</h2>
          </div>
          <button
            onClick={onClose}
            className="btn-ghost -mr-2 -mt-2 rounded-full p-3"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-8 p-8 md:grid-cols-5 overflow-y-auto flex-1 min-h-0 overscroll-contain touch-pan-y">
          {/* Questions Column */}
          <div className="md:col-span-3 space-y-1">
            <p className="mb-4 text-sm text-[var(--color-text-muted)]">
              The price updates as you choose options.
            </p>

            <div className="question-group" id="question-quantity">
              <label className="text-[15px] font-medium">
                Quantity <span className="text-[var(--color-primary)]">*</span>
              </label>
              <div className="mt-2 flex items-center gap-3">
                <input
                  type="number"
                  min={item.minQuantity || 1}
                  className="w-24 rounded-xl px-4 py-2.5 text-lg font-semibold"
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                />
                <span className="text-sm text-[var(--color-text-muted)]">
                  minimum {item.minQuantity || 1}
                  {item.leadTimeDays ? ` · ${item.leadTimeDays}+ day lead time` : ''}
                </span>
              </div>
              {fieldErrors.quantity ? <p className="mt-2 text-sm text-red-700">{fieldErrors.quantity}</p> : null}
            </div>

            {item.questions.map((question) => (
              <QuestionRenderer
                key={question.id}
                question={question}
                value={selections[question.id]}
                onChange={(val) => updateSelection(question.id, val)}
                allSelections={selections}
                error={fieldErrors[question.id]}
              />
            ))}

            {/* Special instructions — always at the end */}
            <div className="question-group mt-2">
              <label className="text-[15px] font-medium">Anything else we should know?</label>
              <textarea
                className="mt-3 w-full rounded-xl px-4 py-3 text-[15px] min-h-[86px]"
                placeholder="Colors, timing, or a note for the kitchen"
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
              />
            </div>

            {/* INSPIRATION PHOTO UPLOAD — Very useful for custom cakes */}
            <div className="question-group mt-2">
              <label className="text-[15px] font-medium flex items-center gap-2">
                Inspiration / Reference Photos
                <span className="text-xs font-normal text-[#6B5F52]">(optional but very helpful)</span>
              </label>
              <p className="text-xs text-[#6B5F52] mt-1 mb-3">
                Upload photos of styles, colors, themes, or cakes you love. We’ll use these as guidance.
              </p>

              {/* Upload Zone - Improved mobile + warnings */}
              <div
                onDragOver={(e) => { e.preventDefault(); }}
                onDrop={handleImageDrop}
                className="border-2 border-dashed border-[#D4C5B0] rounded-2xl p-5 sm:p-6 text-center active:bg-[#F1EBE0] hover:border-[#5C6B57] transition cursor-pointer bg-[#F8F4EC] touch-manipulation disabled:opacity-60"
                onClick={() => !isUploadingImages && document.getElementById('inspiration-upload')?.click()}
              >
                <div className="text-sm font-medium text-[#2F2A25]">
                  {isUploadingImages ? 'Uploading...' : 'Tap or drop photos here'}
                </div>
                <div className="text-[11px] text-[#6B5F52] mt-1 leading-tight">
                  JPG / PNG / WebP • Max 4MB each<br />
                  <span className="font-semibold text-[#5C6B57]">Maximum 4 photos total</span>
                </div>
                <input
                  id="inspiration-upload"
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={isUploadingImages}
                  onChange={(e) => handleImageFiles(e.target.files)}
                />
              </div>

              {inspirationImages.length >= 1 && (
                <p className="text-[11px] text-center mt-2 text-[#6B5F52]">
                  {inspirationImages.length} / {MAX_IMAGES} photos uploaded
                </p>
              )}

              {/* Previews - Better mobile experience */}
              {inspirationImages.length > 0 && (
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {inspirationImages.map((img, index) => (
                    <div key={index} className="relative group rounded-2xl overflow-hidden border border-[#D4C5B0] aspect-square">
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                      <button
                        type="button"
                        onClick={() => removeImage(index)}
                        className="absolute top-2 right-2 bg-black/75 text-white text-xs px-2.5 py-1 rounded-full active:scale-95 touch-manipulation"
                        aria-label="Remove photo"
                      >
                        Remove
                      </button>
                      <div className="absolute bottom-0 left-0 right-0 bg-black/65 text-white text-[10px] px-2 py-1 truncate">
                        {img.name.length > 18 ? img.name.slice(0, 16) + '…' : img.name}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Live Price + Summary Sidebar */}
          <div className="md:col-span-2">
            <div className="sticky top-6 space-y-5">
              <div>
                <div className="text-sm text-[var(--color-text-muted)]">Price</div>

                {priceCalc && (
                  <>
                    <div className="mt-2 space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span>Each</span>
                        <span className="tabular-nums">${priceCalc.unitPrice.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Quantity</span>
                        <span className="tabular-nums">{quantity}</span>
                      </div>
                      <div className="flex justify-between text-lg font-semibold">
                        <span>Line total</span>
                        <span className="tabular-nums">${lineTotal.toFixed(2)}</span>
                      </div>
                    </div>

                    {/* Breakdown */}
                    {priceCalc.breakdown.length > 1 && (
                      <div className="mt-4 space-y-1.5 text-sm">
                        {priceCalc.breakdown.map((line, idx) => (
                          <div key={idx} className="flex justify-between text-[#5C4636]">
                            <span>{line.label}</span>
                            <span className="tabular-nums font-medium">
                              {line.amount > 0 ? '+' : ''}
                              ${line.amount.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Cottage law reminder */}
              <p className="text-sm leading-relaxed text-[var(--color-text-muted)]">
                Made in a home kitchen.
                {mentionsDiet ? ' Check the allergy notes above before you add this.' : ''}
              </p>

              {/* Actions */}
              <div className="flex flex-col gap-3 pt-2">
                <button
                  onClick={handleAddToCart}
                  disabled={isAdding}
                  className="btn-primary flex h-14 w-full items-center justify-center gap-3 rounded-2xl text-base font-semibold disabled:opacity-60"
                >
                  <ShoppingCart className="h-5 w-5" />
                  {isEditing
                    ? `Update Cart — $${lineTotal.toFixed(2)}`
                    : `Add to Cart — $${lineTotal.toFixed(2)}`}
                </button>

                <button onClick={onClose} className="btn-secondary h-12 rounded-2xl text-sm font-medium">
                  Cancel
                </button>
              </div>

              <p className="text-sm text-[var(--color-text-muted)]">
                The total changes when the options change.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
