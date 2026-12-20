import type {
  Banner,
  Category,
  Collection,
  HomeData,
  Order,
  OrderItem,
  ProductCard,
  ProductDetail,
  ProductList,
  Review,
  Testimonial,
  Faq,
  ContactInfo,
} from "../types";
import { loadCatalog, type CatalogData, type CatalogProduct } from "./catalog-store";
import { currentUser } from "./auth-client";
import { shippingFor } from "./commerce";
import { variantAvailable } from "./variants";

type LocalOrder = Order;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

function uid(prefix: string) {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replaceAll("-", "")
      : `${Date.now()}${Math.floor(Math.random() * 1e9)}`;
  return `${prefix}_${id.slice(0, 20)}`;
}

function fail(message: string): never {
  throw new Error(message);
}

async function bodyOf<T>(init?: RequestInit): Promise<T> {
  const body = init?.body as string | undefined;
  if (!body) return {} as T;
  return JSON.parse(body) as T;
}

const bySold = (a: CatalogProduct, b: CatalogProduct) => b.soldCount - a.soldCount;
const byNewest = (a: CatalogProduct, b: CatalogProduct) =>
  new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();

function toCard(product: CatalogProduct): ProductCard {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price: product.price,
    compareAtPrice: product.compareAtPrice ?? null,
    shortDescription: product.shortDescription ?? null,
    stock: product.stock,
    variantStock: product.variantStock,
    sizes: product.sizes ?? [],
    colors: product.colors ?? [],
    badges: product.badges ?? [],
    rating: product.rating,
    reviewCount: product.reviewCount,
    isFeatured: product.isFeatured,
    isTopSelling: Boolean(product.isTopSelling),
    soldCount: product.soldCount,
    createdAt: product.createdAt,
    returnsPolicy: product.returnsPolicy ?? null,
    category: { name: product.category.name, slug: product.category.slug },
    images: product.images ?? [],
  };
}

function listProducts(catalog: CatalogData, params: URLSearchParams): ProductList {
  const q = params.get("q")?.trim().toLowerCase() ?? "";
  const category = params.get("category") ?? "";
  const collection = params.get("collection") ?? "";
  const sort = params.get("sort") ?? "";
  const min = Number(params.get("min") ?? "");
  const max = Number(params.get("max") ?? "");
  const page = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const limit = Math.min(48, Math.max(1, Number(params.get("limit") ?? 24) || 24));

  let matches = catalog.products.filter((product) => {
    if (q) {
      const haystack = [
        product.name,
        product.description,
        product.shortDescription ?? "",
        product.category.name,
        ...(product.tags ?? []),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (category && product.category.slug !== category) return false;
    if (collection && !product.collections.some((item) => item.slug === collection)) return false;
    if (Number.isFinite(min) && min > 0 && product.price < min) return false;
    if (Number.isFinite(max) && max > 0 && product.price > max) return false;
    return true;
  });

  if (sort === "price-asc") matches = matches.sort((a, b) => a.price - b.price);
  else if (sort === "price-desc") matches = matches.sort((a, b) => b.price - a.price);
  else if (sort === "newest") matches = matches.sort(byNewest);
  else if (sort === "rating")
    matches = matches.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
  else matches = matches.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || bySold(a, b));

  return {
    items: matches.slice((page - 1) * limit, page * limit).map(toCard),
    total: matches.length,
    page,
    pages: Math.max(1, Math.ceil(matches.length / limit)),
  };
}

function productDetail(catalog: CatalogData, slug: string): ProductDetail {
  const product = catalog.products.find((item) => item.slug === slug);
  if (!product) fail("Not found");
  return {
    ...toCard(product),
    description: product.description,
    fabric: product.fabric ?? null,
    care: product.care ?? null,
    tags: product.tags ?? [],
    collections: product.collections,
    reviews: [...product.reviews]
      .filter((review) => !review.hidden)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) as Review[],
    related: (() => {
      const selected = (product.relatedSlugs ?? [])
        .map((slug) => catalog.products.find((item) => item.slug === slug && item.id !== product.id))
        .filter((item): item is CatalogProduct => Boolean(item));
      const fallback = catalog.products
        .filter((item) => item.category.slug === product.category.slug && item.id !== product.id)
        .sort(bySold);
      return (selected.length ? selected : fallback).slice(0, 4).map(toCard);
    })(),
  };
}

function isNewIn(product: CatalogProduct) {
  return (product.badges ?? []).some((badge) => badge.trim().toLowerCase() === "new in");
}

function homeData(catalog: CatalogData): HomeData {
  const newIn = catalog.products.filter((item) => isNewIn(item) || item.isFeatured).sort(byNewest);
  const pickedTop = catalog.products
    .filter((item) => item.isTopSelling)
    .sort(bySold);
  const topSelling = (pickedTop.length ? pickedTop : [...catalog.products].sort(bySold)).slice(0, 6);
  return {
    categories: catalog.categories as Category[],
    collections: catalog.collections as Collection[],
    featured: newIn.slice(0, 8).map(toCard),
    topSelling: topSelling.map(toCard),
    banners: catalog.banners as Banner[],
    testimonials: (catalog.testimonials as Testimonial[]).filter((item) => !item.hidden),
    faqs: catalog.faqs as Faq[],
    movingSentences: catalog.movingSentences ?? [],
    instagramFeed: catalog.instagramFeed ?? [],
  };
}

function orders(): LocalOrder[] {
  return readStorage<LocalOrder[]>("babycon.orders", []);
}

/**
 * Frontend-only API shim. Catalog data can be edited from the admin panel and
 * is stored in the browser; no server or database is required.
 */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const [pathname, search = ""] = path.split("?");
  const params = new URLSearchParams(search);
  const method = (init?.method ?? "GET").toUpperCase();

  if (method === "GET") {
    const catalog = await loadCatalog();
    if (pathname === "/api/home") return homeData(catalog) as T;
    if (pathname === "/api/categories") return catalog.categories as T;
    if (pathname === "/api/collections") return catalog.collections as T;
    if (pathname === "/api/contact") return catalog.contact as ContactInfo as T;
    if (pathname === "/api/products") return listProducts(catalog, params) as T;
    if (pathname.startsWith("/api/products/")) {
      return productDetail(catalog, decodeURIComponent(pathname.slice("/api/products/".length))) as T;
    }
    if (pathname.startsWith("/api/collections/")) {
      const slug = decodeURIComponent(pathname.slice("/api/collections/".length));
      const collection = catalog.collections.find((item) => item.slug === slug);
      if (!collection) fail("Not found");
      return collection as T;
    }
    if (pathname === "/api/orders") {
      const user = currentUser();
      if (!user) fail("Unauthorized");
      return orders().filter((order) => !order.userId || order.userId === user.id) as T;
    }
    if (pathname === "/api/health") return { ok: true } as T;
    fail(`Unknown route: ${pathname}`);
  }

  if (method === "POST") {
    if (pathname === "/api/newsletter") {
      const rawBody = init?.body as string | undefined;
      if (rawBody) {
        try {
          const response = await fetch("/api/newsletter", {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: rawBody,
          });
          const type = response.headers.get("content-type") ?? "";
          const data = type.includes("application/json")
            ? ((await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null)
            : null;
          if (response.ok) return data as T;
          if (response.status !== 404 && response.status !== 405 && response.status !== 501) {
            throw new Error(data?.error || "Could not subscribe right now. Please try again.");
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "";
          if (message && !/failed to fetch|network|load failed|fetch failed/i.test(message)) {
            throw error;
          }
          // Static preview / offline: fall back to the local list below.
        }
      }
      const { email } = await bodyOf<{ email?: string }>(init);
      const normalized = String(email ?? "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)) fail("Invalid email");
      const subscribers = readStorage<string[]>("babycon.newsletter", []);
      const alreadySubscribed = subscribers.includes(normalized);
      if (!alreadySubscribed) writeStorage("babycon.newsletter", [...subscribers, normalized]);
      return { ok: true, alreadySubscribed } as T;
    }
    if (pathname === "/api/checkout/razorpay") {
      const payload = await bodyOf<{ amount?: number }>(init);
      const rawBody = init?.body as string | undefined;
      if (rawBody) {
        try {
          const response = await fetch("/api/checkout/razorpay", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: rawBody,
          });
          const type = response.headers.get("content-type") ?? "";
          if (type.includes("application/json")) {
            const data = (await response.json()) as { error?: string };
            if (response.ok) return data as T;
            if (response.status !== 404 && response.status !== 405 && response.status !== 501) {
              throw new Error(data?.error ?? "Online payment could not be started.");
            }
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "";
          if (message && !/failed to fetch|network|load failed|fetch failed/i.test(message)) {
            throw error;
          }
          // Static preview / offline: keep the demo payment flow working.
        }
      }
      return {
        mock: true,
        id: uid("order_mock"),
        amount: Math.round(Number(payload.amount ?? 0) * 100),
        currency: "INR",
        keyId: null,
      } as T;
    }
    if (pathname === "/api/orders") {
      const catalog = await loadCatalog();
      type CheckoutItem = {
        productId: string;
        quantity: number;
        size?: string;
        color?: string;
      };
      type CheckoutCustomer = {
        name?: string;
        email?: string;
        phone?: string;
        address1?: string;
        address2?: string;
        city?: string;
        state?: string;
        pincode?: string;
      };
      const payload = await bodyOf<{
        customer: CheckoutCustomer;
        items: CheckoutItem[];
        paymentMethod?: string;
        couponCode?: string | null;
      }>(init);

      // Prefer the Worker so stock is reserved and decremented for every customer.
      const rawBody = init?.body as string | undefined;
      if (rawBody) {
        try {
          const response = await fetch("/api/orders", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: rawBody,
          });
          const type = response.headers.get("content-type") ?? "";
          if (response.ok && type.includes("application/json")) {
            const remote = (await response.json()) as LocalOrder;
            if (remote?.id) {
              writeStorage("babycon.orders", [
                remote,
                ...orders().filter((entry) => entry.id !== remote.id),
              ]);
              return remote as T;
            }
          }
          if (response.status !== 404 && response.status !== 405 && response.status !== 501) {
            const detail = type.includes("application/json")
              ? await response.json().catch(() => null)
              : null;
            const message =
              detail && typeof detail === "object" && "error" in detail
                ? String((detail as { error: unknown }).error)
                : `Order service responded with ${response.status}.`;
            throw new Error(message);
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "";
          if (message && !/failed to fetch|network|load failed|fetch failed/i.test(message)) throw error;
          // Static preview / offline: keep the local fallback below working.
        }
      }

      const lines = (payload.items ?? [])
        .map((item) => ({ item, product: catalog.products.find((product) => product.id === item.productId) }))
        .filter((line): line is { item: CheckoutItem; product: CatalogProduct } =>
          Boolean(line.product),
        );
      if (lines.length === 0) fail("No valid products");
      const requested = new Map<
        string,
        { product: CatalogProduct; size: string; color: string; quantity: number }
      >();
      for (const line of lines) {
        const size = line.item.size ?? "";
        const color = line.item.color ?? "";
        const key = `${line.product.id}|||${size}|||${color}`;
        const quantity = Math.max(1, Number(line.item.quantity) || 1);
        const existing = requested.get(key);
        if (existing) existing.quantity += quantity;
        else requested.set(key, { product: line.product, size, color, quantity });
      }
      for (const entry of requested.values()) {
        const available = variantAvailable(entry.product, entry.size, entry.color);
        if (available < entry.quantity) {
          fail(
            available <= 0
              ? `${entry.product.name} is out of stock for that colour and size.`
              : `Only ${available} left of ${entry.product.name} for that colour and size.`,
          );
        }
      }
      const subtotal = lines.reduce((sum, line) => sum + line.product.price * line.item.quantity, 0);
      const shipping = shippingFor(subtotal, catalog.shipping);
      const coupon = catalog.coupon;
      const couponCode = String(payload.couponCode ?? "").trim().toUpperCase();
      const discount =
        coupon && coupon.active && coupon.code && couponCode === coupon.code.trim().toUpperCase()
          ? Math.min(Number(coupon.amount) || 0, subtotal)
          : 0;
      const total = Math.max(0, subtotal + shipping - discount);
      const paymentMethod = payload.paymentMethod ?? "COD";
      const items: OrderItem[] = lines.map(({ item, product }) => ({
        productId: product.id,
        name: product.name,
        slug: product.slug,
        price: product.price,
        quantity: Math.max(1, Number(item.quantity) || 1),
        size: item.size,
        color: item.color,
        image: product.images[0]?.url ?? null,
      }));
      const customer = payload.customer ?? {};
      const order: LocalOrder = {
        id: uid("ord"),
        number: `BC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        userId: currentUser()?.id ?? null,
        email: customer.email ?? "",
        customerName: customer.name,
        phone: customer.phone,
        address: [customer.address1, customer.address2, customer.city, customer.state, customer.pincode]
          .filter(Boolean)
          .join(", "),
        subtotal,
        shipping,
        discount,
        total,
        status: paymentMethod === "COD" ? "CONFIRMED" : "PENDING",
        paymentMethod,
        paymentStatus: paymentMethod === "COD" ? "PENDING" : "PAID",
        receiptNumber: `RCPT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`,
        items,
        createdAt: new Date().toISOString(),
      };
      writeStorage("babycon.orders", [order, ...orders()]);
      return order as T;
    }
    fail(`Unknown route: ${pathname}`);
  }

  fail(`Unsupported method: ${method}`);
}

export const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function discount(price: number, compareAt: number | null) {
  if (!compareAt || compareAt <= price) return null;
  return Math.round(((compareAt - price) / compareAt) * 100);
}
