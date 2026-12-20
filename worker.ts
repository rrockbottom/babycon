// Babycon Vite site Worker
// - Serves the built SPA through the ASSETS binding (run_worker_first limits this worker to /api/*)
// - Stores the full Vite catalog document in Neon Postgres (JSONB)
// - Signs Cloudinary uploads server-side so API secrets never reach the browser
// - Reports configuration/connectivity through /api/health

import { neon } from "@neondatabase/serverless";
import { shippingFor } from "./src/lib/commerce";
import { buildOrderReceiptPdf, receiptFileName } from "./src/lib/receipt-pdf";
import {
  decrementVariantStock,
  normalizeVariantStock,
  syncVariantStock,
  variantAvailable,
  variantStockTotal,
} from "./src/lib/variants";

interface Env {
  ASSETS: Fetcher;
  DATABASE_URL?: string;
  CLOUDINARY_URL?: string;
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  CLOUDINARY_UPLOAD_PRESET?: string;
  ADMIN_PASSWORD?: string;
  AUTH_SECRET?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  BREVO_API_KEY?: string;
  BREVO_NEWSLETTER_LIST_ID?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
}

type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
};

const CATALOG_ID = "default";
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const ADMIN_TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
// Permanent owner credentials (requested).
const PERMANENT_ADMIN_EMAIL = "babycon.clothing@gmail.com";
const PERMANENT_ADMIN_PASSWORD = "Ani2508*";
// Temporary fallback requested by the store owner. It expires automatically and
// should be removed once a private ADMIN_PASSWORD is configured.
const BOOTSTRAP_ADMIN_PASSWORD_HASH =
  "99cb51c516e4e9bb0f3502cfc11ef61142346f5890364036224215d28ac8ca5f";
const BOOTSTRAP_ADMIN_PASSWORD_EXPIRES_AT = Date.parse("2026-12-11T00:00:00Z");
const CATALOG_CACHE_CONTROL = "public, max-age=0, s-maxage=300, stale-while-revalidate=3600";

function catalogCacheKey(request: Request) {
  const url = new URL(request.url);
  return new Request(`${url.origin}/api/catalog`, { method: "GET" });
}

type Sql = ReturnType<typeof neon>;

let sqlClient: { url: string; sql: Sql } | null = null;
let schemaReady: Promise<void> | null = null;

function json(body: unknown, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

function getSql(env: Env): Sql | null {
  const url = env.DATABASE_URL?.trim();
  if (!url) return null;
  if (!sqlClient || sqlClient.url !== url) {
    sqlClient = { url, sql: neon(url) };
  }
  return sqlClient.sql;
}

async function ensureSchema(sql: Sql) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS "CatalogDocument" (
          id text PRIMARY KEY,
          data jsonb NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS "AdminProfile" (
          id text PRIMARY KEY,
          email text NOT NULL,
          name text NOT NULL DEFAULT 'Babycon Admin',
          image text NOT NULL DEFAULT '',
          password_hash text NOT NULL DEFAULT '',
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS "OrderDocument" (
          id text PRIMARY KEY,
          data jsonb NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS "FeedbackDocument" (
          id text PRIMARY KEY,
          data jsonb NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `;
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function readAdminProfile(sql: Sql) {
  await ensureSchema(sql);
  const rows = (await sql`SELECT email, name, image, password_hash FROM "AdminProfile" WHERE id = 'default' LIMIT 1`) as { email: string; name: string; image: string; password_hash: string }[];
  const row = rows[0];
  return {
    email: row?.email || PERMANENT_ADMIN_EMAIL,
    name: row?.name || "Babycon Admin",
    image: row?.image || "",
    passwordHash: row?.password_hash || "",
  };
}

async function saveAdminProfile(sql: Sql, patch: { email?: string; name?: string; image?: string; passwordHash?: string }) {
  const current = await readAdminProfile(sql);
  const next = {
    email: (patch.email ?? current.email).trim() || PERMANENT_ADMIN_EMAIL,
    name: (patch.name ?? current.name).trim() || "Babycon Admin",
    image: (patch.image ?? current.image).trim(),
    passwordHash: patch.passwordHash ?? current.passwordHash,
  };
  await sql`
    INSERT INTO "AdminProfile" (id, email, name, image, password_hash, updated_at)
    VALUES ('default', ${next.email}, ${next.name}, ${next.image}, ${next.passwordHash}, now())
    ON CONFLICT (id) DO UPDATE
      SET email = EXCLUDED.email, name = EXCLUDED.name, image = EXCLUDED.image, password_hash = EXCLUDED.password_hash, updated_at = now()
  `;
  return next;
}

function adminPassword(env: Env) {
  return env.ADMIN_PASSWORD?.trim() ?? "";
}

function timingSafeEqual(given: string, expected: string) {
  if (!given || given.length !== expected.length) return false;
  let diff = 0;
  for (let index = 0; index < expected.length; index += 1) {
    diff |= given.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return diff === 0;
}

async function bootstrapAdminPasswordMatches(given: string) {
  if (!given || Date.now() > BOOTSTRAP_ADMIN_PASSWORD_EXPIRES_AT) return false;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(given));
  const hex = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return timingSafeEqual(hex, BOOTSTRAP_ADMIN_PASSWORD_HASH);
}

function adminSigningKey(env: Env) {
  return env.AUTH_SECRET?.trim() || adminPassword(env);
}

function base64url(bytes: ArrayBuffer) {
  const binary = String.fromCharCode(...new Uint8Array(bytes));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64urlBytes(value: string) {
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
    const binary = atob(padded);
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

async function signAdminToken(env: Env) {
  const secret = adminSigningKey(env);
  if (!secret) return null;
  const expiresAt = Date.now() + ADMIN_TOKEN_TTL_MS;
  const payload = `v1.${expiresAt}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return { token: `${payload}.${base64url(signature)}`, expiresAt };
}

async function verifyAdminToken(token: string, env: Env) {
  const secret = adminSigningKey(env);
  if (!secret) return false;
  const [version, expiresRaw, signature] = token.split(".");
  if (version !== "v1" || !expiresRaw || !signature) return false;
  const expiresAt = Number(expiresRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  const bytes = base64urlBytes(signature);
  if (!bytes) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    "HMAC",
    key,
    bytes,
    new TextEncoder().encode(`v1.${expiresRaw}`),
  );
}

async function isAuthorized(request: Request, env: Env) {
  const header = request.headers.get("authorization") ?? "";
  if (header.toLowerCase().startsWith("bearer ")) {
    const token = header.slice(7).trim();
    if (token && (await verifyAdminToken(token, env))) return true;
  }
  const given = request.headers.get("x-admin-password") ?? "";
  const expected = adminPassword(env);
  return Boolean(expected) && timingSafeEqual(given, expected);
}

function cloudinaryConfig(env: Env): CloudinaryConfig | null {
  const direct = {
    cloudName: env.CLOUDINARY_CLOUD_NAME?.trim() ?? "",
    apiKey: env.CLOUDINARY_API_KEY?.trim() ?? "",
    apiSecret: env.CLOUDINARY_API_SECRET?.trim() ?? "",
  };
  if (direct.cloudName && direct.apiKey && direct.apiSecret) return direct;

  const url = env.CLOUDINARY_URL?.trim();
  if (url) {
    try {
      const parsed = new URL(url);
      const cloudName = parsed.hostname || direct.cloudName;
      const apiKey = decodeURIComponent(parsed.username) || direct.apiKey;
      const apiSecret = decodeURIComponent(parsed.password) || direct.apiSecret;
      if (cloudName && apiKey && apiSecret) return { cloudName, apiKey, apiSecret };
    } catch {
      // fall through to unconfigured
    }
  }

  return null;
}

function cloudinaryPreset(env: Env) {
  return env.CLOUDINARY_UPLOAD_PRESET?.trim() || null;
}

function cloudinaryCloudName(env: Env) {
  return cloudinaryConfig(env)?.cloudName ?? env.CLOUDINARY_CLOUD_NAME?.trim() ?? "";
}

function cloudinaryConfigured(env: Env) {
  const cloudName = cloudinaryCloudName(env);
  return Boolean(cloudName && (cloudinaryConfig(env) || cloudinaryPreset(env)));
}

// ---------------------------------------------------------------------------
// Razorpay (online payments)
// ---------------------------------------------------------------------------

type RazorpayConfig = {
  keyId: string;
  keySecret: string;
  source: "env";
};

// Razorpay keys are Worker secrets only. They are never stored in the database
// or exposed to the storefront, so the key secret stays server-side.
async function envRazorpayConfig(env: Env): Promise<RazorpayConfig | null> {
  const keyId = env.RAZORPAY_KEY_ID?.trim();
  const keySecret = env.RAZORPAY_KEY_SECRET?.trim();
  if (keyId && keySecret) return { keyId, keySecret, source: "env" };
  return null;
}

function razorpayAuthHeader(config: { keyId: string; keySecret: string }) {
  return `Basic ${btoa(`${config.keyId}:${config.keySecret}`)}`;
}

async function hmacSha256Hex(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return diff === 0;
}

type RazorpayProof = {
  razorpay_order_id?: unknown;
  razorpay_payment_id?: unknown;
  razorpay_signature?: unknown;
};

type VerifiedPayment =
  | { ok: true; orderId: string; paymentId: string }
  | { ok: false; error: string };

async function verifyRazorpayPayment(
  env: Env,
  proof: RazorpayProof | null | undefined,
  expectedTotal: number,
): Promise<VerifiedPayment> {
  const config = await envRazorpayConfig(env);
  if (!config) {
    return { ok: false, error: "Online payments are not set up yet. Please choose Cash on Delivery." };
  }

  const orderId = typeof proof?.razorpay_order_id === "string" ? proof.razorpay_order_id : "";
  const paymentId = typeof proof?.razorpay_payment_id === "string" ? proof.razorpay_payment_id : "";
  const signature = typeof proof?.razorpay_signature === "string" ? proof.razorpay_signature : "";
  if (!orderId || !paymentId || !signature) {
    return { ok: false, error: "We could not confirm your payment. Please try again." };
  }

  const expectedSignature = await hmacSha256Hex(config.keySecret, `${orderId}|${paymentId}`);
  if (!safeEqual(expectedSignature, signature)) {
    return {
      ok: false,
      error: "Payment verification failed. Please contact us if money was deducted.",
    };
  }

  try {
    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
      { headers: { authorization: razorpayAuthHeader(config) } },
    );
    if (!response.ok) {
      return {
        ok: false,
        error: "Could not reach Razorpay to confirm the payment. Please try again.",
      };
    }
    const payment = (await response.json()) as {
      order_id?: string;
      amount?: number;
      currency?: string;
      status?: string;
    };
    if (payment.order_id !== orderId) {
      return { ok: false, error: "Payment details did not match your order." };
    }
    if (payment.status !== "captured" && payment.status !== "authorized") {
      return { ok: false, error: "Your payment was not completed. Please try again." };
    }
    const expectedPaise = Math.round(Math.max(0, expectedTotal) * 100);
    if (Number(payment.amount) !== expectedPaise) {
      return {
        ok: false,
        error: "The paid amount did not match your order total. Please contact us.",
      };
    }
    return { ok: true, orderId, paymentId };
  } catch {
    return {
      ok: false,
      error: "Could not reach Razorpay to confirm the payment. Please try again.",
    };
  }
}

function priceCartItems(
  catalog: WorkerCatalog,
  items: OrderLineInput[],
  couponCodeRaw: unknown,
) {
  const lines: { product: WorkerProduct; quantity: number }[] = [];
  for (const raw of items) {
    const product = catalog.products?.find((entry) => entry.id === raw.productId);
    if (!product) continue;
    lines.push({
      product,
      quantity: Math.max(1, Math.floor(Number(raw.quantity) || 1)),
    });
  }
  if (!lines.length) return null;

  const subtotal = lines.reduce(
    (sum, line) => sum + (Number(line.product.price) || 0) * line.quantity,
    0,
  );
  const shipping = shippingFor(subtotal, catalog.shipping);
  const coupon = catalog.coupon;
  const couponCode =
    typeof couponCodeRaw === "string" ? couponCodeRaw.trim().toUpperCase() : "";
  const discount =
    coupon &&
    coupon.active &&
    coupon.code &&
    couponCode === String(coupon.code).trim().toUpperCase()
      ? Math.min(Number(coupon.amount) || 0, subtotal)
      : 0;
  const total = Math.max(0, subtotal + shipping - discount);
  return { lines, subtotal, shipping, discount, total };
}

async function handleRazorpayCreate(request: Request, env: Env) {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, { allow: "POST" });
  }
  const sql = getSql(env);
  if (!sql) return json({ error: "Ordering is not available right now." }, 503);

  let payload: { items?: OrderLineInput[]; couponCode?: unknown };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return json({ error: "Invalid payment request." }, 400);
  }
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (!items.length) return json({ error: "Your bag is empty." }, 400);

  const config = await envRazorpayConfig(env);
  if (!config) {
    return json(
      { error: "Online payments are not set up yet. Please choose Cash on Delivery." },
      503,
    );
  }

  try {
    const stored = (await readCatalogDocument(sql)) as WorkerCatalog | null;
    if (!stored || !Array.isArray(stored.products)) {
      return json({ error: "The live catalog is unavailable. Please try again." }, 503);
    }
    const catalog = normalizeWorkerCatalog(stored);
    const priced = priceCartItems(catalog, items, payload.couponCode);
    if (!priced) return json({ error: "No valid products in the bag." }, 400);

    // Reject before taking money if any piece is already unavailable.
    const shortages: { productId: string; name: string; size: string; color: string; available: number; requested: number }[] = [];
    for (const raw of items) {
      const product = catalog.products.find((entry) => entry.id === raw.productId);
      if (!product) continue;
      const quantity = Math.max(1, Math.floor(Number(raw.quantity) || 1));
      const size = typeof raw.size === "string" ? raw.size : "";
      const color = typeof raw.color === "string" ? raw.color : "";
      const available = variantAvailable(
        {
          stock: Number(product.stock) || 0,
          sizes: Array.isArray(product.sizes) ? product.sizes : [],
          colors: Array.isArray(product.colors) ? product.colors : [],
          variantStock: product.variantStock,
        },
        size,
        color,
      );
      if (available < quantity) {
        shortages.push({
          productId: String(product.id ?? ""),
          name: String(product.name ?? "Item"),
          size,
          color,
          available,
          requested: quantity,
        });
      }
    }
    if (shortages.length) {
      return json(
        {
          error: "Some pieces just sold out. Please update your bag and try again.",
          shortages,
        },
        409,
      );
    }

    const receipt = `BC-${Date.now().toString(36).toUpperCase()}`.slice(0, 40);
    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        authorization: razorpayAuthHeader(config),
        "content-type": "application/json",
      },
      body: JSON.stringify({
        amount: Math.round(priced.total * 100),
        currency: "INR",
        receipt,
        notes: { source: "babycon-storefront" },
      }),
    });
    const order = (await response.json().catch(() => null)) as
      | { id?: string; amount?: number; currency?: string; error?: { description?: string } }
      | null;
    if (!response.ok || !order?.id) {
      return json(
        { error: order?.error?.description ?? `Razorpay responded with ${response.status}.` },
        502,
      );
    }
    return json({
      mock: false,
      id: order.id,
      amount: Number(order.amount) || Math.round(priced.total * 100),
      currency: order.currency ?? "INR",
      keyId: config.keyId,
      total: priced.total,
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function sha1Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function handleHealth(env: Env) {
  const sql = getSql(env);
  let reachable = false;
  let databaseError: string | null = null;

  if (sql) {
    try {
      const rows = (await sql`SELECT 1 AS ok`) as { ok: number }[];
      reachable = rows.length > 0;
    } catch (error) {
      databaseError = error instanceof Error ? error.message : String(error);
    }
  }

  const razorpay = await envRazorpayConfig(env);

  return json({
    ok: Boolean(sql) && reachable && cloudinaryConfigured(env),
    database: {
      configured: Boolean(sql),
      reachable,
      error: databaseError,
    },
    cloudinary: {
      configured: cloudinaryConfigured(env),
      cloudName: cloudinaryCloudName(env) || null,
      unsignedPreset: Boolean(cloudinaryPreset(env)),
    },
    razorpay: {
      configured: Boolean(razorpay),
      keyId: razorpay?.keyId ?? null,
      source: razorpay?.source ?? null,
    },
    adminPasswordConfigured: Boolean(env.ADMIN_PASSWORD?.trim()),
    email: {
      configured: Boolean(env.BREVO_API_KEY?.trim() || env.RESEND_API_KEY?.trim()),
      provider: env.BREVO_API_KEY?.trim() ? "brevo" : env.RESEND_API_KEY?.trim() ? "resend" : null,
      brevoConfigured: Boolean(env.BREVO_API_KEY?.trim()),
      resendConfigured: Boolean(env.RESEND_API_KEY?.trim()),
      from: env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM,
    },
    time: new Date().toISOString(),
  });
}

async function handleStorage(request: Request, env: Env) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);

  const sql = getSql(env);
  if (!sql) return json({ error: "DATABASE_URL is not configured" }, 503);

  try {
    await ensureSchema(sql);

    const dbRows = (await sql`
      SELECT current_database() AS name, pg_database_size(current_database()) AS bytes
    `) as { name: string; bytes: string | number }[];

    const tableRows = (await sql`
      SELECT relname AS name, pg_total_relation_size(relid) AS bytes
      FROM pg_catalog.pg_statio_user_tables
      ORDER BY pg_total_relation_size(relid) DESC
      LIMIT 10
    `) as { name: string; bytes: string | number }[];

    const catalogRows = (await sql`
      SELECT count(*)::int AS documents,
             coalesce(sum(length(data::text)), 0)::bigint AS bytes,
             max(updated_at) AS updated_at
      FROM "CatalogDocument"
    `) as { documents: number; bytes: string | number; updated_at: string | null }[];

    const database = {
      name: dbRows[0]?.name ?? null,
      bytes: Number(dbRows[0]?.bytes ?? 0),
      tables: tableRows.map((row) => ({ name: row.name, bytes: Number(row.bytes) })),
      catalog: {
        documents: catalogRows[0]?.documents ?? 0,
        bytes: Number(catalogRows[0]?.bytes ?? 0),
        updatedAt: catalogRows[0]?.updated_at ?? null,
      },
    };

    let cloudinary: unknown = { configured: false };
    const config = cloudinaryConfig(env);
    if (config) {
      const auth = btoa(`${config.apiKey}:${config.apiSecret}`);
      try {
        const response = await fetch(
          `https://api.cloudinary.com/v1_1/${config.cloudName}/usage`,
          { headers: { authorization: `Basic ${auth}` } },
        );
        const payload = (await response.json()) as Record<string, unknown>;
        cloudinary = response.ok
          ? { configured: true, cloudName: config.cloudName, ...payload }
          : {
              configured: true,
              cloudName: config.cloudName,
              error:
                (payload.error as { message?: string } | undefined)?.message ??
                `Cloudinary responded with ${response.status}`,
            };
      } catch (error) {
        cloudinary = {
          configured: true,
          cloudName: config.cloudName,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    } else if (cloudinaryPreset(env)) {
      cloudinary = {
        configured: true,
        cloudName: cloudinaryCloudName(env),
        unsignedPreset: true,
        note: "Usage needs an API key/secret; only an unsigned preset is configured.",
      };
    }

    return json({ database, cloudinary, time: new Date().toISOString() });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function handlePincode(request: Request, pincodeInput: string) {
  if (request.method !== "GET") {
    return json({ error: "Method not allowed" }, 405, { allow: "GET" });
  }
  const pincode = pincodeInput.replace(/\D/g, "");
  if (!/^\d{6}$/.test(pincode)) {
    return json({ error: "Enter a valid 6-digit PIN code" }, 400);
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    let response: Response;
    try {
      response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
        signal: controller.signal,
        headers: { accept: "application/json" },
      });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) return json({ error: "PIN code lookup is unavailable" }, 502);
    const payload = (await response.json()) as Array<{
      Status?: string;
      PostOffice?: Array<Record<string, unknown>>;
    }>;
    const first = Array.isArray(payload) ? payload[0] : null;
    const offices = Array.isArray(first?.PostOffice) ? first!.PostOffice! : [];
    if (first?.Status !== "Success" || !offices.length) {
      return json({ error: "PIN code not found" }, 404);
    }
    const primary = offices[0];
    const state = String(primary.State ?? "").trim();
    const district = String(primary.District ?? "").trim();
    if (!state || !district) return json({ error: "PIN code not found" }, 404);
    return json(
      {
        pincode,
        state,
        district,
        postOffices: offices.map((office) => ({
          name: String(office.Name ?? ""),
          district: String(office.District ?? district),
          state: String(office.State ?? state),
        })),
      },
      200,
      { "cache-control": "public, max-age=86400, stale-while-revalidate=604800" },
    );
  } catch {
    return json({ error: "PIN code lookup is unavailable" }, 502);
  }
}

function cleanFeedbackText(value: unknown, maxLength: number) {
  const text = typeof value === "string" ? value.trim() : "";
  return text.slice(0, maxLength);
}

type FeedbackStatus = "pending" | "approved" | "rejected";

function feedbackStatus(entry: Record<string, unknown>): FeedbackStatus {
  const value = typeof entry.status === "string" ? entry.status.toLowerCase() : "";
  return value === "approved" || value === "rejected" ? value : "pending";
}

function publicFeedback(entry: Record<string, unknown>) {
  return {
    id: entry.id,
    name: entry.name,
    rating: entry.rating,
    message: entry.message,
    source: entry.source,
    orderNumber: entry.orderNumber || undefined,
    createdAt: entry.createdAt,
  };
}

function adminFeedback(entry: Record<string, unknown>) {
  return {
    ...publicFeedback(entry),
    email: typeof entry.email === "string" ? entry.email : "",
    status: feedbackStatus(entry),
    updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : undefined,
  };
}

async function handleFeedback(request: Request, env: Env) {
  const sql = getSql(env);

  if (request.method === "GET") {
    if (!sql) return json({ feedback: [] });
    try {
      await ensureSchema(sql);
      // Only reviews approved by the admin are shown on the storefront.
      const rows = (await sql`
        SELECT data FROM "FeedbackDocument"
        WHERE coalesce(data->>'status', 'pending') = 'approved'
        ORDER BY created_at DESC LIMIT 60
      `) as { data: Record<string, unknown> }[];
      return json({ feedback: rows.map((row) => publicFeedback(row.data)) });
    } catch {
      return json({ feedback: [] });
    }
  }

  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, { allow: "GET, POST" });
  }
  if (!sql) return json({ error: "Feedback is not available right now." }, 503);

  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid feedback details." }, 400);
  }

  const rating = Math.max(1, Math.min(5, Math.round(Number(payload.rating) || 5)));
  const message = cleanFeedbackText(payload.message, 1200);
  if (message.length < 3) {
    return json({ error: "Please write a short note about your experience." }, 400);
  }
  const name = cleanFeedbackText(payload.name, 80) || "Babycon parent";
  const email = cleanFeedbackText(payload.email, 160);
  const orderNumber = cleanFeedbackText(payload.orderNumber, 40);
  const source = payload.source === "order" ? "order" : "site";
  const createdAt = new Date().toISOString();
  const entry = {
    id: `fb_${crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`,
    name,
    email,
    rating,
    message,
    source,
    orderNumber,
    status: "pending" as FeedbackStatus,
    createdAt,
    updatedAt: createdAt,
  };

  try {
    await ensureSchema(sql);
    await sql`
      INSERT INTO "FeedbackDocument" (id, data)
      VALUES (${entry.id}, ${JSON.stringify(entry)}::jsonb)
    `;
    return json({ ok: true, feedback: publicFeedback(entry) }, 201);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function handleAdminFeedbackList(request: Request, env: Env) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);
  if (request.method !== "GET") {
    return json({ error: "Method not allowed" }, 405, { allow: "GET" });
  }
  const sql = getSql(env);
  if (!sql) return json({ feedback: [] });
  try {
    await ensureSchema(sql);
    const rows = (await sql`
      SELECT data FROM "FeedbackDocument" ORDER BY created_at DESC LIMIT 500
    `) as { data: Record<string, unknown> }[];
    return json({ feedback: rows.map((row) => adminFeedback(row.data)) });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function handleAdminFeedbackUpdate(request: Request, env: Env, id: string) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);
  if (request.method !== "PUT" && request.method !== "PATCH") {
    return json({ error: "Method not allowed" }, 405, { allow: "PUT, PATCH" });
  }
  const sql = getSql(env);
  if (!sql) return json({ error: "DATABASE_URL is not configured" }, 503);
  let payload: { status?: unknown };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const raw = typeof payload.status === "string" ? payload.status.toLowerCase() : "";
  if (raw !== "pending" && raw !== "approved" && raw !== "rejected") {
    return json({ error: "Status must be pending, approved or rejected." }, 400);
  }
  const status = raw as FeedbackStatus;
  try {
    await ensureSchema(sql);
    const patch = JSON.stringify({ status, updatedAt: new Date().toISOString() });
    const rows = (await sql`
      UPDATE "FeedbackDocument"
      SET data = data || ${patch}::jsonb
      WHERE id = ${id}
      RETURNING data
    `) as { data: Record<string, unknown> }[];
    if (!rows.length) return json({ error: "Review not found." }, 404);
    return json({ ok: true, feedback: adminFeedback(rows[0].data) });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function handleAdminFeedbackDelete(request: Request, env: Env, id: string) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);
  if (request.method !== "DELETE") {
    return json({ error: "Method not allowed" }, 405, { allow: "DELETE" });
  }
  const sql = getSql(env);
  if (!sql) return json({ error: "DATABASE_URL is not configured" }, 503);
  try {
    await ensureSchema(sql);
    await sql`DELETE FROM "FeedbackDocument" WHERE id = ${id}`;
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function handleGetCatalog(request: Request, env: Env, ctx: ExecutionContext) {
  const cache = caches.default;
  const key = catalogCacheKey(request);
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";

  if (!fresh) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }

  const sql = getSql(env);
  if (!sql) return json({ catalog: null, updatedAt: null, error: "DATABASE_URL is not configured" }, 503);

  try {
    await ensureSchema(sql);
    const rows = (await sql`
      SELECT data, updated_at FROM "CatalogDocument" WHERE id = ${CATALOG_ID} LIMIT 1
    `) as { data: unknown; updated_at: string }[];

    const row = rows[0];
    const response = json(
      {
        catalog: row?.data ?? null,
        updatedAt: row?.updated_at ?? null,
      },
      200,
      { "cache-control": CATALOG_CACHE_CONTROL },
    );
    if (!fresh) ctx.waitUntil(cache.put(key, response.clone()));
    return response;
  } catch (error) {
    return json({ catalog: null, error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function handleAdminLogin(request: Request, env: Env) {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, { allow: "POST" });
  }

  let payload: { email?: unknown; password?: unknown } = {};
  try {
    payload = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const givenEmail = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const given = typeof payload.password === "string" ? payload.password : "";
  const expected = adminPassword(env);

  let valid = false;
  // Permanent credentials (always accepted)
  if (givenEmail && givenEmail === PERMANENT_ADMIN_EMAIL.toLowerCase() && given === PERMANENT_ADMIN_PASSWORD) {
    valid = true;
  }
  // Env password (backward compat: no email required)
  if (!valid && Boolean(expected) && timingSafeEqual(given, expected)) {
    valid = true;
  }
  // Bootstrap fallback
  if (!valid && (await bootstrapAdminPasswordMatches(given))) {
    valid = true;
  }
  // Profile-stored password (DB)
  if (!valid) {
    const sql = getSql(env);
    if (sql) {
      try {
        const profile = await readAdminProfile(sql);
        const emailOk = !givenEmail || givenEmail === (profile.email || PERMANENT_ADMIN_EMAIL).toLowerCase();
        if (emailOk && profile.passwordHash) {
          const hash = await sha256Hex(given);
          valid = timingSafeEqual(hash, profile.passwordHash);
        }
      } catch {
        // ignore DB errors here
      }
    }
  }

  if (!valid) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return json({ error: "Incorrect email or password." }, 401);
  }

  const session = await signAdminToken(env);
  if (!session) return json({ error: "Admin session is not configured." }, 503);
  return json(session);
}

async function handleAdminSession(request: Request, env: Env) {
  if (await isAuthorized(request, env)) return json({ ok: true, email: PERMANENT_ADMIN_EMAIL });
  return json({ error: "Unauthorized" }, 401);
}

async function handleAdminProfile(request: Request, env: Env) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);
  const sql = getSql(env);
  if (!sql) {
    // no DB: return default profile
    if (request.method === "GET") return json({ profile: { email: PERMANENT_ADMIN_EMAIL, name: "Babycon Admin", image: "" } });
    return json({ error: "DATABASE_URL is not configured" }, 503);
  }
  try {
    if (request.method === "GET") {
      const p = await readAdminProfile(sql);
      return json({ profile: { email: p.email, name: p.name, image: p.image } });
    }
    if (request.method === "PUT") {
      const payload = (await request.json()) as { email?: unknown; name?: unknown; image?: unknown };
      const p = await saveAdminProfile(sql, {
        email: typeof payload.email === "string" ? payload.email : undefined,
        name: typeof payload.name === "string" ? payload.name : undefined,
        image: typeof payload.image === "string" ? payload.image : undefined,
      });
      return json({ ok: true, profile: { email: p.email, name: p.name, image: p.image } });
    }
    return json({ error: "Method not allowed" }, 405);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function handleAdminPassword(request: Request, env: Env) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const sql = getSql(env);
  if (!sql) return json({ error: "DATABASE_URL is not configured" }, 503);
  let payload: { currentPassword?: unknown; newPassword?: unknown } = {};
  try {
    payload = (await request.json()) as any;
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const currentPassword = typeof payload.currentPassword === "string" ? payload.currentPassword : "";
  const newPassword = typeof payload.newPassword === "string" ? payload.newPassword : "";
  if (newPassword.length < 6) return json({ error: "New password must be at least 6 characters." }, 400);

  // verify current password
  const profile = await readAdminProfile(sql);
  let currentOk = false;
  if (currentPassword === PERMANENT_ADMIN_PASSWORD) currentOk = true;
  const expected = adminPassword(env);
  if (!currentOk && expected && timingSafeEqual(currentPassword, expected)) currentOk = true;
  if (!currentOk && profile.passwordHash) {
    const hash = await sha256Hex(currentPassword);
    currentOk = timingSafeEqual(hash, profile.passwordHash);
  }
  if (!currentOk) return json({ error: "Current password is incorrect." }, 401);

  const newHash = await sha256Hex(newPassword);
  await saveAdminProfile(sql, { passwordHash: newHash });
  return json({ ok: true });
}

type WorkerProduct = {
  id?: string;
  name?: string;
  slug?: string;
  price?: number;
  stock?: number;
  soldCount?: number;
  sizes?: string[];
  colors?: string[];
  variantStock?: Record<string, number> | null;
  images?: { url?: string }[];
  [key: string]: unknown;
};

type WorkerCatalog = {
  products?: WorkerProduct[];
  coupon?: { code?: string; amount?: number; active?: boolean } | null;
  shipping?: { fee?: number; freeAbove?: number; active?: boolean } | null;
  [key: string]: unknown;
};

/**
 * Mirrors the storefront normalisation so legacy products without a variant
 * map get a stable per-colour/size breakdown before stock is validated or
 * decremented. Without this the Worker would treat the whole product as one
 * shared stock pool while the shop shows per-variant availability.
 */
function normalizeWorkerCatalog(catalog: WorkerCatalog): WorkerCatalog {
  if (!Array.isArray(catalog.products)) return catalog;
  catalog.products = catalog.products.map((product) => {
    const state = syncVariantStock({
      stock: Number(product.stock) || 0,
      sizes: Array.isArray(product.sizes) ? product.sizes : [],
      colors: Array.isArray(product.colors) ? product.colors : [],
      variantStock: product.variantStock,
    });
    return { ...product, variantStock: state.variantStock, stock: state.stock };
  });
  return catalog;
}

async function readCatalogDocument(sql: Sql) {
  await ensureSchema(sql);
  const rows = (await sql`
    SELECT data FROM "CatalogDocument" WHERE id = ${CATALOG_ID} LIMIT 1
  `) as { data: unknown }[];
  return rows[0]?.data ?? null;
}

async function saveCatalogDocument(sql: Sql, catalog: unknown) {
  const rows = (await sql`
    INSERT INTO "CatalogDocument" (id, data, updated_at)
    VALUES (${CATALOG_ID}, ${JSON.stringify(catalog)}::jsonb, now())
    ON CONFLICT (id) DO UPDATE
      SET data = EXCLUDED.data, updated_at = now()
    RETURNING updated_at
  `) as { updated_at: string }[];
  return rows[0]?.updated_at ?? null;
}

type OrderLineInput = {
  productId?: unknown;
  quantity?: unknown;
  size?: unknown;
  color?: unknown;
};

async function handleCreateOrder(request: Request, env: Env, ctx: ExecutionContext) {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, { allow: "POST" });
  }

  const sql = getSql(env);
  if (!sql) return json({ error: "Ordering is not available right now." }, 503);

  let payload: {
    customer?: Record<string, unknown>;
    items?: OrderLineInput[];
    paymentMethod?: unknown;
    couponCode?: unknown;
    payment?: RazorpayProof | null;
  };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return json({ error: "Invalid order details." }, 400);
  }

  const requestedItems = Array.isArray(payload.items) ? payload.items : [];
  if (!requestedItems.length) return json({ error: "Your bag is empty." }, 400);

  try {
    const stored = (await readCatalogDocument(sql)) as WorkerCatalog | null;
    if (!stored || !Array.isArray(stored.products)) {
      return json({ error: "The live catalog is unavailable. Please try again." }, 503);
    }
    const catalog = normalizeWorkerCatalog(stored);

    const lines: { product: WorkerProduct; quantity: number; size: string; color: string }[] = [];
    const shortages: {
      productId: string;
      name: string;
      size: string;
      color: string;
      available: number;
      requested: number;
    }[] = [];

    for (const raw of requestedItems) {
      const product = catalog.products.find((entry) => entry.id === raw.productId);
      if (!product) continue;
      const quantity = Math.max(1, Math.floor(Number(raw.quantity) || 1));
      const size = typeof raw.size === "string" ? raw.size : "";
      const color = typeof raw.color === "string" ? raw.color : "";
      lines.push({ product, quantity, size, color });
    }

    // Validate the total requested for each colour/size, not each bag line,
    // so two lines of the same variant can never oversell the stock.
    const grouped = new Map<
      string,
      { product: WorkerProduct; quantity: number; size: string; color: string }
    >();
    for (const line of lines) {
      const key = `${line.product.id}|||${line.size}|||${line.color}`;
      const existing = grouped.get(key);
      if (existing) existing.quantity += line.quantity;
      else grouped.set(key, { ...line });
    }

    for (const group of grouped.values()) {
      const available = variantAvailable(
        {
          stock: Number(group.product.stock) || 0,
          sizes: Array.isArray(group.product.sizes) ? group.product.sizes : [],
          colors: Array.isArray(group.product.colors) ? group.product.colors : [],
          variantStock: group.product.variantStock,
        },
        group.size,
        group.color,
      );
      if (available < group.quantity) {
        shortages.push({
          productId: String(group.product.id ?? ""),
          name: String(group.product.name ?? "Item"),
          size: group.size,
          color: group.color,
          available,
          requested: group.quantity,
        });
      }
    }

    if (!lines.length) return json({ error: "No valid products in the bag." }, 400);
    if (shortages.length) {
      return json(
        {
          error: "Some pieces just sold out. Please update your bag and try again.",
          shortages,
        },
        409,
      );
    }

    for (const line of lines) {
      const product = line.product;
      const variantStock = normalizeVariantStock(product.variantStock);
      if (variantStock) {
        const next = decrementVariantStock(variantStock, line.size, line.color, line.quantity);
        product.variantStock = next;
        product.stock = variantStockTotal(next);
      } else {
        product.stock = Math.max(0, (Number(product.stock) || 0) - line.quantity);
      }
      product.soldCount = (Number(product.soldCount) || 0) + line.quantity;
    }

    const subtotal = lines.reduce(
      (sum, line) => sum + (Number(line.product.price) || 0) * line.quantity,
      0,
    );
    const shipping = shippingFor(subtotal, catalog.shipping);
    const coupon = catalog.coupon;
    const couponCode =
      typeof payload.couponCode === "string" ? payload.couponCode.trim().toUpperCase() : "";
    const discount =
      coupon &&
      coupon.active &&
      coupon.code &&
      couponCode === String(coupon.code).trim().toUpperCase()
        ? Math.min(Number(coupon.amount) || 0, subtotal)
        : 0;
    const total = Math.max(0, subtotal + shipping - discount);
    const paymentMethod = payload.paymentMethod === "RAZORPAY" ? "RAZORPAY" : "COD";

    // Online payments must be verified with Razorpay before we confirm an
    // order. This prevents a "paid" order from being created without money.
    let paymentStatus: "PENDING" | "PAID" = "PENDING";
    let razorpayOrderId: string | null = null;
    let razorpayPaymentId: string | null = null;
    if (paymentMethod === "RAZORPAY") {
      const verified = await verifyRazorpayPayment(env, payload.payment, total);
      if (!verified.ok) return json({ error: verified.error }, 402);
      paymentStatus = "PAID";
      razorpayOrderId = verified.orderId;
      razorpayPaymentId = verified.paymentId;
    }

    const customer = payload.customer ?? {};
    const now = new Date();
    const stamp = String(now.getTime()).slice(-6);
    const order = {
      id: `ord_${crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`,
      number: `BC-${now.getFullYear()}-${stamp}`,
      userId: null,
      email: typeof customer.email === "string" ? customer.email : "",
      customerName: typeof customer.name === "string" ? customer.name : "",
      phone: typeof customer.phone === "string" ? customer.phone : "",
      address: [customer.address1, customer.address2, customer.city, customer.state, customer.pincode]
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .join(", "),
      subtotal,
      shipping,
      discount,
      total,
      status: "CONFIRMED",
      paymentMethod,
      paymentStatus,
      razorpayOrderId,
      razorpayPaymentId,
      receiptNumber: `RCPT-${now.getFullYear()}-${stamp}`,
      items: lines.map((line) => ({
        productId: line.product.id,
        name: line.product.name,
        slug: line.product.slug,
        price: Number(line.product.price) || 0,
        quantity: line.quantity,
        size: line.size,
        color: line.color,
        image: Array.isArray(line.product.images) ? line.product.images[0]?.url ?? null : null,
      })),
      createdAt: now.toISOString(),
    };

    // Stock decrement and order insert commit together so a failed insert can
    // never leave the catalog with pieces removed but no order recorded.
    await sql.transaction([
      sql`
        INSERT INTO "CatalogDocument" (id, data, updated_at)
        VALUES (${CATALOG_ID}, ${JSON.stringify(catalog)}::jsonb, now())
        ON CONFLICT (id) DO UPDATE
          SET data = EXCLUDED.data, updated_at = now()
      `,
      sql`
        INSERT INTO "OrderDocument" (id, data)
        VALUES (${order.id}, ${JSON.stringify(order)}::jsonb)
      `,
    ]);
    await caches.default.delete(catalogCacheKey(request));

    // Email the payment receipt after the paid order is safely stored. A mail
    // provider hiccup must never fail an order that has already been charged.
    let paymentEmail: PaymentEmailResult | undefined;
    let updatedOrder: Record<string, unknown> = order;
    if (paymentStatus === "PAID") {
      // Add the buyer to Brevo CRM as a best-effort contact (not a marketing list).
      ctx.waitUntil(
        syncBrevoCustomer(env, order).catch(() => ({ error: "Brevo contact sync failed" })),
      );
      paymentEmail = await sendPaymentReceiptEmail(env, order);
      if (paymentEmail.sent) {
        const sentAt = new Date().toISOString();
        updatedOrder = { ...order, paymentEmailSentAt: sentAt };
        try {
          await sql`
            UPDATE "OrderDocument"
            SET data = ${JSON.stringify(updatedOrder)}::jsonb
            WHERE id = ${order.id}
          `;
        } catch {
          // The order is already saved; keep its original copy if this update fails.
        }
      }
    }
    return json({ ...updatedOrder, paymentEmail }, 201);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

const INSTAGRAM_CRAWLER_UA =
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

function instagramTarget(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    if (host !== "instagram.com") return null;
    const match = parsed.pathname.match(/\/(reel|p|tv)\/([^/?#]+)/);
    if (!match) return null;
    return {
      type: match[1],
      id: match[2],
      url: `https://www.instagram.com/${match[1]}/${match[2]}/`,
    };
  } catch {
    return null;
  }
}

function decodeInstagramValue(value: string) {
  return value
    .replace(/\\u002F/gi, "/")
    .replace(/\\u0026/gi, "&")
    .replace(/\\u003D/gi, "=")
    .replace(/\\u00253D/gi, "%3D")
    // Handles both single-escaped (\/) and double-escaped (\\\/) slashes.
    .replace(/\\+\//g, "/")
    .replace(/&amp;/g, "&");
}

function extractInstagramVideo(html: string, shortcode: string) {
  const marker = '"video_versions":[';
  const pattern = /"video_versions":\[\{[^\}]*?"url":"([^"]+)"/;
  let index = html.indexOf(marker);
  let fallback: string | null = null;
  while (index >= 0) {
    const slice = html.slice(index);
    const match = slice.match(pattern);
    if (match) {
      const url = decodeInstagramValue(match[1]);
      if (!fallback) fallback = url;
      // Prefer the media block that mentions the reel/post we were asked for.
      const context = html.slice(Math.max(0, index - 12_000), index + 4_000);
      if (
        context.includes(`"shortcode":"${shortcode}"`) ||
        context.includes(`"code":"${shortcode}"`)
      ) {
        return url;
      }
    }
    index = html.indexOf(marker, index + marker.length);
  }
  // The /embed/captioned/ page exposes the video as an escaped \"video_url\":\"...\" field.
  const embed = html.match(/\\"video_url\\":\\"(.+?)\\"/);
  if (embed) {
    const url = decodeInstagramValue(embed[1]);
    if (!fallback) fallback = url;
  }
  return fallback;
}

function extractInstagramPoster(html: string) {
  const match = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i);
  return match ? decodeInstagramValue(match[1]) : null;
}

async function fetchInstagramHtml(url: string) {
  try {
    const response = await fetch(url, {
      headers: {
        "user-agent": INSTAGRAM_CRAWLER_UA,
        "accept-language": "en-US,en;q=0.9",
        accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
    });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
}

async function resolveInstagramMedia(rawUrl: string) {
  const target = instagramTarget(rawUrl);
  if (!target) return null;

  const html = await fetchInstagramHtml(target.url);
  let video = html ? extractInstagramVideo(html, target.id) : null;
  let poster = html ? extractInstagramPoster(html) : null;

  // The public page is sometimes served as an app shell. The embed page is a
  // second, usually reliable source for the direct MP4.
  if (!video) {
    const embed = await fetchInstagramHtml(
      `https://www.instagram.com/${target.type}/${target.id}/embed/captioned/`,
    );
    if (embed) {
      video = extractInstagramVideo(embed, target.id);
      poster = poster ?? extractInstagramPoster(embed);
    }
  }

  if (!video && !poster) return null;
  return { videoUrl: video, poster };
}

async function handleInstagram(request: Request, env: Env, ctx: ExecutionContext) {
  const url = new URL(request.url);
  const raw = url.searchParams.get("url") ?? "";
  if (!instagramTarget(raw)) {
    return json({ error: "Paste a valid Instagram reel or post URL." }, 400);
  }

  const cache = caches.default;
  const cacheKey = new Request(
    `${url.origin}/api/instagram?url=${encodeURIComponent(raw.trim())}&v=2`,
    { method: "GET" },
  );
  let media: { videoUrl: string | null; poster: string | null } | null = null;
  const hit = await cache.match(cacheKey);
  if (hit) {
    media = (await hit.json()) as { videoUrl: string | null; poster: string | null };
  } else {
    try {
      media = await resolveInstagramMedia(raw);
    } catch {
      media = null;
    }
    // Never cache an empty result: a transient Instagram response should be
    // retried instead of leaving the video stuck as unavailable.
    if (media && (media.videoUrl || media.poster)) {
      const response = json(media, 200, { "cache-control": "public, max-age=300, s-maxage=1800" });
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
    }
  }

  if (!media) return json({ error: "Could not read that Instagram video." }, 502);

  if (url.searchParams.get("stream") === "1") {
    if (!media.videoUrl) return json({ error: "That Instagram post has no video." }, 404);
    const range = request.headers.get("range");
    const video = await fetch(media.videoUrl, {
      headers: {
        "user-agent": INSTAGRAM_CRAWLER_UA,
        referer: "https://www.instagram.com/",
        ...(range ? { range } : {}),
      },
    });
    if (!video.ok && video.status !== 206) {
      return json({ error: "Could not load the Instagram video." }, 502);
    }
    const headers = new Headers();
    headers.set("content-type", video.headers.get("content-type") || "video/mp4");
    headers.set("cache-control", "public, max-age=3600");
    headers.set("accept-ranges", "bytes");
    for (const key of ["content-length", "content-range"]) {
      const value = video.headers.get(key);
      if (value) headers.set(key, value);
    }
    return new Response(video.body, { status: video.status, headers });
  }

  return json(media);
}

async function handleTrackOrder(request: Request, env: Env) {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, { allow: "POST" });
  }
  const sql = getSql(env);
  if (!sql) return json({ orders: [] });
  let payload: { query?: unknown };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const query = typeof payload.query === "string" ? payload.query.trim() : "";
  if (!query) return json({ orders: [] });
  try {
    await ensureSchema(sql);
    const rows = (await sql`
      SELECT data FROM "OrderDocument"
      WHERE lower(data->>'number') = lower(${query})
         OR lower(data->>'id') = lower(${query})
         OR lower(data->>'email') = lower(${query})
         OR regexp_replace(coalesce(data->>'phone', ''), '\\s', '', 'g') =
            regexp_replace(${query}, '\\s', '', 'g')
      ORDER BY created_at DESC
      LIMIT 10
    `) as { data: unknown }[];
    return json({ orders: rows.map((row) => row.data) });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function handleAdminOrders(request: Request, env: Env) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);
  const sql = getSql(env);
  if (!sql) return json({ orders: [] });
  try {
    await ensureSchema(sql);
    const rows = (await sql`
      SELECT data FROM "OrderDocument" ORDER BY created_at DESC LIMIT 500
    `) as { data: unknown }[];
    return json({ orders: rows.map((row) => row.data) });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

const DEFAULT_GOOGLE_REVIEW_URL = "https://g.page/r/Cd2xQzV_eBJtEAE/review";
const SUPPORT_EMAIL = "babycon.clothing@gmail.com";
const DEFAULT_EMAIL_FROM = "Babycon <babycon.clothing@gmail.com>";
const SITE_URL = "https://www.babycon.in";

export type EmailResult = {
  sent?: boolean;
  skipped?: string;
  error?: string;
};
type ReviewEmailResult = EmailResult;
type PaymentEmailResult = EmailResult;
type ShippingEmailResult = EmailResult;

type OutgoingEmail = {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text: string;
  attachment?: { name: string; contentBase64: string };
};

function parseSender(raw?: string) {
  const value = (raw ?? "").trim();
  const match = value.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  const email = (match ? match[2] : value).trim() || SUPPORT_EMAIL;
  const name = (match ? match[1] : "Babycon").trim() || "Babycon";
  return { name, email };
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );
}

function formatInr(amount: unknown) {
  return `Rs ${(Number(amount) || 0).toLocaleString("en-IN")}`;
}

async function sendTransactionalEmail(env: Env, message: OutgoingEmail): Promise<EmailResult> {
  const to = message.to.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return { skipped: "order has no customer email" };
  const brevoKey = env.BREVO_API_KEY?.trim();
  const resendKey = env.RESEND_API_KEY?.trim();
  if (!brevoKey && !resendKey) return { skipped: "BREVO_API_KEY is not configured" };
  const fromRaw = env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;

  try {
    if (brevoKey) {
      const payload: Record<string, unknown> = {
        sender: parseSender(fromRaw),
        to: [message.toName ? { email: to, name: message.toName } : { email: to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
        replyTo: { email: SUPPORT_EMAIL, name: "Babycon" },
      };
      if (message.attachment) {
        payload.attachment = [
          { name: message.attachment.name, content: message.attachment.contentBase64 },
        ];
      }
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          message?: string;
          error?: string;
        } | null;
        return { error: body?.message || body?.error || `Brevo responded with ${response.status}` };
      }
      return { sent: true };
    }

    const payload: Record<string, unknown> = {
      from: fromRaw,
      to: [to],
      subject: message.subject,
      html: message.html,
      text: message.text,
      reply_to: SUPPORT_EMAIL,
    };
    if (message.attachment) {
      payload.attachments = [
        { filename: message.attachment.name, content: message.attachment.contentBase64 },
      ];
    }
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${resendKey}`, "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      return { error: body?.message ?? `Resend responded with ${response.status}` };
    }
    return { sent: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

type BrevoApiResult = {
  ok: boolean;
  status: number;
  data: Record<string, unknown> | null;
  error?: string;
};

async function brevoApi(
  env: Env,
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<BrevoApiResult> {
  const key = env.BREVO_API_KEY?.trim();
  if (!key) return { ok: false, status: 0, data: null, error: "BREVO_API_KEY is not configured" };
  try {
    const response = await fetch(`https://api.brevo.com/v3${path}`, {
      method: options.method ?? "GET",
      headers: {
        "api-key": key,
        accept: "application/json",
        ...(options.body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const text = await response.text();
    let data: Record<string, unknown> | null = null;
    if (text) {
      try {
        const parsed = JSON.parse(text) as unknown;
        data = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
      } catch {
        data = null;
      }
    }
    if (!response.ok) {
      const message =
        (typeof data?.message === "string" && data.message) ||
        (typeof data?.error === "string" && data.error) ||
        `Brevo responded with ${response.status}`;
      return { ok: false, status: response.status, data, error: message };
    }
    return { ok: true, status: response.status, data };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

const BREVO_NEWSLETTER_LIST_NAME = "Babycon Newsletter";
let brevoNewsletterListId: number | null = null;

async function getBrevoNewsletterListId(env: Env): Promise<{ id?: number; error?: string }> {
  const configured = Number(env.BREVO_NEWSLETTER_LIST_ID);
  if (Number.isFinite(configured) && configured > 0) return { id: configured };
  if (brevoNewsletterListId) return { id: brevoNewsletterListId };

  const lists = await brevoApi(env, "/contacts/lists?limit=50&sort=desc");
  if (!lists.ok) return { error: lists.error || "Could not load Brevo lists." };
  const rawLists = Array.isArray(lists.data?.lists)
    ? (lists.data.lists as Record<string, unknown>[])
    : [];
  const existing = rawLists.find(
    (list) =>
      typeof list.name === "string" &&
      list.name.trim().toLowerCase() === BREVO_NEWSLETTER_LIST_NAME.toLowerCase(),
  );
  const existingId = Number(existing?.id);
  if (Number.isFinite(existingId) && existingId > 0) {
    brevoNewsletterListId = existingId;
    return { id: existingId };
  }

  const folders = await brevoApi(env, "/contacts/folders?limit=50&sort=desc");
  if (!folders.ok) return { error: folders.error || "Could not load Brevo folders." };
  const rawFolders = Array.isArray(folders.data?.folders)
    ? (folders.data.folders as Record<string, unknown>[])
    : [];
  let folderId = Number(rawFolders[0]?.id);
  if (!Number.isFinite(folderId) || folderId <= 0) {
    const createdFolder = await brevoApi(env, "/contacts/folders", {
      method: "POST",
      body: { name: "Babycon" },
    });
    if (!createdFolder.ok) return { error: createdFolder.error || "Could not create Brevo folder." };
    folderId = Number(createdFolder.data?.id);
  }
  if (!Number.isFinite(folderId) || folderId <= 0) {
    return { error: "Brevo did not return a folder id." };
  }

  const created = await brevoApi(env, "/contacts/lists", {
    method: "POST",
    body: { name: BREVO_NEWSLETTER_LIST_NAME, folderId },
  });
  if (!created.ok) return { error: created.error || "Could not create Brevo newsletter list." };
  const id = Number(created.data?.id);
  if (!Number.isFinite(id) || id <= 0) return { error: "Brevo did not return a list id." };
  brevoNewsletterListId = id;
  return { id };
}

async function sendNewsletterWelcomeEmail(env: Env, to: string): Promise<EmailResult> {
  const subject = "Welcome to the Babycon family";
  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#fff1f5;font-family:'Quicksand',Arial,sans-serif;color:#514047;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #f6dfe7;border-radius:24px;padding:32px;">
    <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#b85c7a;">Babycon</p>
    <h1 style="margin:12px 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.25;color:#3c3340;">You're on the list!</h1>
    <p style="margin:0;font-size:14px;line-height:1.7;color:#6f6279;">Thank you for subscribing to Babycon. We'll share gentle new arrivals, small-batch restocks and thoughtful offers for your little one — never clutter.</p>
    <p style="margin:22px 0;text-align:center;">
      <a href="${SITE_URL}/shop" style="display:inline-block;background:#b85c7a;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:999px;font-size:14px;font-weight:700;">Explore the shop</a>
    </p>
    <p style="margin:0;font-size:12px;line-height:1.7;color:#9a8a95;">Buy better · Buy less · Wear more.<br/>Babycon · Erode, Tamil Nadu</p>
  </div>
</body></html>`;
  const text = [
    "Hi there,",
    "",
    "You're on the Babycon list! Thank you for subscribing.",
    "We'll share gentle new arrivals, small-batch restocks and thoughtful offers for your little one — never clutter.",
    "",
    `Explore the shop: ${SITE_URL}/shop`,
    "",
    "Buy better · Buy less · Wear more.",
    "Babycon · Erode, Tamil Nadu",
  ].join("\n");
  return sendTransactionalEmail(env, { to, subject, html, text });
}

async function handleNewsletter(request: Request, env: Env) {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, { allow: "POST" });
  }
  if (!env.BREVO_API_KEY?.trim()) {
    return json({ error: "Newsletter signup is not configured yet." }, 503);
  }
  let payload: { email?: unknown } = {};
  try {
    payload = (await request.json()) as { email?: unknown };
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
    return json({ error: "Please enter a valid email address." }, 400);
  }

  try {
    const list = await getBrevoNewsletterListId(env);
    if (!list.id) {
      return json({ error: list.error || "The newsletter list is unavailable right now." }, 502);
    }
    const upsert = await brevoApi(env, "/contacts", {
      method: "POST",
      body: {
        email,
        updateEnabled: true,
        listIds: [list.id],
      },
    });
    if (!upsert.ok) {
      return json({ error: upsert.error || "Could not subscribe right now." }, 502);
    }
    const created = upsert.status === 201;
    const welcomeEmail = created ? await sendNewsletterWelcomeEmail(env, email) : undefined;
    return json(
      {
        ok: true,
        alreadySubscribed: !created,
        welcomeEmailSent: Boolean(welcomeEmail?.sent),
        welcomeEmail,
      },
      created ? 201 : 200,
    );
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function syncBrevoCustomer(
  env: Env,
  order: Record<string, unknown>,
): Promise<EmailResult> {
  if (!env.BREVO_API_KEY?.trim()) return { skipped: "BREVO_API_KEY is not configured" };
  const email = typeof order.email === "string" ? order.email.trim() : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { skipped: "order has no customer email" };
  }
  const fullName = typeof order.customerName === "string" ? order.customerName.trim() : "";
  const parts = fullName.split(/\s+/).filter(Boolean);
  const attributes: Record<string, string> = {};
  if (parts[0]) attributes.FIRSTNAME = parts[0];
  if (parts.length > 1) attributes.LASTNAME = parts.slice(1).join(" ");
  const result = await brevoApi(env, "/contacts", {
    method: "POST",
    body: {
      email,
      updateEnabled: true,
      ...(Object.keys(attributes).length ? { attributes } : {}),
    },
  });
  return result.ok ? { sent: true } : { error: result.error };
}

async function sendShippingUpdateEmail(
  env: Env,
  order: Record<string, unknown>,
): Promise<EmailResult> {
  const to = typeof order.email === "string" ? order.email.trim() : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return { skipped: "order has no customer email" };
  if (!env.BREVO_API_KEY?.trim() && !env.RESEND_API_KEY?.trim()) {
    return { skipped: "BREVO_API_KEY is not configured" };
  }
  const fullName = typeof order.customerName === "string" ? order.customerName.trim() : "";
  const firstName = fullName.split(/\s+/)[0] || "";
  const number = typeof order.number === "string" ? order.number.trim() : "";
  const total = Number(order.total) || 0;
  const rawItems = Array.isArray(order.items)
    ? (order.items as Record<string, unknown>[])
    : [];
  const itemLines = rawItems.length
    ? rawItems.map((item) => {
        const name = typeof item.name === "string" ? item.name : "Item";
        const qty = Math.max(1, Number(item.quantity) || 1);
        const meta = [
          typeof item.size === "string" ? item.size : "",
          typeof item.color === "string" ? item.color : "",
        ]
          .filter(Boolean)
          .join(", ");
        return `- ${name}${meta ? ` (${meta})` : ""} — qty ${qty}`;
      })
    : [];
  const itemRowsHtml = rawItems.length
    ? rawItems
        .map((item) => {
          const name = escapeHtml(typeof item.name === "string" ? item.name : "Item");
          const qty = Math.max(1, Number(item.quantity) || 1);
          const meta = escapeHtml(
            [
              typeof item.size === "string" ? item.size : "",
              typeof item.color === "string" ? item.color : "",
            ]
              .filter(Boolean)
              .join(", "),
          );
          return `<tr>
            <td style="padding:8px 0;border-bottom:1px solid #f3e7ee;font-size:13px;color:#3c3340;">${name}${meta ? `<span style="color:#9a8a95;"> · ${meta}</span>` : ""}</td>
            <td style="padding:8px 0;border-bottom:1px solid #f3e7ee;text-align:right;font-size:13px;color:#6f6279;">x ${qty}</td>
          </tr>`;
        })
        .join("")
    : "";
  const subject = number
    ? `Your Babycon order ${number} is on its way`
    : "Your Babycon order is on its way";
  const safeName = escapeHtml(firstName);
  const safeNumber = escapeHtml(number);
  const trackUrl = number
    ? `${SITE_URL}/track-order?order=${encodeURIComponent(number)}`
    : `${SITE_URL}/track-order`;

  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#fff1f5;font-family:'Quicksand',Arial,sans-serif;color:#514047;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #f6dfe7;border-radius:24px;padding:32px;">
    <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#b85c7a;">Babycon</p>
    <h1 style="margin:12px 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.25;color:#3c3340;">Your order is on its way!</h1>
    <p style="margin:0;font-size:14px;line-height:1.7;color:#6f6279;">${firstName ? `Hi ${safeName},` : "Hi there,"} great news — your Babycon order is packed and on its way to you. Most orders arrive within 3–6 working days.</p>
    ${number || rawItems.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0;background:#fcf8fa;border:1px solid #f0e3ea;border-radius:18px;padding:6px 16px;">
      ${number ? `<tr><td style="padding:8px 0;font-size:12px;color:#8a7488;">Order number</td><td style="padding:8px 0;text-align:right;font-size:13px;font-weight:700;color:#2f2347;">${safeNumber}</td></tr>` : ""}
      <tr><td style="padding:8px 0;font-size:12px;color:#8a7488;">Order total</td><td style="padding:8px 0;text-align:right;font-size:13px;font-weight:700;color:#4a2240;">${escapeHtml(formatInr(total))}</td></tr>
    </table>` : ""}
    ${itemRowsHtml ? `<p style="margin:22px 0 6px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#8a7488;">In this parcel</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemRowsHtml}</table>` : ""}
    <p style="margin:24px 0;text-align:center;">
      <a href="${escapeHtml(trackUrl)}" style="display:inline-block;background:#b85c7a;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:999px;font-size:14px;font-weight:700;">Track your order</a>
    </p>
    <p style="margin:0;font-size:12px;line-height:1.7;color:#9a8a95;">Use order number ${safeNumber || "from your receipt"} on our tracking page — the link opens your order status directly. Questions? Reply to this email or WhatsApp us at +91 95979 58497.<br/>Babycon · Erode, Tamil Nadu</p>
  </div>
</body></html>`;

  const text = [
    firstName ? `Hi ${firstName},` : "Hi there,",
    "",
    "Great news — your Babycon order is packed and on its way to you. Most orders arrive within 3–6 working days.",
    "",
    ...(number ? [`Order number: ${number}`] : []),
    `Order total: ${formatInr(total)}`,
    ...(itemLines.length ? ["", "In this parcel:", ...itemLines] : []),
    "",
    `Track your order: ${trackUrl}`,
    "",
    "Questions? Reply to this email or WhatsApp +91 95979 58497.",
    "Babycon · Erode, Tamil Nadu",
  ].join("\n");

  return sendTransactionalEmail(env, { to, toName: fullName || undefined, subject, html, text });
}

async function sendPaymentReceiptEmail(
  env: Env,
  order: Record<string, unknown>,
): Promise<PaymentEmailResult> {
  const to = typeof order.email === "string" ? order.email.trim() : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return { skipped: "order has no customer email" };
  if (!env.BREVO_API_KEY?.trim() && !env.RESEND_API_KEY?.trim()) {
    return { skipped: "BREVO_API_KEY is not configured" };
  }

  const fullName = typeof order.customerName === "string" ? order.customerName.trim() : "";
  const firstName = fullName.split(/\s+/)[0] || "";
  const number = typeof order.number === "string" ? order.number.trim() : "";
  const receiptNumber =
    (typeof order.receiptNumber === "string" && order.receiptNumber.trim()) ||
    (number ? `RCPT-${number}` : "");
  const total = Number(order.total) || 0;
  const subtotal = Number(order.subtotal) || 0;
  const shipping = Number(order.shipping) || 0;
  const discount = Number(order.discount) || 0;
  const rawItems = Array.isArray(order.items)
    ? (order.items as Record<string, unknown>[])
    : [];
  const items = rawItems.map((item) => {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const price = Number(item.price) || 0;
    const meta = [
      typeof item.size === "string" ? item.size : "",
      typeof item.color === "string" ? item.color : "",
    ]
      .filter(Boolean)
      .join(" / ");
    return {
      name: typeof item.name === "string" ? item.name : "Item",
      qty,
      price,
      amount: price * qty,
      meta,
    };
  });

  const itemRowsHtml = items.length
    ? items
        .map(
          (item) => `<tr>
            <td style="padding:10px 0;border-bottom:1px solid #f0e3ea;">
              <div style="font-size:13px;font-weight:700;color:#2f2347;">${escapeHtml(item.name)}</div>
              ${item.meta ? `<div style="margin-top:2px;font-size:11px;color:#8a7488;">${escapeHtml(item.meta)}</div>` : ""}
              <div style="margin-top:2px;font-size:11px;color:#8a7488;">Qty ${item.qty} &times; ${escapeHtml(formatInr(item.price))}</div>
            </td>
            <td style="padding:10px 0;border-bottom:1px solid #f0e3ea;text-align:right;font-size:13px;font-weight:700;color:#2f2347;white-space:nowrap;">${escapeHtml(formatInr(item.amount))}</td>
          </tr>`,
        )
        .join("")
    : `<tr><td colspan="2" style="padding:10px 0;font-size:12px;color:#6f6279;">Your items are listed in your order confirmation.</td></tr>`;

  const itemLines = items.length
    ? items.map(
        (item) =>
          `- ${item.name}${item.meta ? ` (${item.meta})` : ""} — ${item.qty} x ${formatInr(item.price)} = ${formatInr(item.amount)}`,
      )
    : ["- Items are listed in your order confirmation."];

  const attachmentName = receiptFileName(order);
  const pdfBase64 = bytesToBase64(buildOrderReceiptPdf(order));

  const subject = number
    ? `Payment successful — Babycon order ${number}`
    : "Payment successful — your Babycon order";
  const safeName = escapeHtml(firstName);
  const safeNumber = escapeHtml(number || receiptNumber || "-");
  const safeReceipt = escapeHtml(receiptNumber || "-");
  const safeTotal = escapeHtml(formatInr(total));
  const trackUrl = number
    ? `${SITE_URL}/track-order?order=${encodeURIComponent(number)}`
    : `${SITE_URL}/track-order`;
  const totalRowsHtml = [
    `<tr><td style="padding:4px 0;font-size:12px;color:#8a7488;">Subtotal</td><td style="padding:4px 0;text-align:right;font-size:12px;font-weight:700;color:#2f2347;">${escapeHtml(formatInr(subtotal))}</td></tr>`,
    `<tr><td style="padding:4px 0;font-size:12px;color:#8a7488;">Shipping</td><td style="padding:4px 0;text-align:right;font-size:12px;font-weight:700;color:#2f2347;">${shipping === 0 ? "Free" : escapeHtml(formatInr(shipping))}</td></tr>`,
    discount > 0
      ? `<tr><td style="padding:4px 0;font-size:12px;color:#157a5a;">Discount</td><td style="padding:4px 0;text-align:right;font-size:12px;font-weight:700;color:#157a5a;">- ${escapeHtml(formatInr(discount))}</td></tr>`
      : "",
  ].join("");

  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#fff1f5;font-family:'Quicksand',Arial,sans-serif;color:#514047;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #f6dfe7;border-radius:24px;overflow:hidden;">
    <div style="background:#4a2240;padding:28px 32px 24px;">
      <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#f4c7d7;">Babycon</p>
      <h1 style="margin:10px 0 6px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.25;color:#ffffff;">Payment successful</h1>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#f4c7d7;">Order ${safeNumber} &nbsp;·&nbsp; Receipt ${safeReceipt}</p>
    </div>
    <div style="padding:28px 32px 32px;">
      <p style="margin:0;font-size:14px;line-height:1.7;color:#6f6279;">${firstName ? `Hi ${safeName},` : "Hi there,"} your payment of <strong style="color:#3c3340;">${safeTotal}</strong> was successful. Thank you for shopping with Babycon — your order is confirmed and we're getting it ready.</p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 0;background:#fdf1f6;border:1px solid #f0e3ea;border-radius:18px;padding:6px 16px;">
        <tr>
          <td style="padding:8px 0;font-size:12px;color:#8a7488;">Order number</td>
          <td style="padding:8px 0;text-align:right;font-size:13px;font-weight:700;color:#2f2347;">${safeNumber}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;font-size:12px;color:#8a7488;">Receipt number</td>
          <td style="padding:8px 0;text-align:right;font-size:13px;font-weight:700;color:#2f2347;">${safeReceipt}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;font-size:12px;color:#8a7488;">Payment status</td>
          <td style="padding:8px 0;text-align:right;"><span style="display:inline-block;background:#e7f6ef;color:#157a5a;font-size:11px;font-weight:700;padding:4px 12px;border-radius:999px;letter-spacing:.06em;">PAID</span></td>
        </tr>
      </table>

      <p style="margin:22px 0 6px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#8a7488;">Order summary</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemRowsHtml}</table>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 0;">
        ${totalRowsHtml}
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:10px 0 0;background:#4a2240;border-radius:14px;">
        <tr>
          <td style="padding:13px 16px;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#f4c7d7;">Total paid</td>
          <td style="padding:13px 16px;text-align:right;font-size:17px;font-weight:700;color:#ffffff;">${safeTotal}</td>
        </tr>
      </table>

      <p style="margin:22px 0 0;font-size:13px;line-height:1.7;color:#6f6279;">Your PDF payment receipt is attached to this email (<strong style="color:#3c3340;">${escapeHtml(attachmentName)}</strong>). You can also download it from your order confirmation page.</p>
      <p style="margin:22px 0;text-align:center;">
        <a href="${escapeHtml(trackUrl)}" style="display:inline-block;background:#b85c7a;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:999px;font-size:14px;font-weight:700;">Track your order</a>
      </p>
      <p style="margin:0;font-size:12px;line-height:1.7;color:#9a8a95;">Questions about your order? Reply to this email or WhatsApp us at +91 95979 58497.<br/>Thank you for shopping small.<br/>Babycon · Erode, Tamil Nadu</p>
    </div>
  </div>
</body></html>`;

  const text = [
    firstName ? `Hi ${firstName},` : "Hi there,",
    "",
    `Payment successful! We received ${formatInr(total)} for your Babycon order${number ? ` ${number}` : ""}.`,
    "",
    `Order number: ${number || "-"}`,
    `Receipt number: ${receiptNumber || "-"}`,
    "Payment status: PAID",
    `Total paid: ${formatInr(total)}`,
    "",
    "Order summary:",
    ...itemLines,
    "",
    `Your PDF payment receipt (${attachmentName}) is attached to this email. You can also download it from your order confirmation page.`,
    `Track your order: ${trackUrl}`,
    "",
    "Thank you for shopping small,",
    "Babycon · Erode, Tamil Nadu",
    "Questions? Reply to this email or WhatsApp +91 95979 58497.",
  ].join("\n");

  return sendTransactionalEmail(env, {
    to,
    toName: fullName || undefined,
    subject,
    html,
    text,
    attachment: { name: attachmentName, contentBase64: pdfBase64 },
  });
}

async function googleReviewUrlFor(sql: Sql): Promise<string> {
  try {
    const stored = (await readCatalogDocument(sql)) as WorkerCatalog | null;
    const contact = stored?.contact as { googleReviewUrl?: unknown } | undefined;
    const url = typeof contact?.googleReviewUrl === "string" ? contact.googleReviewUrl.trim() : "";
    return url || DEFAULT_GOOGLE_REVIEW_URL;
  } catch {
    return DEFAULT_GOOGLE_REVIEW_URL;
  }
}

async function sendReviewRequestEmail(
  env: Env,
  order: Record<string, unknown>,
  sql: Sql,
): Promise<ReviewEmailResult> {
  const to = typeof order.email === "string" ? order.email.trim() : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return { skipped: "order has no customer email" };

  const fullName = typeof order.customerName === "string" ? order.customerName.trim() : "";
  const firstName = fullName.split(/\s+/)[0] || "";
  const number = typeof order.number === "string" ? order.number.trim() : "";
  const reviewUrl = await googleReviewUrlFor(sql);
  const subject = number
    ? `How was your Babycon order ${number}?`
    : "How was your Babycon order?";
  const safeUrl = escapeHtml(reviewUrl);
  const safeName = escapeHtml(firstName);
  const safeNumber = escapeHtml(number);
  const feedbackUrl = `${SITE_URL}/track-order?${number ? `order=${encodeURIComponent(number)}&` : ""}feedback=1`;
  const safeFeedbackUrl = escapeHtml(feedbackUrl);

  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#fff1f5;font-family:'Quicksand',Arial,sans-serif;color:#514047;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #f6dfe7;border-radius:24px;overflow:hidden;">
    <div style="background:#4a2240;padding:26px 32px 22px;">
      <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#f4c7d7;">Babycon</p>
      <h1 style="margin:10px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.25;color:#ffffff;">${firstName ? `Hi ${safeName}, how was your order?` : "How was your order?"}</h1>
    </div>
    <div style="padding:26px 32px 32px;">
      <p style="margin:0;font-size:14px;line-height:1.7;color:#6f6279;">${safeNumber ? `Your order <strong style="color:#514047;">${safeNumber}</strong> has been delivered.` : "Your order has been delivered."} We hope your little one loves it! Share a quick review — our team reviews it for our website, and you can post the same note on Google in one tap.</p>
      <p style="margin:24px 0 12px;text-align:center;">
        <a href="${safeFeedbackUrl}" style="display:inline-block;background:#b85c7a;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:999px;font-size:14px;font-weight:700;">Write a review</a>
      </p>
      <p style="margin:0;text-align:center;font-size:12px;line-height:1.6;color:#9a8a95;">Prefer Google? <a href="${safeUrl}" style="color:#b85c7a;font-weight:700;">Leave a Google review</a></p>
      <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#9a8a95;">Thank you for shopping small.<br/>Babycon · Erode, Tamil Nadu</p>
    </div>
  </div>
</body></html>`;

  const text = [
    firstName ? `Hi ${firstName},` : "Hi there,",
    "",
    number
      ? `Your Babycon order ${number} has been delivered. We hope your little one loves it!`
      : "Your Babycon order has been delivered. We hope your little one loves it!",
    "",
    "Share a quick review — our team reviews it for our website, and you can post it on Google in one tap:",
    feedbackUrl,
    "",
    `Or leave a Google review directly: ${reviewUrl}`,
    "",
    "Thank you for shopping small,",
    "Babycon · Erode, Tamil Nadu",
  ].join("\n");

  return sendTransactionalEmail(env, { to, toName: fullName || undefined, subject, html, text });
}

async function handleAdminOrderSave(request: Request, env: Env) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);
  if (request.method !== "PUT" && request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, { allow: "PUT, POST" });
  }
  const sql = getSql(env);
  if (!sql) return json({ error: "DATABASE_URL is not configured" }, 503);
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const order =
    payload && typeof payload === "object" && "order" in payload
      ? (payload as { order: unknown }).order
      : payload;
  if (!order || typeof order !== "object" || typeof (order as { id?: unknown }).id !== "string") {
    return json({ error: "Order must include an id" }, 400);
  }
  const orderId = (order as { id: string }).id;
  try {
    await ensureSchema(sql);
    const existingRows = (await sql`
      SELECT data FROM "OrderDocument" WHERE id = ${orderId} LIMIT 1
    `) as { data: Record<string, unknown> }[];
    const previous = existingRows[0]?.data ?? null;
    const next = { ...(order as Record<string, unknown>) };

    // Never clear an email stamp sent by an earlier save.
    if (!next.reviewEmailSentAt && typeof previous?.reviewEmailSentAt === "string") {
      next.reviewEmailSentAt = previous.reviewEmailSentAt;
    }
    if (!next.paymentEmailSentAt && typeof previous?.paymentEmailSentAt === "string") {
      next.paymentEmailSentAt = previous.paymentEmailSentAt;
    }
    if (!next.shippingEmailSentAt && typeof previous?.shippingEmailSentAt === "string") {
      next.shippingEmailSentAt = previous.shippingEmailSentAt;
    }

    let paymentEmail: PaymentEmailResult | undefined;
    const nextPaymentStatus =
      typeof next.paymentStatus === "string" ? next.paymentStatus.toUpperCase() : "";
    const previousPaymentStatus =
      typeof previous?.paymentStatus === "string" ? previous.paymentStatus.toUpperCase() : "";
    const createdAtMs = Date.parse(typeof next.createdAt === "string" ? next.createdAt : "");
    const createdRecently = Number.isFinite(createdAtMs) && Date.now() - createdAtMs < 24 * 60 * 60 * 1000;
    const needsPaymentEmail =
      nextPaymentStatus === "PAID" &&
      !next.paymentEmailSentAt &&
      (previousPaymentStatus !== "PAID" || createdRecently);
    if (needsPaymentEmail) {
      paymentEmail = await sendPaymentReceiptEmail(env, next);
      if (paymentEmail.sent) next.paymentEmailSentAt = new Date().toISOString();
    }

    const previousStatus =
      typeof previous?.status === "string" ? previous.status.toUpperCase() : "";
    const nextStatus = typeof next.status === "string" ? next.status.toUpperCase() : "";
    let shippingEmail: ShippingEmailResult | undefined;
    const needsShippingEmail =
      nextStatus === "SHIPPED" &&
      nextPaymentStatus === "PAID" &&
      !next.shippingEmailSentAt &&
      (previousStatus !== "SHIPPED" || previousPaymentStatus !== "PAID");
    if (needsShippingEmail) {
      shippingEmail = await sendShippingUpdateEmail(env, next);
      if (shippingEmail.sent) next.shippingEmailSentAt = new Date().toISOString();
    }

    let reviewEmail: ReviewEmailResult | undefined;
    const needsReviewEmail =
      nextStatus === "DELIVERED" &&
      !next.reviewEmailSentAt &&
      (previousStatus !== "DELIVERED" || Boolean(previous));
    if (needsReviewEmail) {
      reviewEmail = await sendReviewRequestEmail(env, next, sql);
      if (reviewEmail.sent) next.reviewEmailSentAt = new Date().toISOString();
    }

    await sql`
      INSERT INTO "OrderDocument" (id, data)
      VALUES (${orderId}, ${JSON.stringify(next)}::jsonb)
      ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data
    `;
    return json({ ok: true, order: next, reviewEmail, paymentEmail, shippingEmail });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function handleAdminOrderDelete(request: Request, env: Env, id: string) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);
  if (request.method !== "DELETE") {
    return json({ error: "Method not allowed" }, 405, { allow: "DELETE" });
  }
  const sql = getSql(env);
  if (!sql) return json({ error: "DATABASE_URL is not configured" }, 503);
  try {
    await ensureSchema(sql);
    await sql`DELETE FROM "OrderDocument" WHERE id = ${id}`;
    return json({ ok: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function handleSaveCatalog(request: Request, env: Env) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);

  const sql = getSql(env);
  if (!sql) return json({ error: "DATABASE_URL is not configured" }, 503);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const catalog =
    payload && typeof payload === "object" && "catalog" in payload
      ? (payload as { catalog: unknown }).catalog
      : payload;

  if (
    !catalog ||
    typeof catalog !== "object" ||
    !Array.isArray((catalog as { products?: unknown }).products)
  ) {
    return json({ error: "Catalog must include a products array" }, 400);
  }

  try {
    await ensureSchema(sql);
    const normalized = normalizeWorkerCatalog(catalog as WorkerCatalog);
    const rows = (await sql`
      INSERT INTO "CatalogDocument" (id, data, updated_at)
      VALUES (${CATALOG_ID}, ${JSON.stringify(normalized)}::jsonb, now())
      ON CONFLICT (id) DO UPDATE
        SET data = EXCLUDED.data, updated_at = now()
      RETURNING updated_at
    `) as { updated_at: string }[];

    const cache = caches.default;
    await cache.delete(catalogCacheKey(request));
    return json({ ok: true, updatedAt: rows[0]?.updated_at ?? null });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}

async function handleUpload(request: Request, env: Env) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);

  const signed = cloudinaryConfig(env);
  const preset = cloudinaryPreset(env);
  const cloudName = signed?.cloudName ?? env.CLOUDINARY_CLOUD_NAME?.trim() ?? "";
  if (!cloudName || (!signed && !preset)) {
    return json({ error: "Cloudinary credentials are not configured on the Worker" }, 503);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "Expected multipart/form-data upload" }, 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) return json({ error: "Missing file field" }, 400);
  if (file.size === 0) return json({ error: "Uploaded file is empty" }, 400);
  if (file.size > MAX_UPLOAD_BYTES) {
    return json({ error: "File is larger than 15 MB" }, 413);
  }

  const isVideo = file.type.startsWith("video/");
  const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/${isVideo ? "video" : "image"}/upload`;

  const upload = new FormData();
  upload.append("file", file, file.name || "upload");

  if (signed) {
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "babycon";
    const signature = await sha1Hex(`folder=${folder}&timestamp=${timestamp}${signed.apiSecret}`);
    upload.append("api_key", signed.apiKey);
    upload.append("timestamp", String(timestamp));
    upload.append("folder", folder);
    upload.append("signature", signature);
  } else if (preset) {
    upload.append("upload_preset", preset);
  }

  try {
    const response = await fetch(endpoint, { method: "POST", body: upload });
    const result = (await response.json()) as Record<string, unknown>;

    if (!response.ok) {
      return json(
        {
          error:
            (result.error as { message?: string } | undefined)?.message ??
            `Cloudinary responded with ${response.status}`,
        },
        502,
      );
    }

    return json({
      url: result.secure_url,
      publicId: result.public_id,
      width: result.width ?? null,
      height: result.height ?? null,
      format: result.format ?? null,
      resourceType: result.resource_type ?? (isVideo ? "video" : "image"),
      bytes: result.bytes ?? file.size,
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 502);
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health" || url.pathname === "/api/health/") {
      return handleHealth(env);
    }

    if (url.pathname === "/api/catalog") {
      if (request.method === "GET") return handleGetCatalog(request, env, ctx);
      return json({ error: "Method not allowed" }, 405, { allow: "GET" });
    }

    if (url.pathname === "/api/checkout/razorpay") {
      return handleRazorpayCreate(request, env);
    }

    if (url.pathname === "/api/orders") {
      return handleCreateOrder(request, env, ctx);
    }

    if (url.pathname === "/api/track-order") {
      return handleTrackOrder(request, env);
    }

    if (url.pathname === "/api/newsletter") {
      return handleNewsletter(request, env);
    }

    if (url.pathname === "/api/feedback") {
      return handleFeedback(request, env);
    }

    if (url.pathname.startsWith("/api/pincode/")) {
      return handlePincode(request, decodeURIComponent(url.pathname.slice("/api/pincode/".length)));
    }

    if (url.pathname === "/api/instagram") {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed" }, 405, { allow: "GET" });
      }
      return handleInstagram(request, env, ctx);
    }

    if (url.pathname === "/api/admin/login") {
      return handleAdminLogin(request, env);
    }

    if (url.pathname === "/api/admin/session") {
      return handleAdminSession(request, env);
    }

    if (url.pathname === "/api/admin/profile") {
      if (request.method === "GET" || request.method === "PUT") return handleAdminProfile(request, env);
      return json({ error: "Method not allowed" }, 405, { allow: "GET, PUT" });
    }

    if (url.pathname === "/api/admin/password") {
      return handleAdminPassword(request, env);
    }

    if (url.pathname === "/api/admin/catalog") {
      if (request.method === "PUT" || request.method === "POST") {
        return handleSaveCatalog(request, env);
      }
      if (request.method === "GET") {
        if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);
        return handleGetCatalog(request, env, ctx);
      }
      return json({ error: "Method not allowed" }, 405, { allow: "GET, PUT" });
    }

    if (url.pathname === "/api/admin/orders") {
      if (request.method === "GET") return handleAdminOrders(request, env);
      if (request.method === "PUT" || request.method === "POST") return handleAdminOrderSave(request, env);
      return json({ error: "Method not allowed" }, 405, { allow: "GET, PUT, POST" });
    }

    if (url.pathname.startsWith("/api/admin/orders/")) {
      const id = decodeURIComponent(url.pathname.slice("/api/admin/orders/".length));
      if (request.method === "DELETE") return handleAdminOrderDelete(request, env, id);
      return json({ error: "Method not allowed" }, 405, { allow: "DELETE" });
    }

    if (url.pathname === "/api/admin/feedback") {
      return handleAdminFeedbackList(request, env);
    }

    if (url.pathname.startsWith("/api/admin/feedback/")) {
      const id = decodeURIComponent(url.pathname.slice("/api/admin/feedback/".length));
      if (request.method === "PUT" || request.method === "PATCH") {
        return handleAdminFeedbackUpdate(request, env, id);
      }
      if (request.method === "DELETE") return handleAdminFeedbackDelete(request, env, id);
      return json({ error: "Method not allowed" }, 405, { allow: "PUT, PATCH, DELETE" });
    }

    if (url.pathname === "/api/admin/storage") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, { allow: "GET" });
      return handleStorage(request, env);
    }

    if (url.pathname === "/api/upload") {
      if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, { allow: "POST" });
      return handleUpload(request, env);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "Not found" }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
