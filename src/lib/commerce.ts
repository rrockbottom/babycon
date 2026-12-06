import type { ShippingConfig } from "../types";

export const FREE_SHIPPING_THRESHOLD = 1999;
export const SHIPPING_FEE = 79;

export const DEFAULT_SHIPPING: ShippingConfig = {
  fee: SHIPPING_FEE,
  freeAbove: FREE_SHIPPING_THRESHOLD,
  active: true,
};

/** Fills in any missing fields so old catalogs keep working after an upgrade. */
export function normalizeShipping(config?: Partial<ShippingConfig> | null): ShippingConfig {
  return {
    fee: Math.max(0, Math.round(Number(config?.fee ?? DEFAULT_SHIPPING.fee) || 0)),
    freeAbove: Math.max(0, Math.round(Number(config?.freeAbove ?? DEFAULT_SHIPPING.freeAbove) || 0)),
    active: config?.active === undefined ? DEFAULT_SHIPPING.active : Boolean(config.active),
  };
}

export function shippingFor(subtotal: number, config?: Partial<ShippingConfig> | null) {
  const settings = normalizeShipping(config);
  if (!settings.active) return 0;
  if (subtotal <= 0) return 0;
  return subtotal >= settings.freeAbove ? 0 : settings.fee;
}

export function shippingHeadline(config?: Partial<ShippingConfig> | null) {
  const settings = normalizeShipping(config);
  if (!settings.active || settings.fee <= 0 || settings.freeAbove <= 0) {
    return "Free shipping on every order";
  }
  return `Free shipping on all orders above ₹${settings.freeAbove.toLocaleString("en-IN")}`;
}

export function shippingShortLabel(config?: Partial<ShippingConfig> | null) {
  const settings = normalizeShipping(config);
  if (!settings.active || settings.fee <= 0 || settings.freeAbove <= 0) return "Free shipping";
  return `Free shipping over ₹${settings.freeAbove.toLocaleString("en-IN")}`;
}
