import type { SquareClient } from 'square';
import type * as Square from 'square';

export type SquareAutoPricing = {
  pricingOptions: {
    autoApplyTaxes: boolean;
    autoApplyDiscounts: boolean;
  };
  taxes?: Square.OrderLineItemTax[];
  serviceCharges?: Square.OrderServiceCharge[];
  catalog: {
    taxNames: string[];
    serviceChargeNames: string[];
  };
};

type CatalogRow = {
  id?: string;
  type?: string;
  isDeleted?: boolean | null;
  taxData?: Square.CatalogTax | null;
  serviceChargeData?: { name?: string | null } | null;
};

async function listCatalog(client: SquareClient, types: string): Promise<CatalogRow[]> {
  const items: CatalogRow[] = [];
  try {
    const page = await client.catalog.list({ types });
    if (page && typeof (page as AsyncIterable<CatalogRow>)[Symbol.asyncIterator] === 'function') {
      for await (const obj of page as AsyncIterable<CatalogRow>) {
        items.push(obj);
      }
      return items;
    }
    const boxed = page as { data?: CatalogRow[]; objects?: CatalogRow[] };
    return boxed.data || boxed.objects || [];
  } catch {
    return [];
  }
}

/**
 * Ask Square to apply Dashboard/catalog taxes (and any catalog-backed service
 * charges) instead of sending a $0 tax line on ad-hoc custom bakery items.
 *
 * Taxes: `pricing_options.auto_apply_taxes` applies CatalogTax rows that
 * `applies_to_custom_amounts` (the default). Catalog-item-only taxes are
 * attached by ID so they still hit custom line items.
 *
 * Service charges: Square POS service charges are not auto-applied by the
 * Orders API. If the catalog exposes SERVICE_CHARGE objects we reference them.
 */
export async function squareAutoPricing(client: SquareClient): Promise<SquareAutoPricing> {
  const taxObjects = (await listCatalog(client, 'TAX')).filter(
    (obj) => obj.type === 'TAX' && !obj.isDeleted && obj.taxData?.enabled !== false
  );
  const customAmountTaxes = taxObjects.filter((obj) => obj.taxData?.appliesToCustomAmounts !== false);
  const catalogOnlyTaxes = taxObjects.filter((obj) => obj.taxData?.appliesToCustomAmounts === false);

  const pricingOptions = {
    autoApplyTaxes: customAmountTaxes.length > 0 || taxObjects.length === 0,
    autoApplyDiscounts: true,
  };
  const taxes: Square.OrderLineItemTax[] | undefined =
    catalogOnlyTaxes.length > 0
      ? catalogOnlyTaxes.map((obj) => ({
          catalogObjectId: obj.id,
          uid: `tax-${obj.id}`,
          scope: 'ORDER',
        }))
      : undefined;

  const serviceChargeObjects = (await listCatalog(client, 'SERVICE_CHARGE')).filter(
    (obj) => !obj.isDeleted && (obj.type === 'SERVICE_CHARGE' || Boolean(obj.serviceChargeData))
  );

  const serviceCharges: Square.OrderServiceCharge[] | undefined =
    serviceChargeObjects.length > 0
      ? serviceChargeObjects.map((obj) => ({
          catalogObjectId: obj.id,
          calculationPhase: 'SUBTOTAL_PHASE',
          taxable: true,
          scope: 'ORDER',
        }))
      : undefined;

  return {
    pricingOptions,
    taxes,
    serviceCharges,
    catalog: {
      taxNames: taxObjects.map((obj) => obj.taxData?.name || obj.id || 'tax'),
      serviceChargeNames: serviceChargeObjects.map(
        (obj) => obj.serviceChargeData?.name || obj.id || 'service charge'
      ),
    },
  };
}
