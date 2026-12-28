"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PublicShell } from "@/components/public-shell";
import { Button } from "@/components/ui/button";
import { isDemo } from "@/lib/data";
import { SupabaseCommunityStore } from "@/lib/community/store-supabase";
import { isManager, type CommunityRole } from "@/lib/community/types";
import { INVITE_KEY } from "@/lib/flags";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/store/supabase";

/** Der Code steht hinter dem #, damit er nie in Serverprotokollen landet. */
export default function Invite() {
  const { t, errorText } = useI18n();
  const [state, setState] = useState<"checking" | "signIn" | "missing" | { role: CommunityRole } | { error: unknown }>("checking");
  useEffect(() => {
    (async () => {
      const fresh = location.hash.slice(1);
      if (/^[0-9a-f]{64}$/.test(fresh)) { localStorage.setItem(INVITE_KEY, fresh); history.replaceState(null, "", location.pathname); }
      const token = localStorage.getItem(INVITE_KEY);
      if (!token) return setState("missing");
      if (isDemo()) return setState({ error: { code: "demo_invite" } });
      const { data } = await supabase().auth.getSession();
      if (!data.session) return setState("signIn");
      try {
        const role = await new SupabaseCommunityStore().accept(token);
        localStorage.removeItem(INVITE_KEY); setState({ role });
      } catch (e) {
        // Bei falscher Adresse bleibt die Einladung gemerkt, damit ein Kontowechsel genügt.
        if ((e as { code?: string }).code === "invite_invalid") localStorage.removeItem(INVITE_KEY);
        setState({ error: e });
      }
    })();
  }, []);
  const signOut = async () => { await supabase().auth.signOut(); setState("signIn"); };
  return (
    <PublicShell>
      <main className="mx-auto max-w-lg px-5 py-10 text-lg sm:py-16">
        <h1 className="mb-5 text-4xl">{t("in.title")}</h1>
        {state === "checking" ? <p role="status">{t("in.checking")}</p>
          : state === "missing" ? <p>{t("in.missing")}</p>
          : state === "signIn" ? <><p className="mb-6">{t("in.signIn")}</p><Button asChild size="lg"><Link href="/auth">{t("in.go")}</Link></Button></>
          : "role" in state ? <><p role="status" className="mb-6">{t("in.done")}</p><Button asChild size="lg"><Link href={isManager(state.role) ? "/admin" : "/app/community"}>{t("in.open")}</Link></Button></>
          : <><p role="alert" className="mb-6">{errorText(state.error)}</p>{(state.error as { code?: string }).code === "invite_other_email" && <Button variant="secondary" onClick={signOut}>{t("in.go")}</Button>}</>}
      </main>
    </PublicShell>
  );
}
