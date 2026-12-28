import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const need = (name: string) => {
  const v = process.env[name];
  if (!v) throw new ApiError(503, "not_configured");
  return v;
};
export { need };

export class ApiError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

/** Service-Rolle: umgeht RLS. Nur für Schritte, die der Nutzer selbst nicht darf. */
export const adminClient = () => createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), options);

/**
 * Prüft das Zugriffstoken und liefert einen Client mit den Rechten des Nutzers.
 * Token kommen nur aus dem Authorization-Header, nie aus Cookies. So greifen fremde Webseiten nicht (CSRF),
 * und spätere iOS- und Android-Apps nutzen dieselbe Schnittstelle.
 */
export async function requireUser(req: Request): Promise<{ db: SupabaseClient; userId: string; email: string }> {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new ApiError(401, "unauthorized");
  const db = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    ...options, global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new ApiError(401, "unauthorized");
  // Das Profil ist nur lesbar, wenn auch der zweite Faktor stimmt (RLS-Regel "mfa").
  const { data: profile } = await db.from("profiles").select("id").eq("id", data.user.id).maybeSingle();
  if (!profile) throw new ApiError(403, "mfa_required");
  return { db, userId: data.user.id, email: data.user.email ?? "" };
}

export const handle = (fn: (req: Request) => Promise<Response>) => async (req: Request) => {
  try {
    return await fn(req);
  } catch (e) {
    if (e instanceof ApiError) return Response.json({ error: e.code }, { status: e.status });
    // Keine Inhalte protokollieren, nur Art und Ort des Fehlers.
    console.error("api_error", new URL(req.url).pathname, e instanceof Error ? e.name : "unknown");
    return Response.json({ error: "internal" }, { status: 500 });
  }
};
