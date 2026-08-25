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
import { ConfiguredItem, CustomerInfo, InspirationImage } from '@/lib/types';
import { calculateLineTotal, formatBreakdownForSquare } from '@/lib/pricing';
import { getSecret } from '@/lib/secrets';
import { squareAutoPricing } from '@/lib/square-pricing';
import { deliveryFeeDollars, isUsableCheckoutEmail, isUsablePhone } from '@/lib/customer-validate';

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
    const body = await request.json();
    const { cartItems, customer, notes }: {
      cartItems: ConfiguredItem[];
      customer: CustomerInfo;
      notes?: string;
    } = body;

    if (!cartItems?.length) {
      return NextResponse.json({ error: 'Cart is empty' }, { status: 400 });
    }
    if (!customer?.name || !customer?.phone || !customer?.email) {
      return NextResponse.json({ error: 'Name, phone, and email are required' }, { status: 400 });
    }
    if (!isUsablePhone(customer.phone)) {
      return NextResponse.json({ error: 'Enter a real 10-digit phone number' }, { status: 400 });
    }
    if (!isUsableCheckoutEmail(customer.email)) {
      return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 });
    }

    // SECURITY CRITICAL (price tampering prevention):
    // Re-validate every line item against the *server* menuConfig + the customer's actual
    // selections. We never trust the `calculatedPrice` or `priceBreakdown` that the browser
    // computed. This also protects against localStorage menu overrides or hand-crafted POSTs.
    const verifiedCartItems: ConfiguredItem[] = [];
    for (const item of cartItems) {
      const menuItem = menuConfig.items.find((m) => m.id === item.menuItemId);
      if (!menuItem) {
        return NextResponse.json({ error: `Unknown menu item: ${item.menuItemId}` }, { status: 400 });
      }
      const recomputed = calculateLineTotal(menuItem, item.selections || {}, item.quantity || 1);
      if (Math.abs(recomputed.totalPrice - (item.calculatedPrice || 0)) > 0.02) {
        return NextResponse.json(
          { error: 'Price validation failed. Please refresh the page and re-add items to your cart.' },
          { status: 400 }
        );
      }
      verifiedCartItems.push({
        ...item,
        calculatedPrice: recomputed.totalPrice,
        priceBreakdown: recomputed.breakdown,
      });
    }

    const client = squareClient();
    const locationId = getSecret('SQUARE_LOCATION_ID');
    if (!client || !locationId) {
      const summary = buildPlainTextSummary(verifiedCartItems, customer, notes);
      return NextResponse.json({
        success: true,
        devMode: true,
        message: 'Square credentials not configured. Order summary generated.',
        orderId: 'DEV-' + Date.now(),
        summary,
        nextSteps: [
          'Add Square tokens in /admin (Connectors) or .env.local',
          'Use the Access Token, not the Application ID',
        ],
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

    // Use custom stringify to handle BigInt in the Square order response
    const jsonWithBigInt = (obj: any) => JSON.stringify(obj, (_key, value) =>
      typeof value === 'bigint' ? value.toString() : value
    );

    return new NextResponse(jsonWithBigInt({
      success: true,
      orderId: order?.id,
      order,
      pricing: autoPricing.catalog,
      summary: buildPlainTextSummary(verifiedCartItems, customer, notes),
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  } catch (error: any) {
    console.error('Square order creation failed:', error);
    // Do not leak internal error details to clients in production
    const isProd = process.env.NODE_ENV === 'production' || getSecret('SQUARE_ENVIRONMENT') === 'production';
    return NextResponse.json(
      {
        error: 'Failed to create Square order',
        details: isProd ? undefined : (error?.message || String(error)),
      },
      { status: 500 }
    );
  }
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
      lines.push(`   📸 Inspiration photos:`);
      item.inspirationImages.forEach((img: any, i: number) => {
        lines.push(`      ${i + 1}. ${img.dataUrl || img.url}`);
      });
    }
    lines.push('');
  });
  if (customer.notesToBakery || extraNotes) {
    lines.push('ADDITIONAL NOTES:');
    lines.push(customer.notesToBakery || extraNotes || '');
  }
  return lines.join('\n');
}
