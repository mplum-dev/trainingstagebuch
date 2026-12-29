import { z } from "zod";
import { gate, findAnswer, type AskResult } from "@/lib/community/answers";
import type { Answer } from "@/lib/community/types";
import { chooseAnswer } from "@/server/answers";
import { ApiError, adminClient, handle, requireUser } from "@/server/supabase";

export const maxDuration = 60;
const body = z.object({ community_id: z.uuid(), question: z.string().trim().min(3).max(500) });

export const POST = handle(async (req) => {
  const { db, userId } = await requireUser(req);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "bad_request");
  const { community_id, question } = parsed.data, reply = (r: AskResult) => Response.json(r);
  // Alles mit den Rechten des Nutzers gelesen: fremde Anlagen und Entwürfe kommen gar nicht erst an.
  const { data: community } = await db.from("communities").select("ai_answers").eq("id", community_id).maybeSingle();
  if (!community) throw new ApiError(403, "forbidden");
  const stop = gate(question);
  if (stop) return reply({ kind: stop });
  const { data, error } = await db.rpc("community_answers", { p_community: community_id });
  if (error) throw error;
  const answers = (data as Answer[]).filter((a) => a.published);
  if (!answers.length) return reply({ kind: "none" });
  const byWords = (): AskResult => { const a = findAnswer(question, answers); return a ? { kind: "answer", id: a.id, by: "words" } : { kind: "none" }; };
  if (!community.ai_answers || !process.env.ANTHROPIC_API_KEY) return reply(byWords());
  const { data: free, error: quota } = await adminClient().rpc("reserve_answer", { p_community: community_id, p_user: userId });
  if (quota) throw quota;
  if (!free) return reply(byWords());
  try { return reply(await chooseAnswer(question, answers)); } catch (e) {
    // Ohne KI hilft immer noch die Suche nach Stichwörtern. Die Frage selbst wird nie protokolliert.
    console.error("ai_error", e instanceof Error ? e.name : "unknown");
    return reply(byWords());
  }
});
