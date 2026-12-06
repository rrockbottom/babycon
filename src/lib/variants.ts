export type VariantStock = Record<string, number>;

export type VariantAwareProduct = {
  stock: number;
  sizes: string[];
  colors: string[];
  variantStock?: VariantStock | null;
};

const SEPARATOR = "|||";

export function variantKey(size: string, color: string) {
  return `${(size ?? "").trim()}${SEPARATOR}${(color ?? "").trim()}`;
}

export function parseVariantKey(key: string) {
  const [size = "", color = ""] = key.split(SEPARATOR);
  return { size, color };
}

export function normalizeVariantStock(value: unknown): VariantStock | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([key]) => key.includes(SEPARATOR))
    .map(([key, raw]) => {
      const count = Math.floor(Number(raw));
      return [key, Number.isFinite(count) && count > 0 ? count : 0] as const;
    });
  if (!entries.length) return undefined;
  return Object.fromEntries(entries);
}

export function variantStockTotal(stock: VariantStock | undefined | null) {
  if (!stock) return 0;
  return Object.values(stock).reduce((sum, value) => sum + (Number(value) || 0), 0);
}

export function variantCombos(sizes: string[], colors: string[]) {
  const sizeList = sizes.length ? sizes : [""];
  const colorList = colors.length ? colors : [""];
  return sizeList.flatMap((size) =>
    colorList.map((color) => ({ size, color, key: variantKey(size, color) })),
  );
}

export function hasVariantStock(product: VariantAwareProduct) {
  return Boolean(product.variantStock && Object.keys(product.variantStock).length > 0);
}

export function spreadStock(total: number, sizes: string[], colors: string[]): VariantStock | undefined {
  if (!sizes.length && !colors.length) return undefined;
  const combos = variantCombos(sizes, colors);
  const count = Math.max(0, Math.floor(Number(total) || 0));
  const base = Math.floor(count / combos.length);
  let remainder = count % combos.length;
  const next: VariantStock = {};
  for (const combo of combos) {
    next[combo.key] = base + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
  }
  return next;
}

/**
 * Keeps only the colour/size combinations that still exist and fills new ones
 * with zero. When there is no existing variant map the current aggregate stock
 * is spread across the combinations so nothing is lost.
 */
export function buildVariantStock(
  stock: VariantStock | undefined | null,
  sizes: string[],
  colors: string[],
  fallbackTotal = 0,
): VariantStock | undefined {
  if (!sizes.length && !colors.length) return undefined;
  const normalized = normalizeVariantStock(stock);
  if (!normalized) return spreadStock(fallbackTotal, sizes, colors);
  const combos = variantCombos(sizes, colors);
  const next: VariantStock = {};
  for (const combo of combos) next[combo.key] = normalized[combo.key] ?? 0;
  return next;
}

export function syncVariantStock(product: VariantAwareProduct) {
  const variantStock = buildVariantStock(
    product.variantStock,
    product.sizes,
    product.colors,
    product.stock,
  );
  return {
    variantStock,
    stock: variantStock ? variantStockTotal(variantStock) : Math.max(0, Number(product.stock) || 0),
  };
}

export function firstAvailableSelection(product: VariantAwareProduct) {
  const sizes = product.sizes.length ? product.sizes : [""];
  const colors = product.colors.length ? product.colors : [""];
  for (const size of sizes) {
    for (const color of colors) {
      if (variantAvailable(product, size, color) > 0) return { size, color };
    }
  }
  return { size: sizes[0], color: colors[0] };
}

export function variantAvailable(product: VariantAwareProduct, size = "", color = "") {  if (!hasVariantStock(product)) return Math.max(0, Number(product.stock) || 0);
  const stock = product.variantStock as VariantStock;
  const key = variantKey(size, color);
  if (key in stock) return Math.max(0, Number(stock[key]) || 0);
  return Object.entries(stock).reduce((sum, [entryKey, value]) => {
    const parsed = parseVariantKey(entryKey);
    if ((size && parsed.size !== size) || (color && parsed.color !== color)) return sum;
    return sum + (Number(value) || 0);
  }, 0);
}

export function sizeAvailable(product: VariantAwareProduct, size: string) {
  if (!hasVariantStock(product)) return Math.max(0, Number(product.stock) || 0);
  return Object.entries(product.variantStock as VariantStock).reduce((sum, [key, value]) => {
    return parseVariantKey(key).size === size ? sum + (Number(value) || 0) : sum;
  }, 0);
}

export function colorAvailable(product: VariantAwareProduct, color: string) {
  if (!hasVariantStock(product)) return Math.max(0, Number(product.stock) || 0);
  return Object.entries(product.variantStock as VariantStock).reduce((sum, [key, value]) => {
    return parseVariantKey(key).color === color ? sum + (Number(value) || 0) : sum;
  }, 0);
}

export function decrementVariantStock(
  stock: VariantStock | undefined | null,
  size: string,
  color: string,
  quantity: number,
): VariantStock | undefined {
  const normalized = normalizeVariantStock(stock);
  if (!normalized) return undefined;
  const next = { ...normalized };
  let remaining = Math.max(0, Math.floor(Number(quantity) || 0));
  const key = variantKey(size, color);
  if (key in next) {
    next[key] = Math.max(0, next[key] - remaining);
    return next;
  }
  for (const entryKey of Object.keys(next)) {
    if (remaining <= 0) break;
    const parsed = parseVariantKey(entryKey);
    if ((size && parsed.size !== size) || (color && parsed.color !== color)) continue;
    const take = Math.min(next[entryKey], remaining);
    next[entryKey] -= take;
    remaining -= take;
  }
  return next;
}

/**
 * Puts pieces back into a variant map, used when an order is cancelled.
 * Falls back to the first matching (or first) combination when the exact key
 * no longer exists because the colour or size was removed from the product.
 */
export function incrementVariantStock(
  stock: VariantStock | undefined | null,
  size: string,
  color: string,
  quantity: number,
): VariantStock | undefined {
  const normalized = normalizeVariantStock(stock);
  if (!normalized) return undefined;
  const amount = Math.max(0, Math.floor(Number(quantity) || 0));
  if (!amount) return normalized;
  const next = { ...normalized };
  const key = variantKey(size, color);
  if (key in next) {
    next[key] += amount;
    return next;
  }
  const candidates = Object.keys(next).filter((entryKey) => {
    const parsed = parseVariantKey(entryKey);
    return (!size || parsed.size === size) && (!color || parsed.color === color);
  });
  const target = candidates[0] ?? Object.keys(next)[0];
  if (target) next[target] += amount;
  return next;
}

export function zeroVariantStock(stock: VariantStock | undefined | null) {
  const normalized = normalizeVariantStock(stock);
  if (!normalized) return undefined;
  return Object.fromEntries(Object.keys(normalized).map((key) => [key, 0]));
}
