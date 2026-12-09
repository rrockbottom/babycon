// Razorpay Checkout helper. Loads the hosted checkout script on demand and
// resolves with the signed payment proof returned by Razorpay.

export type RazorpaySuccess = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayFailure = { error?: { description?: string; reason?: string } };

type RazorpayInstance = {
  open: () => void;
  close: () => void;
  on: (event: string, handler: (response: RazorpayFailure) => void) => void;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let scriptPromise: Promise<boolean> | null = null;

export function loadRazorpay(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.razorpay = "1";
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

  return scriptPromise;
}

export type RazorpayCheckoutInput = {
  keyId: string;
  orderId: string;
  amount: number;
  name: string;
  email: string;
  phone: string;
  description: string;
};

export async function payWithRazorpay(input: RazorpayCheckoutInput): Promise<RazorpaySuccess> {
  const ready = await loadRazorpay();
  const Razorpay = window.Razorpay;
  if (!ready || !Razorpay) {
    throw new Error("Could not load Razorpay. Check your internet connection and try again.");
  }

  return new Promise<RazorpaySuccess>((resolve, reject) => {
    const checkout = new Razorpay({
      key: input.keyId,
      amount: input.amount,
      currency: "INR",
      order_id: input.orderId,
      name: "Babycon",
      description: input.description,
      image: `${window.location.origin}/images/brand/babycon-logo.png`,
      prefill: {
        name: input.name,
        email: input.email,
        contact: input.phone,
      },
      notes: { source: "babycon-storefront" },
      theme: { color: "#b85c7a" },
      handler: (response: RazorpaySuccess) => resolve(response),
      modal: {
        ondismiss: () =>
          reject(new Error("Payment was cancelled. Your bag is still saved.")),
      },
    });

    checkout.on("payment.failed", (response) => {
      reject(new Error(response?.error?.description || "The payment failed. Please try again."));
    });

    checkout.open();
  });
}
