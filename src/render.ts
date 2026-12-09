import type { Race } from "./types.ts";

const slot = "/*RACE*/null";

export function renderPage(template: string, race: Race): string {
  if (!template.includes(slot)) throw new Error("Template has no race slot.");
  return template.replace(slot, () => JSON.stringify(race));
}
