"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { parseAmount, today } from "@/lib/logic";
import { EXPENSE_CATEGORIES, TASK_CATEGORIES, type Expense, type Task } from "@/lib/types";
import { DeleteButton } from "./delete-button";
import { useToast } from "./toast";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Input, Select, Textarea } from "./ui/form";

export const amountText = (n: number | null | undefined) => (n == null ? "" : n.toFixed(2).replace(".", ","));

function PropertySelect({ value }: { value?: string | null }) {
  const { t } = useI18n();
  const { snap } = useData();
  return (
    <Select label={t("c.property")} name="property_id" defaultValue={value ?? ""}>
      <option value="">{t("c.noProperty")}</option>
      {snap.properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </Select>
  );
}
const Actions = ({ onClose, busy, onDelete }: { onClose: () => void; busy: boolean; onDelete?: () => void }) => {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-2 pt-2">
      {onDelete && <DeleteButton onDelete={onDelete} />}
      <Button variant="ghost" className="ml-auto" onClick={onClose}>{t("c.cancel")}</Button>
      <Button type="submit" disabled={busy}>{t("c.save")}</Button>
    </div>
  );
};

export function TaskEditor({ task, onClose, intro }: { task: Partial<Task>; onClose: () => void; intro?: string }) {
  const { t } = useI18n();
  const { save, remove, snap } = useData();
  const { attempt } = useToast();
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const property = task.id ? task.property_id : (task.property_id ?? snap.properties[0]?.id);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), s = (k: string) => String(f.get(k) ?? "").trim();
    const amount = s("amount") ? parseAmount(s("amount")) : null;
    if (s("amount") && amount === null) return setBad(true);
    setBusy(true);
    const due = s("due_date") || null;
    const ok = await attempt(() => save("tasks", {
      ...(task.id ? { id: task.id } : { document_id: task.document_id ?? null, source_key: task.source_key ?? null }),
      title: s("title"), category: s("category") as Task["category"], due_date: due, amount, notes: s("notes"),
      remind_days: Math.min(365, Math.max(0, Number(s("remind_days")) || 0)), property_id: s("property_id") || null,
      ...(task.id && due !== task.due_date ? { email_reminded_at: null } : {}),
    }), t("c.saved"));
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Dialog open onClose={onClose} title={t(task.id ? "t.edit" : "t.new")} text={intro}>
      <form onSubmit={submit} className="grid gap-4">
        <Input label={t("c.title")} name="title" required maxLength={200} defaultValue={task.title} />
        <div className="grid grid-cols-2 gap-3">
          <Input label={t("t.due")} name="due_date" type="date" defaultValue={task.due_date ?? ""} />
          <Input label={t("t.remind")} name="remind_days" type="number" min={0} max={365} defaultValue={task.remind_days ?? 14} />
          <Select label={t("c.category")} name="category" defaultValue={task.category ?? "other"}>{TASK_CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}</Select>
          <Input label={t("c.amount")} name="amount" inputMode="decimal" defaultValue={amountText(task.amount)} error={bad ? t("e.amount") : undefined} />
        </div>
        <PropertySelect value={property} />
        <Textarea label={t("c.notes")} name="notes" maxLength={2000} defaultValue={task.notes} />
        {task.id && task.document_id && <Button asChild variant="link" className="justify-self-start"><Link href={`/app/documents/view?id=${task.document_id}`}>{t("t.fromDoc")}</Link></Button>}
        <Actions onClose={onClose} busy={busy} onDelete={task.id ? async () => { if (await attempt(() => remove("tasks", task.id!))) onClose(); } : undefined} />
      </form>
    </Dialog>
  );
}

export function ExpenseEditor({ expense, onClose, intro }: { expense: Partial<Expense>; onClose: () => void; intro?: string }) {
  const { t } = useI18n();
  const { save, remove, snap } = useData();
  const { attempt } = useToast();
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const property = expense.id ? expense.property_id : (expense.property_id ?? snap.properties[0]?.id);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), s = (k: string) => String(f.get(k) ?? "").trim();
    const amount = parseAmount(s("amount"));
    if (!amount) return setBad(true);
    setBusy(true);
    const ok = await attempt(() => save("expenses", {
      ...(expense.id ? { id: expense.id } : { document_id: expense.document_id ?? null }),
      amount, spent_on: s("spent_on"), title: s("title"), category: s("category") as Expense["category"], property_id: s("property_id") || null,
    }), t("c.saved"));
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <Dialog open onClose={onClose} title={t(expense.id ? "x.edit" : "x.new")} text={intro}>
      <form onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Input label={t("c.amount")} name="amount" inputMode="decimal" required autoFocus={!expense.amount} defaultValue={amountText(expense.amount)} error={bad ? t("e.amount") : undefined} />
          <Input label={t("c.date")} name="spent_on" type="date" required defaultValue={expense.spent_on ?? today()} />
        </div>
        <Select label={t("c.category")} name="category" defaultValue={expense.category ?? "community"}>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}</Select>
        <Input label={t("c.title")} name="title" maxLength={200} defaultValue={expense.title} />
        <PropertySelect value={property} />
        <Actions onClose={onClose} busy={busy} onDelete={expense.id ? async () => { if (await attempt(() => remove("expenses", expense.id!))) onClose(); } : undefined} />
      </form>
    </Dialog>
  );
}
