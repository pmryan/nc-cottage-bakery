/**
 * ═══════════════════════════════════════════════════════════════════════════════
 *                    YOUR BAKERY MENU CONFIGURATION
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * This is the SINGLE SOURCE OF TRUTH for your entire online menu and pricing.
 *
 * HOW TO EDIT (no coding degree required):
 * 1. Change prices, labels, descriptions freely.
 * 2. Add/remove questions inside any item's "questions" array.
 * 3. Use the "visibleIf" rules to create dependencies (see examples below).
 * 4. Every time you save this file, the site updates instantly in dev mode.
 *
 * CONDITION EXAMPLES (the magic that Square doesn't have):
 *   visibleIf: [ when.equals('size', '2-tier-6-8') ]
 *   visibleIf: [ when.includes('dietary', 'gluten-free') ]
 *   visibleIf: [ when.greaterThan('numTiers', 2) ]
 *
 * OPTION-LEVEL disabling:
 *   { value: 'red-velvet', label: 'Red Velvet', disabledIf: [when.equals('size', 'cupcakes-12')] }
 *
 * PRICE RULES:
 * - basePrice = starting price
 * - option.priceDelta = added/subtracted when that choice is picked
 * - question.priceDelta = flat fee when the question is answered (great for "Add edible image?")
 * - number.pricePerUnit = cost for every additional unit after the first (e.g. extra tiers)
 *
 * NC COTTAGE LAW REMINDERS:
 * - Keep descriptions accurate (you can't claim things that violate cottage rules)
 * - All custom orders should have realistic lead times
 * - Strongly encourage allergy disclosure
 */

import { MenuConfig } from './types';
import { when } from './conditions';
import { bakeryName, menuStorageKey, site } from './site';

// ═════════════════════════════════════════════════════════════════════════════
// PERSONALIZATION VIA ENVIRONMENT VARIABLES / site.json
// ═════════════════════════════════════════════════════════════════════════════
// Set these in .env.local (never commit) or overlay site.json / publicEnv.
// All use NEXT_PUBLIC_ so they are available on the client.

const resolvedBakeryName = process.env.NEXT_PUBLIC_BAKERY_NAME || bakeryName();

const tagline =
  process.env.NEXT_PUBLIC_TAGLINE ||
  site.tagline ||
  "Custom cakes and dipped treats from our North Carolina home kitchen";

const location =
  process.env.NEXT_PUBLIC_LOCATION || site.location || "North Carolina";

const contactPhone =
  process.env.NEXT_PUBLIC_CONTACT_PHONE || "(555) 000-0000";

const contactEmail =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@yourdomain.com";

const pickupAddress =
  process.env.NEXT_PUBLIC_PICKUP_ADDRESS || "By appointment only — North Carolina";

const cottageLawNotice =
  process.env.NEXT_PUBLIC_COTTAGE_LAW_NOTICE ||
  "This bakery operates under North Carolina cottage food laws. All items are made in a home kitchen that may also process common allergens. We cannot ship and do not offer interstate sales.";

export const menuConfig: MenuConfig = {
  bakeryName: resolvedBakeryName,
  tagline,
  location,
  contactPhone,
  contactEmail,
  pickupAddress,
  cottageLawNotice,

  items: [
    {
      id: "dozen-dipped-cookies",
      name: "Dozen Chocolate-Dipped Cookies",
      description:
        "A dozen home-baked cookies hand-dipped in chocolate. Made in our North Carolina cottage kitchen — local pickup or local delivery only.",
      category: "Dipped Treats",
      basePrice: 28,
      minQuantity: 1,
      leadTimeDays: 2,
      notes: "Sold by the dozen. 48-hour notice preferred. NC cottage food — no shipping.",
      questions: [
        {
          id: "cookieType",
          label: "Cookie type",
          type: "select",
          required: true,
          options: [
            { value: "chocolate-chip", label: "Chocolate chip" },
            { value: "sugar", label: "Sugar cookie" },
            { value: "oreo-style", label: "Sandwich cookie (Oreos)" },
          ],
        },
        {
          id: "coating",
          label: "Chocolate coating",
          type: "radio",
          required: true,
          options: [
            { value: "milk", label: "Milk chocolate" },
            { value: "dark", label: "Dark chocolate" },
            { value: "white", label: "White chocolate" },
          ],
        },
        {
          id: "preferredColors",
          label: "Preferred colors (up to 2)",
          type: "text",
          placeholder: "e.g. blush and gold, light blue",
          helpText: "We match drizzle and sprinkles to your colors when we can.",
        },
        {
          id: "addOns",
          label: "Add-ons (per dozen)",
          type: "multi",
          options: [
            { value: "drizzle", label: "Colored drizzle" },
            { value: "sprinkles", label: "Sprinkles" },
            { value: "edible-glitter", label: "Edible glitter", priceDelta: 4 },
            { value: "gift-box", label: "Gift box", priceDelta: 6 },
          ],
        },
        {
          id: "allergies",
          label: "Allergy or dietary notes",
          type: "textarea",
          placeholder: "List any allergies we should know about",
          helpText: "Our home kitchen also handles wheat, dairy, eggs, soy, and nuts.",
        },
      ],
    },
    {
      id: "custom-cake",
      name: "Custom Celebration Cake",
      description:
        "A made-to-order cake for birthdays, showers, and local celebrations. Decorated in our NC home kitchen. Pickup or local delivery only — we cannot ship.",
      category: "Custom Cakes",
      basePrice: 65,
      minQuantity: 1,
      leadTimeDays: 5,
      notes: "5–7 days notice for most designs. Complex themes may need more time. NC cottage food.",
      questions: [
        {
          id: "size",
          label: "Size",
          type: "select",
          required: true,
          options: [
            { value: "6-inch", label: "6-inch round (serves ~8)", priceDelta: 0 },
            { value: "8-inch", label: "8-inch round (serves ~16)", priceDelta: 20 },
            { value: "2-tier-6-8", label: "2-tier (6\" + 8\", serves ~24)", priceDelta: 55 },
          ],
        },
        {
          id: "flavor",
          label: "Cake flavor",
          type: "select",
          required: true,
          options: [
            { value: "vanilla", label: "Vanilla" },
            { value: "chocolate", label: "Chocolate" },
            { value: "funfetti", label: "Funfetti" },
            { value: "red-velvet", label: "Red velvet", disabledIf: [when.equals("size", "2-tier-6-8")] },
          ],
        },
        {
          id: "frosting",
          label: "Frosting",
          type: "select",
          required: true,
          options: [
            { value: "vanilla-buttercream", label: "Vanilla buttercream" },
            { value: "chocolate-buttercream", label: "Chocolate buttercream" },
            { value: "cream-cheese", label: "Cream cheese" },
          ],
        },
        {
          id: "tierFillings",
          label: "Filling for each tier",
          type: "textarea",
          placeholder: "e.g. 8-inch chocolate ganache, 6-inch strawberry",
          helpText: "Shown only for two-tier cakes.",
          visibleIf: [when.equals("size", "2-tier-6-8")],
        },
        {
          id: "dietary",
          label: "Dietary needs",
          type: "multi",
          options: [
            { value: "none", label: "None" },
            { value: "gluten-free", label: "Gluten-free flour (when available)", priceDelta: 12 },
            { value: "nut-free-request", label: "Please avoid tree nuts in this cake" },
          ],
          helpText: "A home kitchen cannot guarantee a fully allergen-free space.",
        },
        {
          id: "gfNote",
          label: "Gluten-free notes",
          type: "text",
          placeholder: "Celiac vs. preference, other details",
          visibleIf: [when.includes("dietary", "gluten-free")],
        },
        {
          id: "design",
          label: "Design & colors",
          type: "textarea",
          placeholder: "Theme, colors, wording on the cake…",
        },
        {
          id: "eventDate",
          label: "Needed-by date",
          type: "date",
          required: true,
        },
        {
          id: "allergies",
          label: "Allergy disclosure",
          type: "textarea",
          placeholder: "List allergies for anyone who will eat this cake",
          helpText: "Required so we can flag ingredients. We still bake in a shared home kitchen.",
        },
      ],
    },
  ],
};

export default menuConfig;

/**
 * Returns the active menu config.
 * If the bakery owner has made edits in the Admin panel, those are used (from localStorage).
 * Otherwise falls back to the default baked-in config.
 *
 * This is what makes quick non-coder edits possible.
 */
export function getActiveMenuConfig(): MenuConfig {
  if (typeof window === 'undefined') return menuConfig;

  try {
    const saved = localStorage.getItem(menuStorageKey());
    if (saved) {
      const parsed = JSON.parse(saved) as MenuConfig;
      // Basic validation
      if (parsed && Array.isArray(parsed.items)) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Could not load saved menu config from localStorage');
  }
  return menuConfig;
}

/**
 * Saves a new menu config (used by the Admin editor).
 */
export function saveMenuConfig(config: MenuConfig): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(menuStorageKey(), JSON.stringify(config));
}

/**
 * Resets to the original default menu.
 */
export function resetMenuConfig(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(menuStorageKey());
}
