export const FREE_SHIPPING_THRESHOLD = 1999;
export const SHIPPING_FEE = 79;

export function shippingFor(subtotal: number) {
  return subtotal >= FREE_SHIPPING_THRESHOLD || subtotal <= 0 ? 0 : SHIPPING_FEE;
}
