"use client";
import { Upload } from "lucide-react";
import { useState } from "react";
import { FILE_TYPES } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { buttonVariants } from "./ui/button";

export function UploadButton({ onFile, label, images, variant = "default" }: { onFile: (f: File) => Promise<unknown>; label: string; images?: boolean; variant?: "default" | "secondary" }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  return (
    <label className={cn(buttonVariants({ variant }), "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-green", busy && "pointer-events-none opacity-60")}>
      <Upload aria-hidden />{busy ? t("d.uploading") : label}
      <input type="file" className="sr-only" disabled={busy} accept={Object.keys(FILE_TYPES).filter((x) => !images || x.startsWith("image/")).join(",")}
        onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; setBusy(true); try { await onFile(f); } finally { setBusy(false); } }} />
    </label>
  );
}
