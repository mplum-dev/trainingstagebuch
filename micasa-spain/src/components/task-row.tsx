"use client";
import { Check } from "lucide-react";
import { useData } from "@/lib/data";
import { useI18n, type T } from "@/lib/i18n";
import { date, daysUntil, money, today, urgency } from "@/lib/logic";
import type { Task } from "@/lib/types";
import { useToast } from "./toast";
import { Badge } from "./ui/badge";

export function dueText(t: T, due: string | null, now: string) {
  if (!due) return t("t.noDate");
  const d = daysUntil(due, now);
  return d === 0 ? t("t.today") : d === 1 ? t("t.tomorrow") : d === -1 ? t("t.overdue1") : d < 0 ? t("t.overdue", { n: -d }) : t("t.inDays", { n: d });
}

export function TaskRow({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const { t, locale } = useI18n();
  const { save } = useData();
  const { attempt } = useToast();
  const now = today(), u = urgency(task, now), done = Boolean(task.done_at);
  return (
    <li className="flex gap-3 py-3.5">
      <button type="button" aria-label={t(done ? "t.reopen" : "t.markDone", { title: task.title })} onClick={() => attempt(() => save("tasks", { id: task.id, done_at: done ? null : new Date().toISOString() }), done ? undefined : t("t.done"))}
        className="-m-2 grid size-11 shrink-0 place-items-center"><span className={`grid size-6 place-items-center rounded-full border-2 ${done ? "border-green bg-green text-on-green" : "border-muted"}`}>{done && <Check className="size-4" strokeWidth={3} />}</span></button>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className="flex items-baseline justify-between gap-3"><span className={`font-medium ${done ? "text-muted line-through" : ""}`}>{task.title}</span>{task.amount != null && <span className="num shrink-0 font-medium">{money(task.amount, locale)}</span>}</span>
        {task.notes && !done && <span className="mt-0.5 line-clamp-2 text-muted">{task.notes}</span>}
        {!done && <span className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted"><Badge tone={u === "overdue" ? "danger" : u === "urgent" ? "warn" : "neutral"}>{dueText(t, task.due_date, now)}</Badge>{task.due_date && date(task.due_date, locale)}</span>}
      </button>
    </li>
  );
}
