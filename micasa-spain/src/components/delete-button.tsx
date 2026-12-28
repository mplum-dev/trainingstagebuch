"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { Button } from "./ui/button";

/** Löschen erst beim zweiten Tipp */
export function DeleteButton({ onDelete, label }: { onDelete: () => void; label?: string }) {
  const { t } = useI18n();
  const [sure, setSure] = useState(false);
  return <Button variant={sure ? "danger" : "ghost"} className={sure ? "" : "text-danger"} onBlur={() => setSure(false)} onClick={() => (sure ? onDelete() : setSure(true))}>{sure ? t("c.reallyDelete") : (label ?? t("c.delete"))}</Button>;
}
