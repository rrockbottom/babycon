import { useSyncExternalStore } from "react";
import rawCatalog from "../../data/catalog.json";
import type {
  Banner,
  Category,
  Collection,
  ContactInfo,
  Faq,
  InstagramFeedItem,
  ShippingConfig,
  Testimonial,
} from "../types";
import { adminAuthHeaders } from "./admin-session";
import { DEFAULT_SHIPPING, normalizeShipping } from "./commerce";
import { instagramUrlKey } from "./instagram";
import { syncVariantStock } from "./variants";

export type CatalogProduct = {
  id: string;
  name: string;
  slug: string;
  description: string;
  shortDescription: string | null;
  price: number;
  compareAtPrice: number | null;
  sku: string;
  stock: number;
  variantStock?: Record<string, number>;
  category: { id: string; name: string; slug: string };
  collections: { name: string; slug: string }[];
  images: { url: string; altText: string }[];
  sizes: string[];
  colors: string[];
  fabric: string | null;
  care: string | null;
  badges: string[];
  tags: string[];
  relatedSlugs?: string[];
  isFeatured: boolean;
  isTopSelling?: boolean;
  returnsPolicy?: string | null;
  rating: number;
  reviewCount: number;
  soldCount: number;
  createdAt: string;
  reviews: {
    id: string;
    authorName: string;
    rating: number;
    title: string | null;
    body: string;
    createdAt: string;
    hidden?: boolean;
  }[];
};

export type AgeGroup = {
  id: string;
  label: string;
  sub: string;
  href: string;
  image: string;
};

export type TrashKind =
  | "product"
  | "category"
  | "collection"
  | "banner"
  | "testimonial"
  | "faq"
  | "media"
  | "sentence"
  | "instagram"
  | "age"
  | "order";

export const TRASH_TTL_MS = 48 * 60 * 60 * 1000;

export type TrashItem = {
  id: string;
  kind: TrashKind;
  label: string;
  deletedAt: string;
  data: unknown;
};

export type Coupon = {
  code: string;
  amount: number;
  active: boolean;
  label?: string;
};

export type CatalogData = {
  products: CatalogProduct[];
  categories: Category[];
  collections: Collection[];
  banners: Banner[];
  testimonials: Testimonial[];
  faqs: Faq[];
  heroVideo: string;
  heroPoster: string;
  ageGroups: AgeGroup[];
  ageImages: string[];
  movingSentences: string[];
  coupon?: Coupon | null;
  shipping: ShippingConfig;
  instagramFeed: InstagramFeedItem[];
  contact: ContactInfo;
  trash: TrashItem[];
};

export function newTrashItem(kind: TrashKind, label: string, data: unknown): TrashItem {
  return {
    id: `trash_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    kind,
    label: label || `Untitled ${kind}`,
    deletedAt: new Date().toISOString(),
    data: clone(data),
  };
}

type MediaRecord = {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  createdAt: string;
};

const CATALOG_KEY = "babycon.catalog";
const VERSION_KEY = "babycon.catalog.version";
const DB_NAME = "babycon-media";
const STORE_NAME = "files";

type BaseCatalog = {
  products: CatalogProduct[];
  categories: Category[];
  collections: Collection[];
  banners: Banner[];
  testimonials: Testimonial[];
  faqs: Faq[];
};

const baseCatalog = rawCatalog as unknown as BaseCatalog;

export const defaultMovingSentences = [
  "FREE SHIPPING on all orders above ₹1999",
  "Welcome to the Babycon store",
  "Gentle muslin · made in small batches",
  "Loved by 20,000+ parents",
];

export const defaultInstagramFeed: InstagramFeedItem[] = [];

export const defaultAgeGroups: AgeGroup[] = [
  {
    id: "age_nb_3m",
    label: "NB – 3M",
    sub: "Newborn",
    href: "/collections/new-born-essentials",
    image: "/images/ages/south-nb-3m.jpg",
  },
  {
    id: "age_3_6m",
    label: "3 – 6 M",
    sub: "Little rolls",
    href: "/shop?sort=newest",
    image: "/images/ages/south-3-6m.jpg",
  },
  {
    id: "age_6_12m",
    label: "6 – 12 M",
    sub: "Sitting up",
    href: "/shop?sort=newest",
    image: "/images/ages/south-6-12m.jpg",
  },
  {
    id: "age_1_2y",
    label: "1 – 2 Y",
    sub: "First steps",
    href: "/shop?sort=newest",
    image: "/images/ages/south-1-2y.jpg",
  },
  {
    id: "age_2_3y",
    label: "2 – 3 Y",
    sub: "Toddler days",
    href: "/shop?sort=newest",
    image: "/images/ages/south-2-3y.jpg",
  },
];

const defaultAgeImages = defaultAgeGroups.map((group) => group.image);

export const defaultContact: ContactInfo = {
  email: "babycon.clothing@gmail.com",
  phone: "+91 95979 58497",
  address: "Erode, Tamil Nadu, India – 638311",
  whatsapp:
    "https://wa.me/919597958497?text=Hi%20Babycon%2C%20I%27d%20like%20to%20know%20more%20about%20your%20baby%20clothing.",
  instagram: "https://instagram.com",
  facebook: "https://facebook.com",
  youtube: "https://youtube.com",
  googleReviewUrl: "https://g.page/r/Cd2xQzV_eBJtEAE/review",
  shippingPolicy:
    "Orders are packed and dispatched within 24–48 hours, Monday to Saturday. Delivery usually takes 3–7 working days across India. Shipping is ₹79 per order, and orders above ₹1,999 ship free. Tracking details are sent by email and WhatsApp once your parcel leaves our studio.",
  returnsPolicy:
    "Unused, unwashed items with original tags can be returned within 7 days of delivery for a replacement or store credit. For damaged or incorrect items, message us within 48 hours with photos and we will make it right. Personalised items and opened hygiene products are not eligible. To start a return, contact us on WhatsApp or email with your order number.",
};

function normalizeProduct(product: CatalogProduct): CatalogProduct {
  const sizes = Array.isArray(product.sizes) ? product.sizes : [];
  const colors = Array.isArray(product.colors) ? product.colors : [];
  const stockState = syncVariantStock({
    stock: Number(product.stock) || 0,
    sizes,
    colors,
    variantStock: product.variantStock,
  });
  return {
    ...product,
    shortDescription: product.shortDescription ?? null,
    compareAtPrice: product.compareAtPrice ?? null,
    sizes,
    colors,
    variantStock: stockState.variantStock,
    stock: stockState.stock,
    badges: Array.isArray(product.badges) ? product.badges : [],
    tags: Array.isArray(product.tags) ? product.tags : [],
    images: Array.isArray(product.images) ? product.images : [],
    collections: Array.isArray(product.collections) ? product.collections : [],
    fabric: product.fabric ?? null,
    care: product.care ?? null,
    returnsPolicy: product.returnsPolicy ?? null,
    isFeatured: Boolean(product.isFeatured),
    isTopSelling: Boolean(product.isTopSelling),
    rating: Number(product.rating) || 0,
    reviewCount: Number(product.reviewCount) || 0,
    soldCount: Number(product.soldCount) || 0,
    reviews: Array.isArray(product.reviews) ? product.reviews : [],
  };
}

function normalizeInstagram(value: unknown): InstagramFeedItem[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item, index) => {
      const kind: InstagramFeedItem["kind"] = item.kind === "post" ? "post" : "video";
      return {
        id: typeof item.id === "string" && item.id ? item.id : `ig_${index + 1}`,
        kind,
        url: typeof item.url === "string" ? item.url : "",
        caption: typeof item.caption === "string" && item.caption.trim() ? item.caption : null,
      };
    })
    .filter((item) => {
      if (!item.url.trim()) return false;
      const key = instagramUrlKey(item.url);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function baseData(): CatalogData {
  return {
    products: baseCatalog.products.map(normalizeProduct),
    categories: baseCatalog.categories.map((item) => ({
      ...item,
      description: item.description ?? null,
      image: item.image ?? null,
      sortOrder: item.sortOrder ?? 0,
    })),
    collections: baseCatalog.collections.map((item) => ({
      ...item,
      eyebrow: item.eyebrow ?? null,
      description: item.description ?? null,
      image: item.image ?? null,
      videoUrl: item.videoUrl ?? null,
      sortOrder: item.sortOrder ?? 0,
      isFeatured: item.isFeatured ?? false,
    })),
    banners: baseCatalog.banners,
    testimonials: baseCatalog.testimonials,
    faqs: baseCatalog.faqs,
    heroVideo: "/videos/hero.mp4",
    heroPoster: "/images/banners/hero-1.webp",
    ageGroups: defaultAgeGroups.map((group) => ({ ...group })),
    ageImages: [...defaultAgeImages],
    movingSentences: [...defaultMovingSentences],
    coupon: null,
    shipping: { ...DEFAULT_SHIPPING },
    instagramFeed: [],
    contact: { ...defaultContact },
    trash: [],
  };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalizeAgeGroups(value: unknown, legacyImages: unknown): AgeGroup[] {
  const images = Array.isArray(legacyImages)
    ? legacyImages.filter((item): item is string => typeof item === "string" && item.length > 0)
    : [];

  if (Array.isArray(value)) {
    return value
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item, index) => {
        const fallback = defaultAgeGroups[index] ?? defaultAgeGroups[0];
        return {
          id: typeof item.id === "string" && item.id ? item.id : `age_${index + 1}`,
          label:
            typeof item.label === "string" && item.label.trim()
              ? item.label
              : fallback?.label ?? "Age",
          sub: typeof item.sub === "string" ? item.sub : fallback?.sub ?? "",
          href:
            typeof item.href === "string" && item.href.trim()
              ? item.href
              : fallback?.href ?? "/shop",
          image:
            typeof item.image === "string" && item.image
              ? item.image
              : images[index] ?? fallback?.image ?? "",
        };
      });
  }

  return defaultAgeGroups.map((group, index) => ({
    ...group,
    image: images[index] ?? group.image,
  }));
}

function normalizeCatalog(parsed: Partial<CatalogData>): CatalogData {
  const defaults = baseData();
  const legacy = parsed as Partial<CatalogData> & { ageImages?: unknown };
  const ageGroups = normalizeAgeGroups(parsed.ageGroups, legacy.ageImages);
  const products = Array.isArray(parsed.products)
    ? parsed.products.map(normalizeProduct)
    : defaults.products;
  return {
    ...defaults,
    ...parsed,
    products,
    heroVideo: parsed.heroVideo ?? defaults.heroVideo,
    heroPoster: parsed.heroPoster ?? defaults.heroPoster,
    ageGroups,
    ageImages: ageGroups.map((group) => group.image),
    movingSentences:
      Array.isArray(parsed.movingSentences) && parsed.movingSentences.length
        ? parsed.movingSentences.filter((item): item is string => typeof item === "string")
        : defaults.movingSentences,
    coupon: parsed.coupon && typeof parsed.coupon === "object"
      ? {
          code: String((parsed.coupon as Coupon).code || "").trim(),
          amount: Number((parsed.coupon as Coupon).amount || 0),
          active: Boolean((parsed.coupon as Coupon).active),
          label: String((parsed.coupon as Coupon).label || ""),
        }
      : defaults.coupon ?? null,
    shipping: normalizeShipping(parsed.shipping),
    instagramFeed: normalizeInstagram(parsed.instagramFeed),
    contact: { ...defaults.contact, ...(parsed.contact ?? {}) },
    trash: Array.isArray(parsed.trash) ? parsed.trash : [],
  };
}

function readRaw(): CatalogData {
  try {
    const raw = localStorage.getItem(CATALOG_KEY);
    if (!raw) return baseData();
    return normalizeCatalog(JSON.parse(raw) as Partial<CatalogData>);
  } catch {
    return baseData();
  }
}

const REMOTE_TTL_MS = 15_000;
let remotePromise: Promise<CatalogData | null> | null = null;
let remoteFetchedAt = 0;

type EarlyCatalogWindow = Window & {
  __babyconCatalogPromise?: Promise<{ catalog?: Partial<CatalogData> | null } | null>;
};

async function fetchRemoteCatalog(fresh = false): Promise<CatalogData | null> {
  try {
    let payload: { catalog?: Partial<CatalogData> | null } | null;
    const early = (window as EarlyCatalogWindow).__babyconCatalogPromise;
    if (early && !fresh) {
      delete (window as EarlyCatalogWindow).__babyconCatalogPromise;
      payload = await early;
      if (!payload) return null;
    } else {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6_000);
      let response: Response;
      try {
        response = await fetch(`/api/catalog${fresh ? "?fresh=1" : ""}`, {
          signal: controller.signal,
          headers: { accept: "application/json" },
          // Never read a stale browser-cached catalog; admin edits must show on
          // the storefront immediately. Edge caching is handled by the Worker.
          cache: "no-store",
        });
      } finally {
        clearTimeout(timer);
      }
      if (!response.ok) return null;
      const type = response.headers.get("content-type") ?? "";
      if (!type.includes("application/json")) return null;
      payload = (await response.json()) as { catalog?: Partial<CatalogData> | null };
    }
    const catalog = payload?.catalog;
    if (!catalog || !Array.isArray(catalog.products)) return null;
    return normalizeCatalog(catalog);
  } catch {
    return null;
  }
}

function loadRemoteCatalog(force = false): Promise<CatalogData | null> {
  const now = Date.now();
  if (!force && remotePromise && now - remoteFetchedAt < REMOTE_TTL_MS) return remotePromise;
  remoteFetchedAt = now;
  remotePromise = fetchRemoteCatalog(force);
  return remotePromise;
}

async function publishCatalog(catalog: CatalogData): Promise<{ ok: boolean; status?: number }> {
  try {
    const response = await fetch("/api/admin/catalog", {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        ...adminAuthHeaders(),
      },
      body: JSON.stringify({ catalog }),
    });
    if (!response.ok) {
      const message = await response.text().catch(() => "");
      console.warn("[babycon] Neon publish failed", response.status, message.slice(0, 200));
      window.dispatchEvent(
        new CustomEvent("babycon:publish", { detail: { ok: false, status: response.status } }),
      );
      return { ok: false, status: response.status };
    }
    remotePromise = Promise.resolve(catalog);
    remoteFetchedAt = Date.now();
    window.dispatchEvent(new CustomEvent("babycon:publish", { detail: { ok: true } }));
    return { ok: true };
  } catch (error) {
    console.warn("[babycon] Neon publish failed", error);
    window.dispatchEvent(new CustomEvent("babycon:publish", { detail: { ok: false } }));
    return { ok: false };
  }
}

let publishTimer: number | undefined;
let pendingPublish: CatalogData | null = null;

function flushPublish() {
  if (publishTimer !== undefined) {
    window.clearTimeout(publishTimer);
    publishTimer = undefined;
  }
  const next = pendingPublish;
  pendingPublish = null;
  if (next) void publishCatalog(next);
}

function queuePublish(catalog: CatalogData) {
  pendingPublish = catalog;
  if (publishTimer !== undefined) window.clearTimeout(publishTimer);
  publishTimer = window.setTimeout(flushPublish, 600);
}

function mapStrings(value: unknown, mapper: (text: string) => string): unknown {
  if (typeof value === "string") return mapper(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, mapper));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, mapStrings(item, mapper)]),
    );
  }
  return value;
}

let cacheRaw = "";
let cacheData: CatalogData | null = null;
const urlByRef = new Map<string, string>();
const refByUrl = new Map<string, string>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function dbGet(id: string): Promise<MediaRecord | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).get(id);
    request.onsuccess = () => resolve(request.result as MediaRecord | undefined);
    request.onerror = () => reject(request.error);
  });
}

async function dbPut(record: MediaRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbList(): Promise<Omit<MediaRecord, "blob">[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () =>
      resolve(
        (request.result as MediaRecord[]).map(({ blob: _blob, ...meta }) => meta),
      );
    request.onerror = () => reject(request.error);
  });
}

async function dbDelete(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function dbClear(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function revoke(ref: string) {
  const url = urlByRef.get(ref);
  if (url) {
    URL.revokeObjectURL(url);
    urlByRef.delete(ref);
    refByUrl.delete(url);
  }
}

async function hydrate(data: CatalogData): Promise<CatalogData> {
  const refs = new Set<string>();
  JSON.stringify(data, (_key, value) => {
    if (typeof value === "string" && value.startsWith("media:")) refs.add(value);
    return value;
  });
  await Promise.all(
    [...refs].map(async (ref) => {
      if (urlByRef.has(ref)) return;
      const blob = await dbGet(ref.slice(6));
      if (!blob) return;
      const url = URL.createObjectURL(blob.blob);
      urlByRef.set(ref, url);
      refByUrl.set(url, ref);
    }),
  );
  return mapStrings(clone(data), (text) => urlByRef.get(text) ?? text) as CatalogData;
}

export type CatalogLoadSource = "remote" | "local";
export type CatalogLoadResult = { catalog: CatalogData; source: CatalogLoadSource };

async function adoptRemoteCatalog(remote: CatalogData, persist: boolean): Promise<CatalogData> {
  const serialized = JSON.stringify(remote);
  if (persist) localStorage.setItem(CATALOG_KEY, serialized);
  if (cacheData && cacheRaw === serialized) return cacheData;
  const data = await hydrate(remote);
  cacheRaw = serialized;
  cacheData = data;
  return data;
}

async function readLocalCatalog(): Promise<CatalogData> {
  const raw = readRaw();
  const serialized = JSON.stringify(raw);
  if (cacheData && cacheRaw === serialized) return cacheData;
  const data = await hydrate(raw);
  cacheRaw = serialized;
  cacheData = data;
  return data;
}

/**
 * Loads the catalog together with where it came from. `fresh` bypasses both the
 * in-memory cache and the Worker's edge cache, which is what the admin needs so a
 * stale localStorage snapshot can never become the source of truth.
 */
export async function loadCatalogWithSource(
  options: { fresh?: boolean } = {},
): Promise<CatalogLoadResult> {
  if (options.fresh) {
    const remote = await loadRemoteCatalog(true);
    if (remote) {
      return { catalog: await adoptRemoteCatalog(remote, true), source: "remote" };
    }
    return { catalog: await readLocalCatalog(), source: "local" };
  }

  const hasLocal = Boolean(localStorage.getItem(CATALOG_KEY));
  if (!hasLocal) {
    const remote = await loadRemoteCatalog();
    if (remote) {
      return { catalog: await adoptRemoteCatalog(remote, true), source: "remote" };
    }
    return { catalog: await readLocalCatalog(), source: "local" };
  }

  // Stale-while-revalidate: show the cached catalog immediately, then pull the
  // latest copy in the background so admin edits reach returning visitors.
  const local = await readLocalCatalog();
  void loadRemoteCatalog().then(async (remote) => {
    if (!remote) return;
    const previous = localStorage.getItem(CATALOG_KEY);
    const serialized = JSON.stringify(remote);
    await adoptRemoteCatalog(remote, true);
    if (serialized !== previous) emit();
  });

  return { catalog: local, source: "local" };
}

export async function loadCatalog(options: { fresh?: boolean } = {}): Promise<CatalogData> {
  return (await loadCatalogWithSource(options)).catalog;
}

/** Pulls the latest remote catalog (including stock after an order) and notifies the UI. */
export async function refreshCatalog(): Promise<CatalogData | null> {
  const remote = await loadRemoteCatalog(true);
  if (!remote) return null;
  const previous = localStorage.getItem(CATALOG_KEY);
  const data = await adoptRemoteCatalog(remote, true);
  if (JSON.stringify(remote) !== previous) emit();
  return data;
}

function emit() {
  const version = Number(localStorage.getItem(VERSION_KEY) ?? 0) + 1;
  localStorage.setItem(VERSION_KEY, String(version));
  window.dispatchEvent(new Event("babycon:catalog"));
}

export function saveCatalog(data: CatalogData) {
  const persistable = mapStrings(clone(data), (text) => refByUrl.get(text) ?? text) as CatalogData;
  localStorage.setItem(CATALOG_KEY, JSON.stringify(persistable));
  cacheRaw = "";
  cacheData = null;
  emit();
  queuePublish(persistable);
}

export async function resetCatalog() {
  localStorage.removeItem(CATALOG_KEY);
  for (const ref of [...urlByRef.keys()]) revoke(ref);
  await dbClear();
  cacheRaw = "";
  cacheData = null;
  emit();
  pendingPublish = null;
  flushPublish();
  void publishCatalog(baseData());
}

function subscribe(listener: () => void) {
  const onCustom = () => listener();
  const onStorage = (event: StorageEvent) => {
    if (event.key === CATALOG_KEY || event.key === VERSION_KEY || event.key === null) listener();
  };
  window.addEventListener("babycon:catalog", onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("babycon:catalog", onCustom);
    window.removeEventListener("storage", onStorage);
  };
}

function getVersion() {
  return Number(localStorage.getItem(VERSION_KEY) ?? 0);
}

export function useCatalogVersion() {
  return useSyncExternalStore(subscribe, getVersion, () => 0);
}

/**
 * Shipping settings are read synchronously so the cart, checkout, product and
 * header all show the exact fee saved from the admin panel without waiting for
 * an async catalog fetch.
 */
export function getShippingConfig(): ShippingConfig {
  try {
    if (cacheData) return cacheData.shipping ?? DEFAULT_SHIPPING;
    return readRaw().shipping ?? DEFAULT_SHIPPING;
  } catch {
    return DEFAULT_SHIPPING;
  }
}

export function useShippingConfig(): ShippingConfig {
  useCatalogVersion();
  return getShippingConfig();
}

export async function uploadMedia(file: File): Promise<string> {
  try {
    const form = new FormData();
    form.append("file", file, file.name || "upload");
    const response = await fetch("/api/upload", {
      method: "POST",
      headers: adminAuthHeaders(),
      body: form,
    });
    const type = response.headers.get("content-type") ?? "";
    if (response.ok && type.includes("application/json")) {
      const payload = (await response.json()) as { url?: string };
      if (payload?.url) return payload.url;
    } else if (response.status !== 404 && response.status !== 405) {
      console.warn("[babycon] Cloudinary upload unavailable", response.status);
    }
  } catch (error) {
    console.warn("[babycon] Cloudinary upload unavailable", error);
  }

  const id = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  await dbPut({
    id,
    name: file.name,
    type: file.type,
    size: file.size,
    blob: file,
    createdAt: new Date().toISOString(),
  });
  return `media:${id}`;
}

export async function listMedia() {
  return dbList();
}

export async function removeMedia(ref: string) {
  await dbDelete(ref.slice(6));
  revoke(ref);
  emit();
}

export function isMediaRef(value: string | null | undefined) {
  return Boolean(value?.startsWith("media:"));
}
