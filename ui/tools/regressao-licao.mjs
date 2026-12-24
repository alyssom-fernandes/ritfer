// Ritfer: a Trilha e a lição pronta, usadas pela interface: a lição inteira no toque e no teclado, o erro que volta,
// sair no meio, não poder falar e não ter som. As respostas certas vêm da própria lição, guardada no aparelho.
// Uso: node tools/regressao-licao.mjs [URL do app de desenvolvimento]
//   RITFER_LARGURAS=390 roda só o celular; RITFER_SO="metade" roda só os itens com esse texto no nome;
//   RITFER_FOTOS=pasta guarda cada tela da primeira lição (RITFER_TEMA=claro|escuro); RITFER_LINGUA=es troca a língua.
// Copyright (C) 2026 Alyssom Fernandes
// Licença: GNU AGPL-3.0-or-later
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { irPara, irParaMaterias } from "./ir.mjs";
import { motor, MOTOR, pagina } from "./motor.mjs";
import "./ts-no-node.mjs";
import { pacote } from "./pacote-no-teste.mjs";
const { passoDe, semPecasAMais } = await import("../src/lib/pratica/licao.ts");

const URL0 = (process.argv[2] ?? "http://127.0.0.1:5173").replace(/\/$/, ""), FOTOS = process.env.RITFER_FOTOS, SO = process.env.RITFER_SO, L = process.env.RITFER_LINGUA ?? "en";
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
const LARGURAS = [[390, 844], [320, 568], [1280, 720], [1536, 864], [1000, 700], [2560, 1440]].filter(([w]) => (process.env.RITFER_LARGURAS ?? "390,1280").split(",").includes(String(w)));
// um microfone de mentira: grava silêncio, e o navegador não pergunta
const nav = await motor.launch(MOTOR === "chromium" ? { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] } : {});
let falhas = 0, feitos = 0;
const letras = (s) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
/** as peças, na ordem, que fazem a resposta */
function ordem(pecas, r) {
  const anda = (resto, feitas) => { if (!resto) return feitas; for (let k = 0; k < pecas.length; k++) { const y = letras(pecas[k]); if (y && !feitas.includes(k) && resto.startsWith(y)) { const m = anda(resto.slice(y.length), [...feitas, k]); if (m) return m; } } return null; };
  return anda(letras(r), []);
}

for (const [w, h] of LARGURAS) {
  const celular = w < 720, modo = celular ? "toque" : "teclas";
  let jaRepetiu = 0;
  let ctx, p, erros;
  const espera = (ms) => p.waitForTimeout(ms);
  async function abrir({ som = true, tema = process.env.RITFER_TEMA, movimento = false } = {}) {
    await ctx?.close();
    ctx = await nav.newContext({ ...pagina(w, h, { deviceScaleFactor: FOTOS && celular ? 2 : 1 }), hasTouch: celular, reducedMotion: movimento ? "no-preference" : "reduce", colorScheme: tema === "escuro" ? "dark" : "light" });
    p = await ctx.newPage(); p.setDefaultTimeout(+(process.env.RITFER_ESPERA ?? 15000)); erros = [];
    p.on("pageerror", (e) => erros.push(e.message));
    if (!som) await p.route(/\/audio-[0-9a-f]+\.bin|\.mp3(\?|$)/, (r) => r.abort());
    await p.goto(`${URL0}/#sem-guia`, { timeout: 40000 });
    await p.waitForSelector("[data-tela=inicio]:visible", { timeout: 40000 });
  }
  const trilha = async () => {
    if (L === "en") await irPara(p, "ler");
    else {
      // a língua que a pessoa ainda não estuda começa em Nova matéria
      await irParaMaterias(p); const m = p.locator(`[data-tela=ler][data-materia=${L}]:visible, .baralho[data-materia=${L}]:visible`).first();
      if (await m.count()) await m.click(); else { await p.getByRole("button", { name: "Nova matéria" }).first().click(); await clicar(p.locator(`[data-lingua=${L}]:visible`).first()); }
    }
    await p.getByRole("tab", { name: "Trilha" }).click(); await p.waitForSelector(".trilha .licao"); await espera(400);
  };
  const doBanco = (loja, chave) => p.evaluate(([nome, loja, chave]) => new Promise((ok, no) => {
    const r = indexedDB.open(nome); r.onerror = () => no(r.error);
    r.onsuccess = () => { const db = r.result, s = db.transaction(loja).objectStore(loja), q = chave ? s.get(chave) : s.getAll(); q.onsuccess = () => { ok(q.result ?? null); db.close(); }; q.onerror = () => no(q.error); };
  }), [L === "en" ? "ritfer-pratica" : `ritfer-pratica-${L}`, loja, chave]);
  const licao = async () => { const x = await doBanco("kv", "licao"); return x?.licao ? x : x?.valor ?? null; };
  const clicar = async (l) => { await espera(360); if (celular) await l.tap(); else await l.click(); };
  const licaoDaTela = async () => { await p.waitForSelector(".inteira"); const t = await p.locator(".inteira").innerText(); return /lição/i.test(t) ? "" : `o Hoje mostra "${t.slice(0, 60)}"`; };
  const grande = () => p.locator(".v-ex .pe .v-grande:visible").last();
  /** o que não cabe: a página larga, o botão fora da tela, a mesa que rola */
  // o que se mede é o quadro pintado: a frase cede entre o botão que nasce e a pintura, e no meio disso a página ainda passa da tela
  const pintado = () => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 0)))));
  const medir = async (rola) => { await pintado(); return p.evaluate((rola) => {
    const d = document.documentElement, o = [];
    if (d.scrollWidth > document.documentElement.clientWidth + 1) o.push(`página larga: ${d.scrollWidth}`);
    if (!rola && d.scrollHeight > innerHeight + 1) o.push(`a tela rola: ${d.scrollHeight} em ${innerHeight} (${[".cab", ".trilho", ".mesa", ".cartao", ".lado.frente > *", ".v-montada", ".pe", ".depois"].map((s) => { const e = document.querySelector(`.v-ex ${s}`); return e ? `${s} ${Math.round(e.getBoundingClientRect().top)}+${Math.round(e.getBoundingClientRect().height)}` : ""; }).filter(Boolean).join(", ")})`);
    for (const b of document.querySelectorAll(".v-ex button")) { const r = b.getBoundingClientRect(); if (!r.width || b.closest("[inert], [aria-hidden=true]") || getComputedStyle(b).visibility === "hidden") continue; if (r.right > document.documentElement.clientWidth + 1 || r.left < -1) o.push(`fora da tela "${b.textContent.trim().slice(0, 24)}"`); if (!rola && b.matches(".v-grande") && r.bottom > innerHeight + 1) o.push(`botão abaixo da tela "${b.textContent.trim().slice(0, 24)}"`); }
    return o;
  }, rola); };

  /** Faz o passo de agora. Devolve o que achou de errado na tela. */
  async function passo({ certo = true, foto = "", ficar = false } = {}) {
    const a = await licao(), x = a && semPecasAMais(a, passoDe(a)), ruim = [];
    if (!x) throw new Error("não há passo");
    await p.waitForSelector(".v-ex .pe, .v-ex .cena"); await espera(120);
    // com movimento, a cópia do cartão respondido ainda está saindo, e o verso dela não é o deste passo
    await p.waitForSelector(".mesa.partida", { state: "detached", timeout: 3000 });
    const ver = async (parte, rola) => { if (foto) { await espera(500); await p.screenshot({ path: join(FOTOS, `${foto}-${parte}.png`) }); } for (const y of await medir(rola)) ruim.push(`${x.id} (${x.tela}) ${parte}: ${y}`); };
    const onde = (await p.locator(".v-ex").first().innerText()).slice(0, 200);
    await ver("frente", x.tela === "situacao");
    if (ficar) return ruim;
    const virou = async () => { await p.waitForSelector(".mesa:not(.partida) .cartao.virado"); await ver("verso"); };
    const adiante = async () => { if (modo === "teclas") { await espera(80); await p.keyboard.press("Enter"); } else await clicar(grande()); };
    if (x.tela === "ouvir") {
      await adiante(); await p.waitForSelector(".conversa li:not(.falta)"); await espera(300);
      const tudo = p.getByRole("button", { name: "Mostrar tudo" });
      // o motor que não toca MP3 mostra a conversa inteira sozinho, e o botão pode sair antes do toque: o que vale é a linha seguinte
      if (await tudo.count()) { if (modo === "teclas") await p.keyboard.press("Space"); else { await espera(360); await (celular ? tudo.tap({ timeout: 3000 }) : tudo.click({ timeout: 3000 })).catch(async (e) => { if (await tudo.count()) throw e; }); } }
      await p.waitForSelector(".conversa li.falta", { state: "detached" }); await ver("verso", true);
      await adiante();
    } else if (x.tela === "letra") {
      // a letra nova passa por conhecer, ouvir, reconhecer e escrever; escrever se pula, e a opção sai do que está na tela
      const y = x.x, como = () => p.locator(".v-ex .px-como").first().innerText(), certas = new Set([y.mostra ?? y.sinal, y.som, y.pt, y.palavra.k ?? y.som]);
      let errei = certo;
      for (let k = 0; k < 9 && !(await p.locator(".mesa:not(.partida) .cartao.virado").count()); k++) {
        const t = await como();
        if (k) await ver(`letra${k}`);
        const pula = p.getByRole("button", { name: "Pular a escrita" }), segue = p.locator(".v-ex .pe .v-grande", { hasText: "Continuar" }), ops = p.locator(".v-ex .pe .v-ops > button"), partes = p.locator("[data-parte]");
        if (await pula.count()) { if (modo === "teclas") await p.keyboard.press("Enter"); else await clicar(pula); }
        else if (await partes.count()) await (modo === "teclas" ? p.keyboard.press(String(y.certa + 1)) : clicar(partes.nth(y.certa)));
        else if (await ops.count()) {
          const ts = (await ops.allInnerTexts()).map((o) => o.replace(/^\s*\d\s*\n?/, "").split("\n")[0].trim()), n = ts.findIndex((o) => certas.has(o));
          if (n < 0) throw new Error(`nenhuma opção é a certa: ${JSON.stringify([ts, [...certas]])}`);
          if (!errei) { errei = true; const m = (n + 1) % ts.length; await (modo === "teclas" ? p.keyboard.press(String(m + 1)) : clicar(ops.nth(m))); await espera(400); }
          await (modo === "teclas" ? p.keyboard.press(String(n + 1)) : clicar(ops.nth(n)));
        } else if (await segue.count()) await adiante();
        for (let j = 0; j < 20 && !(await p.locator(".mesa:not(.partida) .cartao.virado").count()) && (await como()) === t; j++) await espera(100);
      }
      await virou(); await adiante();
    } else if (x.tela === "item") {
      const y = x.x, m = y.motor, opcao = async (k) => { if (modo === "teclas") await p.keyboard.press(String(k + 1)); else await clicar(p.locator(".v-ops > button").nth(k)); };
      if (m === "escolha") await opcao(certo ? y.c : (y.c + 1) % y.o.length);
      else if (m === "duplo") { await opcao(certo ? y.c : (y.c + 1) % y.o.length); await espera(200); await opcao(y.c2); }
      else if (m === "tocar") {
        for (const k of certo ? y.certas : [[...y.partes.keys()].find((k) => !y.certas.includes(k))]) { if (modo === "teclas") await p.keyboard.press(String(k + 1)); else await clicar(p.locator("[data-parte]").nth(k)); }
        if (y.certas.length > 1) { if (modo === "teclas") await p.keyboard.press("Enter"); else await clicar(p.getByRole("button", { name: "Conferir" })); }
      } else {
        const l = ordem(y.pecas, y.r[0]); if (!l) throw new Error(`peças não montam: ${JSON.stringify([y.pecas, y.r])}`);
        for (const k of certo ? l : [...l].reverse()) { if (modo === "teclas") await p.keyboard.press(String(k + 1)); else await p.locator(".banco button").nth(k).tap(); await espera(40); }
        if (modo === "teclas") await p.keyboard.press("Enter"); else await clicar(p.getByRole("button", { name: "Conferir" }));
      }
      await virou(); await adiante();
    } else if (x.tela === "escrever") {
      await p.locator(".escreve input").fill(certo ? x.x.r[0] : "zzz"); await p.keyboard.press("Enter"); await virou(); await adiante();
    } else if (x.tela === "repetir") {
      const g = p.locator(".v-grava");
      // no teclado: a primeira se grava com o espaço, e a outra se diz e segue com o Enter
      const segunda = modo === "teclas" && (jaRepetiu++ > 0);
      const gravar = () => (modo === "teclas" ? p.keyboard.press("Space") : clicar(g));
      if (segunda) await p.keyboard.press("Enter");
      else if (await g.count() && MOTOR === "chromium") {
        await gravar(); await p.waitForSelector(".v-parar", { timeout: 6000 }); await espera(500); await gravar();
        await p.getByRole("button", { name: /^Continuar/ }).waitFor(); await ver("gravado"); await clicar(p.getByRole("button", { name: /^Continuar/ }));
      } else await clicar(p.getByRole("button", { name: "Já repeti" }));
    } else if (x.tela === "responder") {
      const campo = p.locator(".v-ex .escreve input");
      if (await campo.count()) { await campo.fill("I am fine."); await campo.press("Enter"); }
      else if (modo === "teclas") await p.keyboard.press("Enter"); else await clicar(p.getByRole("button", { name: "Já respondi" }));
      await virou(); await adiante();
    } else if (x.tela === "situacao") {
      for (let k = 0; k < 14; k++) {
        await espera(500);
        const segue = p.locator(".fixo .v-grande", { hasText: "Continuar" }), ops = p.locator(".fixo .v-ops button"), campo = p.locator(".fixo .v-campo input");
        if (await segue.count()) { await ver("fim", true); await clicar(segue); break; }
        if (await ops.count()) await clicar(ops.first());
        else if (await campo.count()) { const modelo = p.locator(".fixo [role=alert] b"); await campo.fill(await modelo.count() ? await modelo.innerText() : "ok"); await campo.press("Enter"); }
      }
    }
    // o passo só acabou quando a lição andou
    for (let k = 0; k < 40; k++) { const b = await licao(); if (!b || b.i !== a.i) return ruim; await espera(100); }
    throw new Error(`parou em ${x.id} (${x.tela}): ${onde.replace(/\s+/g, " ")}`);
  }
  const comecar = async () => { if (celular) await clicar(p.locator(".licao .v-ir")); else { await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press("Enter"); }
    // japonês, primeira vez: a pergunta das letras vem antes da lição
    if (L === "ja") { const q = p.getByRole("button", { name: /^Ainda não/ }); if (await Promise.race([q.waitFor().then(() => true), p.waitForSelector(".v-ex .pe").then(() => false)])) { if (FOTOS) await p.screenshot({ path: join(FOTOS, `${w}-00-letras.png`) }); await clicar(q); } }
    await p.waitForSelector(".v-ex .pe"); await espera(300); };
  const item = async (nome, fn) => {
    if (SO && !nome.includes(SO)) return;
    feitos++; let r = "";
    try { r = (await fn()) || ""; } catch (e) { r = String(e.message ?? e).split("\n").slice(0, 3).join(" "); }
    if (erros?.length) r = `${r} erros de script: ${[...new Set(erros)].slice(0, 3).join("; ")}`.trim();
    if (r) { falhas++; if (FOTOS) await p.screenshot({ path: join(FOTOS, `falha-${w}-${feitos}.png`) }).catch(() => {}); }
    console.log(`${r ? "FALHOU" : "ok    "} ${w} ${nome}${r ? ": " + r.slice(0, 700) : ""}`);
  };

  /** a coleção de quem ainda não criou nada */
  const semCartoes = () => p.route("**/ritfer", async (r) => {
    if (r.request().postDataJSON?.()?.m !== "resumo") return r.continue();
    const x = await r.fetch(), j = await x.json(), alvo = "cartoes" in j ? j : (j.ok ?? j.resumo ?? j); alvo.cartoes = 0; await r.fulfill({ response: x, json: j });
  });
  await item("o movimento: a pergunta fica parada ao virar, e o respondido sai do monte", async () => {
    await abrir({ movimento: true }); await trilha(); await comecar();
    for (let k = 0; k < 8 && passoDe(await licao()).x?.motor !== "montar"; k++) await passo();
    if (passoDe(await licao()).x?.motor !== "montar") return "não achou uma frase de montar: o teste não mede nada";
    // olha a cada quadro onde está a frase da frente enquanto o verso cobre, e se a cópia que sai passou e foi embora
    await p.evaluate(() => { window.__y = []; window.__saiu = 0; const olha = () => {
      const f = document.querySelector(".mesa:not(.partida) .cartao.virado .frente .v-frase, .mesa:not(.partida) .cartao.virado .frente p"); if (f && getComputedStyle(f).visibility === "visible") window.__y.push(Math.round(f.getBoundingClientRect().y));
      if (document.querySelector(".mesa.partida")) window.__saiu++; requestAnimationFrame(olha); }; requestAnimationFrame(olha); });
    const antes = await p.evaluate(() => Math.round(document.querySelector(".cartao .frente .v-frase, .cartao .frente p").getBoundingClientRect().y));
    // as peças postas aumentam a linha: a medida de antes é a do instante em que vira
    await p.evaluate(() => { const c = document.querySelector(".mesa .cartao"); new MutationObserver((l) => { for (const m of l) if (m.attributeName === "class" && !window.__antes) window.__antes = window.__ultimo; }).observe(c, { attributes: true });
      const g = () => { if (!c.classList.contains("virado")) { window.__ultimo = Math.round(c.querySelector(".frente .v-frase, .frente p").getBoundingClientRect().y); requestAnimationFrame(g); } }; g(); });
    await passo(); await espera(900);
    const r = await p.evaluate(() => ({ y: window.__y, antes: window.__antes, saiu: window.__saiu, resta: !!document.querySelector(".mesa.partida") })), a = r.antes ?? antes, pior = Math.max(0, ...r.y.map((y) => Math.abs(y - a)));
    return [!r.y.length && "a frente não foi vista virando: o teste não mede nada", pior > 2 && `a pergunta andou ${pior} px ao virar`, !r.saiu && "o cartão respondido sumiu sem sair", r.resta && "a cópia que sai ficou na tela"].filter(Boolean).join(" | ");
  });
  await item("a lição inteira, do começo ao fim", async () => {
    await abrir(); await trilha();
    if (FOTOS) await p.screenshot({ path: join(FOTOS, `${w}-00-trilha.png`) });
    const titulo = await p.locator(".licao h4").innerText();
    await comecar();
    const total = (await licao()).licao.passos.length, ruim = [];
    for (let k = 1; k <= total; k++) ruim.push(...await passo({ foto: FOTOS ? `${w}-${String(k).padStart(2, "0")}` : "" }));
    await p.waitForSelector(".fecho-acoes"); await p.waitForSelector(".mesa:not(.partida) .cartao.virado"); await espera(500); if (FOTOS) await p.screenshot({ path: join(FOTOS, `${w}-99-fim.png`) });
    const fim = (await p.locator(".v-ex").innerText()).replace(/\s+/g, " "); ruim.push(...(await medir(true)).map((x) => `fim: ${x}`));
    if (!/tudo certo de primeira/.test(fim)) ruim.push(`o fim diz: ${fim.slice(0, 160)}`);
    if (!/Consigo /.test(fim)) ruim.push("o fim não diz o que a pessoa consegue");
    await clicar(p.locator(".guardar").first()); if (!(await p.locator(".guardar[aria-pressed=true]").count())) ruim.push("guardar a frase não marcou");
    const ev = await doBanco("eventos"), pronta = ev.filter((e) => e.tipo === "licao-pronta");
    if (pronta.length !== 1 || !pronta[0].ok) ruim.push(`registro da lição: ${JSON.stringify(pronta)}`);
    if (ev.filter((e) => e.detalhe?.licao).length < total) ruim.push(`só ${ev.length} registros em ${total} passos`);
    if (await licao()) ruim.push("a lição terminada continua guardada");
    await clicar(p.getByRole("button", { name: "Terminar" })); await p.waitForSelector(".trilha .licao");
    if (!(await p.locator(".trilha .meio").count())) ruim.push("a trilha não mostra que a capacidade começou");
    // de volta ao Hoje, quem só tem a língua vê que a lição contou
    await semCartoes(); await p.reload(); await p.waitForSelector("[data-tela=inicio]:visible"); await clicar(p.locator("[data-tela=inicio]:visible").first());
    await p.waitForSelector(".da-licao p"); await espera(1500); if (FOTOS) await p.screenshot({ path: join(FOTOS, `${w}-hoje-depois.png`) });
    const hoje = (await p.locator(".inteira").innerText()).replace(/\s+/g, " ");
    if (!/1 lição feita hoje/.test(hoje) || !/Fazer mais uma lição/.test(hoje)) ruim.push(`o Hoje não conta a lição feita: ${hoje.slice(0, 160)}`);
    return ruim.length ? `${titulo}: ${ruim.join(" | ")}` : "";
  });
  await item("o que se erra volta depois de três e a conta é a da primeira", async () => {
    await abrir(); await trilha(); await comecar();
    const a = await licao(), n = a.licao.passos.length; let errei = null, voltou = -1, desde = 0;
    for (let k = 0; k < n + 4; k++) {
      const b = await licao(); if (!b) break;
      const x = passoDe(b), agora = b.licao.passos[b.fila[b.i].k];
      if (errei && voltou < 0) { desde++; if (agora.id === errei) voltou = desde; }
      const erra = !errei && x.tela === "item" && x.bloco === "montar"; if (erra) errei = x.id;
      await passo({ certo: !erra });
    }
    if (voltou !== 4) return `voltou depois de ${voltou - 1} passos`;
    const r = await p.locator(".v-ex").innerText(), c = r.match(/(\d+) de (\d+)/);
    return c && +c[2] - +c[1] === 1 ? "" : `o fim diz ${c?.[0] ?? r.slice(0, 100)}`;
  });
  await item("sair no meio volta no mesmo passo, e a Trilha avisa", async () => {
    await abrir(); await trilha(); await comecar();
    for (let k = 0; k < 4; k++) await passo();
    const antes = passoDe(await licao()).id, n = (await licao()).licao.passos.length;
    await p.reload(); await p.waitForSelector("[data-tela=inicio]:visible", { timeout: 40000 });
    // a linha da lição chega quando o pacote da língua abre
    if (!(await p.locator("main").getByText(/Você parou no 5 de/).first().waitFor({ timeout: 25000 }).then(() => true, () => false))) return "o Hoje não diz onde parou";
    await trilha();
    const t = await p.locator(".licao").innerText(); if (!t.includes(`Você parou no 5 de ${n}`) || !/Continuar a lição/.test(t)) return `o cartão diz: ${t.replace(/\s+/g, " ")}`;
    await comecar();
    const depois = passoDe(await licao()).id;
    return antes === depois ? (await passo()).join(" | ") : `parou em ${antes}, voltou em ${depois}`;
  });
  await item("sem poder falar, repetir vira escrever", async () => {
    await abrir(); await trilha(); await comecar();
    for (let k = 0; k < 20 && passoDe(await licao()).tela !== "repetir"; k++) await passo();
    await clicar(p.getByRole("button", { name: "Agora não posso falar" })); await p.waitForSelector(".escreve input");
    const ruim = []; for (let k = 0; k < 6 && await licao(); k++) ruim.push(...await passo());
    // tudo foi acertado: se algo voltou como erro, uma pergunta trocou debaixo do dedo (era o caso da letra que não se ouve)
    const fim = await p.locator(".v-ex").innerText();
    if (!/de primeira/.test(fim)) ruim.push("não chegou ao fim"); else if (!/tudo certo de primeira/.test(fim)) ruim.push(`acertou tudo e o fim diz ${fim.match(/\d+ de \d+/)?.[0]}`);
    return ruim.join(" | ");
  });
  await item("sem som, a lição segue até o fim", async () => {
    await abrir({ som: false }); await trilha(); await comecar();
    const ruim = []; for (let k = 0; k < 30 && await licao(); k++) {
      const x = passoDe(await licao());
      // o ditado sem som não se responde: pula-se
      if (x.tela === "escrever" && x.x.modo === "ditado") { const pula = p.getByRole("button", { name: /Pular|Seguir sem/ }); if (await pula.count()) { await clicar(pula.first()); await espera(400); continue; } }
      ruim.push(...await passo());
    }
    // tudo foi acertado: se algo voltou como erro, uma pergunta trocou debaixo do dedo (era o caso da letra que não se ouve)
    const fim = await p.locator(".v-ex").innerText();
    if (!/de primeira/.test(fim)) ruim.push("não chegou ao fim"); else if (!/tudo certo de primeira/.test(fim)) ruim.push(`acertou tudo e o fim diz ${fim.match(/\d+ de \d+/)?.[0]}`);
    return ruim.join(" | ");
  });
  await item("a fala mais comprida de repetir cabe na tela, sem som e com som", async () => {
    // 18 palavras é o teto que a lição aceita: a maior fala dos diálogos entra no passo de repetir
    const dialogos = JSON.parse(readFileSync(new URL(`../../conteudo/${L}/pratica/dialogos.json`, import.meta.url), "utf8"));
    // no japonês, sem espaço, a palavra é a do corte guardado no pacote, como na lição
    const cortes = L === "ja" ? pacote("ja").ler("leituras") : null, conta = (t) => (cortes ? (cortes[t] ?? "|".repeat(99)).split("|").filter((y) => /[\p{L}\p{N}]/u.test(y)).length : t.split(/\s+/).length);
    const f = (dialogos.itens ?? dialogos).flatMap((d) => d.falas).filter((x) => conta(x.t) <= 18).sort((a, b) => b.t.length + b.pt.length - a.t.length - a.pt.length)[0], ruim = [];
    for (const som of [false, true]) {
      await abrir({ som }); await trilha(); await comecar();
      const pos = await p.evaluate(([nome, f, som]) => new Promise((ok) => { const r = indexedDB.open(nome); r.onsuccess = () => { const db = r.result, s = db.transaction("kv", "readwrite").objectStore("kv"), q = s.get("licao"); q.onsuccess = () => {
        const g = q.result, a = g?.licao ? g : g?.valor, k = a.licao.passos.findIndex((x) => x.tela === "repetir"); if (k < 0) { db.close(); return ok(-1); }
        Object.assign(a.licao.passos[k].x, { t: f.t, pt: f.pt, a: som ? a.licao.passos[k].x.a : undefined }); a.i = a.fila.findIndex((y) => y.k === k); const z = s.put(g, s.keyPath ? undefined : "licao"); z.onsuccess = () => { db.close(); ok(k); };
      }; }; }), [L === "en" ? "ritfer-pratica" : `ritfer-pratica-${L}`, f, som]);
      if (pos < 0) return "a lição não tem passo de repetir";
      await p.reload(); await p.waitForSelector("[data-tela=inicio]:visible"); await trilha(); await comecar(); await p.waitForSelector(".v-ex .v-grava, .v-ex .pe .v-grande"); await espera(1200);
      // sem a leitura que vai em cima das palavras
      if (!(await p.locator(".v-ex .cartao .v-frase").evaluate((e) => { const c = e.cloneNode(true); for (const x of c.querySelectorAll(".leitura")) x.remove(); return c.textContent; })).includes(f.t.slice(0, 12))) return "a fala trocada não apareceu";
      if (FOTOS) await p.screenshot({ path: join(FOTOS, `fala-comprida-${w}-${som ? "com" : "sem"}-som.png`) });
      for (const x of await medir()) ruim.push(`${som ? "com" : "sem"} som: ${x}`);
    }
    return ruim.join(" | ");
  });
  await item("só a língua, sem cartões: o Hoje abre a lição, e nada pisca no caminho", async () => {
    await abrir(); await trilha();
    await semCartoes();
    await p.reload(); await p.waitForSelector("[data-tela=inicio]:visible");
    await clicar(p.locator("[data-tela=inicio]:visible").first());
    const nome = await licaoDaTela(); if (nome) return nome;
    await espera(1800); if (FOTOS) await p.screenshot({ path: join(FOTOS, `hoje-so-lingua-${w}.png`) });
    for (const x of await medir(true)) return x;
    const cartao = await p.evaluate(() => { const h = document.querySelector(".da-licao h1"), s = document.querySelector(".da-licao p"), t = h.firstChild, r = document.createRange(); let partida = ""; for (const m of t.data.matchAll(/\S+/g)) { r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); if (new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1) partida = m[0]; } return partida ? `a palavra ${partida} partiu` : getComputedStyle(s).color === getComputedStyle(document.querySelector(".semana li") ?? document.body).color ? "o subtítulo do cartão tem a cor do papel" : ""; });
    if (cartao) return cartao;
    await p.evaluate(() => { const v = (window.__visto = []); (function olha() { const f = document.querySelector(".faixa"), s = f && getComputedStyle(f); if (f && s.display !== "none" && s.visibility === "visible") v.push(f.innerText.replace(/\s+/g, " ")); if (!document.querySelector(".v-ex .cartao")) requestAnimationFrame(olha); })(); });
    if (celular) await clicar(p.locator(".comecar")); else await p.keyboard.press("Enter");
    // japonês, primeira vez: a pergunta das letras vem antes da lição
    if (L === "ja") await clicar(p.getByRole("button", { name: /^Ainda não/ }));
    await p.waitForSelector(".v-ex .cartao"); const visto = await p.evaluate(() => window.__visto);
    if (visto.length) return `antes da lição, ${visto.length} quadros com "${visto[0]}"`;
    // fechada a lição, a volta é ao Hoje, que diz onde ela parou
    await clicar(p.locator(".v-ex .volta")); await p.waitForSelector(".da-licao"); return "";
  });
  await item("escolher outra capacidade põe o cartão no lugar dela", async () => {
    await abrir(); await trilha();
    const linha = p.locator(".caminho .linha").nth(3), nome = await linha.innerText();
    await linha.scrollIntoViewIfNeeded(); await espera(120); const topo = (await linha.boundingBox()).y;
    await clicar(linha); await espera(500);
    const h4 = p.locator(".licao h4"); if (await h4.innerText() !== nome) return `o cartão é de "${await h4.innerText()}", e não de "${nome}"`;
    const foco = await p.evaluate(() => document.activeElement?.className ?? ""); if (!/v-ir/.test(foco)) return `o foco ficou em "${foco}"`;
    const y = (await p.locator(".licao").boundingBox()).y; if (Math.abs(y - topo) > h * 0.6) return `o cartão pulou de ${Math.round(topo)} para ${Math.round(y)}`;
    if (!celular) { await p.keyboard.press("ArrowDown"); if (!(await p.evaluate(() => document.activeElement?.matches(".linha")))) return "a seta não desce do cartão para a linha seguinte"; }
    if (celular) { await clicar(p.locator(".escolher summary")); if (!(await p.locator(".escolher .passos button").count())) return "sem os exercícios da capacidade"; }
    else if (!(await p.locator("aside .passos button").count()) || !(await p.locator("aside .texto").count())) return "sem os exercícios e o texto ao lado";
    return (await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)) ? "a página ficou larga" : "";
  });
  await ctx?.close();
}
await nav.close();
console.log(falhas ? `${falhas} de ${feitos} falharam` : `${feitos} de ${feitos} ok`);
process.exit(falhas ? 1 : 0);
