import type { Locale } from "@/lib/types";
import type { Answer, NewsText, Ownership } from "./types";

/** Was mit einer Frage geschieht. human und emergency beantwortet nie die Suche. */
export type AskResult = { kind: "answer" | "human" | "emergency" | "none"; id?: string; by?: "ai" | "words" };

/** Kleinschreibung ohne Akzente, damit "Müll" und "mull" oder "salón" und "salon" gleich sind */
export const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");

const EMERGENCY = /\b(es brennt|brand\b|feuer\b|notfall|gasgeruch|riecht nach gas|gas leck|gasleck|rohrbruch|wasserrohr|uberschwemm|wasser lauft|wasser kommt|steh\w* unter wasser|im (aufzug|lift) (fest|stecken|eingeschlossen)|steck\w* im (aufzug|lift)|eingeschlossen|einbruch|eingebrochen|einbrecher|verletzt|fire\b|emergency|smell\w* (of )?gas|gas leak|burst pipe|pipe (has )?burst|flood\w*|(stuck|trapped) in the (lift|elevator)|break-?in|burglar\w*|injured|incendio|fuego|emergencia|(olor|huele) a gas|fuga de gas|tuberia rota|inund\w*|atrapad\w*|encerrad\w*|robo\b|herid\w*)/;
const HUMAN = /\b(schuld\w*|mahn\w*|ruckstand\w*|raten?zahl\w*|anwalt\w*|anwalt|klag(e|en)\b|verklag\w*|gericht\b|streit\w*|beschwer\w*|kundig\w*|haftung|schadenersatz|rechtlich\w*|debts?\b|owe\b|arrears|lawyer|attorney|court\b|sue\b|lawsuit|dispute|complain\w*|legal\w*|liab\w*|deudas?\b|moros\w*|abogad\w*|juzgado|tribunal|demanda\w*|denunci\w*|conflicto|queja\w*|reclama\w*|indemniza\w*)/;
/** Notfälle, Schulden, Streit und Recht gehen ohne Suche und ohne KI direkt an Menschen. */
export function gate(question: string): "emergency" | "human" | null { const q = plain(question); return EMERGENCY.test(q) ? "emergency" : HUMAN.test(q) ? "human" : null; }

/** Kontaktdaten und Kontonummern verlassen das Haus nicht. */
export const scrub = (s: string) => s.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[…]").replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/gi, "[…]").replace(/\+?\d(?:[\s/().-]?\d){6,}/g, "[…]");

const STOP = new Set(plain("aber als am an auch auf aus bei bin bis bitte da dann darf das dass dem den der des die dies diese dort du ein eine einem einen einer er es etwas für gibt guten hallo hat habe haben hier ich ihr ihre ihren im in ist ja kann kein keine können man mein meine meinen mich mir mit muss nach nicht noch nur ob oder schon sein sie sind soll sich so tag über um und uns unser unsere vom von vor wann warum was welche welcher wenn wer wie wird wir wo wohin woher zu zum zur viel lange jetzt heute morgen the a an and are at be can do does for from hello how i if in is it me my of on or our please the there this to we what when where which who will with you your much long today el la los las un una unos unas y o de del al en con para por que qué es son hay cómo cuándo cuál dónde quién puedo puede me mi mis se su sus hola gracias favor tengo está hoy kommt kommen komme brauche bekomme bekommen lautet need want get have quiero necesito hacer").split(" "));
const words = (s: string) => [...new Set(plain(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)))];
/** Gleicher Wortstamm oder Teil eines zusammengesetzten Wortes: "Pool" passt zu "Poolzeiten". */
const alike = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && (a.includes(b) || b.includes(a))) || (a.length >= 6 && b.length >= 6 && a.slice(0, 5) === b.slice(0, 5));
/** Andere Wörter für dasselbe */
const SAME = [["offen", "geoffnet", "offnungszeiten", "open", "opening", "abre", "abierta", "horario"], ["hund", "katze", "haustier", "haustiere", "dog", "cat", "pets", "perro", "gato", "mascota", "mascotas"], ["auto", "parken", "parkplatz", "stellplatz", "car", "park", "parking", "coche", "aparcar", "aparcamiento"], ["larm", "laut", "ruhezeiten", "noise", "quiet", "ruido", "silencio"], ["mull", "abfall", "rubbish", "trash", "garbage", "basura"], ["wlan", "wifi", "internet"], ["renovieren", "umbauen", "renovate", "obras", "reforma"]];
const forms = (w: string) => [w, ...(SAME.find((g) => g.some((x) => x === w || (x.length >= 5 && w.startsWith(x)))) ?? (/zeit(en)?$/.test(w) ? ["geoffnet"] : []))];

/** Suche nach Stichwörtern, ohne KI. Lieber kein Treffer als ein falscher. */
export function findAnswer(question: string, answers: Answer[]): Answer | null {
  const asked = words(question).map(forms), has = (list: string[], w: string[]) => list.some((x) => w.some((y) => alike(x, y)));
  if (!asked.length) return null;
  const docs = answers.map((a) => { const texts = Object.values(a.texts).map((x) => x!); return { a, titles: texts.map((x) => words(x.title)), body: words(texts.map((x) => x.body).join(" ")) }; });
  // Seltene Wörter sagen mehr aus als häufige. Unbekannte zählen mit, aber nicht mehr als ein Treffer.
  const weight = asked.map((w) => { const n = docs.filter((d) => has(d.titles.flat(), w)).length; return n ? Math.log(1 + docs.length / n) : 1.6; }), sum = weight.reduce((s, x) => s + x, 0);
  const ranked = docs.map(({ a, titles, body }) => {
    let hit = 0, inTitle = false;
    asked.forEach((w, i) => { if (has(titles.flat(), w)) { hit += weight[i]; inTitle = true; } else if (has(body, w)) hit += weight[i] * 0.5; });
    // Bei Gleichstand gewinnt die Frage, von der mehr getroffen ist.
    const fit = Math.max(0, ...titles.map((x) => x.filter((y) => asked.some((w) => w.some((z) => alike(y, z)))).length / Math.max(1, x.length)));
    return { a, inTitle, share: hit / sum, score: hit / sum + fit * 0.4 };
  }).sort((x, y) => y.score - x.score);
  const [best, next] = ranked;
  return best && best.inTitle && best.share >= 0.5 && (!next || best.score - next.score > 0.04) ? best.a : null;
}

/** Text in der gewünschten Sprache, sonst das Original */
export function answerText(a: Answer, locale: Locale): { text: NewsText; locale: Locale } {
  const own = a.texts[locale];
  return own?.title && own.body ? { text: own, locale } : { text: a.texts[a.source_locale]!, locale: a.source_locale };
}

/** Hinweise auf Persönliches in einem Text, der für alle bestimmt ist. Ersetzt das Lesen nicht. */
export function personal(text: NewsText, ownerships: Pick<Ownership, "owner_name">[], units: { label: string }[]): string[] {
  const all = `${text.title}\n${text.body}`, low = plain(all), found = new Set<string>();
  for (const o of ownerships) for (const part of [o.owner_name, ...o.owner_name.split(/\s+/)]) if (part.length > 3 && !/^\d+$/.test(part) && new RegExp(`\\b${plain(part).replace(/[^a-z0-9 ]/g, ".")}\\b`).test(low)) found.add(part);
  for (const u of units) if (u.label.length > 1 && new RegExp(`(wohnung|einheit|nr\\.?|apartment|unit|flat|vivienda|piso)\\s*${plain(u.label).replace(/[^a-z0-9]/g, ".")}\\b`).test(low)) found.add(u.label);
  for (const m of all.match(/[^\s@]+@[^\s@]+\.[^\s@]+|\d[\d.,]*\s?(?:€|EUR|Euro)|€\s?\d[\d.,]*/gi) ?? []) found.add(m);
  return [...found].slice(0, 5);
}
