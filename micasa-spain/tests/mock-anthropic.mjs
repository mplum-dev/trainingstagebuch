// Nachgestellte Anthropic-Schnittstelle für Tests. Sie prüft unsere Anfrage und antwortet als Datenstrom, liest aber kein Dokument.
import { createServer } from "node:http";

export const sample = {
  readable: true, title: "Sonderumlage Fassade", category: "community", sender: "Administració Exemple",
  summary: "Sie sollen 640 Euro für die Fassade zahlen.", translation: "Sehr geehrte Eigentümer",
  amounts: [{ label: "Sonderumlage", value: 640, currency: "EUR", quote: "una cuota de 640,00 €" }],
  deadlines: [{ label: "Zahlung der Umlage", date: "2027-02-15", quote: "antes del 15 de febrero de 2027" }],
  obligations: ["Umlage zahlen"], next_steps: ["Bankverbindung prüfen"], important_clauses: [], warnings: [], confidence: "high",
};
export const news = { de: { title: "Schwimmbad geschlossen", body: "Zwei Tage geschlossen." }, en: { title: "Pool closed", body: "Closed for two days." }, es: { title: "ANDERS", body: "ANDERS" } };
export function sse(body, stop = "end_turn") {
  const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  return ev("message_start", { message: { id: "msg_test", type: "message", role: "assistant", model: "test", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } })
    + ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } })
    + ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: typeof body === "string" ? body : JSON.stringify(body) } })
    + ev("content_block_stop", { index: 0 })
    + ev("message_delta", { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } })
    + ev("message_stop", {});
}
if (process.argv[2] === "serve") createServer((req, res) => {
  let raw = ""; req.on("data", (c) => (raw += c)); req.on("end", () => {
    if (!req.url.startsWith("/v1/messages")) return res.writeHead(200).end("ok");
    res.writeHead(200, { "content-type": "text/event-stream" }).end(sse(raw.includes("du wählst nur aus") ? { kind: "answer", number: 1 } : raw.includes("Du übersetzt Mitteilungen") ? news : sample));
  });
}).listen(4010);
