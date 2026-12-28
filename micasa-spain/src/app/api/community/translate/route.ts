import { z } from "zod";
import { AnalysisError } from "@/server/analyze";
import { ApiError, adminClient, handle, need, requireUser } from "@/server/supabase";
import { translateNews } from "@/server/translate";

export const maxDuration = 120;
const body = z.object({ community_id: z.uuid(), from: z.enum(["de", "en", "es"]), title: z.string().trim().min(1).max(160), body: z.string().trim().min(1).max(4000) });

export const POST = handle(async (req) => {
  const { db } = await requireUser(req);
  need("ANTHROPIC_API_KEY");
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "bad_request");
  const { community_id, from, title, body: text } = parsed.data;
  // Prüft mit den Rechten des Nutzers, nicht mit der Service-Rolle.
  const { data: allowed } = await db.rpc("can_manage", { p_community: community_id });
  if (allowed !== true) throw new ApiError(403, "forbidden");
  const { data: free, error } = await adminClient().rpc("reserve_community_ai", { p_community: community_id });
  if (error) throw error;
  if (!free) throw new ApiError(429, "ai_quota");
  try {
    return Response.json({ texts: await translateNews(from, { title, body: text }) });
  } catch (e) {
    if (e instanceof AnalysisError) throw new ApiError(422, `ai_${e.code}`);
    console.error("ai_error", e instanceof Error ? e.name : "unknown");
    throw new ApiError(502, "ai_unavailable");
  }
});
