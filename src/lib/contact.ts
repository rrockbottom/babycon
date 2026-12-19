import type { ContactInfo } from "../types";
import { defaultContact } from "./catalog-store";

export { defaultContact };

export function resolveContact(value?: Partial<ContactInfo> | null): ContactInfo {
  const text = (key: keyof ContactInfo, keepEmpty = false) => {
    const candidate = value?.[key];
    if (typeof candidate !== "string") return defaultContact[key];
    return candidate.trim() || keepEmpty ? candidate : defaultContact[key];
  };
  return {
    email: text("email"),
    phone: text("phone"),
    address: text("address"),
    whatsapp: text("whatsapp"),
    instagram: text("instagram", true),
    facebook: text("facebook", true),
    youtube: text("youtube", true),
    googleReviewUrl: text("googleReviewUrl"),
    shippingPolicy: text("shippingPolicy"),
    returnsPolicy: text("returnsPolicy"),
  };
}
