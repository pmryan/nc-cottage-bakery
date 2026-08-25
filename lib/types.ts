/**
 * Core types for the Square-hosted bakery configurator.
 * These power the entire dependent customization system.
 */

export type Operator = 'equals' | 'notEquals' | 'includes' | 'notIncludes' | 'greaterThan' | 'lessThan';

export interface Condition {
  /** ID of another question whose answer we inspect */
  questionId: string;
  operator: Operator;
  /** The value to compare against. For multi-select, this checks inclusion. */
  value: string | number | boolean;
}

export interface QuestionOption {
  value: string;
  label: string;
  /** Fixed additive cost for selecting this option */
  priceDelta?: number;
  /** Optional: shown under the option */
  description?: string;
  /** Hide or disable this option based on other answers */
  disabledIf?: Condition[];
}

export type QuestionType =
  | 'select'      // single choice dropdown/radios
  | 'radio'       // explicit radio buttons
  | 'multi'       // multiple checkboxes (additive pricing)
  | 'checkbox'    // single yes/no with optional price
  | 'text'        // short text (name, message, colors)
  | 'textarea'    // longer design description
  | 'number'      // quantity or count (supports pricePerUnit)
  | 'date';       // pickup / event date

export interface Question {
  id: string;
  label: string;
  type: QuestionType;
  required?: boolean;
  helpText?: string;
  placeholder?: string;

  /** For choice-based questions */
  options?: QuestionOption[];

  /** Show this question ONLY when these conditions are met */
  visibleIf?: Condition[];

  /** Flat price added if this question is answered "yes" (for checkbox) or has a value (text/textarea can use this for base personalization fee) */
  priceDelta?: number;

  /** For number inputs: cost added per unit entered */
  pricePerUnit?: number;
  unitLabel?: string; // e.g. "per additional tier"

  /** Default value (used when first opening configurator) */
  defaultValue?: string | number | boolean | string[];
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  category: string;
  /** Starting price before any customizations */
  basePrice: number;
  /** Optional image path in /public */
  image?: string;
  /** Minimum quantity (default 1) */
  minQuantity?: number;
  /** All the questions the customer will answer */
  questions: Question[];
  /** Any special notes shown on the item card */
  notes?: string;
  /** Estimated lead time in days */
  leadTimeDays?: number;
  /** Whether this item is visible to customers (default true) */
  visible?: boolean;
}

export interface MenuConfig {
  bakeryName: string;
  tagline: string;
  /** Used for cottage law disclaimers */
  location: string;
  contactPhone: string;
  contactEmail: string;
  pickupAddress: string;
  /** Shown prominently */
  cottageLawNotice: string;
  items: MenuItem[];
}

/**
 * A single answer the customer gave to one question.
 * Value type depends on QuestionType.
 */
export type AnswerValue = string | number | boolean | string[] | null;

/**
 * Complete snapshot of one configured product in the cart.
 * This is what gets sent to Square as a rich line item.
 */
export interface ConfiguredItem {
  id: string;                    // unique cart line id
  menuItemId: string;
  menuItemName: string;
  quantity: number;
  basePrice: number;
  calculatedPrice: number;       // total for this line (qty * unit price)
  selections: Record<string, AnswerValue>;
  /** Human-readable breakdown for receipts and Square notes */
  priceBreakdown: PriceBreakdownLine[];
  specialInstructions?: string;
  addedAt: string;               // ISO

  /** Customer-uploaded inspiration/reference photos (base64 data URLs for now) */
  inspirationImages?: InspirationImage[];
}

export interface InspirationImage {
  name: string;
  dataUrl: string;   // base64 encoded for easy storage + preview
  size: number;      // bytes
  type: string;      // mime type
}

export interface PriceBreakdownLine {
  label: string;
  amount: number;
}

export interface CartState {
  items: ConfiguredItem[];
  lastUpdated: string;
}

/**
 * Customer info collected at checkout (sent to Square)
 */
export interface CustomerInfo {
  name: string;
  phone: string;
  email: string;
  eventDate?: string;            // ISO date string
  pickupOrDelivery: 'pickup' | 'delivery';
  deliveryAddress?: string;
  notesToBakery?: string;
}