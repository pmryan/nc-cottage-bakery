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
    warning?: string;
  };
};

type CatalogRow = {
  id?: string;
  type?: string;
  isDeleted?: boolean | null;
  presentAtAllLocations?: boolean | null;
  presentAtLocationIds?: string[] | null;
  absentAtLocationIds?: string[] | null;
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
  } catch (error) {
    console.error('Square catalog list failed', types, error);
    return [];
  }
}

function appliesToLocation(obj: CatalogRow, locationId: string): boolean {
  if (obj.absentAtLocationIds?.includes(locationId)) return false;
  if (obj.presentAtAllLocations === false) {
    return Boolean(obj.presentAtLocationIds?.includes(locationId));
  }
  if (obj.presentAtLocationIds?.length) {
    return obj.presentAtLocationIds.includes(locationId);
  }
  return true;
}

/**
 * Square does not infer Dashboard "sales tax" onto ad-hoc Orders API lines.
 * `auto_apply_taxes` only works when Catalog TAX objects exist (and, for custom
 * amounts, have applies_to_custom_amounts). We always attach enabled location
 * taxes by catalog ID so custom bakery lines get the same rates as POS.
 */
export async function squareAutoPricing(
  client: SquareClient,
  locationId: string
): Promise<SquareAutoPricing> {
  const taxObjects = (await listCatalog(client, 'TAX')).filter(
    (obj) =>
      obj.type === 'TAX' &&
      obj.id &&
      !obj.isDeleted &&
      obj.taxData?.enabled !== false &&
      appliesToLocation(obj, locationId)
  );

  const taxes: Square.OrderLineItemTax[] | undefined =
    taxObjects.length > 0
      ? taxObjects.map((obj) => ({
          catalogObjectId: obj.id,
          uid: `tax-${obj.id}`.slice(0, 60),
          name: obj.taxData?.name || undefined,
          percentage: obj.taxData?.percentage || undefined,
          scope: 'ORDER',
          type: obj.taxData?.inclusionType === 'INCLUSIVE' ? 'INCLUSIVE' : 'ADDITIVE',
        }))
      : undefined;

  const serviceChargeObjects = (await listCatalog(client, 'SERVICE_CHARGE')).filter(
    (obj) =>
      obj.id &&
      !obj.isDeleted &&
      appliesToLocation(obj, locationId) &&
      (obj.type === 'SERVICE_CHARGE' || Boolean(obj.serviceChargeData))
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

  let warning: string | undefined;
  if (taxObjects.length === 0) {
    warning =
      'No enabled Catalog TAX objects for this Square location. auto_apply_taxes has nothing to apply. In the same environment as SQUARE_ENVIRONMENT (sandbox vs production), create a tax under Items → Taxes or Settings → Payments → Sales taxes, enable it for this location, and turn on “Applies to custom amounts”. Sandbox catalog is empty until you add taxes there.';
  }

  return {
    // Explicit catalog IDs are the reliable path for ad-hoc lines. Do not also
    // auto-apply those same taxes or Square will double them.
    pricingOptions: {
      autoApplyTaxes: taxObjects.length === 0,
      autoApplyDiscounts: true,
    },
    taxes,
    serviceCharges,
    catalog: {
      taxNames: taxObjects.map(
        (obj) => `${obj.taxData?.name || obj.id}${obj.taxData?.percentage ? ` ${obj.taxData.percentage}%` : ''}`
      ),
      serviceChargeNames: serviceChargeObjects.map(
        (obj) => obj.serviceChargeData?.name || obj.id || 'service charge'
      ),
      warning,
    },
  };
}
