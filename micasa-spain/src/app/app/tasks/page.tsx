"use client";
import { CalendarPlus, Plus } from "lucide-react";
import { useState } from "react";
import { TaskEditor } from "@/components/editors";
import { TaskRow } from "@/components/task-row";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { useData } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { prioritize, toIcs, today } from "@/lib/logic";
import type { Task } from "@/lib/types";
import { download } from "@/lib/utils";

export default function Tasks() {
  const { t } = useI18n();
  const { snap } = useData();
  const [edit, setEdit] = useState<Partial<Task> | null>(null);
  const open = prioritize(snap.tasks, today());
  const done = snap.tasks.filter((x) => x.done_at).sort((a, b) => b.done_at!.localeCompare(a.done_at!));
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">{t("nav.tasks")}</h1><Button onClick={() => setEdit({})}><Plus aria-hidden />{t("t.new")}</Button></div>
      <Card>
        <CardTitle>{t("t.open")}</CardTitle>
        {open.length ? <ul className="mt-1 divide-y">{open.map((x) => <TaskRow key={x.id} task={x} onOpen={() => setEdit(x)} />)}</ul> : <p className="mt-3 text-muted">{t("t.none")}</p>}
        {open.some((x) => x.due_date) && (
          <div className="mt-3 border-t pt-4"><Button variant="secondary" onClick={() => download("hausly-fristen.ics", toIcs(open), "text/calendar")}><CalendarPlus aria-hidden />{t("t.calendar")}</Button><p className="mt-2 text-sm text-muted">{t("t.calendarHint")}</p></div>
        )}
      </Card>
      {done.length > 0 && <Card className="mt-5"><CardTitle>{t("t.done")}</CardTitle><ul className="mt-1 divide-y">{done.map((x) => <TaskRow key={x.id} task={x} onOpen={() => setEdit(x)} />)}</ul></Card>}
      {edit && <TaskEditor task={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
