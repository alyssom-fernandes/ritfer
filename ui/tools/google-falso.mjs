// Ritfer: um servidor falso da API de voz do Google (Cloud Text-to-Speech), para testar a
// geração de áudio sem chave e sem custo. Responde como a API:
// - GET  /voices?languageCode=xx  -> algumas vozes (Neural2, Chirp 3 HD, WaveNet, Studio);
// - POST /text:synthesize          -> {audioContent}: um MP3 mudo de cerca de 1 segundo.
// Exige o cabeçalho X-Goog-Api-Key (qualquer valor), aceita CORS do navegador e registra,
// em cada síntese, quantos caracteres e bytes UTF-8 recebeu (para conferir o contador do app).
// Uso: node tools/google-falso.mjs [PORTA]  (padrão 27850)
// No navegador (Vite): localStorage["ritfer:tts-url"] = "http://127.0.0.1:27850/"
// No app de desenvolvimento (Tauri, compilação debug): RITFER_TTS_URL=http://127.0.0.1:27850/
import { createServer } from "node:http";

const porta = Number(process.argv[2] ?? 27850);

// um quadro MPEG-1 Layer III, 128 kbit/s, 44,1 kHz, mono, com o resto zerado (silêncio)
const quadro = Buffer.alloc(417);
quadro.set([0xff, 0xfb, 0x90, 0xc0]);
const mudo = Buffer.concat(Array(38).fill(quadro)).toString("base64");

let total = { pedidos: 0, caracteres: 0, bytes: 0 };
const VOZES = (idioma) => [
  { name: `${idioma}-Neural2-F`, ssmlGender: "FEMALE" },
  { name: `${idioma}-Neural2-D`, ssmlGender: "MALE" },
  { name: `${idioma}-Chirp3-HD-Aoede`, ssmlGender: "FEMALE" },
  { name: `${idioma}-Wavenet-A`, ssmlGender: "MALE" },
  { name: `${idioma}-Studio-O`, ssmlGender: "FEMALE" },
].map((v) => ({ ...v, languageCodes: [idioma], naturalSampleRateHertz: 24000 }));

createServer((pedido, resposta) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "x-goog-api-key, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  };
  const enviar = (codigo, json) => {
    resposta.writeHead(codigo, { ...cors, "Content-Type": "application/json; charset=utf-8" });
    resposta.end(JSON.stringify(json));
  };
  if (pedido.method === "OPTIONS") { resposta.writeHead(204, cors); return resposta.end(); }
  if (!pedido.headers["x-goog-api-key"]) return enviar(403, { error: { message: "API key not valid." } });
  const url = new URL(pedido.url, "http://x");
  if (pedido.method === "GET" && url.pathname === "/voices") {
    return enviar(200, { voices: VOZES(url.searchParams.get("languageCode") ?? "en-US") });
  }
  if (pedido.method === "POST" && url.pathname === "/text:synthesize") {
    let corpo = "";
    pedido.on("data", (c) => (corpo += c));
    pedido.on("end", () => {
      const texto = JSON.parse(corpo)?.input?.text ?? "";
      total.pedidos++;
      total.caracteres += [...texto].length;
      total.bytes += Buffer.byteLength(texto);
      console.log(`síntese ${total.pedidos}: ${[...texto].length} caracteres; total ${total.caracteres} caracteres, ${total.bytes} bytes`);
      enviar(200, { audioContent: mudo });
    });
    return;
  }
  enviar(404, { error: { message: "rota desconhecida" } });
}).listen(porta, "127.0.0.1", () => console.log(`Google falso em http://127.0.0.1:${porta}/`));
