const base = (import.meta.env.VITE_ASSET_BASE_URL ?? "").replace(/\/$/, "");

/** Resolve a bundled asset path (remote URLs pass through unchanged). */
export function assetUrl(path: string | null | undefined) {
  if (!path) return "";
  if (/^(https?:|blob:|data:|media:)/.test(path)) return path;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Responsive srcSet for local WebP derivatives: the base file is the wide
 * variant (baseWidth), `<name>-400.webp` is the small variant. Returns
 * undefined for remote or non-WebP URLs so callers can omit the attribute.
 */
export function responsiveSrcSet(
  path: string | null | undefined,
  baseWidth = 800,
  smallWidth = 400,
): string | undefined {
  if (!path || !path.startsWith("/") || !path.endsWith(".webp")) return undefined;
  const small = `${path.slice(0, -".webp".length)}-${smallWidth}.webp`;
  return `${assetUrl(small)} ${smallWidth}w, ${assetUrl(path)} ${baseWidth}w`;
}
