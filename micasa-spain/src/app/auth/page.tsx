"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { PublicShell } from "@/components/public-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { enterDemo, leaveDemo, supabaseConfigured } from "@/lib/data";
import { INVITE_KEY } from "@/lib/flags";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/store/supabase";

/** Wer über eine Einladung kommt, landet nach der Anmeldung wieder dort. */
const target = () => (localStorage.getItem(INVITE_KEY) ? "/invite" : "/app");

type Mode = "signIn" | "signUp" | "reset" | "newPassword" | "mfa" | "checkMail" | "resetSent";

export default function Auth() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signIn");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const enter = async () => {
    leaveDemo();
    const { data } = await supabase().auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.nextLevel === "aal2" && data.currentLevel !== "aal2") setMode("mfa");
    else router.replace(target());
  };

  useEffect(() => {
    if (!supabaseConfigured) return;
    // Der Link zum Zurücksetzen meldet kurz an; dann darf nicht direkt in die App gesprungen werden.
    const recovery = new URLSearchParams(location.search).has("reset");
    const { data } = supabase().auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (recovery && session)) setMode("newPassword");
      else if (session && (event === "INITIAL_SESSION" || event === "SIGNED_IN")) setTimeout(enter, 0);
    });
    return () => data.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? ""), password = String(f.get("password") ?? "");
    const auth = supabase().auth;
    setBusy(true); setError("");
    try {
      if (mode === "signIn") {
        const { error } = await auth.signInWithPassword({ email, password });
        if (error) setError(t(error.code === "invalid_credentials" ? "a.wrong" : "a.failed"));
      } else if (mode === "signUp") {
        const { data, error } = await auth.signUp({ email, password, options: { data: { full_name: String(f.get("name") ?? ""), locale }, emailRedirectTo: `${location.origin}/auth` } });
        if (error) setError(t("a.failed")); else if (!data.session) setMode("checkMail");
      } else if (mode === "reset") {
        await auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth?reset=1` });
        setMode("resetSent");
      } else if (mode === "newPassword") {
        const { error } = await auth.updateUser({ password });
        if (error) setError(t("a.failed")); else await enter();
      } else if (mode === "mfa") {
        const { data } = await auth.mfa.listFactors();
        const { error } = await auth.mfa.challengeAndVerify({ factorId: data?.totp[0]?.id ?? "", code: String(f.get("code")).replace(/\s/g, "") });
        if (error) setError(t("s.mfaWrong")); else router.replace(target());
      }
    } catch { setError(t("a.failed")); } finally { setBusy(false); }
  }

  const title = { signIn: "a.signIn", signUp: "a.signUp", reset: "a.forgot", newPassword: "a.newPassword", mfa: "a.mfa", checkMail: "a.signUp", resetSent: "a.forgot" } as const;
  const swap = (m: Mode) => { setMode(m); setError(""); };
  return (
    <PublicShell>
      <main className="mx-auto max-w-md px-5 py-8 sm:py-14">
        <h1 className="mb-6 text-4xl">{t(title[mode])}</h1>
        {!supabaseConfigured ? (
          <div className="grid justify-items-start gap-5"><p className="text-lg text-muted">{t("a.notConfigured")}</p><Button asChild><Link href="/app" onClick={enterDemo}>{t("l.demo")}</Link></Button></div>
        ) : mode === "checkMail" || mode === "resetSent" ? (
          <p role="status" className="text-lg">{t(mode === "checkMail" ? "a.checkMail" : "a.resetSent")}</p>
        ) : (
          <form onSubmit={submit} className="grid gap-5" key={mode}>
            {mode === "mfa" && <p className="text-muted">{t("a.mfaText")}</p>}
            {mode === "signUp" && <Input label={t("s.name")} name="name" autoComplete="name" maxLength={120} />}
            {["signIn", "signUp", "reset"].includes(mode) && <Input label={t("a.email")} name="email" type="email" autoComplete="email" required />}
            {["signIn", "signUp", "newPassword"].includes(mode) && <Input label={t(mode === "newPassword" ? "a.newPassword" : "a.password")} name="password" type="password" required minLength={mode === "signIn" ? undefined : 10} hint={mode === "signIn" ? undefined : t("a.passwordHint")} autoComplete={mode === "signIn" ? "current-password" : "new-password"} />}
            {mode === "mfa" && <Input label={t("s.mfaCode")} name="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus />}
            {error && <p role="alert" className="text-danger">{error}</p>}
            <Button type="submit" size="lg" disabled={busy}>{t(mode === "signUp" ? "a.signUp" : mode === "reset" ? "a.sendReset" : mode === "newPassword" ? "a.setPassword" : "a.signIn")}</Button>
            {mode === "signIn" && <div className="flex flex-wrap justify-between gap-x-6"><Button variant="link" onClick={() => swap("signUp")}>{t("a.noAccount")}</Button><Button variant="link" onClick={() => swap("reset")}>{t("a.forgot")}</Button></div>}
            {(mode === "signUp" || mode === "reset") && <Button variant="link" className="justify-self-start" onClick={() => swap("signIn")}>{t("a.haveAccount")}</Button>}
          </form>
        )}
      </main>
    </PublicShell>
  );
}
