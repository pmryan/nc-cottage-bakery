/**
 * Square Orders API route.
 *
 * This is the production-ready foundation for sending beautifully itemized
 * custom orders into your Square account.
 *
 * What it does today:
 * - Accepts the exact cart + customer data from the frontend
 * - Creates a DRAFT order in Square with rich line items + notes
 * - Returns the order ID so the frontend can complete payment
 *
 * Next steps you can add later:
 * - Attach fulfillments (PICKUP)
 * - Use Square Web Payments SDK on the frontend to take the card
 * - Create a Payment Link instead of embedding payments
 * - Add inventory adjustments if you start using Square Catalog
 */

import { NextRequest, NextResponse } from 'next/server';
import { SquareClient, SquareEnvironment } from 'square';
import { menuConfig } from '@/lib/menu-config';
import { ConfiguredItem, CustomerInfo } from '@/lib/types';
import { calculateLineTotal, formatBreakdownForSquare } from '@/lib/pricing';
import { getSecret } from '@/lib/secrets';
import { squareAutoPricing } from '@/lib/square-pricing';
import { deliveryFeeDollars, isUsableCheckoutEmail, isUsablePhone } from '@/lib/customer-validate';
import { appendEvent, hashEmail } from '@/lib/analytics';
import { estimateOrder } from '@/lib/order-estimate';
import { clientIp, isAllowedOrigin, rateLimit } from '@/lib/rate-limit';
import { storagePrefix } from '@/lib/site';

const MAX_LINES = 20;
const MAX_QTY = 24;
const MAX_TEXT = 800;

export const runtime = 'nodejs';

function squareClient() {
  const token = getSecret('SQUARE_ACCESS_TOKEN');
  const environment = (getSecret('SQUARE_ENVIRONMENT') || 'sandbox') as 'sandbox' | 'production';
  if (!token) return null;
  return new SquareClient({
    token,
    environment: environment === 'production' ? SquareEnvironment.Production : SquareEnvironment.Sandbox,
  });
}

export async function POST(request: NextRequest) {
  try {
    if (!isAllowedOrigin(request)) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
    }
    if (rateLimit(`order:${clientIp(request)}`, 10, 60_000)) {
      return NextResponse.json({ error: 'Too many order requests. Wait a minute.' }, { status: 429 });
    }

    const body = await request.json();
    const { cartItems, customer, notes }: {
      cartItems: ConfiguredItem[];
      customer: CustomerInfo;
      notes?: string;
    } = body;

    if (!Array.isArray(cartItems) || cartItems.length === 0 || cartItems.length > MAX_LINES) {
      return NextResponse.json({ error: 'Cart is empty or too large' }, { status: 400 });
    }
    if (!customer?.name || !customer?.phone || !customer?.email) {
      return NextResponse.json({ error: 'Name, phone, and email are required' }, { status: 400 });
    }
    if (customer.name.length > 120 || customer.email.length > 254 || customer.phone.length > 30) {
      return NextResponse.json({ error: 'Customer details are too long' }, { status: 400 });
    }
    if (!isUsablePhone(customer.phone)) {
      return NextResponse.json({ error: 'Enter a real 10-digit phone number' }, { status: 400 });
    }
    if (!isUsableCheckoutEmail(customer.email)) {
      return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 });
    }
    if ((customer.notesToBakery && customer.notesToBakery.length > MAX_TEXT) || (notes && notes.length > MAX_TEXT)) {
      return NextResponse.json({ error: 'Notes are too long' }, { status: 400 });
    }
    if (customer.deliveryAddress && customer.deliveryAddress.length > 300) {
      return NextResponse.json({ error: 'Address is too long' }, { status: 400 });
    }

    // SECURITY CRITICAL (price tampering prevention):
    // Re-validate every line item against the *server* menuConfig + the customer's actual
    // selections. We never trust the `calculatedPrice` or `priceBreakdown` that the browser
    // computed. This also protects against localStorage menu overrides or hand-crafted POSTs.
    const verifiedCartItems: ConfiguredItem[] = [];
    const lineLimit = Math.min(cartItems.length, MAX_LINES);
    for (let i = 0; i < lineLimit; i++) {
      const item = cartItems[i];
      const quantity = Math.floor(Number(item.quantity) || 0);
      if (quantity < 1 || quantity > MAX_QTY) {
        return NextResponse.json({ error: 'Quantity is out of range' }, { status: 400 });
      }
      const menuItem = menuConfig.items.find((m) => m.id === item.menuItemId);
      if (!menuItem) {
        return NextResponse.json({ error: 'Unknown menu item' }, { status: 400 });
      }
      const recomputed = calculateLineTotal(menuItem, item.selections || {}, quantity);
      if (Math.abs(recomputed.totalPrice - (item.calculatedPrice || 0)) > 0.02) {
        return NextResponse.json(
          { error: 'Price validation failed. Please refresh the page and re-add items to your cart.' },
          { status: 400 }
        );
      }
      verifiedCartItems.push({
        ...item,
        quantity,
        calculatedPrice: recomputed.totalPrice,
        priceBreakdown: recomputed.breakdown,
        inspirationImages: undefined,
      });
    }

    const client = squareClient();
    const locationId = getSecret('SQUARE_LOCATION_ID');
    const environment = getSecret('SQUARE_ENVIRONMENT') || 'sandbox';
    if (environment === 'production' && process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') {
      return NextResponse.json(
        { error: 'Production Square credentials are not used on preview deployments.' },
        { status: 403 },
      );
    }
    if (!client || !locationId) {
      const orderId = `DEV-${Date.now()}`;
      await recordOrder(orderId, true, verifiedCartItems, customer);
      return NextResponse.json({
        success: true,
        devMode: true,
        message: 'Square credentials are not configured. No charge was made.',
        orderId,
        summary: buildPlainTextSummary(verifiedCartItems, customer, notes),
      });
    }

    // Build Square line items using SERVER-AUTHORITATIVE prices (never the client values)
    const lineItems = verifiedCartItems.map((item) => {
      const note = formatBreakdownForSquare(
        item.menuItemName,
        item.quantity,
        item.calculatedPrice / item.quantity,
        item.priceBreakdown,
        item.specialInstructions
      );

      return {
        name: item.menuItemName,
        quantity: String(item.quantity),
        basePriceMoney: {
          amount: BigInt(Math.round((item.calculatedPrice / item.quantity) * 100)),
          currency: 'USD' as const,
        },
        note: note.substring(0, 2000), // Square limit
        metadata: {
          menuItemId: item.menuItemId,
          cartLineId: item.id,
        },
      };
    });

    if (customer.pickupOrDelivery === 'delivery') {
      const fee = deliveryFeeDollars();
      if (fee > 0) {
        lineItems.push({
          name: 'Local delivery',
          quantity: '1',
          basePriceMoney: {
            amount: BigInt(Math.round(fee * 100)),
            currency: 'USD' as const,
          },
          note: 'Local delivery',
          metadata: { menuItemId: 'delivery-fee', cartLineId: 'delivery-fee' },
        });
      }
    }

    const autoPricing = await squareAutoPricing(client, locationId);

    // Create the order as DRAFT so we can attach payment later
    const { order } = await client.orders.create({
      idempotencyKey: `bakery-order-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      order: {
        locationId,
        state: 'DRAFT',
        lineItems,
        pricingOptions: autoPricing.pricingOptions,
        ...(autoPricing.taxes ? { taxes: autoPricing.taxes } : {}),
        ...(autoPricing.serviceCharges ? { serviceCharges: autoPricing.serviceCharges } : {}),
        fulfillments: [
          customer.pickupOrDelivery === 'pickup'
            ? {
                type: 'PICKUP' as const,
                state: 'PROPOSED' as const,
                pickupDetails: {
                  recipient: {
                    displayName: customer.name,
                    emailAddress: customer.email,
                    phoneNumber: customer.phone,
                  },
                  pickupAt: customer.eventDate
                    ? new Date(customer.eventDate).toISOString()
                    : new Date(Date.now() + 1000 * 3600 * 24 * 3).toISOString(),
                  note: customer.notesToBakery || notes || undefined,
                },
              }
            : {
                type: 'SHIPMENT' as const,
                state: 'PROPOSED' as const,
                shipmentDetails: {
                  recipient: {
                    displayName: customer.name,
                    emailAddress: customer.email,
                    phoneNumber: customer.phone,
                  },
                  shippingNote: [customer.deliveryAddress, customer.notesToBakery || notes]
                    .filter(Boolean)
                    .join('\n') || undefined,
                },
              },
        ],
        metadata: {
          source: 'nc-cottage-bakery',
          customerEmail: customer.email,
        },
      },
    });

    const orderId = order?.id || '';
    await recordOrder(orderId, false, verifiedCartItems, customer);
    return NextResponse.json({
      success: true,
      devMode: false,
      orderId,
      summary: buildPlainTextSummary(verifiedCartItems, customer, notes),
    });
  } catch (error: unknown) {
    console.error('Square order creation failed');
    const isProd = process.env.NODE_ENV === 'production' || getSecret('SQUARE_ENVIRONMENT') === 'production';
    const message = error instanceof Error ? error.message : '';
    return NextResponse.json(
      {
        error: 'Failed to create Square order',
        details: isProd ? undefined : message.slice(0, 300),
      },
      { status: 500 },
    );
  }
}

async function recordOrder(
  orderId: string,
  devMode: boolean,
  items: ConfiguredItem[],
  customer: CustomerInfo,
) {
  let subtotal = 0;
  const lines: { id: string; name: string; quantity: number }[] = [];
  const limit = Math.min(items.length, MAX_LINES);
  for (let i = 0; i < limit; i++) {
    subtotal += items[i].calculatedPrice;
    lines.push({
      id: items[i].menuItemId,
      name: items[i].menuItemName.slice(0, 80),
      quantity: items[i].quantity,
    });
  }
  const delivery = customer.pickupOrDelivery === 'delivery' ? deliveryFeeDollars() : 0;
  const estimate = estimateOrder(subtotal, customer.pickupOrDelivery === 'delivery' ? 'delivery' : 'pickup');
  await appendEvent({
    v: 1,
    type: 'order_placed',
    at: new Date().toISOString(),
    tenant: storagePrefix(),
    orderId: orderId.slice(0, 80),
    devMode,
    totalCents: Math.round((estimate.subtotal + delivery) * 100),
    eventDate: customer.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(customer.eventDate) ? customer.eventDate : undefined,
    emailHash: hashEmail(customer.email),
    items: lines,
  });
}

function buildPlainTextSummary(
  items: ConfiguredItem[],
  customer: CustomerInfo,
  extraNotes?: string
): string {
  const lines: string[] = [];
  lines.push(`${menuConfig.bakeryName} — ORDER`);
  lines.push(`Customer: ${customer.name}  |  ${customer.phone}  |  ${customer.email}`);
  if (customer.eventDate) lines.push(`Needed: ${customer.eventDate}`);
  lines.push(`Fulfillment: ${customer.pickupOrDelivery}`);
  if (customer.deliveryAddress) lines.push(`Address: ${customer.deliveryAddress}`);
  lines.push('');
  items.forEach((item, i) => {
    lines.push(`${i + 1}. ${item.quantity}× ${item.menuItemName} — $${item.calculatedPrice.toFixed(2)}`);
    item.priceBreakdown.slice(1).forEach((b) => {
      lines.push(`   • ${b.label}  ${b.amount >= 0 ? '+' : ''}$${b.amount.toFixed(2)}`);
    });
    if (item.specialInstructions) lines.push(`   Notes: ${item.specialInstructions}`);
    if (item.inspirationImages && item.inspirationImages.length > 0) {
      lines.push(`   Photos attached: ${item.inspirationImages.length}`);
    }
    lines.push('');
  });
  if (customer.notesToBakery || extraNotes) {
    lines.push('ADDITIONAL NOTES:');
    lines.push(customer.notesToBakery || extraNotes || '');
  }
  return lines.join('\n');
}
