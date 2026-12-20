import { adminAuthHeaders } from "./admin-session";

export const GOOGLE_REVIEW_URL = "https://g.page/r/Cd2xQzV_eBJtEAE/review";

export type FeedbackStatus = "pending" | "approved" | "rejected";

export type FeedbackEntry = {
  id: string;
  name: string;
  rating: number;
  message: string;
  source?: "site" | "order";
  orderNumber?: string;
  createdAt: string;
};

export type AdminFeedbackEntry = FeedbackEntry & {
  email: string;
  status: FeedbackStatus;
  updatedAt?: string;
};

export type FeedbackInput = {
  name?: string;
  email?: string;
  rating: number;
  message: string;
  orderNumber?: string;
  source?: "site" | "order";
};

export async function fetchFeedback(): Promise<FeedbackEntry[]> {
  try {
    const response = await fetch("/api/feedback", {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return [];
    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("application/json")) return [];
    const payload = (await response.json()) as { feedback?: FeedbackEntry[] };
    return Array.isArray(payload.feedback) ? payload.feedback : [];
  } catch {
    return [];
  }
}

export async function submitFeedback(input: FeedbackInput): Promise<FeedbackEntry> {
  const response = await fetch("/api/feedback", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(input),
  });
  const type = response.headers.get("content-type") ?? "";
  const data = type.includes("application/json")
    ? ((await response.json()) as { ok?: boolean; feedback?: FeedbackEntry; error?: string })
    : null;
  if (!response.ok || !data?.ok || !data.feedback) {
    throw new Error(data?.error || "Could not submit your feedback right now. Please try again.");
  }
  return data.feedback;
}

export function notifyFeedbackUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("babycon:feedback"));
  }
}

async function adminFeedbackRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      accept: "application/json",
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...adminAuthHeaders(),
      ...(init?.headers ?? {}),
    },
  });
  const type = response.headers.get("content-type") ?? "";
  const data = type.includes("application/json")
    ? ((await response.json()) as { error?: string } & T)
    : null;
  if (!response.ok || !data) {
    throw new Error(data?.error || "Could not complete that request right now.");
  }
  return data;
}

export async function fetchAdminFeedback(): Promise<AdminFeedbackEntry[]> {
  const data = await adminFeedbackRequest<{ feedback?: AdminFeedbackEntry[] }>("/api/admin/feedback");
  return Array.isArray(data.feedback) ? data.feedback : [];
}

export async function setFeedbackStatus(id: string, status: FeedbackStatus): Promise<AdminFeedbackEntry> {
  const data = await adminFeedbackRequest<{ feedback: AdminFeedbackEntry }>(
    `/api/admin/feedback/${encodeURIComponent(id)}`,
    { method: "PUT", body: JSON.stringify({ status }) },
  );
  notifyFeedbackUpdated();
  return data.feedback;
}

export async function deleteAdminFeedback(id: string): Promise<void> {
  await adminFeedbackRequest<{ ok: boolean }>(`/api/admin/feedback/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  notifyFeedbackUpdated();
}
