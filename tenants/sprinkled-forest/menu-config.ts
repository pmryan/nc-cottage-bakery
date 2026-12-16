/**
 * Sprinkled Forest menu. Applied over the platform by scripts/apply-site-config.mjs.
 * Brand and contact come from site.json, not from this file.
 */
import { menuStorageKey, profile } from '@/lib/site';
import { MenuConfig, MenuItem, Question } from '@/lib/types';

function addOnQuestion(helpText: string): Question {
  return {
    id: 'addOns',
    label: 'Add-ons',
    type: 'multi',
    helpText,
    options: [
      { value: 'drizzle', label: 'Drizzle' },
      { value: 'sprinkles', label: 'Sprinkles' },
      { value: 'character-theme', label: 'Character or theme details', priceDelta: 8 },
      { value: 'metallic-accents', label: 'Metallic gold or silver accents', priceDelta: 6 },
      { value: 'glitter-shimmer', label: 'Edible glitter', priceDelta: 5 },
      { value: 'ribbon', label: 'Ribbon', priceDelta: 6 },
    ],
  };
}

const colors: Question = {
  id: 'preferredColors',
  label: 'Colors',
  type: 'text',
  placeholder: 'Up to two colors',
  helpText: 'We match the chocolate and decorations when we can.',
};

const packaging: Question = {
  id: 'packaging',
  label: 'Packaging',
  type: 'select',
  options: [
    { value: 'standard', label: 'Standard bakery packaging' },
    { value: 'premium', label: 'Premium gift packaging' },
  ],
};

function treat(item: Omit<MenuItem, 'questions' | 'category'> & { packaging?: 'standard-only' }): MenuItem {
  const pack = item.packaging === 'standard-only'
    ? { ...packaging, options: packaging.options?.slice(0, 1) }
    : packaging;
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    category: 'Dipped Sweet Treats',
    basePrice: item.basePrice,
    minQuantity: item.minQuantity,
    leadTimeDays: item.leadTimeDays,
    notes: item.notes,
    questions: [colors, addOnQuestion('Priced per dozen.'), pack],
  };
}

const flavors: Question = {
  id: 'flavor',
  label: 'Flavor',
  type: 'select',
  required: true,
  options: [
    { value: 'vanilla', label: 'Vanilla' },
    { value: 'chocolate', label: 'Chocolate' },
    { value: 'strawberry', label: 'Strawberry' },
    { value: 'funfetti', label: 'Funfetti' },
  ],
};

const frosting: Question = {
  id: 'frosting',
  label: 'Frosting',
  type: 'select',
  required: true,
  options: [
    { value: 'vanilla-buttercream', label: 'Vanilla buttercream' },
    { value: 'chocolate', label: 'Chocolate buttercream' },
    { value: 'cream-cheese', label: 'Cream cheese' },
  ],
};

export const menuConfig: MenuConfig = {
  bakeryName: profile.name,
  tagline: profile.tagline,
  location: profile.location,
  contactPhone: profile.phone,
  contactEmail: profile.email,
  pickupAddress: profile.pickupAddress,
  cottageLawNotice: profile.cottageLawNotice,
  items: [
    treat({
      id: 'dozen-chocolate-oreos',
      name: 'Dozen Chocolate Covered Oreos',
      description: 'Classic Oreos dipped in chocolate. A favorite for parties and gifts.',
      basePrice: 28,
      minQuantity: 1,
      leadTimeDays: 2,
      notes: 'Minimum order 1 dozen. 48-hour notice preferred.',
    }),
    treat({
      id: 'dozen-dipped-cake-discs',
      name: 'Dozen Dipped Cake Discs',
      description: 'Cake discs dipped in chocolate.',
      basePrice: 40,
      minQuantity: 1,
      leadTimeDays: 2,
      notes: 'Minimum order 1 dozen. 48-hour notice preferred.',
      packaging: 'standard-only',
    }),
    treat({
      id: 'dozen-dipped-cakesicles',
      name: 'Dozen Dipped Cakesicles',
      description: 'Cake on a stick, dipped in chocolate.',
      basePrice: 45,
      minQuantity: 1,
      leadTimeDays: 2,
      notes: 'Minimum order 1 dozen. 48-hour notice preferred.',
      packaging: 'standard-only',
    }),
    treat({
      id: 'dozen-dipped-pretzel-rods',
      name: 'Dozen Dipped Pretzel Rods',
      description: 'Pretzel rods dipped in chocolate.',
      basePrice: 25,
      minQuantity: 1,
      leadTimeDays: 2,
      notes: 'Minimum order 1 dozen. 48-hour notice preferred.',
      packaging: 'standard-only',
    }),
    treat({
      id: 'dozen-dipped-pretzels',
      name: 'Dozen Dipped Pretzels',
      description: 'Mini pretzels dipped in chocolate.',
      basePrice: 22,
      minQuantity: 1,
      leadTimeDays: 2,
      notes: 'Minimum order 1 dozen. 48-hour notice preferred.',
      packaging: 'standard-only',
    }),
    treat({
      id: 'dozen-dipped-rice-krispy',
      name: 'Dozen Dipped Rice Krispy Treats',
      description: 'Rice Krispy treats dipped in chocolate.',
      basePrice: 30,
      minQuantity: 1,
      leadTimeDays: 2,
      notes: 'Minimum order 1 dozen. 48-hour notice preferred.',
      packaging: 'standard-only',
    }),
    {
      id: 'small-party-package',
      name: 'Small Party Package (4 Dozen Treats)',
      description: 'A mix of dipped treats for a smaller gathering.',
      category: 'Party Packages',
      basePrice: 120,
      minQuantity: 1,
      leadTimeDays: 3,
      notes: 'Includes a mix of dipped items.',
      questions: [colors, addOnQuestion('Priced for the package.'), { ...packaging, options: packaging.options?.slice(0, 1) }],
    },
    {
      id: 'medium-party-package',
      name: 'Medium Party Package (6 Dozen Treats)',
      description: 'Dipped treats for a medium celebration.',
      category: 'Party Packages',
      basePrice: 190,
      minQuantity: 1,
      leadTimeDays: 3,
      notes: 'Assortment of dipped treats.',
      questions: [colors, addOnQuestion('Priced for the package.'), { ...packaging, options: packaging.options?.slice(0, 1) }],
    },
    {
      id: 'large-party-package',
      name: 'Large Party Package (8 Dozen Treats)',
      description: 'Dipped treats for a larger party.',
      category: 'Party Packages',
      basePrice: 235,
      minQuantity: 1,
      leadTimeDays: 3,
      notes: 'A large selection of dipped treats.',
      questions: [colors, addOnQuestion('Priced for the package.'), { ...packaging, options: packaging.options?.slice(0, 1) }],
    },
    {
      id: 'extra-large-party-package',
      name: 'Extra Large Party Package (10 Dozen Treats)',
      description: 'The largest assortment, for big events.',
      category: 'Party Packages',
      basePrice: 320,
      minQuantity: 1,
      leadTimeDays: 4,
      notes: 'Our largest dipped-treat package.',
      questions: [colors, addOnQuestion('Priced for the package.'), { ...packaging, options: packaging.options?.slice(0, 1) }],
    },
    {
      id: 'wedding-cakes',
      name: 'Wedding Cakes',
      description: 'Custom wedding cakes. Tiers and designs are made to the request.',
      category: 'Custom Cakes',
      basePrice: 200,
      minQuantity: 1,
      leadTimeDays: 7,
      notes: 'Wedding cakes need at least a week. Complex designs need a conversation first.',
      questions: [colors, flavors, frosting, addOnQuestion('Priced for this cake.'), { ...packaging, options: packaging.options?.slice(0, 1) }],
    },
    {
      id: 'custom-themed-cakes',
      name: 'Custom Themed Cakes',
      description: 'Cakes for birthdays, anniversaries, and themed events.',
      category: 'Custom Cakes',
      basePrice: 100,
      minQuantity: 1,
      leadTimeDays: 5,
      notes: 'Most designs need 5–7 days. Complex themes may need longer.',
      questions: [
        colors,
        flavors,
        { ...frosting, options: frosting.options?.slice(0, 2) },
        addOnQuestion('Priced for this cake.'),
        { ...packaging, options: packaging.options?.slice(0, 1) },
      ],
    },
    {
      id: 'custom-number-letter-cookie-cake',
      name: 'Custom Number/Letter Cookie Cake',
      description: 'A cookie cake shaped as a number or a letter.',
      category: 'Custom Cookie Cakes',
      basePrice: 50,
      minQuantity: 1,
      leadTimeDays: 3,
      notes: 'Decorated to the colors and theme you send.',
      questions: [
        colors,
        {
          id: 'cookie',
          label: 'Cookie',
          type: 'select',
          required: true,
          options: [
            { value: 'chocolate-chip', label: 'Chocolate chip' },
            { value: 'sugar', label: 'Sugar cookie' },
            { value: 'oatmeal', label: 'Oatmeal' },
          ],
        },
        addOnQuestion('Priced for this cookie cake.'),
        { ...packaging, options: packaging.options?.slice(0, 1) },
      ],
    },
  ],
};

export default menuConfig;

export function getActiveMenuConfig(): MenuConfig {
  if (typeof window === 'undefined') return menuConfig;
  try {
    const saved = localStorage.getItem(menuStorageKey());
    if (!saved) return menuConfig;
    const parsed = JSON.parse(saved) as MenuConfig;
    if (parsed && Array.isArray(parsed.items)) return parsed;
  } catch {
    // keep the overlay menu
  }
  return menuConfig;
}

export function saveMenuConfig(config: MenuConfig): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(menuStorageKey(), JSON.stringify(config));
}

export function resetMenuConfig(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(menuStorageKey());
}
