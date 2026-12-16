// Ritfer: retransmissor da sincronização do PWA (Cloudflare Worker, plano grátis).
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
//
// Os sockets do núcleo em WebAssembly viram WebSockets no navegador. Este Worker recebe o
// WebSocket e repassa os bytes por TCP, mas SÓ para o AnkiWeb: ele lê o nome do servidor no
// começo da conexão TLS (SNI) e recusa qualquer outro destino. A conexão é cifrada de ponta a
// ponta entre o app e o AnkiWeb: o Worker não lê nada do que passa. Só aceita a origem do app.
import { connect } from "cloudflare:sockets";

const PERMITIDOS = /^(sync\d*\.)?ankiweb\.net$/i;

function sni(b) {
  // registro TLS (0x16) com ClientHello (0x01); devolve o server_name ou null se ainda falta dado
  if (b.length < 5) return null;
  if (b[0] !== 0x16) return "";
  const fim = 5 + ((b[3] << 8) | b[4]);
  if (b.length < fim) return null;
  let p = 5;
  if (b[p] !== 0x01) return "";
  p += 4 + 2 + 32;
  p += 1 + b[p];
  p += 2 + ((b[p] << 8) | b[p + 1]);
  p += 1 + b[p];
  const extFim = p + 2 + ((b[p] << 8) | b[p + 1]);
  p += 2;
  while (p + 4 <= extFim) {
    const tipo = (b[p] << 8) | b[p + 1], tam = (b[p + 2] << 8) | b[p + 3];
    p += 4;
    if (tipo === 0) {
      const n = (b[p + 3] << 8) | b[p + 4];
      return new TextDecoder().decode(b.subarray(p + 5, p + 5 + n));
    }
    p += tam;
  }
  return "";
}

export default {
  async fetch(req, env) {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Ritfer: retransmissor da sincronização.", { status: 426 });
    const origem = req.headers.get("Origin") ?? "";
    const aceitas = (env.ORIGENS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (!aceitas.includes(origem)) return new Response("origem não permitida", { status: 403 });

    const [cliente, servidor] = Object.values(new WebSocketPair());
    servidor.accept();
    let escritor = null, inicio = new Uint8Array(0), fila = Promise.resolve(), fechado = false;
    const fechar = () => { if (fechado) return; fechado = true; try { servidor.close(1000, "fim"); } catch {} };

    servidor.addEventListener("message", (ev) => {
      fila = fila.then(async () => {
        if (fechado) return;
        const dados = typeof ev.data === "string" ? new TextEncoder().encode(ev.data)
          : ev.data instanceof ArrayBuffer ? new Uint8Array(ev.data)
          : ArrayBuffer.isView(ev.data) ? new Uint8Array(ev.data.buffer, ev.data.byteOffset, ev.data.byteLength)
          : new Uint8Array(await ev.data.arrayBuffer());
        if (escritor) { await escritor.write(dados); return; }
        const junto = new Uint8Array(inicio.length + dados.length);
        junto.set(inicio); junto.set(dados, inicio.length);
        inicio = junto;
        const host = sni(inicio);
        if (host === null) return;
        if (!host || !PERMITIDOS.test(host)) { fechar(); return; }
        const sock = connect({ hostname: host, port: 443 });
        escritor = sock.writable.getWriter();
        await escritor.write(inicio);
        inicio = new Uint8Array(0);
        (async () => {
          const leitor = sock.readable.getReader();
          try { for (;;) { const { value, done } = await leitor.read(); if (done) break; servidor.send(value); } } catch {}
          fechar();
        })();
      }).catch(fechar);
    });
    servidor.addEventListener("close", () => { fechado = true; escritor?.close().catch(() => {}); });
    servidor.addEventListener("error", fechar);

    const headers = {};
    if ((req.headers.get("Sec-WebSocket-Protocol") ?? "").includes("binary")) headers["Sec-WebSocket-Protocol"] = "binary";
    return new Response(null, { status: 101, webSocket: cliente, headers });
  },
};
