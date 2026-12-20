// Ritfer: capturas dos estados ruins (sincronizando, servidor fora, sem internet, backup que
// falhou, restauração em andamento, coleção vazia, baralho sem nada para hoje).
// Uso: node tools/estados.mjs PASTA_DE_SAIDA [URL]
// Precisa do Vite, do servidor_dev com a coleção de demonstração (com o baralho Estresse) e
// do servidor de sincronização de teste do Anki em 127.0.0.1:27701 (usuário ritfer, senha
// teste-local; veja oraculo/servidor.py).
//
// O que é real e o que é simulado:
// - servidor fora: real. O app entra no servidor por um repasse TCP aberto aqui (27702 -> 27701);
//   fechar o repasse dá "conexão recusada" de verdade.
// - sincronizando e restaurando: reais, com a resposta atrasada 3 s para dar tempo da captura.
// - sem internet: o navegador fica offline (navigator.onLine = false).
// - baralho sem nada para hoje: real (o baralho Estresse depois de responder tudo com Fácil).
// - backup que falhou e coleção vazia: simulados, trocando a resposta do núcleo.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import net from "node:net";
import { join } from "node:path";
import { homedir } from "node:os";

const saida = process.argv[2] ?? "estados";
const url = process.argv[3] ?? "http://127.0.0.1:5173/";
mkdirSync(saida, { recursive: true });
const exe = join(homedir(), "AppData/Local/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe");
const nav = await chromium.launch({ executablePath: exe });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const pedir = (corpo) => fetch(new URL("/ritfer", url), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }).then((r) => r.json());

// repasse local para o servidor de sincronização de teste
let conexoes = new Set();
let repasse;
function abrirRepasse() {
  return new Promise((ok) => {
    repasse = net.createServer((c) => {
      const s = net.connect(27701, "127.0.0.1");
      conexoes.add(c); conexoes.add(s);
      c.pipe(s); s.pipe(c);
      const fim = () => { c.destroy(); s.destroy(); conexoes.delete(c); conexoes.delete(s); };
      c.on("error", fim); s.on("error", fim); c.on("close", fim); s.on("close", fim);
    });
    repasse.listen(27702, "127.0.0.1", ok);
  });
}
function fecharRepasse() {
  for (const c of conexoes) c.destroy();
  conexoes = new Set();
  return new Promise((ok) => repasse.close(ok));
}

const inicial = (await pedir({ m: "backup_criar" })).nome;
if (!inicial) throw new Error("o servidor_dev não criou o backup inicial");

for (const f of [
  { nome: "pc", viewport: { width: 1280, height: 820 }, escala: 1, tema: "light" },
  { nome: "iphone", viewport: { width: 390, height: 844 }, escala: 2, toque: true, tema: "dark" },
]) {
  await pedir({ m: "backup_restaurar", nome: inicial });
  await abrirRepasse();
  const e = await pedir({ m: "entrar", endpoint: "http://127.0.0.1:27702/", usuario: "ritfer", senha: "teste-local" });
  if (e.erro) throw new Error(`entrar: ${e.erro}`);
  const s = await pedir({ m: "sincronizar" });
  if (s.resultado !== "feita") await pedir({ m: "sincronizar_completa", sentido: "enviar" });

  const ctx = await nav.newContext({ viewport: f.viewport, deviceScaleFactor: f.escala, colorScheme: f.tema, hasTouch: !!f.toque, isMobile: !!f.toque });
  const pg = await ctx.newPage();
  const erros = [];
  pg.on("pageerror", (x) => erros.push(String(x)));
  const foto = async (nome) => { await espera(500); await pg.screenshot({ path: join(saida, `${f.nome}-${f.tema}-${nome}.png`) }); };
  // atrasa (sem mudar) as respostas destes pedidos, e troca as destes outros
  const atrasar = new Set();
  const trocar = new Map();
  await pg.route("**/ritfer", async (rota) => {
    const m = JSON.parse(rota.request().postData() ?? "{}").m;
    if (trocar.has(m)) return rota.fulfill({ contentType: "application/json", body: JSON.stringify(trocar.get(m)) });
    if (atrasar.has(m)) await espera(3000);
    return rota.continue();
  });

  await pg.goto(url);
  await pg.waitForSelector(".comecar");
  await pg.click("nav button:has-text('Dados')");
  await pg.waitForSelector("h1:has-text('Dados')");

  // sincronizando (real, atrasada)
  atrasar.add("sincronizar");
  await pg.click("button:has-text('Sincronizar agora')");
  await espera(1600);
  await foto("e01-sincronizando");
  await pg.waitForSelector("p.aviso", { timeout: 20000 });
  atrasar.delete("sincronizar");
  await foto("e02-sincronizado");

  // servidor fora (real: o repasse fecha)
  await fecharRepasse();
  await pg.click("button:has-text('Sincronizar agora')");
  await pg.waitForSelector(".quadro.ruim", { timeout: 60000 });
  await foto("e03-servidor-fora");

  // sem internet
  await ctx.setOffline(true);
  await foto("e04-sem-internet");
  await ctx.setOffline(false);

  // backup que falhou (simulado)
  trocar.set("backup_criar", { erro: "Não foi possível gravar o arquivo do backup: não há espaço suficiente no disco." });
  await pg.click("button:has-text('Criar backup agora')");
  await pg.waitForSelector(".quadro.ruim:has-text('backup')");
  await pg.locator("section[aria-labelledby='t-backups'] .quadro").scrollIntoViewIfNeeded();
  await foto("e05-backup-falhou");
  trocar.delete("backup_criar");

  // restauração em andamento (real, atrasada)
  atrasar.add("backup_restaurar");
  await pg.click(".lista button:has-text('Restaurar')");
  await pg.click("button:has-text('Restaurar mesmo')");
  await espera(1200);
  await foto("e06-restaurando");
  await pg.waitForSelector(".comecar", { timeout: 30000 });
  atrasar.delete("backup_restaurar");

  // baralho sem nada para hoje (real): responde tudo do Estresse com Fácil e abre de novo
  await pg.click("nav button:has-text('Baralhos')");
  await pg.click("tbody .estudar:has-text('Estresse')");
  for (let i = 0; i < 8; i++) {
    await pg.waitForSelector(".palco iframe, .fim");
    if (await pg.$(".fim")) break;
    if (await pg.$(".digitar input")) await pg.keyboard.type("bridge");
    await pg.keyboard.press(await pg.$(".digitar input") ? "Enter" : "Space");
    await espera(300);
    await pg.keyboard.press("4");
    await espera(400);
  }
  await pg.keyboard.press("Escape");
  await pg.click("nav button:has-text('Baralhos')");
  await pg.click("tbody .estudar:has-text('Estresse')");
  await pg.waitForSelector(".fim");
  await foto("e07-baralho-sem-nada");
  await pg.keyboard.press("Escape");

  // coleção vazia (simulada)
  trocar.set("resumo", { vencidos: 0, vencidos_em_filtrados: 0, dias_sem_estudar: null, media_ms_resposta: null,
    respostas_na_media: 0, cartoes: 0, dia_do_anki: 0, proximo_dia_ms: Date.now() + 3600e3 });
  trocar.set("historico", { dia_do_anki: 0, dias: [] });
  trocar.set("baralhos", { atual: 1, baralhos: [] });
  await pg.click("nav button:has-text('Dados')");
  await pg.click("nav button:has-text('Hoje')");
  await pg.waitForSelector(".vazia");
  await foto("e08-colecao-vazia");

  if (erros.length) console.log(f.nome, "erros na página:", erros);
  await ctx.close();
  await pedir({ m: "sair" });
}
await pedir({ m: "backup_restaurar", nome: inicial });
await nav.close();
console.log("capturas em", saida);
