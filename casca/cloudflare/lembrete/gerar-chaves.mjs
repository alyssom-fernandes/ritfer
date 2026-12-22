// Ritfer: gera o par de chaves VAPID do lembrete (P-256).
//   node gerar-chaves.mjs           mostra a pública (para VAPID_PUBLICA no wrangler.toml) e a
//                                   privada em JWK (para "wrangler secret put VAPID_PRIVADA")
//   node gerar-chaves.mjs --local   escreve .dev.vars (fora do git) para o wrangler dev
// A privada não vai para o repositório nem para o app: só para o segredo do Worker.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { writeFileSync } from "node:fs";

const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const publica = Buffer.from(await crypto.subtle.exportKey("raw", par.publicKey)).toString("base64url");
const privada = JSON.stringify(await crypto.subtle.exportKey("jwk", par.privateKey));
if (process.argv.includes("--local")) {
  writeFileSync(new URL("./.dev.vars", import.meta.url), `VAPID_PUBLICA=${publica}\nVAPID_PRIVADA=${privada}\nTESTE=1\n`);
  console.log(".dev.vars escrito (pública: " + publica + ")");
} else {
  console.log("VAPID_PUBLICA (wrangler.toml):\n" + publica + "\n");
  console.log("VAPID_PRIVADA (wrangler secret put VAPID_PRIVADA; não guarde em arquivo):\n" + privada);
}
