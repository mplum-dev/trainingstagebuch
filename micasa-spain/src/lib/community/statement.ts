import type { PDFFont } from "pdf-lib";
import type { ChargeView } from "./ledger";
import type { Payment } from "./types";

export type StatementLabels = { title: string; as_of: string; notice: string; charges: string; payments: string; due: string; name: string; amount: string; paid: string; open: string; date: string; reference: string; outstanding: string; none: string };
/** Kontoauszug als PDF, erzeugt im Browser. Die Daten verlassen das Gerät nicht. */
export async function statementPdf(o: { community: string; unit: string; owner: string; outstanding: string; charges: ChargeView[]; payments: Payment[]; labels: StatementLabels; money: (n: number) => string; date: (d: string) => string }) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create(), regular = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const set = new Set(regular.getCharacterSet()), clean = (s: string) => [...s.normalize("NFC")].map((c) => (set.has(c.codePointAt(0)!) ? c : c === "\u202f" ? " " : "?")).join("");
  const W = 595, H = 842, M = 50, ink = rgb(0.09, 0.14, 0.12), soft = rgb(0.36, 0.4, 0.37), green = rgb(0.09, 0.29, 0.23);
  pdf.setTitle(clean(`${o.labels.title} ${o.unit}`)); pdf.setCreator("MiCasa Spain");
  let page = pdf.addPage([W, H]), y = H - M;
  const fit = (s: string, f: PDFFont, size: number, width: number) => { let t = clean(s); if (f.widthOfTextAtSize(t, size) <= width) return t; while (t && f.widthOfTextAtSize(t + "…", size) > width) t = t.slice(0, -1); return t + "…"; };
  const put = (s: string, x: number, size: number, f = regular, color = ink, width = W - M - x) => page.drawText(fit(s, f, size, width), { x, y, size, font: f, color });
  const right = (s: string, x: number, size: number, f = regular) => { const t = clean(s); page.drawText(t, { x: x - f.widthOfTextAtSize(t, size), y, size, font: f, color: ink }); };
  const space = (h: number) => { if (y - h < M) { page = pdf.addPage([W, H]); y = H - M; } };
  put(o.community, M, 11, regular, soft); y -= 30; put(o.labels.title, M, 22, bold, green); y -= 24; put(`${o.unit} · ${o.owner}`, M, 11); y -= 16; put(o.labels.as_of, M, 10, regular, soft); y -= 36;
  put(o.labels.outstanding, M, 11, regular, soft); y -= 24; put(o.outstanding, M, 22, bold); y -= 40;
  const heading = (s: string) => { space(60); put(s, M, 13, bold, green); y -= 20; };
  heading(o.labels.charges);
  const head = (cells: [string, number, boolean][]) => { for (const [s, x, r] of cells) if (r) right(s, x, 9, bold); else put(s, x, 9, bold); y -= 6; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: soft }); y -= 14; };
  head([[o.labels.due, M, false], [o.labels.name, 125, false], [o.labels.amount, 390, true], [o.labels.paid, 468, true], [o.labels.open, W - M, true]]);
  for (const c of o.charges) { space(16); put(o.date(c.due_date), M, 10); put(c.title, 125, 10, regular, ink, 185); right(o.money(c.amount), 390, 10); right(o.money(c.paid), 468, 10); right(o.money(c.open), W - M, 10); y -= 16; }
  if (!o.charges.length) { put(o.labels.none, M, 10, regular, soft); y -= 16; }
  y -= 18; heading(o.labels.payments); head([[o.labels.date, M, false], [o.labels.reference, 125, false], [o.labels.amount, W - M, true]]);
  for (const p of o.payments) { space(16); put(o.date(p.paid_on), M, 10); put(p.reference, 125, 10, regular, ink, 300); right(o.money(p.amount), W - M, 10); y -= 16; }
  if (!o.payments.length) { put(o.labels.none, M, 10, regular, soft); y -= 16; }
  y -= 20;
  // Hinweis umbrechen
  let line = ""; for (const w of `${o.labels.notice} `.split(" ")) { if (w && regular.widthOfTextAtSize(clean(`${line} ${w}`), 9) < W - 2 * M) { line = `${line} ${w}`.trim(); continue; } space(14); put(line, M, 9, regular, soft); y -= 13; line = w; }
  return pdf.save();
}
