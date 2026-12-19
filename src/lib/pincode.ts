export type PincodeResult = {
  pincode: string;
  state: string;
  district: string;
  postOffices?: { name: string; district: string; state: string }[];
};

type PostalOffice = {
  Name?: string;
  District?: string;
  State?: string;
};

function parsePostalApi(payload: unknown, pincode: string): PincodeResult | null {
  const list = Array.isArray(payload) ? payload : [payload];
  const first = list[0] as { Status?: string; PostOffice?: PostalOffice[] } | undefined;
  if (!first || first.Status !== "Success" || !Array.isArray(first.PostOffice) || !first.PostOffice.length) {
    return null;
  }
  const offices = first.PostOffice;
  const primary = offices[0];
  const state = String(primary.State ?? "").trim();
  const district = String(primary.District ?? "").trim();
  if (!state || !district) return null;
  return {
    pincode,
    state,
    district,
    postOffices: offices.map((office) => ({
      name: String(office.Name ?? ""),
      district: String(office.District ?? district),
      state: String(office.State ?? state),
    })),
  };
}

/**
 * Looks up the state and district for an Indian PIN code. The Worker endpoint
 * is preferred (same-origin, no browser CORS issues) with a direct call to the
 * public India Post API as a fallback for static previews.
 */
export async function lookupPincode(pincode: string): Promise<PincodeResult | null> {
  const code = pincode.replace(/\D/g, "");
  if (!/^\d{6}$/.test(code)) return null;

  try {
    const response = await fetch(`/api/pincode/${code}`, {
      headers: { accept: "application/json" },
    });
    const type = response.headers.get("content-type") ?? "";
    if (type.includes("application/json")) {
      const data = (await response.json()) as PincodeResult & { error?: string };
      if (response.ok && data?.state && data?.district) {
        return {
          pincode: data.pincode || code,
          state: data.state,
          district: data.district,
          postOffices: data.postOffices,
        };
      }
      if (response.status === 404 && data?.error) return null;
      // Worker could not reach the postal API — try the direct fallback below.
    }
  } catch {
    // Network/offline preview — fall through to the public API.
  }

  try {
    const response = await fetch(`https://api.postalpincode.in/pincode/${code}`, {
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    return parsePostalApi(await response.json(), code);
  } catch {
    return null;
  }
}
