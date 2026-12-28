// Steuerregeln je Steuerjahr. Ein neues Jahr wird erst freigeschaltet, wenn seine Quellen geprüft sind.
// Vor dem Livegang muss eine Steuerberatung die Regeln abnehmen (siehe docs/TAX_SOURCES.md).

export type Source = { title: string; url: string };

const AEAT = "https://sede.agenciatributaria.gob.es/Sede";
export const SOURCES = {
  instructions: { title: "Agencia Tributaria: Modelo 210, Instrucciones", url: `${AEAT}/todas-gestiones/impuestos-tasas/impuesto-sobre-renta-no-residentes/modelo-210-irnr______a-no-residentes-permanente_/instrucciones.html` },
  rates: { title: "Agencia Tributaria: Tipos de gravamen en el IRNR", url: `${AEAT}/no-residentes/irnr-sin-establecimiento-permanente/tipos-gravamen-irnr-sin-establecimiento-permanente.html` },
  rental: { title: "Agencia Tributaria: Rendimientos de inmuebles arrendados", url: `${AEAT}/no-residentes/irnr-sin-establecimiento-permanente/cuestiones-especificas-sobre-tributacion-inmuebles/rendimientos-inmuebles-arrendados.html` },
  deadlines: { title: "Agencia Tributaria: Nota sobre plazos del modelo 210", url: `${AEAT}/todas-gestiones/impuestos-tasas/impuesto-sobre-renta-no-residentes/modelo-210-irnr______a-no-residentes-permanente_/nota-modificaciones-plazos-presentacion-modelo-210.html` },
  base: { title: "BOE: Orden EHA/3316/2010, aktuelle Fassung", url: "https://www.boe.es/buscar/act.php?id=BOE-A-2010-19707" },
  order: { title: "BOE: Orden HAC/623/2026", url: "https://www.boe.es/eli/es/o/2026/06/12/hac623" },
  rdl: { title: "BOE: Real Decreto-ley 29/2026", url: "https://www.boe.es/buscar/act.php?id=BOE-A-2026-20823" },
} satisfies Record<string, Source>;

export const PORTAL_URL = `${AEAT}/procedimientoini/GF00.shtml`;
const HELP = `${AEAT}/ayuda/consultas-informaticas/presentacion-declaraciones-ayuda-tecnica/modelo-210`;
/** Amtliche Formulare und Anleitungen für die Abgabe, geprüft am 28.12.2026 */
export const FILING_LINKS = {
  online: { form: "https://www1.agenciatributaria.gob.es/wlpl/OV17-M210/index.zul", help: `${HELP}/presentacion-electronica-modelo-210.html` },
  paper: { form: "https://www2.agenciatributaria.gob.es/wlpl/OV17-M210/index.zul", help: `${HELP}/formulario-modelo-210-presentacion-papel.html` },
  payment: `${AEAT}/todas-gestiones/impuestos-tasas/impuesto-sobre-renta-no-residentes/modelo-210-irnr______a-no-residentes-permanente_/formas-presentacion-pago-modelo-210.html`,
  changes2027: `${AEAT}/todas-gestiones/impuestos-tasas/impuesto-sobre-renta-no-residentes/modelo-210-irnr______a-no-residentes-permanente_/nota-informativa-general-sobre-modificaciones-2027.html`,
};
/** Ab diesem Abgabetag gilt das Formular mit den neuen Feldern der Orden HAC/623/2026, auch für ältere Jahre. */
export const NEW_FORM_FROM = "2027-01-01";

export type TaxRules = {
  year: number;
  version: string;
  /** Anteil des Katasterwerts, der als Nutzwert gilt */
  imputation: { standard: number; revised: number; revisedSinceYear: number; withoutCadastralShare: number };
  rates: { general: number; eea: number };
  /** Zeitraum für die Erklärung der Eigennutzung */
  ownUse: { from: string; to: string; directDebitUntil: string };
  /** Mieteinnahmen, jährlich zusammengefasst. Ohne Steuerbetrag gilt eine eigene, frühere Frist. null = Fristen schon abgelaufen, hier nicht abgebildet */
  rental: { withTax: { from: string; to: string; directDebitUntil: string }; withoutTax: { from: string; to: string } } | null;
  sources: Source[];
};

const imputation = { standard: 0.02, revised: 0.011, revisedSinceYear: 2012, withoutCadastralShare: 0.5 };
const rates = { general: 0.24, eea: 0.19 };
const base = [SOURCES.instructions, SOURCES.rates, SOURCES.rental];
const legacy = (year: number): TaxRules => ({
  year, version: `${year}.2`, imputation, rates,
  ownUse: { from: `${year + 1}-01-01`, to: `${year + 1}-12-31`, directDebitUntil: `${year + 1}-12-23` },
  rental: null,
  sources: [...base, SOURCES.deadlines],
});

export const TAX_RULES: Record<number, TaxRules> = {
  2023: legacy(2023),
  2024: legacy(2024),
  2025: legacy(2025),
  2026: {
    year: 2026, version: "2026.2", imputation, rates,
    ownUse: { from: "2027-04-01", to: "2027-12-31", directDebitUntil: "2027-12-23" },
    rental: { withTax: { from: "2027-04-01", to: "2027-04-20", directDebitUntil: "2027-04-15" }, withoutTax: { from: "2027-01-01", to: "2027-01-20" } },
    sources: [...base, SOURCES.deadlines, SOURCES.base, SOURCES.order, SOURCES.rdl],
  },
  // 2027 fehlt absichtlich: Das RDL 29/2026 führt eine Staffel ein. Wie sie bei Nichtresidenten wirkt, ist noch zu klären.
};
export const SUPPORTED_YEARS = Object.keys(TAX_RULES).map(Number).sort((a, b) => b - a);

/** Länder mit 19 Prozent: EU, Island, Norwegen und Liechtenstein. Die Schweiz und Großbritannien gehören nicht dazu. */
export const EEA = new Set("AT BE BG CY CZ DE DK EE FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK IS NO LI".split(" "));
export const COUNTRIES = [...EEA, "CH", "GB", "US", "CA", "AU", "AE"];
