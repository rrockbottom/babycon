import raw from "../../data/india-locations.json";

export type StateDistricts = { state: string; districts: string[] };

const extraStates: StateDistricts[] = [
  {
    state: "Andaman and Nicobar Islands",
    districts: ["Nicobar", "North and Middle Andaman", "South Andaman"],
  },
  { state: "Ladakh", districts: ["Kargil", "Leh"] },
];

const source = (raw as { states?: StateDistricts[] }).states ?? [];
const existing = new Set(source.map((entry) => entry.state.toLowerCase()));

export const INDIA_STATES: StateDistricts[] = [
  ...source.map((entry) => ({
    state: entry.state,
    districts: [...new Set(entry.districts)].sort((a, b) => a.localeCompare(b)),
  })),
  ...extraStates.filter((entry) => !existing.has(entry.state.toLowerCase())),
];

export const STATE_NAMES = INDIA_STATES.map((entry) => entry.state).sort((a, b) =>
  a.localeCompare(b),
);

export function normalizeRegion(value: string) {
  return value
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/\(ut\)|\(nct\)/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function findStateName(rawState: string | null | undefined) {
  const cleaned = String(rawState ?? "").trim();
  if (!cleaned) return "";
  const target = normalizeRegion(cleaned);
  const match = INDIA_STATES.find((entry) => normalizeRegion(entry.state) === target);
  return match?.state ?? cleaned;
}

export function districtsForState(state: string | null | undefined) {
  const target = normalizeRegion(String(state ?? ""));
  if (!target) return [];
  const match = INDIA_STATES.find((entry) => normalizeRegion(entry.state) === target);
  return match?.districts ?? [];
}

export function matchDistrict(state: string | null | undefined, district: string | null | undefined) {
  const cleaned = String(district ?? "").trim();
  if (!cleaned) return "";
  const target = normalizeRegion(cleaned);
  const options = districtsForState(state);
  const found = options.find((entry) => normalizeRegion(entry) === target);
  if (found) return found;
  // Handle common spelling variants such as Tiruppur/Tirupur or Thoothukudi/Tuticorin.
  const loose = options.find(
    (entry) => normalizeRegion(entry).startsWith(target) || target.startsWith(normalizeRegion(entry)),
  );
  return loose ?? cleaned;
}
