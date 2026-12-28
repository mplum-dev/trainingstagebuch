import type { Plan } from "./types";

// Dieselben Grenzen setzt die Datenbank durch (supabase/migrations, enforce_limits und reserve_ai_analysis).
// Die Kontingente für Speicher und KI sind Annahmen und noch nicht mit echten Kosten abgeglichen.
export const PLANS = {
  free: { price: 0, properties: 1, storageBytes: 50 * 1024 ** 2, aiPerMonth: 0, tax: false, emailReminders: false },
  premium: { price: 9.99, properties: 1, storageBytes: 1024 ** 3, aiPerMonth: 50, tax: true, emailReminders: true },
  premium_plus: { price: 19.99, properties: Infinity, storageBytes: 5 * 1024 ** 3, aiPerMonth: 200, tax: true, emailReminders: true },
} as const satisfies Record<Plan, unknown>;
