import type { Order } from "../types";
import { adminAuthHeaders } from "./admin-session";

async function readJson(response: Response) {
  try {
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

/**
 * Reads the orders stored in Neon by the Worker. Returns null when the request
 * fails so callers can tell "no server orders" apart from "server unreachable".
 */
export async function fetchServerOrders(): Promise<Order[] | null> {
  try {
    const response = await fetch("/api/admin/orders", {
      headers: { ...adminAuthHeaders() },
    });
    if (!response.ok) return null;
    const data = (await readJson(response)) as { orders?: unknown } | null;
    const list = data && Array.isArray(data.orders) ? data.orders : [];
    return list.filter(
      (order): order is Order =>
        Boolean(order) && typeof order === "object" && typeof (order as Order).id === "string",
    );
  } catch {
    return null;
  }
}

export type ReviewEmailResult = {
  sent?: boolean;
  skipped?: string;
  error?: string;
};

export type SaveOrderResult = {
  ok: boolean;
  reviewEmail?: ReviewEmailResult;
  paymentEmail?: ReviewEmailResult;
  shippingEmail?: ReviewEmailResult;
};

/** Creates or updates a single order on the server. */
export async function saveServerOrder(order: Order): Promise<SaveOrderResult> {
  try {
    const response = await fetch("/api/admin/orders", {
      method: "PUT",
      headers: { "content-type": "application/json", ...adminAuthHeaders() },
      body: JSON.stringify({ order }),
    });
    if (!response.ok) return { ok: false };
    const data = (await readJson(response)) as {
      reviewEmail?: ReviewEmailResult;
      paymentEmail?: ReviewEmailResult;
      shippingEmail?: ReviewEmailResult;
    } | null;
    return {
      ok: true,
      reviewEmail: data?.reviewEmail,
      paymentEmail: data?.paymentEmail,
      shippingEmail: data?.shippingEmail,
    };
  } catch {
    return { ok: false };
  }
}

/** Removes an order from the server. */
export async function deleteServerOrder(id: string): Promise<boolean> {
  try {
    const response = await fetch(`/api/admin/orders/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { ...adminAuthHeaders() },
    });
    return response.ok;
  } catch {
    return false;
  }
}

const SEEN_KEY = "babycon.orders.server";

/** Merges server orders over local ones, newest first, without losing local-only rows. */
export function mergeOrders(local: Order[], server: Order[]): Order[] {
  const byId = new Map<string, Order>();
  for (const order of local) byId.set(order.id, order);
  for (const order of server) {
    const existing = byId.get(order.id);
    byId.set(order.id, existing ? { ...existing, ...order } : order);
  }
  return [...byId.values()].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

/**
 * Merges a server snapshot and drops cached orders that were deleted on another
 * device. Orders created offline (never seen on the server) are kept.
 */
export function mergeServerOrders(local: Order[], server: Order[]): Order[] {
  let seen: string[] = [];
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(parsed)) seen = parsed.filter((id): id is string => typeof id === "string");
  } catch {
    seen = [];
  }
  const serverIds = new Set(server.map((order) => order.id));
  const seenIds = new Set(seen);
  const keptLocal = local.filter((order) => !seenIds.has(order.id) || serverIds.has(order.id));
  const merged = mergeOrders(keptLocal, server);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...seen, ...serverIds])]));
  } catch {
    // ignore storage restrictions
  }
  return merged;
}
