"use client";
import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { Button } from "./button";

/** Auf dem Handy von unten, am Rechner mittig */
export function Dialog({ open, onClose, title, text, children }: { open: boolean; onClose: () => void; title: string; text?: string; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/45" />
        <D.Content {...(text ? {} : { "aria-describedby": undefined })}
          className="rise fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-3xl bg-bg p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[min(34rem,92vw)] sm:-translate-1/2 sm:rounded-3xl sm:p-7">
          <div className="mb-4 flex items-start justify-between gap-4">
            <D.Title className="pt-2 text-2xl">{title}</D.Title>
            <D.Close asChild><Button variant="ghost" size="icon" aria-label={t("c.close")}><X /></Button></D.Close>
          </div>
          {text && <D.Description className="mb-5 text-muted">{text}</D.Description>}
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
