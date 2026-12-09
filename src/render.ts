import type { Race } from "./types.ts";

const slot = "/*RACE*/null";
const decimals: Record<string, number> = { lat: 6, lon: 6, t: 1, d: 1, s: 1, ele: 1 };

const round = (key: string, value: unknown) =>
  typeof value === "number" && key in decimals ? Number(value.toFixed(decimals[key])) : value;

export function renderPage(template: string, race: Race): string {
  if (!template.includes(slot)) throw new Error("Template has no race slot.");
  return template.replace(slot, () => JSON.stringify(race, round));
}
