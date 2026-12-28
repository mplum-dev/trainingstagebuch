import { z } from "zod";
import { AnalysisError, analyzeDocument } from "@/server/analyze";
import { ApiError, adminClient, handle, need, requireUser } from "@/server/supabase";

export const maxDuration = 300;
const body = z.object({ document_id: z.uuid(), locale: z.enum(["de", "en", "es"]) });

export const POST = handle(async (req) => {
  const { db, userId } = await requireUser(req);
  need("ANTHROPIC_API_KEY");
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "bad_request");
  const { document_id, locale } = parsed.data;

  const { data: doc } = await db.from("documents").select("id, file_path, category").eq("id", document_id).maybeSingle();
  if (!doc) throw new ApiError(404, "not_found");

  const admin = adminClient();
  const { data: gate, error } = await admin.rpc("reserve_ai_analysis", { uid: userId, doc: doc.id });
  if (error) throw error;
  if (gate !== "ok") throw new ApiError(gate === "busy" ? 409 : gate === "quota" ? 429 : 403, `ai_${gate}`);

  const mine = () => admin.from("documents");
  try {
    const { data: file, error: fileError } = await db.storage.from("documents").download(doc.file_path);
    if (fileError || !file) throw new ApiError(404, "file_missing");
    const analysis = await analyzeDocument(new Uint8Array(await file.arrayBuffer()), locale, new Date().toISOString().slice(0, 10));
    const { data, error: saveError } = await mine().update({
      analysis, analysis_status: "done", analysis_locale: locale, reviewed_at: null,
      ...(doc.category === "other" ? { category: analysis.category } : {}),
    }).eq("id", doc.id).eq("user_id", userId).select().single();
    if (saveError) throw saveError;
    return Response.json({ document: data });
  } catch (e) {
    await mine().update({ analysis_status: "failed" }).eq("id", doc.id).eq("user_id", userId);
    if (e instanceof AnalysisError) throw new ApiError(422, `ai_${e.code}`);
    // Technische Fehler zählen nicht auf das Kontingent.
    const { data: last } = await admin.from("ai_usage").select("id").eq("document_id", doc.id).order("id", { ascending: false }).limit(1).maybeSingle();
    if (last) await admin.from("ai_usage").delete().eq("id", last.id);
    if (e instanceof ApiError) throw e;
    console.error("ai_error", e instanceof Error ? e.name : "unknown");
    throw new ApiError(502, "ai_unavailable");
  }
});
