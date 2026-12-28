"use client";
import { Download, FileUp } from "lucide-react";
import { useState } from "react";
import { PageHead, Table } from "@/components/community/parts";
import { useToast } from "@/components/toast";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Checkbox, Select } from "@/components/ui/form";
import { useCommunityData } from "@/lib/community/context";
import { checkRows, guessMapping, MAX_ROWS, readTable, TARGETS, type Cell, type Checked, type Target } from "@/lib/community/import";
import type { CommunityTables, ImportKind } from "@/lib/community/types";
import { useI18n } from "@/lib/i18n";
import { date, toCsv, today } from "@/lib/logic";
import { StoreError } from "@/lib/store/types";
import { cn, download } from "@/lib/utils";

const KINDS: ImportKind[] = ["units", "owners", "charges", "balances", "payments"];
const SAMPLE: Record<ImportKind, string[]> = {
  units: ["101", "Edificio 1", "2,345"], owners: ["101", "Muster, Eva", "eva@example.com", "100", "01.01.2024", ""],
  charges: ["101", "Hausgeld 2027", "450,00", "15.01.2027"], balances: ["101", "250,00", "31.12.2026"], payments: ["101", "450,00", "20.01.2027", "Hausgeld 101"],
};
const SHOW = 200;
type File_ = { name: string; header: string[]; rows: Cell[][] };

export default function ImportPage() {
  const { t, locale } = useI18n();
  const { data, run } = useCommunityData();
  const { attempt } = useToast();
  const [kind, setKind] = useState<ImportKind>(data.units.length ? "payments" : "units");
  const [file, setFile] = useState<File_ | null>(null), [map, setMap] = useState<Partial<Record<Target, number>>>({});
  const [checked, setChecked] = useState<Checked[] | null>(null), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [done, setDone] = useState<{ n: number; skipped: number } | null>(null);
  const reset = () => { setFile(null); setChecked(null); setSure(false); setDone(null); };
  const label = (k: Target) => t(`it.${k}`), targets = TARGETS[kind];

  const read = (f: File) => attempt(async () => {
    let rows: Cell[][];
    try { rows = await readTable(f); } catch (e) { throw (e as { code?: string }).code === "import_type" ? e : new StoreError("import_read"); }
    if (rows.length < 2) throw new StoreError("import_empty");
    if (rows.length - 1 > MAX_ROWS) throw new StoreError("import_rows");
    const header = rows[0].map((x) => String(x ?? "").trim());
    reset(); setFile({ name: f.name.slice(0, 200), header, rows: rows.slice(1) }); setMap(guessMapping(kind, header));
  });
  const ready = targets.every((x) => !x.required || map[x.key] !== undefined);
  const count = (s: Checked["state"]) => checked?.filter((c) => c.state === s).length ?? 0;
  const save = async () => {
    if (!checked || !file) return;
    setBusy(true);
    const cid = data.community.id, fresh = checked.filter((c) => c.state === "new").map((c) => c.value!);
    await attempt(async () => {
      const n = await run(async (s) => {
        let rows: Record<string, unknown>[] = fresh.map((v) => ({ ...v, community_id: cid }));
        if (kind === "units") {
          const ids = new Map(data.buildings.map((b) => [b.name.toLowerCase(), b.id])), add: { id: string; community_id: string; name: string }[] = [];
          for (const v of fresh) { const name = String(v.building); if (name && !ids.has(name.toLowerCase())) { const id = crypto.randomUUID(); ids.set(name.toLowerCase(), id); add.push({ id, community_id: cid, name }); } }
          await s.insert("buildings", add);
          rows = fresh.map((v) => ({ community_id: cid, label: v.label, coefficient: v.coefficient, building_id: ids.get(String(v.building).toLowerCase()) ?? null }));
        }
        const table = ({ units: "units", owners: "ownerships", charges: "charges", balances: "charges", payments: "payments" } as const)[kind];
        // Ein Aufruf, also ganz oder gar nicht. Doppelte Schlüssel überspringt zusätzlich die Datenbank.
        const n = await s.insert(table, rows as Partial<CommunityTables[typeof table]>[]);
        await s.insert("import_batches", [{ community_id: cid, kind, file_name: file.name, rows_total: file.rows.length, rows_imported: n, rows_skipped: file.rows.length - n }]);
        return n;
      });
      setDone({ n, skipped: file.rows.length - n });
    });
    setBusy(false);
  };
  const sorted = checked && [...checked].sort((a, b) => ["error", "new", "duplicate"].indexOf(a.state) - ["error", "new", "duplicate"].indexOf(b.state) || a.line - b.line);
  return (
    <div className="grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-5">
      <PageHead title={t("ad.import")} />
      <Card>
        <fieldset><legend className="text-xl font-semibold">{t("im.kind")}</legend><p className="mt-1 mb-4 text-muted">{t("im.order")}</p>
          <div className="flex flex-wrap gap-2">{KINDS.map((k) => (
            <label key={k} className="flex min-h-11 cursor-pointer items-center rounded-full border px-5 has-checked:border-green has-checked:bg-tint has-checked:font-medium has-checked:text-green has-focus-visible:outline-2 has-focus-visible:outline-green"><input type="radio" name="kind" className="sr-only" checked={kind === k} onChange={() => { setKind(k); reset(); }} />{t(`ik.${k}`)}</label>
          ))}</div>
        </fieldset>
        <div className="mt-6 flex flex-wrap gap-3">
          <label className={cn(buttonVariants(), "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-green")}><FileUp aria-hidden />{t("im.choose")}<input type="file" className="sr-only" accept=".xlsx,.csv,.txt" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void read(f); }} /></label>
          <Button variant="secondary" onClick={() => download(`micasa-${kind}.csv`, toCsv([targets.map((x) => label(x.key)), SAMPLE[kind]]), "text/csv;charset=utf-8")}><Download aria-hidden />{t("im.template")}</Button>
        </div>
        <p className="mt-4 text-sm text-muted">{t("im.local")}</p>
      </Card>
      {file && !checked && (
        <Card>
          <CardTitle>{t("im.map")}</CardTitle><p className="mt-1 mb-5 break-words text-muted">{file.name}</p>
          <div className="grid gap-4 sm:grid-cols-2">{targets.map(({ key, required }) => (
            <Select key={key} label={required ? label(key) : `${label(key)} (${t("c.optional")})`} value={map[key] ?? ""} hint={map[key] !== undefined ? file.rows.slice(0, 2).map((r) => { const v = r[map[key]!]; return v instanceof Date ? date(v.toISOString(), locale) : String(v ?? ""); }).filter(Boolean).join(", ") : undefined}
              onChange={(e) => setMap({ ...map, [key]: e.target.value === "" ? undefined : Number(e.target.value) })}><option value="">{t("im.ignore")}</option>{file.header.map((h, i) => <option key={i} value={i}>{h || `${i + 1}`}</option>)}</Select>
          ))}</div>
          <Button className="mt-6" disabled={!ready} onClick={() => setChecked(checkRows(kind, file.rows, map, data))}>{t("im.check")}</Button>
        </Card>
      )}
      {checked && sorted && !done && (
        <Card>
          <CardTitle>{t("im.preview")}</CardTitle>
          <div className="my-4 flex flex-wrap gap-2"><Badge tone="good">{t("im.new", { n: count("new") })}</Badge><Badge>{t("im.duplicate", { n: count("duplicate") })}</Badge><Badge tone={count("error") ? "danger" : "neutral"}>{t("im.error", { n: count("error") })}</Badge></div>
          <p className="mb-5 text-muted">{t("im.skipText")}</p>
          <Table label={t("im.preview")} head={[{ text: t("im.line") }, { text: t("im.result") }, ...targets.map((x) => ({ text: label(x.key) }))]}>
            {sorted.slice(0, SHOW).map((c) => <tr key={c.line}><td className="num text-muted">{c.line}</td><td className="min-w-40">{c.state === "error" ? <span className="text-danger">{t(`ie.${c.error!}`)}</span> : c.state === "new" ? <span className="text-green">{t("im.stateNew")}</span> : <span className="text-muted">{t("im.stateDup")}</span>}</td>{c.cells.map((x, i) => <td key={i} className="num max-w-56 truncate">{x || "–"}</td>)}</tr>)}
          </Table>
          {sorted.length > SHOW && <p className="mt-3 text-sm text-muted">{t("im.more", { n: SHOW, all: sorted.length })}</p>}
          {count("new") > 0 && <Checkbox className="mt-5" label={t("im.confirm")} checked={sure} onChange={(e) => setSure(e.target.checked)} />}
          <div className="mt-3 flex flex-wrap gap-3">{count("new") > 0 && <Button disabled={!sure || busy} onClick={save}>{t("im.run", { n: count("new") })}</Button>}<Button variant="secondary" onClick={() => { setChecked(null); setSure(false); }}>{t("c.back")}</Button></div>
        </Card>
      )}
      {done && <Card><p role="status" className="text-lg">{t("im.done", done)}</p><Button variant="secondary" className="mt-4" onClick={reset}>{t("im.again")}</Button></Card>}
      {data.import_batches.length > 0 && (
        <Card><CardTitle>{t("im.history")}</CardTitle><ul className="mt-2 divide-y">{data.import_batches.map((b) => <li key={b.id} className="py-3"><p className="font-medium break-words">{t(`ik.${b.kind}`)}: {b.file_name}</p><p className="text-sm text-muted">{date(b.created_at ?? today(), locale)} · {t("im.done", { n: b.rows_imported, skipped: b.rows_skipped })}</p></li>)}</ul></Card>
      )}
    </div>
  );
}
